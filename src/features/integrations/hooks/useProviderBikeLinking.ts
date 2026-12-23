import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { getExportProvider } from '../../../services/export/exportProviderRegistry';
import { findProviderGearLink } from '../../../services/providerGear/providerGearLinkStorage';
import { listPotentialProviderGearMatches } from '../../../services/providerGear/providerGearMatcher';
import { STRAVA_GEAR_SETTINGS_URL, STRAVA_RECONNECT_ERROR_MARKER } from '../../../services/strava/stravaConstants';
import { useProviderGearLinkStore } from '../../../store/providerGearLinkStore';
import type { SavedDevice } from '../../../types/gear';
import type { LinkedProviderGear, ProviderGearSummary } from '../../../types/providerGear';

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
  openProviderGearManagement: () => Promise<void>;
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

  // `null` while the provider's list is unknown: a list that failed to load does not mean the rider has no bikes.
  const [availableGear, setAvailableGear] = useState<ProviderGearSummary[] | null>(null);
  const [selectedGearId, setSelectedGearId] = useState<string | null>(null);
  const [potentialMatches, setPotentialMatches] = useState<ProviderGearSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentLink = localBike === null ? null : findProviderGearLink(links, providerId, localBike.id, 'bike');
  const linkedProviderGearId = currentLink?.providerGearId ?? null;

  const status: ProviderGearLinkStatus = currentLink?.stale
    ? 'stale'
    : currentLink
      ? 'linked'
      : !isLoading && availableGear?.length === 0 && localBike
        ? 'no_provider_gear'
        : 'not_linked';

  useEffect(() => {
    let isSuperseded = false;

    const loadAvailableGear = async () => {
      if (!localBike || !hydrated) {
        setAvailableGear(null);
        setSelectedGearId(null);
        setPotentialMatches([]);
        setNeedsReconnect(false);
        setErrorMessage(null);
        return;
      }

      const provider = getExportProvider(providerId);

      if (!provider?.listAvailableGear) {
        setErrorMessage(`Provider "${providerId}" does not support gear linking.`);
        return;
      }

      setIsLoading(true);
      setNeedsReconnect(false);
      setErrorMessage(null);

      try {
        const gear = await provider.listAvailableGear('bike');

        if (isSuperseded) {
          return;
        }

        const nextPotentialMatches = listPotentialProviderGearMatches(localBike.name, gear);
        const linkedGearStillExists = gear.some((providerGear) => providerGear.id === linkedProviderGearId);
        const nextSelectedGearId = linkedGearStillExists ? linkedProviderGearId : null;

        setAvailableGear(gear);
        setPotentialMatches(nextPotentialMatches);
        setSelectedGearId(nextSelectedGearId);

        // Read from the store: a dependency on the stale flag would fetch the list again after every mark.
        // The store can already hold a newer link than this request was made for, before the cleanup runs.
        const latestLinks = useProviderGearLinkStore.getState().links;
        const latestLink = findProviderGearLink(latestLinks, providerId, localBike.id, 'bike');
        const isRequestedLinkUnmarked =
          latestLink !== null && !latestLink.stale && latestLink.providerGearId === linkedProviderGearId;

        if (isRequestedLinkUnmarked && !linkedGearStillExists) {
          try {
            await markLinkStale(providerId, localBike.id, 'bike');
          } catch (markError: unknown) {
            console.error('[useProviderBikeLinking] Failed to mark provider bike link stale:', markError);
          }
        }
      } catch (error: unknown) {
        if (isSuperseded) {
          return;
        }

        const message = error instanceof Error ? error.message : 'Failed to load provider gear.';
        setAvailableGear(null);
        setPotentialMatches([]);
        setSelectedGearId(null);
        setErrorMessage(message);
        setNeedsReconnect(message.includes(STRAVA_RECONNECT_ERROR_MARKER));
      } finally {
        if (!isSuperseded) {
          setIsLoading(false);
        }
      }
    };

    void loadAvailableGear();

    return () => {
      isSuperseded = true;
    };
  }, [hydrated, linkedProviderGearId, localBike, markLinkStale, providerId]);

  const confirmSelection = async () => {
    if (!localBike || !selectedGearId) {
      return false;
    }

    const selectedGear = availableGear?.find((providerGear) => providerGear.id === selectedGearId);

    if (!selectedGear) {
      return false;
    }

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
      setIsSaving(false);
    }
  };

  const clearLink = async () => {
    if (!localBike) {
      return false;
    }

    setIsSaving(true);

    try {
      await removeLink(providerId, localBike.id, 'bike');
      setSelectedGearId(null);
      return true;
    } catch (error: unknown) {
      console.error('[useProviderBikeLinking] Failed to clear provider bike link:', error);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const openProviderGearManagement = async () => {
    const url = getManageGearUrl(providerId);
    if (!url) {
      return;
    }

    try {
      await Linking.openURL(url);
    } catch (error: unknown) {
      console.error('[useProviderBikeLinking] Failed to open provider gear settings:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Could not open provider gear settings.');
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
    selectGear: setSelectedGearId,
    confirmSelection,
    clearLink,
    openProviderGearManagement,
  };
}
