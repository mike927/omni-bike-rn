import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { type DeviceStatusTone } from '../../types/deviceStatus';
import { noirLayout, noirPillTones } from '../theme';

interface TonePillProps {
  readonly tone: DeviceStatusTone;
  readonly label: string;
  readonly pulsing?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

/** Noir status pill: a tone-coloured dot and label. Used for device statuses and other setup pills. */
export function TonePill({ tone, label, pulsing = false, accessibilityLabel, testID }: TonePillProps) {
  const colors = noirPillTones[tone];

  const opacity = useSharedValue(1);
  useEffect(() => {
    if (pulsing) {
      opacity.value = withRepeat(withTiming(0.3, { duration: 650, easing: Easing.inOut(Easing.quad) }), -1, true);
      return () => cancelAnimation(opacity);
    }
    opacity.value = 1;
    return undefined;
  }, [pulsing, opacity]);

  const dotStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View
      style={[styles.pill, { backgroundColor: colors.bg }]}
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? label}>
      <Animated.View
        style={[styles.dot, { backgroundColor: colors.dot }, dotStyle]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text style={[styles.label, { color: colors.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: noirLayout.pillRadius,
    flexShrink: 0,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  label: { fontSize: 12, fontWeight: '700' },
});
