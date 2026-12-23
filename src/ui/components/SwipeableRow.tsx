import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';

import { noir, noirGlass, noirLayout, noirSurface } from '../theme';
import { clampSwipeTranslate, resolveSwipeRelease } from '../swipeableRowGesture';

/** One action revealed behind a {@link SwipeableRow}. */
interface SwipeAction {
  readonly key: string;
  readonly label: string;
  readonly icon: keyof typeof Ionicons.glyphMap;
  /** `danger` = destructive (red). Defaults to neutral. */
  readonly tone?: 'neutral' | 'danger';
  readonly onPress: () => void;
}

interface SwipeableRowProps {
  readonly children: React.ReactNode;
  /**
   * Management actions revealed by a left-swipe. Rendered left→right in array
   * order; the LAST entry sits nearest the swipe (right) edge and shows in the
   * resting peek — put the calmest action last for a calm (non-alarming) peek.
   */
  readonly actions: readonly SwipeAction[];
  /** Resting peek of the trailing action, px. */
  readonly peek?: number;
  /** Show the persistent `‹‹` pull handle. Defaults true. */
  readonly showHandle?: boolean;
  readonly testID?: string;
}

const ACTION_WIDTH = 78;
const DEFAULT_PEEK = 8;
const ACTION_INSET = 4;

export function SwipeableRow({ children, actions, peek = DEFAULT_PEEK, showHandle = true, testID }: SwipeableRowProps) {
  const openWidth = actions.length * (ACTION_WIDTH + 2 * ACTION_INSET);
  // The resting peek is made by ending the card short of the right edge, not by
  // sliding it left: the container clips, so a slide would cut the card's left
  // side and its content inset, and the row would look inset unevenly.
  const peekInset = peek > 0 ? Math.min(peek + ACTION_INSET, openWidth) : 0;
  const closedX = 0;
  const openX = -(openWidth - peekInset);

  // The PanResponder is created once, so its callbacks read live geometry + open
  // state from refs — never the first render's values, and never a lagging listener.
  const geom = useRef({ openWidth, openX, closedX });
  geom.current = { openWidth, openX, closedX };

  const tx = useRef(new Animated.Value(closedX)).current;
  const startX = useRef(closedX);
  const isOpen = useRef(false);

  const settle = useCallback(
    (open: boolean) => {
      isOpen.current = open;
      Animated.spring(tx, {
        toValue: open ? geom.current.openX : geom.current.closedX,
        // Match the JS-thread setValue used during the drag — mixing a native-driven
        // settle with JS setValue desyncs the value and can snap to the wrong place.
        useNativeDriver: false,
        bounciness: 2,
        speed: 18,
      }).start();
    },
    [tx],
  );

  // Re-rest closed whenever the geometry changes (actions/peek).
  useEffect(() => {
    isOpen.current = false;
    tx.setValue(closedX);
  }, [tx, closedX, openX]);

  const pan = useRef(
    PanResponder.create({
      // Claim the gesture only on a clearly-horizontal drag, so a vertical
      // FlatList/ScrollView scroll passes straight through.
      onMoveShouldSetPanResponder: (_e, gesture) =>
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4 && Math.abs(gesture.dx) > 6,
      // Once we own a horizontal swipe, do NOT yield it back to the enclosing
      // ScrollView/FlatList — otherwise the row terminates mid-swipe and snaps closed.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        startX.current = isOpen.current ? geom.current.openX : geom.current.closedX;
      },
      onPanResponderMove: (_e, gesture) => {
        tx.setValue(clampSwipeTranslate({ startX: startX.current, dx: gesture.dx, openX: geom.current.openX }));
      },
      onPanResponderRelease: (_e, gesture) => {
        // Decide from the gesture itself (start + delta + velocity), not a lagging listener.
        const target = resolveSwipeRelease({
          startX: startX.current,
          dx: gesture.dx,
          velocityX: gesture.vx,
          openX: geom.current.openX,
        });
        settle(target === 'open');
      },
      onPanResponderTerminate: () => settle(false),
    }),
  ).current;

  return (
    <View style={styles.container} testID={testID}>
      <View style={[styles.actionsLayer, { width: openWidth }]} pointerEvents="box-none">
        {actions.map((action) => (
          <Pressable
            key={action.key}
            onPress={() => {
              settle(false);
              action.onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            style={[styles.action, action.tone === 'danger' ? styles.actionDanger : styles.actionNeutral]}>
            <Ionicons name={action.icon} size={20} color={action.tone === 'danger' ? noir.dangerSoft : noir.ink} />
            <Text style={styles.actionLabel}>{action.label}</Text>
          </Pressable>
        ))}
      </View>
      <Animated.View
        testID={testID ? `${testID}-foreground` : undefined}
        style={[styles.foreground, { marginRight: peekInset, transform: [{ translateX: tx }] }]}
        {...pan.panHandlers}>
        <View style={styles.foregroundInner}>
          <View style={styles.childWrap}>{children}</View>
          {showHandle ? (
            <View style={styles.handle} importantForAccessibility="no-hide-descendants">
              <Ionicons name="chevron-back" size={15} color={noir.ink3} />
              <Ionicons name="chevron-back" size={15} color={noir.ink3} style={styles.handleSecond} />
            </View>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: noirLayout.cardRadius,
    overflow: 'hidden',
  },
  actionsLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: noirLayout.controlSize,
    paddingVertical: 6,
    marginHorizontal: ACTION_INSET,
    borderRadius: noirLayout.iconRadius,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 5,
  },
  actionNeutral: {
    backgroundColor: noirGlass.neutral.fallback,
    borderColor: noirGlass.neutral.border,
  },
  actionDanger: {
    backgroundColor: noirGlass.danger.fallback,
    borderColor: noirGlass.danger.border,
  },
  actionLabel: {
    color: noir.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  foreground: {
    ...noirSurface.panel,
  },
  foregroundInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  childWrap: {
    flex: 1,
    minWidth: 0,
  },
  handle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
    paddingLeft: 2,
  },
  handleSecond: {
    marginLeft: -9,
  },
});
