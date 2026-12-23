import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View } from 'react-native';

import { noirGlass, noirLayout } from '../theme';

type GlassTone = 'neutral' | 'primary' | 'danger';

interface GlassBackgroundProps {
  readonly tone?: GlassTone;
}

export function GlassBackground({ tone = 'neutral' }: GlassBackgroundProps) {
  const appearance = noirGlass[tone];
  const hasNativeGlass = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}>
      {hasNativeGlass ? (
        <GlassView colorScheme="dark" tintColor={appearance.tint} style={[StyleSheet.absoluteFill, styles.pill]} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.pill, { backgroundColor: appearance.fallback }]} />
      )}
      <View style={[styles.edge, styles.pill, { borderColor: appearance.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: noirLayout.pillRadius },
  edge: { ...StyleSheet.absoluteFill, borderWidth: StyleSheet.hairlineWidth },
});
