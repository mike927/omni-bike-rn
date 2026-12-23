import { useState } from 'react';

import { STRAVA_PROVIDER_ID } from '../../../services/export/providerIds';
import { authorizeWithStrava, disconnectStrava } from '../../../services/strava/stravaAuthService';
import { useStravaConnectionStore } from '../../../store/stravaConnectionStore';
import { useProviderGearLinkStore } from '../../../store/providerGearLinkStore';

interface UseStravaConnectionResult {
  isConnected: boolean;
  athleteName: string | null;
  isLoading: boolean;
  connect: () => Promise<{ success: boolean; errorMessage?: string }>;
  disconnect: () => Promise<{ success: boolean; errorMessage?: string }>;
}

export function useStravaConnection(): UseStravaConnectionResult {
  const connected = useStravaConnectionStore((state) => state.connected);
  const athlete = useStravaConnectionStore((state) => state.athlete);
  const setConnected = useStravaConnectionStore((state) => state.setConnected);
  const setDisconnected = useStravaConnectionStore((state) => state.setDisconnected);
  const removeLinksForProvider = useProviderGearLinkStore((state) => state.removeLinksForProvider);

  const [isLoading, setIsLoading] = useState(false);

  const athleteName = athlete ? `${athlete.firstName} ${athlete.lastName}`.trim() : null;

  const connect = async () => {
    setIsLoading(true);
    try {
      const tokens = await authorizeWithStrava();
      setConnected(tokens.athlete);
      return { success: true };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to connect to Strava.';
      return { success: false, errorMessage };
    } finally {
      setIsLoading(false);
    }
  };

  const disconnect = async () => {
    setIsLoading(true);
    try {
      // Clear saved gear links so a future reconnect with a different athlete
      // does not reuse stale providerGearIds from the previous account. They go
      // first: once Strava is disconnected, no Disconnect button is left to retry.
      try {
        await removeLinksForProvider(STRAVA_PROVIDER_ID);
      } catch (error: unknown) {
        console.error('[useStravaConnection] Failed to remove the saved gear links:', error);
        return {
          success: false,
          errorMessage: 'Could not remove your linked bike, so Strava is still connected. Please try again.',
        };
      }
      await disconnectStrava();
      setDisconnected();
      return { success: true };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to disconnect from Strava.';
      return { success: false, errorMessage };
    } finally {
      setIsLoading(false);
    }
  };

  return { isConnected: connected, athleteName, isLoading, connect, disconnect };
}
