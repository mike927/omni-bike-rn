import { useState } from 'react';

import { initWithWritePermissions } from '../../../services/health/appleHealthAdapter';
import {
  coreWriteTypes,
  deriveAppleHealthIntegration,
  deriveWriteAccess,
  writeAccessRecoveryMessage,
  type AppleHealthIntegration,
} from '../../../services/health/appleHealthWriteAccess';
import { useAppleHealthConnectionStore } from '../../../store/appleHealthConnectionStore';
import { useAppleHealthWriteAccessStore } from '../../../store/appleHealthWriteAccessStore';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useSavedGearStore } from '../../../store/savedGearStore';

export interface AppleHealthConnectResult {
  success: boolean;
  errorMessage?: string;
  /** Set when connecting worked but a core write type is still denied in Health. */
  recoveryMessage?: string;
}

interface UseAppleHealthConnectionResult {
  isConnected: boolean;
  isLoading: boolean;
  integration: AppleHealthIntegration;
  /** Asks for access (again) and marks Apple Health connected; also the fix for missing access. */
  connect: () => Promise<AppleHealthConnectResult>;
  disconnect: () => Promise<{ success: boolean; errorMessage?: string }>;
}

export function useAppleHealthConnection(): UseAppleHealthConnectionResult {
  const connected = useAppleHealthConnectionStore((state) => state.connected);
  const persistConnected = useAppleHealthConnectionStore((state) => state.persistConnected);
  const persistDisconnected = useAppleHealthConnectionStore((state) => state.persistDisconnected);
  const statuses = useAppleHealthWriteAccessStore((state) => state.statuses);
  const refreshStatuses = useAppleHealthWriteAccessStore((state) => state.refresh);
  // Heart Rate counts only with a real source: a saved strap, or a paired Watch with the
  // companion installed. Watch candidacy alone is true on every iPhone.
  const savedHrSource = useSavedGearStore((state) => state.savedHrSource);
  const watchAvailability = useDeviceConnectionStore((state) => state.watchAvailability);
  const required = coreWriteTypes({ heartRate: savedHrSource !== null || watchAvailability === 'connected' });

  const [isLoading, setIsLoading] = useState(false);

  const connect = async () => {
    setIsLoading(true);
    try {
      // A tap always asks iOS again: an undecided type gets its sheet, a decided one
      // returns at once. The local flag records the rider's choice either way; export
      // still checks the grants each ride needs.
      await initWithWritePermissions({ refresh: true });
      await persistConnected();
      refreshStatuses();
      const access = deriveWriteAccess(useAppleHealthWriteAccessStore.getState().statuses, required);
      return access.kind === 'denied'
        ? { success: true, recoveryMessage: writeAccessRecoveryMessage(access.labels) }
        : { success: true };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to connect to Apple Health.';
      return { success: false, errorMessage };
    } finally {
      setIsLoading(false);
    }
  };

  const disconnect = async () => {
    setIsLoading(true);
    try {
      await persistDisconnected();
      return { success: true };
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to disconnect Apple Health.';
      return { success: false, errorMessage };
    } finally {
      setIsLoading(false);
    }
  };

  return {
    isConnected: connected,
    isLoading,
    integration: deriveAppleHealthIntegration(connected, deriveWriteAccess(statuses, required)),
    connect,
    disconnect,
  };
}
