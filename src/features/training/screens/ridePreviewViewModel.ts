import type { AppLocale } from '../../../ui/localization';
import { formatCompactDuration, formatDuration, formatKilometers } from '../../../ui/formatters';
import { deriveRideAnalysis } from './trainingSummaryViewModel';
import { advanceSession, INITIAL_ACCUMULATOR } from '../../../services/training/sessionAccumulator';
import { TREND_SECONDS, TrainingPhase, type FeaturedMetric } from '../../../types/training';
import { deriveTrainingView } from './trainingDashboardViewModel';

export const PREVIEW_SECONDS = 30;

// Watts at five-second intervals. The replay starts on the rise into the final effort.
const POWER = [
  95, 116, 128, 132, 129, 158, 198, 215, 205, 143, 125, 137, 176, 212, 219, 154, 141, 186, 218, 257, 272, 198, 124, 96,
];

function buildRide() {
  let state = INITIAL_ACCUMULATOR;
  let heartRate = 100;
  const frames = [state];
  let from = 70;
  for (const to of POWER) {
    for (let step = 1; step <= 5; step++) {
      const power = Math.round(from + ((to - from) * step) / 5 + 4 * Math.sin(step * Math.PI * 0.8));
      heartRate += (94 + power * 0.29 - heartRate) / 9;
      const metrics = {
        power,
        cadence: Math.round(54 + power * 0.18),
        speed: 13 + power * 0.09,
        heartRate: Math.round(heartRate),
        resistance: null,
        distance: null,
      };
      state = advanceSession(state, {
        metrics,
        hasBikePower: true,
        hasBikeSpeed: true,
        hasBikeCadence: true,
        bikeTotalEnergyKcal: null,
        watchActiveKcal: null,
        hasLiveExternalHr: true,
        keytelInputs: null,
      });
      frames.push(state);
    }
    from = to;
  }
  return { frames, last: state };
}

const { frames: ride, last } = buildRide();
const RIDE_SECONDS = ride.length - 1;

export function deriveRidePreview(locale: AppLocale, seconds: number, featuredMetric: FeaturedMetric, paused: boolean) {
  const elapsedSeconds = RIDE_SECONDS - PREVIEW_SECONDS + seconds;
  const frame = ride[elapsedSeconds];
  if (!frame) {
    throw new RangeError('Outside the sample ride');
  }
  const view = deriveTrainingView(
    {
      ...frame.currentMetrics,
      elapsedSeconds,
      featuredMetric,
      phase: paused ? TrainingPhase.Paused : TrainingPhase.Active,
      bikeConnected: true,
      hasHrSource: true,
      withoutHeartRate: false,
      totalDistanceMeters: frame.totalDistance,
      totalCalories: frame.totalCalories,
    },
    locale,
  );
  const window = ride.slice(elapsedSeconds + 1 - TREND_SECONDS, elapsedSeconds + 1);
  return { view, trend: window.map((sample) => sample.currentMetrics[featuredMetric]) };
}

export function derivePreviewSummary(locale: AppLocale) {
  const metrics = ride.slice(1).map((frame) => frame.currentMetrics);
  const powerReadings = metrics.map(({ power }, elapsedSeconds) => ({ power, elapsedSeconds }));
  return {
    distanceUnit: 'km',
    elapsed: formatDuration(last.elapsedSeconds),
    movingLabel: formatCompactDuration(last.elapsedSeconds, locale),
    distance: formatKilometers(last.totalDistance, locale),
    energy: locale.integer(last.totalCalories),
    analysis: deriveRideAnalysis(locale, metrics, powerReadings, last.elapsedSeconds, null),
  };
}
