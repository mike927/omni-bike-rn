import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BikeGlyph } from '../../gear/components/BikeGlyph';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noir, noirLayout, noirSurface, noirTypography } from '../../../ui/theme';

interface OnboardingWelcomeProps {
  readonly onStart: () => void;
}

const PREVIEW_TILES = [
  { label: 'Power', value: '186', unit: 'W', hr: false },
  { label: 'Cadence', value: '88', unit: 'rpm', hr: false },
  { label: 'HR', value: '142', unit: 'bpm', hr: true },
] as const;

export function OnboardingWelcome({ onStart }: OnboardingWelcomeProps) {
  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.iconBox}>
            <BikeGlyph color={noir.indigoSoft} size={26} />
          </View>
          <Text style={styles.kicker}>Omni Bike</Text>
          <Text style={styles.title}>{'Ride indoors.\nSee every watt.'}</Text>
          <Text style={styles.subtitle}>
            Live power, cadence and heart rate from your smart bike, with every ride saved to History.
          </Text>
          <View style={styles.tiles} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {PREVIEW_TILES.map((tile) => (
              <View key={tile.label} style={styles.tile}>
                <Text style={styles.tileLabel}>{tile.label}</Text>
                <Text style={[styles.tileValue, tile.hr && styles.tileValueHr]}>{tile.value}</Text>
                <Text style={styles.tileUnit}>{tile.unit}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <ActionButton scheme="noir" label="Get started" fullWidth onPress={onStart} />
        <Text style={styles.note}>About a minute. Everything can be changed later in Settings.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: noirLayout.screenGutter, paddingVertical: 16 },
  hero: { ...noirSurface.hero, padding: 22, gap: 14 },
  iconBox: {
    ...noirSurface.icon,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: { color: noir.indigoText, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { ...noirTypography.title, fontSize: 34, lineHeight: 40 },
  subtitle: noirTypography.subtitle,
  tiles: { flexDirection: 'row', gap: 10, marginTop: 6 },
  tile: { ...noirSurface.icon, flex: 1, paddingVertical: 12, paddingHorizontal: 10 },
  tileLabel: { color: noir.ink3, fontSize: 11.5, fontWeight: '700' },
  tileValue: { color: noir.ink, fontSize: 24, fontWeight: '800', marginTop: 2 },
  tileValueHr: { color: noir.mintSoft },
  tileUnit: { color: noir.ink3, fontSize: 12 },
  footer: { paddingHorizontal: noirLayout.screenGutter, paddingBottom: 12, gap: 12 },
  note: { color: noir.ink3, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
