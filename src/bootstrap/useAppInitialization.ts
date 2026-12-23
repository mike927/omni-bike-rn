import { useEffect, useState } from 'react';

import { initializeDatabase } from '../services/db/migrations';
import { markAbandonedProviderUploadsInterrupted } from '../services/db/providerUploadRepository';
import { registerExportProviders } from '../services/export/registerExportProviders';
import { useSavedGearStore } from '../store/savedGearStore';
import { useAppPreferencesStore } from '../store/appPreferencesStore';
import { useProviderGearLinkStore } from '../store/providerGearLinkStore';
import { useStravaConnectionStore } from '../store/stravaConnectionStore';
import { useAppleHealthConnectionStore } from '../store/appleHealthConnectionStore';
import { useUserProfileStore } from '../store/userProfileStore';
import { useAppleHealthPermissionsLifecycle } from '../features/integrations/hooks/useAppleHealthPermissionsLifecycle';
import { useAutoReconnectLifecycle } from '../features/gear/hooks/useAutoReconnectLifecycle';
import { useWatchHrLifecycle } from '../features/gear/hooks/useWatchHrLifecycle';
import { useInterruptedSessionRecoveryLifecycle } from '../features/training/hooks/useInterruptedSessionRecoveryLifecycle';
import { useKeepAwakeLifecycle } from '../features/training/hooks/useKeepAwakeLifecycle';
import { useTrainingSessionLifecycle } from '../features/training/hooks/useTrainingSessionLifecycle';
import { useTrainingSessionPersistenceLifecycle } from '../features/training/hooks/useTrainingSessionPersistenceLifecycle';

// Lives as long as the process, not the mount: `Try again` on the app-wide error screen
// mounts the app anew, and a second sweep could reclassify an upload that has since gone live.
let hasSweptAbandonedUploads = false;

export function resetAbandonedUploadSweepForTests(): void {
  hasSweptAbandonedUploads = false;
}

/** Boot status the root layout renders against. */
type AppInitState =
  { phase: 'loading' } | { phase: 'error'; retry: () => void } | { phase: 'ready'; onboardingCompleted: boolean };

/**
 * Owns app boot: store hydration + provider registration, database init with
 * retry, and the global lifecycle hooks. The root layout consumes the returned
 * {@link AppInitState} and renders accordingly.
 */
export function useAppInitialization(): AppInitState {
  const hydrateGear = useSavedGearStore((state) => state.hydrate);
  const hydratePrefs = useAppPreferencesStore((state) => state.hydrate);
  const prefsHydrated = useAppPreferencesStore((state) => state.hydrated);
  const onboardingCompleted = useAppPreferencesStore((state) => state.onboardingCompleted);
  const hydrateProviderGearLinks = useProviderGearLinkStore((state) => state.hydrate);
  const providerGearLinksHydrated = useProviderGearLinkStore((state) => state.hydrated);
  const hydrateStrava = useStravaConnectionStore((state) => state.hydrate);
  const stravaHydrated = useStravaConnectionStore((state) => state.hydrated);
  const hydrateAppleHealth = useAppleHealthConnectionStore((state) => state.hydrate);
  const appleHealthHydrated = useAppleHealthConnectionStore((state) => state.hydrated);
  const hydrateUserProfile = useUserProfileStore((state) => state.hydrate);
  const userProfileHydrated = useUserProfileStore((state) => state.hydrated);

  const [isDatabaseReady, setIsDatabaseReady] = useState(false);
  const [isDatabaseError, setIsDatabaseError] = useState(false);
  const [databaseInitAttempt, setDatabaseInitAttempt] = useState(0);

  useWatchHrLifecycle();
  useAutoReconnectLifecycle();
  useAppleHealthPermissionsLifecycle();
  useKeepAwakeLifecycle();
  useTrainingSessionLifecycle();
  useTrainingSessionPersistenceLifecycle(isDatabaseReady);
  useInterruptedSessionRecoveryLifecycle(isDatabaseReady && onboardingCompleted);

  useEffect(() => {
    registerExportProviders();
    void hydrateGear();
    void hydratePrefs();
    void hydrateProviderGearLinks();
    void hydrateStrava();
    void hydrateAppleHealth();
    void hydrateUserProfile();
  }, [hydrateGear, hydratePrefs, hydrateProviderGearLinks, hydrateStrava, hydrateAppleHealth, hydrateUserProfile]);

  useEffect(() => {
    let isMounted = true;

    setIsDatabaseError(false);

    void initializeDatabase()
      .then(() => {
        if (isMounted) {
          setIsDatabaseError(false);
          setIsDatabaseReady(true);
        }
      })
      .catch((error: unknown) => {
        console.error('[useAppInitialization] Failed to initialize database:', error);
        if (isMounted) {
          setIsDatabaseReady(false);
          setIsDatabaseError(true);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [databaseInitAttempt]);

  // An upload is only ever live inside the process that started it, so anything the
  // database still calls `uploading` at boot was abandoned when a previous launch
  // died. Reclassify it once here so the app stops showing a dead attempt as
  // in-flight; the provider is not contacted, because whether it accepted the ride
  // is exactly what nobody knows yet.
  useEffect(() => {
    if (!isDatabaseReady || hasSweptAbandonedUploads) {
      return;
    }

    // Set before the sweep: one that throws is not repeated, because by then an upload can be live.
    hasSweptAbandonedUploads = true;

    try {
      markAbandonedProviderUploadsInterrupted();
    } catch (error: unknown) {
      console.error('[useAppInitialization] Failed to reconcile abandoned provider uploads:', error);
    }
  }, [isDatabaseReady]);

  if (isDatabaseError) {
    return {
      phase: 'error',
      retry: () => setDatabaseInitAttempt((attempt) => attempt + 1),
    };
  }

  if (
    !isDatabaseReady ||
    !prefsHydrated ||
    !providerGearLinksHydrated ||
    !stravaHydrated ||
    !appleHealthHydrated ||
    !userProfileHydrated
  ) {
    return { phase: 'loading' };
  }

  return { phase: 'ready', onboardingCompleted };
}
