import { resolveEffectiveHrSource, type HrSource } from '../../../services/hr/hrSource';
import { isAppleWatchAvailable } from '../../../services/watch/isAppleWatchAvailable';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useHrSourceStore } from '../../../store/hrSourceStore';
import { useSavedGearStore } from '../../../store/savedGearStore';
import { useTrainingSessionStore } from '../../../store/trainingSessionStore';

export function useEffectiveHrSource(): HrSource | null {
  const activeHrSource = useDeviceConnectionStore((state) => state.activeHrSource);
  const primaryHrSource = useHrSourceStore((state) => state.primary);
  const savedHrSource = useSavedGearStore((state) => state.savedHrSource);
  const withoutHeartRate = useTrainingSessionStore((state) => state.withoutHeartRate);

  if (withoutHeartRate) {
    return null;
  }
  return resolveEffectiveHrSource({
    activeHrSource,
    primaryHrSource,
    watchSupported: isAppleWatchAvailable(),
    savedHrStrapName: savedHrSource?.name ?? null,
  });
}
