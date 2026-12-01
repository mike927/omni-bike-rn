import { useTrainingSessionStore } from '../../../store/trainingSessionStore';

export function usePowerTrend(): readonly (number | null)[] {
  return useTrainingSessionStore((state) => state.recentPowerWatts);
}
