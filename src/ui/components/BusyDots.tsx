import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useReduceMotion } from '../hooks/useReduceMotion';

const DOTS = [0, 1, 2] as const;
// Beat 0 shows no dot lit, then one, two and three: the row reads " . .. ..." and repeats.
const BEATS = DOTS.length + 1;
const CYCLE_MS = 1_200;

interface BusyDotsProps {
  readonly color: string;
  readonly testID?: string;
}

/**
 * Three dots that light up one after another: the "in progress" mark after a busy
 * button's label. They stay lit and still when the rider asks iOS to reduce motion.
 */
export function BusyDots({ color, testID }: BusyDotsProps) {
  const reduceMotion = useReduceMotion() ?? false;
  const progress = useSharedValue<number>(BEATS);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = BEATS;
      return undefined;
    }
    progress.value = 0;
    progress.value = withRepeat(withTiming(BEATS, { duration: CYCLE_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(progress);
  }, [reduceMotion, progress]);

  return (
    <View
      style={styles.row}
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {DOTS.map((index) => (
        <Dot key={index} index={index} progress={progress} color={color} />
      ))}
    </View>
  );
}

interface DotProps {
  readonly index: number;
  readonly progress: SharedValue<number>;
  readonly color: string;
}

function Dot({ index, progress, color }: DotProps) {
  const style = useAnimatedStyle(() => ({ opacity: progress.value >= index + 1 ? 1 : 0.25 }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  // As tall as the 14 pt label line, dots on its baseline, hugging the label like an ellipsis.
  row: { height: 17, flexDirection: 'row', alignItems: 'flex-end', gap: 3, marginLeft: -4, paddingBottom: 3 },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
