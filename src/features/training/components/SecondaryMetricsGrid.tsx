import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { noir, noirSurface } from '../../../ui/theme';
import type { SecondaryMetric } from '../screens/trainingDashboardViewModel';

interface SecondaryMetricsGridProps {
  readonly metrics: readonly SecondaryMetric[];
}

export function SecondaryMetricsGrid({ metrics }: SecondaryMetricsGridProps) {
  return (
    <View style={styles.grid}>
      {metrics.map((metric, index) => (
        <View
          key={metric.key}
          style={[styles.cell, index % 2 === 1 && styles.sideDivider, index > 1 && styles.topDivider]}>
          <Text style={styles.label}>{metric.label}</Text>
          <View style={styles.reading}>
            <Text style={styles.value}>{metric.value}</Text>
            <Text style={styles.unit}>{metric.unit}</Text>
          </View>
          {metric.detail ? <Text style={styles.detail}>{metric.detail}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    ...noirSurface.panel,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '50%',
    gap: 2,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderColor: noir.hairline,
  },
  sideDivider: { borderStartWidth: 1 },
  topDivider: { borderTopWidth: 1 },
  label: { color: noir.ink2, fontSize: 12, fontWeight: '600' },
  reading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 4,
  },
  value: {
    color: noir.ink,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  unit: { color: noir.ink2, fontSize: 12, fontWeight: '600' },
  detail: { color: noir.ink3, fontSize: 12, fontWeight: '600' },
});
