import { english, type AppLocale } from '../../../ui/localization';
import type { MetricSnapshot } from '../../../types/training';
import { samplesWithMeasuredPower } from '../../../services/training/measuredPower';
import type {
  PersistedProviderUpload,
  PersistedTrainingSample,
  PersistedTrainingSession,
} from '../../../types/sessionPersistence';
import {
  formatCompactDuration,
  formatDuration,
  formatKilometers,
  formatShortDate,
  MISSING_READING,
} from '../../../ui/formatters';

interface SummaryHero {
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

export interface RideAnalysis {
  readonly effort: readonly EffortStat[];
  /**
   * The ride's power from start to finish in at most `POWER_TREND_BUCKETS` equal slices of
   * ride time, each the mean of its measured seconds; `null` where no second was stored or
   * the bike sent no power (a gap).
   */
  readonly powerTrend: readonly (number | null)[];
  /** The mean the Avg power figure is rounded from, for the chart's reference line. */
  readonly powerAverage: number | null;
}

interface SummaryViewModel extends RideAnalysis {
  readonly hero: SummaryHero;
  readonly gearLabel: string | null;
}

interface SummaryViewInput {
  readonly session: PersistedTrainingSession;
  readonly samples: readonly PersistedTrainingSample[];
}

// Enough points to draw the ride's shape as a line, few enough to keep it smooth.
const POWER_TREND_BUCKETS = 60;

function meanOf(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  return values.reduce((acc, value) => acc + value, 0) / values.length;
}

function maxOf(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  return values.reduce((acc, value) => (value > acc ? value : acc), -Infinity);
}

interface PowerReading {
  /** Zero-based start of the second the reading covers: 0 is the ride's first second. */
  readonly elapsedSeconds: number;
  readonly power: number;
}

function measuredPowerReadings(samples: readonly PersistedTrainingSample[]): PowerReading[] {
  return samplesWithMeasuredPower(samples).map((sample) => ({
    // A sample is stored once its second has ended, so it counts from 1.
    elapsedSeconds: sample.elapsedSeconds - 1,
    power: sample.metrics.power,
  }));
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
  if (readings.length === 0) {
    return [];
  }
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
    const sampleCount = counts[index] ?? 0;
    return sampleCount === 0 ? null : Math.round(sum / sampleCount);
  });
}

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
    return { key, label, unit, value: fallback === null ? MISSING_READING : format(fallback), peakLabel: null };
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
    (name): name is string => typeof name === 'string' && name.length > 0,
  );
  return parts.length === 0 ? null : parts.join(' · ');
}

export function deriveSummaryView({ session, samples }: SummaryViewInput): SummaryViewModel {
  const metrics = samples.map((sample) => sample.metrics);
  // Only measured seconds count: a dropout is a gap in the chart and stays out of Avg and
  // Max, a coast is a real 0 W. A ride with no measured second reads "--" and draws no
  // chart, not a flat 0 W line.
  const powerReadings = measuredPowerReadings(samples);
  // The final-snapshot fallback only applies when no per-second samples were persisted
  // at all (e.g. a very short or legacy ride). When samples exist we trust them — so a
  // ride that recorded data but never had a heart-rate source shows "--", not a stale
  // final reading.
  const final = samples.length === 0 ? session.currentMetrics : null;

  return {
    hero: {
      distance: formatKilometers(session.totalDistanceMeters),
      distanceUnit: 'km',
      dateLabel: formatShortDate(session.startedAtMs),
      elapsed: formatDuration(session.elapsedSeconds),
      movingLabel: formatCompactDuration(session.elapsedSeconds),
      energy: english.integer(session.totalCaloriesKcal),
    },
    ...deriveRideAnalysis(english, metrics, powerReadings, session.elapsedSeconds, final),
    gearLabel: buildGearLabel(session),
  };
}

export function deriveRideAnalysis(
  { t, integer, decimal }: AppLocale,
  metrics: readonly MetricSnapshot[],
  powerReadings: readonly PowerReading[],
  elapsedSeconds: number,
  final: MetricSnapshot | null,
): RideAnalysis {
  const powers = powerReadings.map((reading) => reading.power);
  const speeds = metrics.map((reading) => reading.speed);
  const cadences = metrics.map((reading) => reading.cadence);
  const heartRates = metrics.map((reading) => reading.heartRate).filter((hr): hr is number => hr !== null);

  const avgPowerLabel = t('summary.avgPower');
  const avgHeartRateLabel = t('summary.avgHeartRate');
  const avgSpeedLabel = t('summary.avgSpeed');
  const avgCadenceLabel = t('summary.avgCadence');

  return {
    effort: [
      effortStat('power', avgPowerLabel, 'W', powers, integer, final?.power ?? null),
      effortStat('hr', avgHeartRateLabel, 'bpm', heartRates, integer, final?.heartRate ?? null),
      effortStat('speed', avgSpeedLabel, 'km/h', speeds, decimal, final?.speed ?? null),
      effortStat('cadence', avgCadenceLabel, 'rpm', cadences, integer, final?.cadence ?? null),
    ],
    powerTrend: downsamplePower(powerReadings, elapsedSeconds),
    powerAverage: meanOf(powers),
  };
}

interface ShareRowAction {
  readonly label: string;
  /** Names the provider, since the visible label alone ("Retry") does not. */
  readonly accessibilityLabel: string;
  readonly disabled: boolean;
}

export interface ShareRowView {
  /** One short line under the provider name. */
  readonly status: string;
  readonly tone: 'muted' | 'done' | 'attention';
  /** `null` once there is nothing left to do (uploaded). */
  readonly action: ShareRowAction | null;
}

interface ShareRowInput {
  readonly providerLabel: string;
  readonly upload: PersistedProviderUpload | null;
  readonly isUploading: boolean;
  /** `false` when the provider is switched off for now (the Strava feature flag). */
  readonly available: boolean;
}

/**
 * What one provider row on the Summary says and offers. The longer explanation of a
 * failed or interrupted upload stays in the caption under the rows.
 */
export function deriveShareRow({ providerLabel, upload, isUploading, available }: ShareRowInput): ShareRowView {
  if (!available) {
    return {
      status: 'Not available right now',
      tone: 'muted',
      action: { label: 'Upload', accessibilityLabel: `Upload to ${providerLabel}`, disabled: true },
    };
  }
  if (isUploading) {
    return {
      status: 'Uploading…',
      tone: 'muted',
      action: { label: 'Uploading…', accessibilityLabel: `Uploading to ${providerLabel}`, disabled: true },
    };
  }
  switch (upload?.uploadState) {
    // A stored `uploading` row with no upload running here may be one this screen started
    // before it was reopened, or one the app lost track of. It stays tappable: the tap lets
    // the orchestrator refresh the row, or turn an orphan into `interrupted` and ask.
    case 'uploading':
      return {
        status: 'Uploading…',
        tone: 'muted',
        action: { label: 'Check', accessibilityLabel: `Check ${providerLabel}`, disabled: false },
      };
    case 'uploaded':
      return { status: 'Uploaded', tone: 'done', action: null };
    // An interrupted attempt is not a failure: the ride may already be there, so the
    // action invites a check rather than promising another send.
    case 'interrupted':
      return {
        status: 'Upload interrupted',
        tone: 'attention',
        action: { label: 'Check', accessibilityLabel: `Check ${providerLabel}`, disabled: false },
      };
    case 'failed':
      return {
        status: 'Upload failed',
        tone: 'attention',
        action: { label: 'Retry', accessibilityLabel: `Retry ${providerLabel}`, disabled: false },
      };
    case 'ready':
    case undefined:
      return {
        status: 'Not uploaded yet',
        tone: 'muted',
        action: { label: 'Upload', accessibilityLabel: `Upload to ${providerLabel}`, disabled: false },
      };
  }
}

function endSentence(text: string): string {
  const trimmed = text.trimEnd();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

type UploadNoticeInput = Omit<ShareRowInput, 'available'>;

export function deriveUploadNotice({ providerLabel, upload, isUploading }: UploadNoticeInput): string | null {
  // `upload` is the last stored attempt, which the running one is about to replace.
  if (isUploading) {
    return null;
  }
  if (upload?.uploadState === 'interrupted') {
    // The interruption framing has to survive here even when a retry has failed and left its
    // reason on this same row: the remote outcome is still unknown, only the retry's own
    // failure is a known fact. Naming that reason still beats a caption that just repeats
    // "interrupted" with no clue why the retry did not get through.
    const retryFailure = upload.errorMessage ? ` The retry failed: ${endSentence(upload.errorMessage)}` : '';
    return `${providerLabel} upload was interrupted.${retryFailure} Check ${providerLabel} before uploading this ride again.`;
  }
  if (upload?.uploadState !== 'failed') {
    return null;
  }
  return upload.errorMessage
    ? `${providerLabel} upload failed: ${endSentence(upload.errorMessage)}`
    : `${providerLabel} upload failed.`;
}
