import { useTrainingSessionStore } from '../../../store/trainingSessionStore';
import type { FeaturedMetric, MetricTrend } from '../../../types/training';

/** The last minute of one live metric, one reading per second, gaps as null. */
export function useMetricTrend(metric: FeaturedMetric): MetricTrend {
  return useTrainingSessionStore((state) => state.recentTrends[metric]);
}
