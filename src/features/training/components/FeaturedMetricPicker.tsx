import { useTranslation } from 'react-i18next';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  I18nManager,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import { Text } from '../../../ui/components/Text';

import { FEATURED_METRICS, type FeaturedMetric } from '../../../types/training';
import { GlassBackground } from '../../../ui/components/GlassBackground';
import { noir, noirGlass, noirLayout } from '../../../ui/theme';

const BAR_PADDING = 4;
const HOLD_TO_LIFT_MS = 180;
// A horizontal move past this many points takes the touch from the tapped
// segment and turns it into a scrub, without waiting for the hold.
const SCRUB_SLOP = 6;
const LIFTED_SCALE_X = 1.12;
const LIFTED_SCALE_Y = 1.22;

const useNativeDriver = Platform.OS !== 'web';

/**
 * How far along the track a finger is, from the track's leading edge: the left
 * edge, or the right one in a right-to-left layout, where the segments run
 * the other way.
 */
export function trackPosition(pageX: number, trackPageX: number, trackWidth: number, rtl: boolean): number {
  const fromLeft = pageX - trackPageX;
  return rtl ? trackWidth - fromLeft : fromLeft;
}

/** Leading edge of a lens centred under the finger, kept inside the track. */
export function lensOffsetAt(fingerX: number, segmentWidth: number, count: number): number {
  return Math.min((count - 1) * segmentWidth, Math.max(0, fingerX - segmentWidth / 2));
}

/** The segment a lens at this offset mostly covers. */
export function segmentAt(lensOffset: number, segmentWidth: number, count: number): number {
  if (segmentWidth <= 0) {
    return 0;
  }
  return Math.min(count - 1, Math.max(0, Math.round(lensOffset / segmentWidth)));
}

interface FeaturedMetricPickerProps {
  readonly value: FeaturedMetric;
  readonly onSelect: (metric: FeaturedMetric) => void;
  readonly reduceMotion: boolean;
}

/**
 * Glass segmented control for the metric on the big chart card.
 *
 * A tap picks a segment. Pressing and holding (or starting to drag) lifts the
 * selection lens: it grows past the bar, follows the finger, magnifies the
 * label under it, and springs onto that metric on release.
 */
export function FeaturedMetricPicker({ value, onSelect, reduceMotion }: FeaturedMetricPickerProps) {
  const count = FEATURED_METRICS.length;
  const selectedIndex = FEATURED_METRICS.indexOf(value);
  const [trackWidth, setTrackWidth] = useState(0);
  const segmentWidth = trackWidth / count;
  const [lifted, setLifted] = useState(false);
  const [underIndex, setUnderIndex] = useState(selectedIndex);

  const lensOffset = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const track = useRef<HostInstance>(null);
  const { t } = useTranslation();
  const direction = I18nManager.isRTL ? -1 : 1;

  // Read inside the PanResponder, which is created once. `trackPageX` is the
  // track's left edge in window coordinates, the frame touch `pageX` uses.
  const live = useRef({ segmentWidth, trackWidth, selectedIndex, onSelect, reduceMotion, trackPageX: 0 });
  live.current = { ...live.current, segmentWidth, trackWidth, selectedIndex, onSelect, reduceMotion };
  const gesture = useRef({ lifted: false, scrubbing: false, underIndex: selectedIndex, placed: false });

  function measureTrack() {
    track.current?.measureInWindow((x) => {
      live.current.trackPageX = x;
    });
  }

  useEffect(() => {
    if (gesture.current.lifted || segmentWidth <= 0) {
      return;
    }
    const toValue = selectedIndex * segmentWidth;
    // The first placement (and every move under Reduce Motion) is instant: the
    // lens must open on the remembered metric, not slide in from the first one.
    if (reduceMotion || !gesture.current.placed) {
      gesture.current.placed = true;
      lensOffset.setValue(toValue);
      return;
    }
    const slide = Animated.spring(lensOffset, { toValue, useNativeDriver, damping: 16, stiffness: 220, mass: 0.8 });
    slide.start();
    return () => slide.stop();
  }, [lensOffset, reduceMotion, segmentWidth, selectedIndex]);

  const controller = useMemo(() => {
    function setLift(up: boolean) {
      gesture.current.lifted = up;
      setLifted(up);
      if (live.current.reduceMotion) {
        lift.setValue(0);
        return;
      }
      Animated.timing(lift, {
        toValue: up ? 1 : 0,
        duration: up ? 160 : 220,
        easing: Easing.bezier(0.3, 1.35, 0.45, 1),
        useNativeDriver,
      }).start();
    }

    function markUnder(index: number) {
      if (gesture.current.underIndex === index) {
        return;
      }
      gesture.current.underIndex = index;
      setUnderIndex(index);
    }

    /** Puts the lens under the finger and marks the segment it now covers. */
    function followFinger(pageX: number, animated: boolean) {
      const { segmentWidth: width, trackWidth: fullWidth, trackPageX } = live.current;
      const offset = lensOffsetAt(trackPosition(pageX, trackPageX, fullWidth, I18nManager.isRTL), width, count);
      if (animated && !live.current.reduceMotion) {
        Animated.spring(lensOffset, { toValue: offset, useNativeDriver, damping: 18, stiffness: 320 }).start();
      } else {
        lensOffset.setValue(offset);
      }
      markUnder(segmentAt(offset, width, count));
    }

    function liftAt(pageX: number) {
      followFinger(pageX, true);
      setLift(true);
    }

    function settle(index: number) {
      gesture.current.scrubbing = false;
      setLift(false);
      const { segmentWidth: width, reduceMotion: still } = live.current;
      const toValue = index * width;
      if (still) {
        lensOffset.setValue(toValue);
      } else {
        Animated.spring(lensOffset, { toValue, useNativeDriver, damping: 14, stiffness: 240, mass: 0.8 }).start();
      }
      const metric = FEATURED_METRICS[index];
      if (metric && index !== live.current.selectedIndex) {
        live.current.onSelect(metric);
      }
    }

    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      // Taps stay with the segment buttons; a drag (or any move once the lens
      // is lifted) is taken over by the bar. The hand-over is recorded here,
      // before the segment hears it lost the touch, so its press-out never
      // settles a scrub that is still going.
      onMoveShouldSetPanResponderCapture: (_, { dx }) => {
        const takeOver = gesture.current.lifted || Math.abs(dx) > SCRUB_SLOP;
        if (takeOver) {
          gesture.current.scrubbing = true;
        }
        return takeOver;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_, { x0, moveX }) => {
        gesture.current.scrubbing = true;
        // moveX stays 0 until the finger moves, so a fresh touch lifts at its start point.
        const touchX = moveX === 0 ? x0 : moveX;
        if (!gesture.current.lifted) {
          liftAt(touchX);
        }
      },
      onPanResponderMove: (_, { moveX }) => followFinger(moveX, false),
      onPanResponderRelease: () => settle(gesture.current.underIndex),
      onPanResponderTerminate: () => settle(live.current.selectedIndex),
    });

    return { responder, liftAt, settle, underIndex: () => gesture.current.underIndex };
  }, [count, lensOffset, lift]);

  const scaleX = lift.interpolate({ inputRange: [0, 1], outputRange: [1, LIFTED_SCALE_X] });
  const scaleY = lift.interpolate({ inputRange: [0, 1], outputRange: [1, LIFTED_SCALE_Y] });

  return (
    <View
      role="tablist"
      accessibilityLabel={t('training.featuredMetric')}
      style={styles.bar}
      {...controller.responder.panHandlers}>
      <GlassBackground />
      <View
        ref={track}
        style={styles.track}
        onLayout={({ nativeEvent }) => {
          setTrackWidth(nativeEvent.layout.width);
          measureTrack();
        }}>
        {segmentWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.lens,
              lifted && styles.lensLifted,
              {
                width: segmentWidth,
                transform: [{ translateX: Animated.multiply(lensOffset, direction) }, { scaleX }, { scaleY }],
              },
            ]}
          />
        )}
        {FEATURED_METRICS.map((metric, index) => {
          const label = t(`training.${metric}`);
          const selected = index === selectedIndex;
          const magnified = lifted && index === underIndex;
          let color: string = noir.ink2;
          if (lifted) {
            color = magnified ? noir.ink : noir.ink3;
          } else if (selected) {
            color = noirGlass.selection.ink;
          }

          return (
            <Pressable
              key={metric}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              delayLongPress={HOLD_TO_LIFT_MS}
              // Re-measured on every press: the window position is what the touch is compared with.
              onPressIn={measureTrack}
              onLongPress={({ nativeEvent }) => controller.liftAt(nativeEvent.pageX)}
              onPressOut={() => {
                // A hold released in place: the bar never took the touch over.
                if (gesture.current.lifted && !gesture.current.scrubbing) {
                  controller.settle(controller.underIndex());
                }
              }}
              onPress={() => {
                if (!selected) {
                  onSelect(metric);
                }
              }}
              style={styles.segment}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.label, { color }, magnified && !reduceMotion && styles.labelMagnified]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    padding: BAR_PADDING,
  },
  track: { flexDirection: 'row' },
  segment: {
    flex: 1,
    minHeight: noirLayout.controlSize,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  label: { fontSize: 13.5, fontWeight: '700' },
  labelMagnified: { transform: [{ scale: 1.16 }] },
  lens: {
    position: 'absolute',
    start: 0,
    top: 0,
    bottom: 0,
    borderRadius: noirLayout.pillRadius,
    backgroundColor: noirGlass.selection.fill,
    borderColor: noirGlass.selection.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  lensLifted: {
    backgroundColor: noirGlass.lens.fill,
    borderColor: noirGlass.lens.border,
    borderWidth: 1,
  },
});
