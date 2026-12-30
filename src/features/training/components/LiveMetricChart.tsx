import { useTranslation } from 'react-i18next';
import { MISSING_READING } from '../../../ui/formatters';
import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import { MetricHeadline } from '../../../ui/components/MetricHeadline';

import { TREND_SECONDS, type FeaturedMetric, type MetricTrend } from '../../../types/training';
import { noir } from '../../../ui/theme';
import { deriveChartScale } from '../chartScale';
import type { FeaturedMetricView } from '../screens/trainingDashboardViewModel';
import { MetricPlot, PLOT_HEIGHT } from './MetricPlot';

const METRIC_ICONS: Record<FeaturedMetric, ComponentProps<typeof Ionicons>['name']> = {
  power: 'flash-outline',
  heartRate: 'heart-outline',
  cadence: 'sync-outline',
  speed: 'speedometer-outline',
};

interface LiveMetricChartProps {
  readonly metric: FeaturedMetricView;
  readonly samples: MetricTrend;
}

/** The big card of the Training dashboard: the featured metric now, and over the last minute. */
export function LiveMetricChart({ metric, samples }: LiveMetricChartProps) {
  const { t } = useTranslation();
  const recordedValues = samples.filter((value) => value !== null);
  const currentValue = samples.at(-1) === null ? MISSING_READING : metric.value;
  const onlyGaps = samples.length > 0 && recordedValues.length === 0;

  return (
    <View style={styles.hero}>
      <MetricHeadline
        icon={METRIC_ICONS[metric.metric]}
        label={metric.label}
        caption={t('training.chartWindow', { seconds: TREND_SECONDS })}
        value={currentValue}
        unit={metric.unit}
      />
      <View>
        <MetricPlot
          samples={samples}
          scale={deriveChartScale(metric.metric, recordedValues)}
          span={TREND_SECONDS}
          timeLabels={[`−${TREND_SECONDS} s`, t('training.chartNow')]}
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
