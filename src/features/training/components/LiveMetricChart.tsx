import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../ui/components/Text';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { TREND_SECONDS, type FeaturedMetric, type MetricTrend } from '../../../types/training';
import { noir } from '../../../ui/theme';
import type { FeaturedMetricView } from '../screens/trainingViewModel';

const PLOT_WIDTH = 300;
const PLOT_HEIGHT = 136;
const PLOT_INSET = 4;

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

const ICONS: Record<FeaturedMetric, ComponentProps<typeof Ionicons>['name']> = {
  power: 'flash-outline',
  heartRate: 'heart-outline',
  cadence: 'sync-outline',
  speed: 'speedometer-outline',
};

export interface ChartScale {
  readonly min: number;
  readonly max: number;
}

export function chartScale(metric: FeaturedMetric, values: readonly number[]): ChartScale {
  if (metric === 'heartRate') {
    if (values.length === 0) return HR_DEFAULT;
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

function formatTick(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

interface LiveMetricChartProps {
  readonly metric: FeaturedMetricView;
  readonly samples: MetricTrend;
}

/** The big card of the Training dashboard: the featured metric now, and over the last minute. */
export function LiveMetricChart({ metric, samples }: LiveMetricChartProps) {
  const recordedValues = samples.filter((value) => value !== null);
  const scale = chartScale(metric.metric, recordedValues);
  const range = scale.max - scale.min;
  const plotBottom = PLOT_HEIGHT - PLOT_INSET;
  const plotRight = PLOT_WIDTH - PLOT_INSET;
  const plotStep = (plotRight - PLOT_INSET) / TREND_SECONDS;
  const paths: { line: string; area: string }[] = [];
  const markers: { x: number; y: number }[] = [];
  let segment: { x: number; y: number }[] = [];

  function closeSegment() {
    const first = segment[0];
    const last = segment.at(-1);
    if (!first || !last) return;

    if (first === last) {
      markers.push(first);
    } else {
      const line = segment.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
      paths.push({
        line,
        area: `${line} L${last.x} ${plotBottom} H${first.x} Z`,
      });
    }
    segment = [];
  }

  for (const [index, value] of samples.entries()) {
    if (value === null) {
      closeSegment();
      continue;
    }

    const x = plotRight - (samples.length - 1 - index) * plotStep;
    const clamped = Math.min(scale.max, Math.max(scale.min, value));
    const y = plotBottom - ((clamped - scale.min) / range) * (plotBottom - PLOT_INSET);
    segment.push({ x, y });
  }
  const latest = segment.at(-1);
  if (latest && segment.length > 1) markers.push(latest);
  closeSegment();
  const currentValue = samples.at(-1) === null ? '--' : metric.value;
  const line = paths.map((path) => path.line).join(' ');
  const area = paths.map((path) => path.area).join(' ');
  const onlyGaps = samples.length > 0 && recordedValues.length === 0;

  return (
    <View style={styles.hero}>
      <View style={styles.header}>
        <View style={styles.labelRow}>
          <Ionicons name={ICONS[metric.metric]} size={16} color={noir.chartInk} />
          <Text style={styles.label}>{metric.label}</Text>
        </View>
        <Text style={styles.caption}>{`Last ${TREND_SECONDS} sec`}</Text>
      </View>
      <View style={styles.valueRow}>
        <Text style={styles.value} maxFontSizeMultiplier={1.2} numberOfLines={1}>
          {currentValue}
        </Text>
        <Text style={styles.unit}>{metric.unit}</Text>
      </View>
      <View>
        <View style={styles.chart} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.axis}>
            <Text style={styles.caption}>{formatTick(scale.max)}</Text>
            <Text style={styles.caption}>{formatTick((scale.max + scale.min) / 2)}</Text>
            <Text style={styles.caption}>{formatTick(scale.min)}</Text>
          </View>
          <View style={styles.plot}>
            <Svg
              width="100%"
              height={PLOT_HEIGHT}
              viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`}
              preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="metricFill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor={noir.chartInk} stopOpacity={0.28} />
                  <Stop offset="100%" stopColor={noir.chartInk} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {[PLOT_INSET, PLOT_HEIGHT / 2, plotBottom].map((y) => (
                <Line key={y} x1={0} y1={y} x2={PLOT_WIDTH} y2={y} stroke={noir.chartGrid} strokeWidth={1} />
              ))}
              {Boolean(area) && <Path d={area} fill="url(#metricFill)" />}
              {Boolean(line) && (
                <Path d={line} fill="none" stroke={noir.chartInk} strokeWidth={2} strokeLinejoin="round" />
              )}
              {markers.map((point) => (
                <Circle key={point.x} cx={point.x} cy={point.y} r={point === latest ? 3 : 2.5} fill={noir.chartInk} />
              ))}
            </Svg>
            <View style={styles.timeAxis}>
              <Text style={styles.caption}>{`−${TREND_SECONDS} s`}</Text>
              <Text style={styles.caption}>Now</Text>
            </View>
          </View>
        </View>
        {/* Outside the hidden plot so a screen reader hears why it is empty. */}
        {onlyGaps && (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{metric.emptyLabel}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 2, paddingTop: 4 },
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
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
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
  caption: { color: noir.ink2, fontSize: 11 },
  chart: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  axis: {
    height: PLOT_HEIGHT,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  plot: { flex: 1, minWidth: 0 },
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
  timeAxis: { flexDirection: 'row', justifyContent: 'space-between' },
});
