import { Platform } from 'react-native';

import { isAppleWatchAvailable } from '../../../services/watch/isAppleWatchAvailable';
import { availableHrSources, type HrSource } from '../../../services/hr/hrSource';
import { useEffectivePrimary } from '../../../services/hr/useEffectiveHrSource';
import { useHrSourceStore } from '../../../store/hrSourceStore';
import { useSavedGearStore } from '../../../store/savedGearStore';

interface WatchHrControls {
  /**
   * The source actually in effect for display: the explicit primary when still
   * valid, otherwise the availability-ranked default. Null when no source is
   * available (no watch, no saved strap). Resolved against runtime Watch
   * availability so it agrees with the engine and dashboard.
   */
  readonly effectivePrimary: HrSource | null;
  /** Persist a new primary HR source selection. */
  readonly setPrimary: (source: HrSource) => Promise<void>;
  /** Ordered list of sources the user can choose from (watch → bluetooth). */
  readonly availableSources: HrSource[];
}

/**
 * The heart-rate source choices a screen shows.
 *
 * Effect-free, so any number of screens can mount it: `useWatchHrLifecycle`, mounted once at
 * the root layout, owns the Watch session.
 */
export function useWatchHrControls(): WatchHrControls {
  const setPrimary = useHrSourceStore((state) => state.setPrimary);
  const savedHrSource = useSavedGearStore((state) => state.savedHrSource);
  const effectivePrimary = useEffectivePrimary();

  // The options stay platform-based (the Watch is always an option on iOS, shown with
  // its own readiness), while the effective primary follows runtime availability.
  const availableSources = availableHrSources({
    watchSupported: isAppleWatchAvailable(Platform.OS),
    savedHrStrapName: savedHrSource?.name ?? null,
  });

  return { effectivePrimary, setPrimary, availableSources };
}
