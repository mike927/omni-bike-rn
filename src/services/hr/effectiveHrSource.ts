import { useDeviceConnectionStore } from '../../store/deviceConnectionStore';
import { useHrSourceStore } from '../../store/hrSourceStore';
import { useSavedGearStore } from '../../store/savedGearStore';
import { useTrainingSessionStore } from '../../store/trainingSessionStore';
import { isAppleWatchAvailable } from '../watch/isAppleWatchAvailable';
import { resolveEffectiveHrSource, resolveEffectivePrimary, type HrSource } from './hrSource';

export function getEffectivePrimary(): HrSource | null {
  return resolveEffectivePrimary({
    primaryHrSource: useHrSourceStore.getState().primary,
    watchSupported: isAppleWatchAvailable(),
    savedHrStrapName: useSavedGearStore.getState().savedHrSource?.name ?? null,
  });
}

/**
 * Non-reactive effective HR source for services outside React (the
 * MetronomeEngine 1 Hz loop). Reads the same stores via `getState`.
 */
export function getEffectiveHrSource(): HrSource | null {
  if (useTrainingSessionStore.getState().withoutHeartRate) {
    return null;
  }
  const { activeHrSource } = useDeviceConnectionStore.getState();
  const { primary } = useHrSourceStore.getState();
  const { savedHrSource } = useSavedGearStore.getState();
  return resolveEffectiveHrSource({
    activeHrSource,
    primaryHrSource: primary,
    watchSupported: isAppleWatchAvailable(),
    savedHrStrapName: savedHrSource?.name ?? null,
  });
}
