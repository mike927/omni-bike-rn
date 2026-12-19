import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '../../../ui/components/ActionButton';
import { GlassScreenHeader } from '../../../ui/components/GlassScreenHeader';
import { noir, noirLayout, noirTypography } from '../../../ui/theme';
import type { OnboardingRowsSection } from '../hooks/useOnboardingRows';
import type { OnboardingRowId } from '../screens/onboardingViewModel';
import { OnboardingRow } from './OnboardingRow';

interface OnboardingChecklistProps {
  readonly sections: readonly OnboardingRowsSection[];
  readonly ready: number;
  readonly total: number;
  readonly healthBusy?: boolean;
  readonly onBack: () => void;
  readonly onRowPress: (id: OnboardingRowId) => void;
  readonly onContinue: () => void;
}

export function OnboardingChecklist({
  sections,
  ready,
  total,
  healthBusy = false,
  onBack,
  onRowPress,
  onContinue,
}: OnboardingChecklistProps) {
  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safeArea}>
      <GlassScreenHeader title="" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <Text style={styles.kicker}>{`${ready} of ${total} ready`}</Text>
          <Text style={styles.title} accessibilityRole="header">
            Set up your ride
          </Text>
          <Text style={styles.subtitle}>Connect what you have. Only the Smart Bike is needed to ride.</Text>
        </View>
        {sections.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionLabel}>{section.title}</Text>
            {section.rows.map((row) => (
              <OnboardingRow
                key={row.id}
                row={row}
                disabled={row.id === 'health' && (row.ready || healthBusy)}
                onPress={() => onRowPress(row.id)}
              />
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={styles.footer}>
        <ActionButton scheme="noir" label="Continue" fullWidth onPress={onContinue} />
        <Text style={styles.note}>You can change all of this later in Settings.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: noir.bg },
  content: { paddingHorizontal: noirLayout.screenGutter, paddingTop: 6, paddingBottom: 16, gap: 20 },
  heading: { gap: 6, marginHorizontal: 2 },
  kicker: { color: noir.indigoText, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: noirTypography.title,
  subtitle: noirTypography.subtitle,
  section: { gap: 10 },
  sectionLabel: { color: noir.ink3, fontSize: 13, fontWeight: '700', letterSpacing: 0.4, marginHorizontal: 2 },
  footer: { paddingHorizontal: noirLayout.screenGutter, paddingBottom: 12, gap: 12 },
  note: { color: noir.ink3, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
