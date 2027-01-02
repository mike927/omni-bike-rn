import type { HistorySummary } from '../historySummary';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';

import { formatCompactDuration } from '../../../ui/formatters';
import { english } from '../../../ui/localization';
import { noir, noirSurface } from '../../../ui/theme';

interface HistorySummaryStripProps {
  readonly summary: HistorySummary;
}

interface SummaryCell {
  readonly label: string;
  readonly value: string;
  readonly unit?: string;
}

/** Monthly snapshot strip (mockup `screen-06-history`): rides · distance · time, divided into cells. */
export function HistorySummaryStrip({ summary }: Readonly<HistorySummaryStripProps>) {
  const cells: readonly SummaryCell[] = [
    {
      label: 'This Month',
      value: String(summary.rideCount),
      unit: english.t('history.rideUnit', { count: summary.rideCount }),
    },
    { label: 'Distance', value: String(Math.round(summary.totalDistanceMeters / 1000)), unit: 'km' },
    { label: 'Time', value: formatCompactDuration(summary.totalDurationSeconds) },
  ];

  return (
    <View style={styles.strip}>
      {cells.map((cell, index) => (
        <View key={cell.label} style={[styles.cell, index > 0 && styles.cellDivided]}>
          <Text style={styles.label}>{cell.label}</Text>
          <View style={styles.valueRow}>
            <Text style={styles.value}>{cell.value}</Text>
            {cell.unit ? <Text style={styles.unit}>{cell.unit}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    ...noirSurface.panel,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  cellDivided: {
    borderLeftWidth: 1,
    borderLeftColor: noir.hairline,
  },
  label: {
    color: noir.ink3,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 5,
  },
  value: {
    color: noir.ink,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    color: noir.ink3,
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 2,
  },
});
