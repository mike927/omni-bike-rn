import { resolveEffectivePrimary, type HrSource } from '../../../services/hr/hrSource';
import { isAppleWatchAvailable } from '../../../services/watch/isAppleWatchAvailable';
import { useHrSourceStore } from '../../../store/hrSourceStore';
import { useSavedGearStore } from '../../../store/savedGearStore';

export function useEffectivePrimary(): HrSource | null {
  const primaryHrSource = useHrSourceStore((state) => state.primary);
  const savedHrSource = useSavedGearStore((state) => state.savedHrSource);

  return resolveEffectivePrimary({
    primaryHrSource,
    watchSupported: isAppleWatchAvailable(),
    savedHrStrapName: savedHrSource?.name ?? null,
  });
}
