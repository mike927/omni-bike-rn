import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { GlassBackground } from '../../../ui/components/GlassBackground';
import { noir, noirLayout, noirSurface } from '../../../ui/theme';

export interface RideHeroProps {
  readonly kicker: string;
  readonly title: string;
  readonly subline: string;
  readonly variant: 'primary' | 'setup';
  readonly disabled?: boolean;
  readonly onPress: () => void;
  readonly testID?: string;
}

export function RideHero({ kicker, title, subline, variant, disabled = false, onPress, testID }: RideHeroProps) {
  const isSetup = variant === 'setup';
  const body = (
    <View style={styles.row}>
      <View style={styles.textCol}>
        <Text style={styles.kicker}>{kicker.toUpperCase()}</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subline} numberOfLines={1}>
          {subline}
        </Text>
      </View>
      <View style={styles.goCircle}>
        <GlassBackground tone={isSetup ? 'neutral' : 'primary'} />
        <Ionicons name={isSetup ? 'add' : 'chevron-forward'} size={22} color={noir.ink} />
      </View>
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.pressable, disabled && styles.disabled, pressed && !disabled && styles.pressed]}>
      <View style={[styles.hero, isSetup && styles.setupCard]}>{body}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: { borderRadius: noirLayout.heroRadius },
  pressed: { transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.55 },
  hero: { ...noirSurface.hero, paddingVertical: 22, paddingHorizontal: 24 },
  setupCard: { ...noirSurface.outline, borderRadius: noirLayout.heroRadius },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  textCol: { flex: 1, minWidth: 0 },
  kicker: { color: noir.indigoText, fontSize: 13, fontWeight: '600', letterSpacing: 0.4 },
  title: { color: noir.ink, fontSize: 25, fontWeight: '800', letterSpacing: -0.5, marginTop: 4 },
  subline: { color: noir.ink2, fontSize: 13.5, marginTop: 5 },
  goCircle: {
    width: noirLayout.actionHeight,
    height: noirLayout.actionHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
