import { useLocale } from '../../../ui/hooks/useLocale';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { Text } from '../../../ui/components/Text';
import { noir } from '../../../ui/theme';
import type { ChartScale } from '../chartScale';

const PLOT_WIDTH = 300;
const PLOT_INSET = 4;
export const PLOT_HEIGHT = 136;

interface MetricPlotProps {
  /** Readings from oldest to newest; `null` is a gap, never 0. */
  readonly samples: readonly (number | null)[];
  readonly scale: ChartScale;
  /**
   * How many steps the x axis spans. The newest reading sits on the right edge and older
   * ones step left, so a live window shorter than `span` stays right-aligned. Omit it to
   * spread the samples across the whole width.
   */
  readonly span?: number;
  /** Labels under the plot, spread from left to right. */
  readonly timeLabels: readonly string[];
  /** A dashed reference line across the plot, such as the ride average. */
  readonly reference?: number | null;
  /** Dot the newest reading when it ends a line (the live chart). */
  readonly markLatest?: boolean;
}

/**
 * The line-and-area plot of the Training chart, with its value axis and time labels.
 * Hidden from screen readers: the reading next to it says what the plot shows.
 */
export function MetricPlot({
  samples,
  scale,
  span,
  timeLabels,
  reference = null,
  markLatest = false,
}: MetricPlotProps) {
  const { integer, decimal } = useLocale();
  const formatTick = (value: number) => (Number.isInteger(value) ? integer(value) : decimal(value));
  const range = scale.max - scale.min;
  const plotBottom = PLOT_HEIGHT - PLOT_INSET;
  const plotRight = PLOT_WIDTH - PLOT_INSET;
  const steps = span ?? Math.max(1, samples.length - 1);
  const plotStep = (plotRight - PLOT_INSET) / steps;
  const toY = (value: number) => {
    const clamped = Math.min(scale.max, Math.max(scale.min, value));
    return plotBottom - ((clamped - scale.min) / range) * (plotBottom - PLOT_INSET);
  };
  const paths: { line: string; area: string }[] = [];
  const markers: { x: number; y: number }[] = [];
  let segment: { x: number; y: number }[] = [];

  function closeSegment() {
    const first = segment[0];
    const last = segment.at(-1);
    if (!first || !last) {
      return;
    }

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
    segment.push({ x: plotRight - (samples.length - 1 - index) * plotStep, y: toY(value) });
  }
  const latest = segment.at(-1);
  if (markLatest && latest && segment.length > 1) {
    markers.push(latest);
  }
  closeSegment();
  const line = paths.map((path) => path.line).join(' ');
  const area = paths.map((path) => path.area).join(' ');
  const referenceY = reference === null ? null : toY(reference);

  return (
    <View style={styles.chart} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.axis}>
        <Text style={styles.caption}>{formatTick(scale.max)}</Text>
        <Text style={styles.caption}>{formatTick((scale.max + scale.min) / 2)}</Text>
        <Text style={styles.caption}>{formatTick(scale.min)}</Text>
      </View>
      <View style={styles.plot}>
        <Svg width="100%" height={PLOT_HEIGHT} viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`} preserveAspectRatio="none">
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
          {Boolean(line) && <Path d={line} fill="none" stroke={noir.chartInk} strokeWidth={2} strokeLinejoin="round" />}
          {referenceY === null ? null : (
            <Line
              x1={0}
              y1={referenceY}
              x2={PLOT_WIDTH}
              y2={referenceY}
              stroke={noir.chartInk}
              strokeOpacity={0.55}
              strokeWidth={1}
              strokeDasharray="4 4"
            />
          )}
          {markers.map((point) => (
            <Circle key={point.x} cx={point.x} cy={point.y} r={point === latest ? 3 : 2.5} fill={noir.chartInk} />
          ))}
        </Svg>
        <View style={styles.timeAxis}>
          {timeLabels.map((label) => (
            <Text key={label} style={styles.caption}>
              {label}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  axis: {
    height: PLOT_HEIGHT,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  plot: { flex: 1, minWidth: 0 },
  caption: { color: noir.ink2, fontSize: 11 },
  timeAxis: { flexDirection: 'row', justifyContent: 'space-between' },
});
