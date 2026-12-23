import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { initWithWritePermissions } from '../../../services/health/appleHealthAdapter';
import { useAppleHealthConnectionStore } from '../../../store/appleHealthConnectionStore';
import { useAppleHealthWriteAccessStore } from '../../../store/appleHealthWriteAccessStore';

/**
 * Keeps the Apple Health write-grant snapshot current while Apple Health is connected.
 *
 * On app start it re-requests HealthKit authorization once. iOS suppresses the sheet
 * for already-decided types, so this is a no-op in the common case, but a new or reset
 * permission (a new write type, or Change Access in the Health app) gets its sheet on
 * the next launch. Every return to the foreground then re-reads the grants without
 * prompting, so a change made in the Health app shows up without a relaunch.
 *
 * Mount once at the app root.
 */
export function useAppleHealthPermissionsLifecycle(): void {
  const hydrated = useAppleHealthConnectionStore((state) => state.hydrated);
  const connected = useAppleHealthConnectionStore((state) => state.connected);
  const refreshStatuses = useAppleHealthWriteAccessStore((state) => state.refresh);
  const refreshedRef = useRef(false);

  useEffect(() => {
    if (!hydrated || !connected || refreshedRef.current) {
      return;
    }
    refreshedRef.current = true;
    refreshStatuses();
    void initWithWritePermissions()
      .then(refreshStatuses)
      .catch((error: unknown) => {
        // Swallow: this is a best-effort refresh, not the initial connect flow.
        // The user stays connected. Export checks the write permissions for the ride.
        console.error('[useAppleHealthPermissionsLifecycle] refresh failed:', error);
      });
  }, [hydrated, connected, refreshStatuses]);

  useEffect(() => {
    if (!hydrated || !connected) {
      return;
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshStatuses();
      }
    });
    return () => subscription.remove();
  }, [hydrated, connected, refreshStatuses]);
}
