import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, StyleSheet, View } from 'react-native';

import { noirGlass, noirLayout } from '../theme';

type GlassTone = 'neutral' | 'primary' | 'danger';

interface GlassBackgroundProps {
  readonly tone?: GlassTone;
  readonly radius?: number;
}

export function GlassBackground({ tone = 'neutral', radius = noirLayout.pillRadius }: GlassBackgroundProps) {
  const appearance = noirGlass[tone];
  const corner = { borderRadius: radius };
  const hasNativeGlass = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}>
      {hasNativeGlass ? (
        <GlassView colorScheme="dark" tintColor={appearance.tint} style={[StyleSheet.absoluteFill, corner]} />
      ) : (
        <View style={[StyleSheet.absoluteFill, corner, { backgroundColor: appearance.fallback }]} />
      )}
      <View style={[styles.edge, corner, { borderColor: appearance.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { ...StyleSheet.absoluteFill, borderWidth: StyleSheet.hairlineWidth },
});
