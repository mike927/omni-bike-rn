import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '../../../ui/components/Text';
import { noir } from '../../../ui/theme';

interface MetricHeadlineProps {
  readonly icon: ComponentProps<typeof Ionicons>['name'];
  readonly label: string;
  /** Small text on the right of the label row, such as the time window or a date. */
  readonly caption?: string;
  /** The big number; omit it for a label row on its own (a chart heading). */
  readonly value?: string;
  readonly unit?: string;
}

/**
 * The Training headline: a chart-ink label row and the number at 64 pt on the background,
 * with no card around it. Shared by the live chart and the ride recap so both read alike.
 */
export function MetricHeadline({ icon, label, caption, value, unit }: MetricHeadlineProps) {
  return (
    <View>
      <View style={styles.header}>
        <View style={styles.labelRow}>
          <Ionicons name={icon} size={16} color={noir.chartInk} />
          <Text style={styles.label}>{label}</Text>
        </View>
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
      {value === undefined ? null : (
        <View style={styles.valueRow}>
          <Text style={styles.value} maxFontSizeMultiplier={1.2} numberOfLines={1}>
            {value}
          </Text>
          {unit ? <Text style={styles.unit}>{unit}</Text> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  label: { color: noir.chartInk, fontSize: 14, fontWeight: '700' },
  caption: { color: noir.ink2, fontSize: 11 },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 2,
    marginBottom: 6,
  },
  value: {
    color: noir.ink,
    fontSize: 64,
    fontWeight: '800',
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  unit: { color: noir.ink2, fontSize: 17, fontWeight: '600' },
});
