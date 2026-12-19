import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { noir, noirSurface } from '../../../ui/theme';
import type { SecondaryMetric } from '../screens/trainingViewModel';

interface RideReadingsProps {
  readonly elapsedLabel: string;
  readonly elapsed: string;
  readonly paused: boolean;
  /** Heart rate, or Power while heart rate is the featured metric. */
  readonly reading: SecondaryMetric;
}

export function RideReadings({ elapsedLabel, elapsed, paused, reading }: RideReadingsProps) {
  return (
    <View style={styles.card}>
      <View style={styles.cell}>
        {/* Announced when the ride pauses or resumes; the screen has no header label during a ride. */}
        <Text accessibilityLiveRegion="polite" style={[styles.label, paused && styles.paused]}>
          {elapsedLabel}
        </Text>
        <Text style={styles.value}>{elapsed}</Text>
      </View>
      <View style={[styles.cell, styles.divider]}>
        <Text style={styles.label}>{reading.label}</Text>
        <View style={styles.reading}>
          <Text style={styles.value}>{reading.value}</Text>
          <Text style={styles.unit}>{reading.unit}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...noirSurface.panel,
    flexDirection: 'row',
  },
  cell: { flex: 1, gap: 2, paddingHorizontal: 13, paddingVertical: 9 },
  divider: { borderStartWidth: 1, borderColor: noir.hairline },
  label: { color: noir.ink2, fontSize: 12, fontWeight: '600' },
  paused: { color: noir.amberSoft },
  reading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 4,
  },
  value: {
    color: noir.ink,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.75,
    fontVariant: ['tabular-nums'],
  },
  unit: { color: noir.ink2, fontSize: 12, fontWeight: '600' },
});
