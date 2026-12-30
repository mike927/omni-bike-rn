import { english, type AppLocale } from '../../../ui/localization';
import { isRideInProgress, TrainingPhase, type FeaturedMetric } from '../../../types/training';
import type { SessionPersistenceStatus } from '../../../store/sessionPersistenceStore';
import { formatDuration, formatKilometers, MISSING_READING } from '../../../ui/formatters';
import type { RideState } from '../components/RideReadings.types';

/**
 * Pure view-model for the Training Dashboard (Calm Noir · Direction D).
 * Maps raw session + device state into render-ready labels so the screen
 * component stays thin and the state machine is unit-testable.
 */

export type TrainingControls =
  | { readonly kind: 'idle'; readonly startDisabled: boolean }
  | { readonly kind: 'active' }
  | { readonly kind: 'paused'; readonly resumeDisabled: boolean }
  // The session enters Finished synchronously (before finishAndDisconnect's async
  // cleanup resolves). Render a terminal "finishing" state — never a Start/Resume
  // control — so a stray Start Ride button can't appear mid-finish.
  | { readonly kind: 'finishing' };

export interface TrainingViewInput {
  readonly phase: TrainingPhase;
  readonly bikeConnected: boolean;
  readonly elapsedSeconds: number;
  /** Latest live readings; `null` when the bike or sensor has no reading (shown as `--`). */
  readonly power: number | null;
  readonly heartRate: number | null;
  readonly speed: number | null;
  readonly cadence: number | null;
  readonly totalDistanceMeters: number;
  readonly totalCalories: number;
  /** The metric the rider chose for the big chart card. */
  readonly featuredMetric: FeaturedMetric;
  /** The rider chose to ride without heart rate this time. */
  readonly withoutHeartRate: boolean;
  /** Some heart-rate source (Apple Watch or a Bluetooth sensor) is set up. */
  readonly hasHrSource: boolean;
}

interface MetricValue {
  readonly value: string;
  readonly unit: string;
}

export interface SecondaryMetric extends MetricValue {
  readonly key: string;
  readonly label: string;
  /** A quiet second line under the value, such as the ride's maximum. */
  readonly detail?: string;
}

export interface FeaturedMetricView extends MetricValue {
  readonly metric: FeaturedMetric;
  readonly label: string;
  /** What the chart says when the last minute holds no reading at all. */
  readonly emptyLabel: string;
}

interface TrainingViewModel {
  readonly timerLabel: string;
  readonly timerText: string;
  readonly controls: TrainingControls;
  readonly showCallout: boolean;
  readonly calloutBody: string;
  /** The big chart card. */
  readonly featured: FeaturedMetricView;
  /** The reading beside the timer: heart rate, or Power while heart rate is featured. */
  readonly reading: SecondaryMetric;
  readonly secondary: readonly SecondaryMetric[];
}

const CONNECT_TO_START =
  'Connect your saved Smart Bike or choose one in setup before you start a ride from this screen.';
const RECONNECT_TO_RESUME = 'Reconnect your saved Smart Bike or choose one in setup before you resume this ride.';

function controlsFor(phase: TrainingPhase, bikeConnected: boolean): TrainingControls {
  if (phase === TrainingPhase.Active) {
    return { kind: 'active' };
  }
  if (phase === TrainingPhase.Paused) {
    return { kind: 'paused', resumeDisabled: !bikeConnected };
  }
  if (phase === TrainingPhase.Finished) {
    return { kind: 'finishing' };
  }
  return { kind: 'idle', startDisabled: !bikeConnected };
}

function liveMetrics(
  input: TrainingViewInput,
  { t, integer, decimal }: AppLocale,
): Record<FeaturedMetric, SecondaryMetric> {
  return {
    power: {
      key: 'power',
      label: t('training.power'),
      value: input.power === null ? MISSING_READING : integer(input.power),
      unit: 'W',
    },
    heartRate: {
      key: 'heartRate',
      label: t('training.heartRate'),
      value: input.heartRate === null ? MISSING_READING : integer(input.heartRate),
      unit: 'bpm',
    },
    cadence: {
      key: 'cadence',
      label: t('training.cadence'),
      value: input.cadence === null ? MISSING_READING : integer(input.cadence),
      unit: 'rpm',
    },
    speed: {
      key: 'speed',
      label: t('training.speed'),
      value: input.speed === null ? MISSING_READING : decimal(input.speed),
      unit: 'km/h',
    },
  };
}

function emptyLabelFor(input: TrainingViewInput, { t }: AppLocale): string {
  if (input.featuredMetric === 'heartRate') {
    if (input.withoutHeartRate) {
      return t('training.withoutHeartRate');
    }
    if (!input.hasHrSource) {
      return t('training.missingHeartRateSetup');
    }
    return t('training.noHeartRate');
  }
  return input.featuredMetric === 'power' ? t('training.noPower') : t('training.noBikeReading');
}

export function deriveTrainingView(input: TrainingViewInput, locale = english): TrainingViewModel {
  const { phase, bikeConnected, featuredMetric } = input;
  const isInterruptible = phase === TrainingPhase.Idle || phase === TrainingPhase.Paused;
  const showCallout = !bikeConnected && isInterruptible;
  const { t } = locale;
  const live = liveMetrics(input, locale);
  // The base layout features Power. Featuring another metric puts Power into
  // that metric's own slot, so every live metric stays on screen exactly once.
  const inSlot = (metric: FeaturedMetric) => (metric === featuredMetric ? live.power : live[metric]);

  return {
    timerLabel: phase === TrainingPhase.Paused ? t('training.elapsedPaused') : t('training.elapsed'),
    timerText: formatDuration(input.elapsedSeconds),
    controls: controlsFor(phase, bikeConnected),
    showCallout,
    calloutBody: phase === TrainingPhase.Paused ? RECONNECT_TO_RESUME : CONNECT_TO_START,
    featured: { ...live[featuredMetric], metric: featuredMetric, emptyLabel: emptyLabelFor(input, locale) },
    reading: inSlot('heartRate'),
    secondary: [
      inSlot('speed'),
      inSlot('cadence'),
      {
        key: 'distance',
        label: t('training.distance'),
        value: formatKilometers(input.totalDistanceMeters, locale),
        unit: 'km',
      },
      {
        key: 'calories',
        label: t('training.energy'),
        value: locale.integer(input.totalCalories),
        unit: 'kcal',
      },
    ],
  };
}

/**
 * What the screen must say about the ride's storage (audit A02).
 *
 * `unsaved` is the only one with actions: the ride is over, it is not on disk,
 * and it stays in memory until the user retries the save or discards it. The
 * other two are warnings about a ride still in progress, so the user is never
 * told a ride is being recorded when it is not.
 */
type StorageNoticeKind = 'none' | 'atRisk' | 'droppedSamples' | 'unsaved';

export interface StorageNotice {
  readonly kind: StorageNoticeKind;
  readonly title: string;
  readonly body: string;
}

interface StorageNoticeInput {
  readonly phase: TrainingPhase;
  readonly status: SessionPersistenceStatus;
  readonly droppedSampleCount: number;
}

const NO_NOTICE: StorageNotice = { kind: 'none', title: '', body: '' };

export function deriveStorageNotice({ phase, status, droppedSampleCount }: StorageNoticeInput): StorageNotice {
  if (status === 'unsaved') {
    return {
      kind: 'unsaved',
      title: 'Ride not saved',
      body: 'This ride is finished but could not be written to your device. Retry the save, or discard the ride.',
    };
  }

  const isRiding = isRideInProgress(phase);
  if (!isRiding) {
    return NO_NOTICE;
  }

  if (status === 'atRisk') {
    return {
      kind: 'atRisk',
      title: 'Not saving to this device',
      body: 'Device storage is unavailable, so this ride is only in memory. It is saved when you finish, if storage recovers. Closing the app before then loses it.',
    };
  }

  if (droppedSampleCount > 0) {
    const seconds = droppedSampleCount === 1 ? '1 second' : `${droppedSampleCount} seconds`;
    return {
      kind: 'droppedSamples',
      title: 'Some ride detail was dropped',
      body: `${seconds} of ride detail could not be written to storage. Your ride and its totals are still saved when you finish.`,
    };
  }

  return NO_NOTICE;
}

export function deriveRideState(controls: TrainingControls['kind']): RideState {
  return controls === 'active' || controls === 'paused' ? controls : 'ending';
}
