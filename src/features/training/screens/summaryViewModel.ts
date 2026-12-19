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
  /** The ride's power, averaged into at most `POWER_TREND_BUCKETS` points from start to finish. */
  readonly powerTrend: readonly number[];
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

/** Reduce a full-ride power series to at most `buckets` averaged points. */
export function downsamplePower(powers: readonly number[], buckets = POWER_TREND_BUCKETS): number[] {
  if (powers.length === 0) return [];
  if (powers.length <= buckets) return [...powers];
  const size = powers.length / buckets;
  const out: number[] = [];
  for (let i = 0; i < buckets; i += 1) {
    const slice = powers.slice(Math.floor(i * size), Math.floor((i + 1) * size));
    out.push(Math.round(meanOf(slice) ?? 0));
  }
  return out;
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
  // Persisted samples store an unsent power as 0 and carry no presence flag, so a single
  // second cannot tell a coast from a missing reading. A ride where no second ever had power
  // is one the bike never measured: it reads "--" and draws no chart, not a flat 0 W line.
  const recordedPowers = metrics.map((m) => m.power);
  const powers = recordedPowers.some((watts) => watts > 0) ? recordedPowers : [];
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
    powerTrend: downsamplePower(powers),
    powerAverage: meanOf(powers),
    gearLabel: buildGearLabel(session),
  };
}
