import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '../../../ui/components/ActionButton';
import { BikeGlyph } from '../../../ui/components/BikeGlyph';
import { Text } from '../../../ui/components/Text';
import { noir, noirLayout, noirTypography } from '../../../ui/theme';
import { useCanPreviewRide } from '../../training/hooks/useCanPreviewRide';
import { RidePreviewCard } from '../../training/components/RidePreviewCard';

interface OnboardingWelcomeProps {
  readonly watchSupported: boolean;
  readonly onStart: () => void;
}

export function OnboardingWelcome({ onStart, watchSupported }: OnboardingWelcomeProps) {
  const canPreview = useCanPreviewRide();
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <View style={styles.brand}>
            <BikeGlyph color={noir.indigoText} size={26} />
            <Text style={styles.kicker}>Omni Bike</Text>
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {'Ride indoors.\nSee every watt.'}
          </Text>
          <Text style={noirTypography.subtitle}>
            Track power, speed and cadence from your Smart Bike.{' '}
            {watchSupported
              ? 'Add heart rate from Apple Watch or a Bluetooth sensor.'
              : 'Add heart rate from a Bluetooth sensor.'}
          </Text>
        </View>
        {canPreview ? <RidePreviewCard /> : null}
      </ScrollView>
      <View style={styles.footer}>
        <ActionButton label="Get started" fullWidth onPress={onStart} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: noirLayout.screenGutter,
    paddingVertical: 16,
    gap: 24,
  },
  heading: { paddingHorizontal: 4, gap: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kicker: { color: noir.indigoText, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { ...noirTypography.title, fontSize: 34, lineHeight: 40 },
  footer: { paddingHorizontal: noirLayout.screenGutter, paddingVertical: 12 },
});
