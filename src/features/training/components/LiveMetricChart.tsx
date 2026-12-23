import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { MetricHeadline } from './MetricHeadline';

import { TREND_SECONDS, type FeaturedMetric, type MetricTrend } from '../../../types/training';
import { noir } from '../../../ui/theme';
import type { FeaturedMetricView } from '../screens/trainingViewModel';
import { MetricPlot, PLOT_HEIGHT, type ChartScale } from './MetricPlot';

export type { ChartScale } from './MetricPlot';

// Power, cadence and speed read against zero: how hard, how fast. The grid step
// keeps the axis on round numbers, and the floor keeps a quiet start from
// filling the card with noise.
const ZERO_BASED: Record<Exclude<FeaturedMetric, 'heartRate'>, { step: number; floor: number }> = {
  power: { step: 80, floor: 160 },
  cadence: { step: 30, floor: 120 },
  speed: { step: 10, floor: 40 },
};

// Heart rate lives in a narrow band far from zero, so a zero-based axis would
// flatten every change. The axis floats around the readings instead.
const HR_STEP = 10;
const HR_PAD = 10;
const HR_MIN_SPAN = 40;
const HR_DEFAULT = { min: 60, max: 180 };

export const METRIC_ICONS: Record<FeaturedMetric, ComponentProps<typeof Ionicons>['name']> = {
  power: 'flash-outline',
  heartRate: 'heart-outline',
  cadence: 'sync-outline',
  speed: 'speedometer-outline',
};

export function chartScale(metric: FeaturedMetric, values: readonly number[]): ChartScale {
  if (metric === 'heartRate') {
    if (values.length === 0) {
      return HR_DEFAULT;
    }
    const min = Math.floor((Math.min(...values) - HR_PAD) / HR_STEP) * HR_STEP;
    const max = Math.ceil((Math.max(...values) + HR_PAD) / HR_STEP) * HR_STEP;
    return { min, max: Math.max(max, min + HR_MIN_SPAN) };
  }

  const { step, floor } = ZERO_BASED[metric];
  return {
    min: 0,
    max: Math.max(floor, Math.ceil(Math.max(0, ...values) / step) * step),
  };
}

interface LiveMetricChartProps {
  readonly metric: FeaturedMetricView;
  readonly samples: MetricTrend;
}

/** The big card of the Training dashboard: the featured metric now, and over the last minute. */
export function LiveMetricChart({ metric, samples }: LiveMetricChartProps) {
  const recordedValues = samples.filter((value) => value !== null);
  const currentValue = samples.at(-1) === null ? '--' : metric.value;
  const onlyGaps = samples.length > 0 && recordedValues.length === 0;

  return (
    <View style={styles.hero}>
      <MetricHeadline
        icon={METRIC_ICONS[metric.metric]}
        label={metric.label}
        caption={`Last ${TREND_SECONDS} sec`}
        value={currentValue}
        unit={metric.unit}
      />
      <View>
        <MetricPlot
          samples={samples}
          scale={chartScale(metric.metric, recordedValues)}
          span={TREND_SECONDS}
          timeLabels={[`−${TREND_SECONDS} s`, 'Now']}
          markLatest
        />
        {/* Outside the hidden plot so a screen reader hears why it is empty. */}
        {onlyGaps ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{metric.emptyLabel}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: 4 },
  empty: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: PLOT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { color: noir.ink2, fontSize: 13, fontWeight: '600' },
});
