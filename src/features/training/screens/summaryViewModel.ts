import type { PersistedTrainingSample, PersistedTrainingSession } from '../../../types/sessionPersistence';
import { formatCompactDuration, formatDuration, formatHistoryDate } from '../../../ui/formatters';

export interface SummaryHero {
  readonly distance: string;
  readonly distanceUnit: string;
  readonly dateLabel: string;
  /** Elapsed time as the Training timer shows it, e.g. `01:02:18`. */
  readonly elapsed: string;
  /** Compact elapsed time for the chart's end label, e.g. `1h 2m`. */
  readonly movingLabel: string;
  readonly energy: string;
}

export interface EffortStat {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly unit: string;
  readonly peakLabel: string | null;
}

export interface SummaryViewModel {
  readonly hero: SummaryHero;
  readonly effort: readonly EffortStat[];
  /**
   * The ride's power from start to finish in at most `POWER_TREND_BUCKETS` equal slices of
   * ride time, each the mean of its measured seconds; `null` where no second was stored or
   * the bike sent no power (a gap).
   */
  readonly powerTrend: readonly (number | null)[];
  /** The mean the Avg power figure is rounded from, for the chart's reference line. */
  readonly powerAverage: number | null;
  readonly gearLabel: string | null;
}

export interface SummaryViewInput {
  readonly session: PersistedTrainingSession;
  readonly samples: readonly PersistedTrainingSample[];
}

// Enough points to draw the ride's shape as a line, few enough to keep it smooth.
const POWER_TREND_BUCKETS = 60;

function meanOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function maxOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, v) => (v > acc ? v : acc), -Infinity);
}

export interface PowerReading {
  /** Zero-based start of the second the reading covers: 0 is the ride's first second. */
  readonly elapsedSeconds: number;
  readonly power: number;
}

/**
 * The seconds of the ride the bike actually measured power for, 0 W coasts included.
 *
 * A row says so itself through `hasPower`: `true` keeps its reading even at 0 W, `false`
 * is a dropout and is left out. A row written before that flag existed kept only the
 * number, which falls back to 0 without a reading, so such rows count only when one of
 * them had power above 0; otherwise the bike never measured them and they are left out
 * too. The rule is per row, so a ride recorded across the upgrade reads each part right.
 *
 * A sample is stored once its second has ended, so its `elapsedSeconds` counts from 1; the
 * reading covers the second that started one earlier.
 */
function measuredPowerReadings(samples: readonly PersistedTrainingSample[]): PowerReading[] {
  const legacyMeasured = samples.some((sample) => sample.hasPower === undefined && sample.metrics.power > 0);
  return samples
    .filter((sample) => sample.hasPower ?? legacyMeasured)
    .map((sample) => ({ elapsedSeconds: Math.max(0, sample.elapsedSeconds - 1), power: sample.metrics.power }));
}

/**
 * Places each reading by its ride time, so seconds that were never stored or never
 * measured stay a gap instead of pulling later effort earlier. `durationSeconds` is the ride's length; a
 * reading past it (a late write) lands in the last slice.
 */
export function downsamplePower(
  readings: readonly PowerReading[],
  durationSeconds: number,
  buckets = POWER_TREND_BUCKETS,
): (number | null)[] {
  if (readings.length === 0) return [];
  const lastSecond = readings.reduce((acc, reading) => Math.max(acc, reading.elapsedSeconds), 0);
  const span = Math.max(durationSeconds, lastSecond + 1, 1);
  const count = Math.min(buckets, span);
  const sums = Array.from({ length: count }, () => 0);
  const counts = Array.from({ length: count }, () => 0);
  for (const { elapsedSeconds, power } of readings) {
    // Integer arithmetic first, so float rounding never drops the final second.
    const index = Math.min(count - 1, Math.floor((Math.max(0, elapsedSeconds) * count) / span));
    sums[index] = (sums[index] ?? 0) + power;
    counts[index] = (counts[index] ?? 0) + 1;
  }
  return sums.map((sum, index) => {
    const n = counts[index] ?? 0;
    return n === 0 ? null : Math.round(sum / n);
  });
}

const round0 = (n: number): string => String(Math.round(n));
const round1 = (n: number): string => n.toFixed(1);

function effortStat(
  key: string,
  label: string,
  unit: string,
  values: readonly number[],
  format: (n: number) => string,
  fallback: number | null,
): EffortStat {
  const avg = meanOf(values);
  if (avg === null) {
    return { key, label, unit, value: fallback === null ? '--' : format(fallback), peakLabel: null };
  }
  const peak = maxOf(values);
  return {
    key,
    label,
    unit,
    value: format(avg),
    peakLabel: peak === null ? null : `${format(peak)} ${unit}`,
  };
}

function buildGearLabel(session: PersistedTrainingSession): string | null {
  const parts = [session.savedBikeSnapshot?.name, session.savedHrSnapshot?.name].filter(
    (n): n is string => typeof n === 'string' && n.length > 0,
  );
  return parts.length === 0 ? null : parts.join(' · ');
}

export function deriveSummaryView({ session, samples }: SummaryViewInput): SummaryViewModel {
  const metrics = samples.map((s) => s.metrics);
  // Only measured seconds count: a dropout is a gap in the chart and stays out of Avg and
  // Max, a coast is a real 0 W. A ride with no measured second reads "--" and draws no
  // chart, not a flat 0 W line.
  const powerReadings = measuredPowerReadings(samples);
  const powers = powerReadings.map((reading) => reading.power);
  const speeds = metrics.map((m) => m.speed);
  const cadences = metrics.map((m) => m.cadence);
  const heartRates = metrics.map((m) => m.heartRate).filter((hr): hr is number => hr !== null);

  // The final-snapshot fallback only applies when no per-second samples were persisted
  // at all (e.g. a very short or legacy ride). When samples exist we trust them — so a
  // ride that recorded data but never had a heart-rate source shows "--", not a stale
  // final reading.
  const final = samples.length === 0 ? session.currentMetrics : null;

  return {
    hero: {
      distance: (session.totalDistanceMeters / 1000).toFixed(1),
      distanceUnit: 'km',
      dateLabel: formatHistoryDate(session.startedAtMs),
      elapsed: formatDuration(session.elapsedSeconds),
      movingLabel: formatCompactDuration(session.elapsedSeconds),
      energy: String(Math.round(session.totalCaloriesKcal)),
    },
    effort: [
      effortStat('power', 'Avg power', 'W', powers, round0, final?.power ?? null),
      effortStat('hr', 'Avg heart rate', 'bpm', heartRates, round0, final?.heartRate ?? null),
      effortStat('speed', 'Avg speed', 'km/h', speeds, round1, final?.speed ?? null),
      effortStat('cadence', 'Avg cadence', 'rpm', cadences, round0, final?.cadence ?? null),
    ],
    powerTrend: downsamplePower(powerReadings, session.elapsedSeconds),
    powerAverage: meanOf(powers),
    gearLabel: buildGearLabel(session),
  };
}
