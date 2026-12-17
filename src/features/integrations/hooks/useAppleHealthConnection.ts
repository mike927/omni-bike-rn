import { useState } from 'react';

import { initWithWritePermissions } from '../../../services/health/appleHealthAdapter';
import { useAppleHealthConnectionStore } from '../../../store/appleHealthConnectionStore';
import type { UseAppleHealthConnectionResult } from './useAppleHealthConnectionTypes';

export type { UseAppleHealthConnectionResult } from './useAppleHealthConnectionTypes';

export function useAppleHealthConnection(): UseAppleHealthConnectionResult {
  const connected = useAppleHealthConnectionStore((s) => s.connected);
  const setConnected = useAppleHealthConnectionStore((s) => s.setConnected);
  const setDisconnected = useAppleHealthConnectionStore((s) => s.setDisconnected);

  const [isLoading, setIsLoading] = useState(false);

  const connect = async () => {
    setIsLoading(true);
    try {
      // The local flag records the user's integration choice. Export checks the
      // current write grants for the types that the selected ride uses.
      await initWithWritePermissions();
      await setConnected();
      return { success: true };
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to connect to Apple Health.';
      return { success: false, errorMessage };
    } finally {
      setIsLoading(false);
    }
  };

  const disconnect = async () => {
    setIsLoading(true);
    try {
      await setDisconnected();
      return { success: true };
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to disconnect Apple Health.';
      return { success: false, errorMessage };
    } finally {
      setIsLoading(false);
    }
  };

  return { isConnected: connected, isLoading, connect, disconnect };
}
