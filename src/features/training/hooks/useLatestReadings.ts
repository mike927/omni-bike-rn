import { useTrainingSessionStore } from '../../../store/trainingSessionStore';
import type { FeaturedMetric, MetricSnapshot, MetricTrends } from '../../../types/training';

export type LatestReadings = Readonly<Record<FeaturedMetric, number | null>>;

/**
 * The last minute of every live metric, and the reading to show for each now.
 *
 * The snapshot stores 0 when a bike sends no power, speed or cadence, so the
 * trend's latest second is what tells a missing reading (`null`) from a real
 * 0. Before the first tick of a ride (or after a restore) there is no trend
 * yet, and the snapshot is all there is.
 */
export function deriveLatestReadings(trends: MetricTrends, snapshot: MetricSnapshot): LatestReadings {
  const latest = (metric: FeaturedMetric, fallback: number | null) => {
    const trend = trends[metric];
    return trend.length > 0 ? (trend.at(-1) ?? null) : fallback;
  };

  return {
    power: latest('power', snapshot.power),
    heartRate: latest('heartRate', snapshot.heartRate),
    cadence: latest('cadence', snapshot.cadence),
    speed: latest('speed', snapshot.speed),
  };
}

export function useLatestReadings(snapshot: MetricSnapshot): { trends: MetricTrends; latest: LatestReadings } {
  const trends = useTrainingSessionStore((state) => state.recentTrends);
  return { trends, latest: deriveLatestReadings(trends, snapshot) };
}
