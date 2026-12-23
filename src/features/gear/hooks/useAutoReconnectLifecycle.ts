import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { releaseReconnectSchedules, syncBikeReconnect, syncHrReconnect } from '../reconnectController';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useSavedGearStore } from '../../../store/savedGearStore';

/**
 * Root-only hook that owns the auto-reconnect lifecycle.
 *
 * Mounted exactly once, from `useAppInitialization`, so a reconnect cycle has a
 * single owner that outlives every screen. Screens mount `useAutoReconnect`,
 * which only reads state and issues Retry: a screen being pushed, popped or
 * revisited can therefore neither restart a live cycle, nor cancel one, nor add
 * a second probe budget to it.
 *
 * Its whole job is to notice the things a module cannot subscribe to and hand
 * them to `reconnectController`:
 *  - saved gear (hydration, which devices are saved, reconnect state, manual
 *    auto-reconnect suppression);
 *  - live connection state (adapter present, connect in flight);
 *  - whether the app is in the foreground, since a backgrounded app must not
 *    keep probing.
 *
 * One effect per role, so a bike change never re-arms the strap's pending wait
 * and vice versa: reconciling a role clears and re-arms that role's wait, so a
 * shared effect would slip the other role's next probe every time this one moved.
 * Pinned in both directions by `reconnectOwnership.test.ts` ("does not delay the
 * strap's next probe when a bike change reconciles", and its mirror).
 */
export function useAutoReconnectLifecycle(): void {
  const [appState, setAppState] = useState(AppState.currentState);

  const hydrated = useSavedGearStore((state) => state.hydrated);
  const savedBike = useSavedGearStore((state) => state.savedBike);
  const savedHrSource = useSavedGearStore((state) => state.savedHrSource);
  const bikeReconnectState = useSavedGearStore((state) => state.bikeReconnectState);
  const hrReconnectState = useSavedGearStore((state) => state.hrReconnectState);
  const bikeAutoReconnectSuppressed = useSavedGearStore((state) => state.bikeAutoReconnectSuppressed);
  const hrAutoReconnectSuppressed = useSavedGearStore((state) => state.hrAutoReconnectSuppressed);
  const bikeAdapter = useDeviceConnectionStore((state) => state.bikeAdapter);
  const hrAdapter = useDeviceConnectionStore((state) => state.hrAdapter);
  const bikeConnectionInProgress = useDeviceConnectionStore((state) => state.bikeConnectionInProgress);
  const hrConnectionInProgress = useDeviceConnectionStore((state) => state.hrConnectionInProgress);

  const appActive = appState === 'active';

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    syncBikeReconnect(appActive);
  }, [
    appActive,
    hydrated,
    savedBike,
    bikeReconnectState,
    bikeAdapter,
    bikeConnectionInProgress,
    bikeAutoReconnectSuppressed,
  ]);

  useEffect(() => {
    syncHrReconnect(appActive);
  }, [
    appActive,
    hydrated,
    savedHrSource,
    hrReconnectState,
    hrAdapter,
    hrConnectionInProgress,
    hrAutoReconnectSuppressed,
  ]);

  // Teardown belongs to the root, not to a screen: only the app tree going away
  // stands the policy down.
  useEffect(
    () => () => {
      releaseReconnectSchedules();
    },
    [],
  );
}
