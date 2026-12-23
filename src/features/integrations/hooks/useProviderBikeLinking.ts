import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { getExportProvider } from '../../../services/export/exportProviderRegistry';
import { findProviderGearLink } from '../../../services/providerGear/providerGearLinkStorage';
import { listPotentialProviderGearMatches } from '../../../services/providerGear/providerGearMatcher';
import { STRAVA_GEAR_SETTINGS_URL, STRAVA_RECONNECT_ERROR_MARKER } from '../../../services/strava/stravaConstants';
import { useProviderGearLinkStore } from '../../../store/providerGearLinkStore';
import type { SavedDevice } from '../../../types/gear';
import type { LinkedProviderGear, ProviderGearSummary } from '../../../types/providerGear';

const LOAD_ERROR_COPY = 'Could not load your latest bikes. Open this screen again to retry.';
const UNSUPPORTED_PROVIDER_COPY = 'This provider does not support bike linking.';

type ProviderGearLinkStatus = 'not_linked' | 'linked' | 'stale' | 'no_provider_gear';

export interface UseProviderBikeLinkingResult {
  currentLink: LinkedProviderGear | null;
  availableGear: ProviderGearSummary[];
  selectedGearId: string | null;
  potentialMatches: ProviderGearSummary[];
  status: ProviderGearLinkStatus;
  isLoading: boolean;
  isSaving: boolean;
  needsReconnect: boolean;
  errorMessage: string | null;
  selectGear: (providerGearId: string) => void;
  confirmSelection: () => Promise<boolean>;
  clearLink: () => Promise<boolean>;
  openProviderGearManagement: () => Promise<boolean>;
}

function getManageGearUrl(providerId: string): string | null {
  switch (providerId) {
    case 'strava':
      return STRAVA_GEAR_SETTINGS_URL;
    default:
      return null;
  }
}

export function useProviderBikeLinking(
  providerId: string,
  localBike: SavedDevice | null,
): UseProviderBikeLinkingResult {
  const links = useProviderGearLinkStore((state) => state.links);
  const hydrated = useProviderGearLinkStore((state) => state.hydrated);
  const persistLink = useProviderGearLinkStore((state) => state.persistLink);
  const removeLink = useProviderGearLinkStore((state) => state.removeLink);
  const markLinkStale = useProviderGearLinkStore((state) => state.markLinkStale);

  // The last list the provider answered with, `null` before its first answer. A failed refresh keeps it and sets
  // `errorMessage`, so an empty list means "no bikes" only without an error.
  const [availableGear, setAvailableGear] = useState<ProviderGearSummary[] | null>(null);
  const [pickedGearId, setPickedGearId] = useState<string | null>(null);
  const [potentialMatches, setPotentialMatches] = useState<ProviderGearSummary[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Marking the old link stale while the rider's own change is being written would overwrite that change.
  const isWritingLink = useRef(false);

  const currentLink = localBike === null ? null : findProviderGearLink(links, providerId, localBike.id, 'bike');
  const linkedProviderGearId = currentLink?.providerGearId ?? null;
  const isLoading = availableGear === null && errorMessage === null;

  const availableGearIds = availableGear?.map((providerGear) => providerGear.id);
  const listedGearIds = new Set<string | null>(availableGearIds);
  const linkedListedGearId = listedGearIds.has(linkedProviderGearId) ? linkedProviderGearId : null;
  const selectedGearId = listedGearIds.has(pickedGearId) ? pickedGearId : linkedListedGearId;

  const status: ProviderGearLinkStatus = currentLink?.stale
    ? 'stale'
    : currentLink
      ? 'linked'
      : errorMessage === null && availableGear?.length === 0 && localBike
        ? 'no_provider_gear'
        : 'not_linked';

  // Strava opens outside the app without a blur, so the return to the foreground loads the list again too.
  useFocusEffect(
    useCallback(() => {
      let latestRequest = 0;

      const loadAvailableGear = async () => {
        if (!localBike || !hydrated) {
          setAvailableGear(null);
          setPickedGearId(null);
          setPotentialMatches([]);
          setNeedsReconnect(false);
          setErrorMessage(null);
          return;
        }

        const provider = getExportProvider(providerId);

        if (!provider?.listAvailableGear) {
          setErrorMessage(UNSUPPORTED_PROVIDER_COPY);
          return;
        }

        latestRequest += 1;
        const request = latestRequest;
        const isSuperseded = () => request !== latestRequest;

        try {
          const gear = await provider.listAvailableGear('bike');

          if (isSuperseded()) {
            return;
          }

          const nextPotentialMatches = listPotentialProviderGearMatches(localBike.name, gear);

          setAvailableGear(gear);
          setPotentialMatches(nextPotentialMatches);
          setNeedsReconnect(false);
          setErrorMessage(null);

          // Read from the store: a dependency on the stale flag would fetch the list again after every mark.
          // The store can already hold a newer link than this request was made for, before the cleanup runs.
          const latestLinks = useProviderGearLinkStore.getState().links;
          const latestLink = findProviderGearLink(latestLinks, providerId, localBike.id, 'bike');
          const isRequestedLinkUnmarked =
            latestLink !== null && !latestLink.stale && latestLink.providerGearId === linkedProviderGearId;
          const linkedGearStillExists = gear.some((providerGear) => providerGear.id === linkedProviderGearId);

          if (isRequestedLinkUnmarked && !linkedGearStillExists && !isWritingLink.current) {
            try {
              await markLinkStale(providerId, localBike.id, 'bike');
            } catch (markError: unknown) {
              console.error('[useProviderBikeLinking] Failed to mark provider bike link stale:', markError);
            }
          }
        } catch (error: unknown) {
          if (isSuperseded()) {
            return;
          }

          console.error('[useProviderBikeLinking] Failed to load provider bikes:', error);
          const isReconnectNeeded = error instanceof Error && error.message.includes(STRAVA_RECONNECT_ERROR_MARKER);
          setErrorMessage(LOAD_ERROR_COPY);
          // Only a loaded list proves the permission is back; another failure says nothing about it.
          setNeedsReconnect((wasNeeded) => wasNeeded || isReconnectNeeded);
        }
      };

      void loadAvailableGear();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          void loadAvailableGear();
        }
      });

      return () => {
        latestRequest += 1;
        subscription.remove();
      };
    }, [hydrated, linkedProviderGearId, localBike, markLinkStale, providerId]),
  );

  const confirmSelection = async () => {
    if (!localBike || !selectedGearId) {
      return false;
    }

    const selectedGear = availableGear?.find((providerGear) => providerGear.id === selectedGearId);

    if (!selectedGear) {
      return false;
    }

    isWritingLink.current = true;
    setIsSaving(true);

    try {
      await persistLink({
        providerId,
        localGearId: localBike.id,
        localGearType: 'bike',
        providerGearId: selectedGear.id,
        providerGearName: selectedGear.name,
        providerGearType: 'bike',
        stale: false,
        lastSyncedAtMs: Date.now(),
      });
      return true;
    } catch (error: unknown) {
      console.error('[useProviderBikeLinking] Failed to save provider bike link:', error);
      return false;
    } finally {
      isWritingLink.current = false;
      setIsSaving(false);
    }
  };

  const clearLink = async () => {
    if (!localBike) {
      return false;
    }

    isWritingLink.current = true;
    setIsSaving(true);

    try {
      await removeLink(providerId, localBike.id, 'bike');
      setPickedGearId(null);
      return true;
    } catch (error: unknown) {
      console.error('[useProviderBikeLinking] Failed to clear provider bike link:', error);
      return false;
    } finally {
      isWritingLink.current = false;
      setIsSaving(false);
    }
  };

  const openProviderGearManagement = async () => {
    const url = getManageGearUrl(providerId);
    if (!url) {
      return false;
    }

    try {
      await Linking.openURL(url);
      return true;
    } catch (error: unknown) {
      console.error('[useProviderBikeLinking] Failed to open provider gear settings:', error);
      return false;
    }
  };

  return {
    currentLink,
    availableGear: availableGear ?? [],
    selectedGearId,
    potentialMatches,
    status,
    isLoading,
    isSaving,
    needsReconnect,
    errorMessage,
    selectGear: setPickedGearId,
    confirmSelection,
    clearLink,
    openProviderGearManagement,
  };
}
