import { StyleSheet, Text, View } from 'react-native';

import { noir, noirSurface } from '../../../ui/theme';
import type { MetricValue } from '../screens/trainingViewModel';

interface RideReadingsProps {
  readonly elapsed: string;
  readonly heartRate: MetricValue;
}

export function RideReadings({ elapsed, heartRate }: RideReadingsProps) {
  return (
    <View style={styles.card}>
      <View style={styles.cell}>
        <Text style={styles.label}>Elapsed</Text>
        <Text style={styles.value}>{elapsed}</Text>
      </View>
      <View style={[styles.cell, styles.divider]}>
        <Text style={styles.label}>Heart rate</Text>
        <View style={styles.reading}>
          <Text style={styles.value}>{heartRate.value}</Text>
          <Text style={styles.unit}>{heartRate.unit}</Text>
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
