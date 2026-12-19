import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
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

const LABELS: Record<FeaturedMetric, string> = {
  power: 'Power',
  heartRate: 'Heart rate',
  cadence: 'Cadence',
  speed: 'Speed',
};

const useNativeDriver = Platform.OS !== 'web';

/** Left edge of a lens centred under the finger, kept inside the track. */
export function lensOffsetAt(fingerX: number, segmentWidth: number, count: number): number {
  return Math.min((count - 1) * segmentWidth, Math.max(0, fingerX - segmentWidth / 2));
}

/** The segment a lens at this offset mostly covers. */
export function segmentAt(lensOffset: number, segmentWidth: number, count: number): number {
  if (segmentWidth <= 0) return 0;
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

  // Read inside the PanResponder, which is created once.
  const live = useRef({ segmentWidth, selectedIndex, onSelect, reduceMotion, pressedIndex: 0 });
  live.current = { ...live.current, segmentWidth, selectedIndex, onSelect, reduceMotion };
  const gesture = useRef({ lifted: false, scrubbing: false, underIndex: selectedIndex });

  useEffect(() => {
    if (gesture.current.lifted) return;
    const toValue = selectedIndex * segmentWidth;
    if (reduceMotion) {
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
      if (gesture.current.underIndex === index) return;
      gesture.current.underIndex = index;
      setUnderIndex(index);
    }

    function liftAt(index: number) {
      markUnder(index);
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
      if (metric && index !== live.current.selectedIndex) live.current.onSelect(metric);
    }

    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      // Taps stay with the segment buttons; a drag (or any move once the lens
      // is lifted) is taken over by the bar.
      onMoveShouldSetPanResponderCapture: (_, { dx }) => gesture.current.lifted || Math.abs(dx) > SCRUB_SLOP,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        gesture.current.scrubbing = true;
        if (!gesture.current.lifted) liftAt(live.current.pressedIndex);
      },
      onPanResponderMove: (_, { dx }) => {
        const { segmentWidth: width, pressedIndex } = live.current;
        const offset = lensOffsetAt(pressedIndex * width + width / 2 + dx, width, count);
        lensOffset.setValue(offset);
        markUnder(segmentAt(offset, width, count));
      },
      onPanResponderRelease: () => settle(gesture.current.underIndex),
      onPanResponderTerminate: () => settle(live.current.selectedIndex),
    });

    return { responder, liftAt, settle };
  }, [count, lensOffset, lift]);

  const scaleX = lift.interpolate({ inputRange: [0, 1], outputRange: [1, LIFTED_SCALE_X] });
  const scaleY = lift.interpolate({ inputRange: [0, 1], outputRange: [1, LIFTED_SCALE_Y] });

  return (
    <View role="tablist" accessibilityLabel="Featured metric" style={styles.bar} {...controller.responder.panHandlers}>
      <GlassBackground />
      <View style={styles.track} onLayout={({ nativeEvent }) => setTrackWidth(nativeEvent.layout.width)}>
        {segmentWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.lens,
              lifted && styles.lensLifted,
              { width: segmentWidth, transform: [{ translateX: lensOffset }, { scaleX }, { scaleY }] },
            ]}
          />
        )}
        {FEATURED_METRICS.map((metric, index) => {
          const selected = index === selectedIndex;
          const magnified = lifted && index === underIndex;
          let color: string = noir.ink2;
          if (lifted) color = magnified ? noir.ink : noir.ink3;
          else if (selected) color = noirGlass.selection.ink;

          return (
            <Pressable
              key={metric}
              accessibilityRole="tab"
              accessibilityLabel={LABELS[metric]}
              accessibilityState={{ selected }}
              delayLongPress={HOLD_TO_LIFT_MS}
              onPressIn={() => {
                live.current.pressedIndex = index;
              }}
              onLongPress={() => controller.liftAt(index)}
              onPressOut={() => {
                // A hold released in place: the bar never took the touch over.
                if (gesture.current.lifted && !gesture.current.scrubbing) controller.settle(index);
              }}
              onPress={() => {
                if (!selected) onSelect(metric);
              }}
              style={styles.segment}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.label, { color }, magnified && !reduceMotion && styles.labelMagnified]}>
                {LABELS[metric]}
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
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.46)',
    borderWidth: 1,
  },
});
