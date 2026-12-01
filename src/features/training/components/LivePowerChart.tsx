import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { POWER_TREND_SECONDS } from '../../../types/training';
import { noir, noirLayout } from '../../../ui/theme';
import type { MetricValue } from '../screens/trainingViewModel';

const PLOT_WIDTH = 300;
const PLOT_HEIGHT = 80;
const PLOT_INSET = 4;
const GRID_STEP = 80;

interface LivePowerChartProps {
  readonly power: MetricValue;
  readonly samples: readonly (number | null)[];
}

export function LivePowerChart({ power, samples }: LivePowerChartProps) {
  const recordedValues = samples.filter((watts) => watts !== null);
  const scaleMax = Math.max(2 * GRID_STEP, Math.ceil(Math.max(0, ...recordedValues) / GRID_STEP) * GRID_STEP);
  const plotBottom = PLOT_HEIGHT - PLOT_INSET;
  const plotRight = PLOT_WIDTH - PLOT_INSET;
  const plotStep = (plotRight - PLOT_INSET) / POWER_TREND_SECONDS;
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

  for (const [index, watts] of samples.entries()) {
    if (watts === null) {
      closeSegment();
      continue;
    }

    const x = plotRight - (samples.length - 1 - index) * plotStep;
    const y = plotBottom - (Math.max(0, watts) / scaleMax) * (plotBottom - PLOT_INSET);
    segment.push({ x, y });
  }
  const latest = segment.at(-1);
  if (latest && segment.length > 1) markers.push(latest);
  closeSegment();
  const currentPower = samples.at(-1) === null ? '--' : power.value;
  const line = paths.map((path) => path.line).join(' ');
  const area = paths.map((path) => path.area).join(' ');

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.reading}>
          <View style={styles.labelRow}>
            <Ionicons name="flash-outline" size={16} color={noir.chartInk} />
            <Text style={styles.label}>Power</Text>
          </View>
          <View style={styles.valueRow}>
            <Text style={styles.value}>{currentPower}</Text>
            <Text style={styles.unit}>{power.unit}</Text>
          </View>
        </View>
        <Text style={styles.caption}>{`Last ${POWER_TREND_SECONDS} sec`}</Text>
      </View>
      <View style={styles.chart} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.axis}>
          <Text style={styles.caption}>{scaleMax}</Text>
          <Text style={styles.caption}>{scaleMax / 2}</Text>
          <Text style={styles.caption}>0</Text>
        </View>
        <View style={styles.plot}>
          <Svg
            width="100%"
            height={PLOT_HEIGHT}
            viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`}
            preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="powerFill" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor={noir.chartInk} stopOpacity={0.28} />
                <Stop offset="100%" stopColor={noir.chartInk} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {[PLOT_INSET, PLOT_HEIGHT / 2, plotBottom].map((y) => (
              <Line key={y} x1={0} y1={y} x2={PLOT_WIDTH} y2={y} stroke={noir.chartGrid} strokeWidth={1} />
            ))}
            {Boolean(area) && <Path d={area} fill="url(#powerFill)" />}
            {Boolean(line) && (
              <Path d={line} fill="none" stroke={noir.chartInk} strokeWidth={2} strokeLinejoin="round" />
            )}
            {markers.map((point) => (
              <Circle key={point.x} cx={point.x} cy={point.y} r={point === latest ? 3 : 2.5} fill={noir.chartInk} />
            ))}
          </Svg>
          <View style={styles.timeAxis}>
            <Text style={styles.caption}>{`−${POWER_TREND_SECONDS} s`}</Text>
            <Text style={styles.caption}>Now</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 5,
    borderRadius: noirLayout.cardRadius,
    borderWidth: 1,
    borderColor: noir.chartBorder,
    backgroundColor: noir.chartSurface,
    paddingHorizontal: 13,
    paddingTop: 10,
    paddingBottom: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  reading: { flexShrink: 1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  label: { color: noir.chartInk, fontSize: 13, fontWeight: '700' },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    flexWrap: 'wrap',
  },
  value: {
    color: noir.ink,
    fontSize: 31,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  unit: { color: noir.ink2, fontSize: 13, fontWeight: '600' },
  caption: { color: noir.ink2, fontSize: 11 },
  chart: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  axis: {
    height: PLOT_HEIGHT,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  plot: { flex: 1, minWidth: 0 },
  timeAxis: { flexDirection: 'row', justifyContent: 'space-between' },
});
