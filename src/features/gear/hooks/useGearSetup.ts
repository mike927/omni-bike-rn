import { useState, useCallback, useRef, useEffect } from 'react';
import type { Device } from 'react-native-ble-plx';

import { useBleScanner } from './useBleScanner';
import { useBlePermission, type BlePermissionStatus } from './useBlePermission';
import { useDeviceConnection } from '../../training/hooks/useDeviceConnection';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useSavedGearStore } from '../../../store/savedGearStore';
import type { BikeAdapter } from '../../../services/ble/BikeAdapter';
import type { HrAdapter } from '../../../services/ble/HrAdapter';
import { cancelDeviceValidation, validateBikeDevice, validateHrDevice } from '../../../services/ble/bleDeviceValidator';
import { BIKE_SCAN_SERVICE_UUIDS } from '../../../services/ble/bleUuids';
import { isLikelyHrCandidate } from '../../../services/ble/scanFilters';
import type { GearType, ValidationFailureReason } from '../../../types/gear';

// HR scan intentionally uses no service-UUID filter.
//
// iOS `CBCentralManager.scanForPeripherals(withServices:)` filters strictly by
// service UUIDs contained in the advertisement packet. Many broadcast-capable
// watches — including the Garmin Venu family — do NOT advertise the standard
// BLE HR service `0x180D` in the advertisement packet; they expose it only
// after GATT connection. Filtering by `[HR_SERVICE_UUID]` silently drops those
// watches from scan results even though they are valid BLE HR sensors.
//
// We therefore scan without a service filter for HR and rely on:
//   1. `isLikelyHrCandidate` in `scanFilters.ts` — client-side heuristic that
//      requires POSITIVE HR proof: either the advertisement contains `0x180D`
//      directly (standard chest straps), or `manufacturerData` begins with a
//      known wearable vendor Company ID (Garmin `0x0087`, Polar `0x006B`,
//      Suunto, COROS, Amazfit, Wahoo). Empty advertisements are REJECTED —
//      Apple-family devices, Samsung TVs, and Marshall speakers all advertise
//      with null `serviceUUIDs`, so "empty ad implies wearable" was a false-
//      positive magnet and was removed. See the scanFilters.ts docstring for
//      the full rationale and captured real-hardware evidence.
//   2. `validateHrDevice` in `bleDeviceValidator.ts` — post-connection GATT
//      check that is the authoritative gate for `0x180D` / `0x2A37` presence.
//
// This is a deliberate trade of a slightly broader nearby-devices list for
// real Garmin/Polar watch support.
const HR_SCAN_SERVICE_FILTER = null;

const SIGNAL_TIMEOUT_MS = 8000;

export type GearSetupStep = 'scanning' | 'validating' | 'connecting' | 'awaiting_signal' | 'ready' | 'error';

interface UseGearSetupReturn {
  step: GearSetupStep;
  devices: Device[];
  isScanning: boolean;
  scanError: string | null;
  selectedDevice: Device | null;
  validationError: ValidationFailureReason | null;
  signalConfirmed: boolean;
  startScan: () => Promise<BlePermissionStatus>;
  stopScan: () => void;
  selectDevice: (device: Device) => Promise<void>;
  save: () => Promise<void>;
}

function readConnection(target: GearType) {
  const connection = useDeviceConnectionStore.getState();
  const gear = useSavedGearStore.getState();
  return target === 'bike'
    ? {
        adapter: connection.bikeAdapter,
        isConnecting: connection.bikeConnectionInProgress,
        savedDeviceId: gear.savedBike?.id,
      }
    : {
        adapter: connection.hrAdapter,
        isConnecting: connection.hrConnectionInProgress,
        savedDeviceId: gear.savedHrSource?.id,
      };
}

export function useGearSetup(target: GearType): UseGearSetupReturn {
  const { requestBlePermission } = useBlePermission();
  const {
    devices,
    isScanning,
    error: scanError,
    scanForDevices,
    stopScanning,
  } = useBleScanner(
    target === 'bike' ? BIKE_SCAN_SERVICE_UUIDS : HR_SCAN_SERVICE_FILTER,
    target === 'hr' ? isLikelyHrCandidate : null,
  );
  const { connectBike, connectHr, disconnectBike, disconnectHr } = useDeviceConnection();
  const persistBike = useSavedGearStore((state) => state.persistBike);
  const persistHr = useSavedGearStore((state) => state.persistHr);

  const [step, setStep] = useState<GearSetupStep>('scanning');
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [validationError, setValidationError] = useState<ValidationFailureReason | null>(null);
  const [signalConfirmed, setSignalConfirmed] = useState(false);
  const signalTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const signalConfirmedRef = useRef(false);
  const isMountedRef = useRef(true);
  const validatingDeviceIdRef = useRef<string | null>(null);
  // The connection setup opened and nobody saved yet. Another adapter in the store belongs to the app.
  const setupAdapterRef = useRef<BikeAdapter | HrAdapter | null>(null);

  const fallbackValidationError: ValidationFailureReason =
    target === 'bike' ? 'missing_ftms_service' : 'missing_hr_service';

  const hasLeftScreen = useCallback(() => !isMountedRef.current, []);

  const clearSignalTimeout = useCallback(() => {
    if (signalTimeoutRef.current !== null) {
      clearTimeout(signalTimeoutRef.current);
      signalTimeoutRef.current = null;
    }
  }, []);

  const startScan = useCallback(async () => {
    const permission = await requestBlePermission();
    if (permission !== 'denied') {
      await scanForDevices();
    }
    return permission;
  }, [requestBlePermission, scanForDevices]);

  const stopScan = useCallback(() => {
    stopScanning();
  }, [stopScanning]);

  const disconnectSelectedTarget = useCallback(async () => {
    if (target === 'bike') {
      await disconnectBike();
      return;
    }

    await disconnectHr();
  }, [target, disconnectBike, disconnectHr]);

  const disconnectSetupAdapter = useCallback(async () => {
    const { adapter } = readConnection(target);
    if (adapter !== null && adapter === setupAdapterRef.current) {
      await disconnectSelectedTarget();
    }
  }, [target, disconnectSelectedTarget]);

  const releaseValidatedDevice = useCallback(
    async (deviceId: string) => {
      const { adapter, isConnecting, savedDeviceId } = readConnection(target);
      const isAppConnected = adapter !== null && adapter !== setupAdapterRef.current;
      // The app connects saved gear on its own; that connection is not setup's to close.
      if (deviceId === savedDeviceId && (isConnecting || isAppConnected)) {
        return;
      }
      await cancelDeviceValidation(deviceId);
    },
    [target],
  );

  const selectDevice = useCallback(
    async (device: Device) => {
      if (validatingDeviceIdRef.current !== null) {
        return;
      }
      clearSignalTimeout();
      stopScanning();
      setSelectedDevice(device);
      setValidationError(null);
      setSignalConfirmed(false);
      signalConfirmedRef.current = false;
      setStep('validating');

      validatingDeviceIdRef.current = device.id;
      const validation = target === 'bike' ? await validateBikeDevice(device.id) : await validateHrDevice(device.id);
      validatingDeviceIdRef.current = null;

      // After leaving too: the connect can win the race against the cancellation sent on unmount.
      if (hasLeftScreen() || !validation.valid) {
        await releaseValidatedDevice(device.id);
      }

      if (hasLeftScreen()) {
        return;
      }

      if (!validation.valid) {
        setValidationError(validation.reason ?? fallbackValidationError);
        setStep('error');
        return;
      }

      setStep('connecting');

      try {
        if (target === 'bike') {
          await connectBike(device.id, { reuseExistingConnection: true });
        } else {
          await connectHr(device.id, { reuseExistingConnection: true });
        }
      } catch {
        await disconnectSelectedTarget().catch(() => undefined);
        // A connect refused before it dialled never took over the validated connection.
        await releaseValidatedDevice(device.id);
        setValidationError('connection_failed');
        setStep('error');
        return;
      }

      // The rider left while it was connecting, after the unmount cleanup had nothing to disconnect yet.
      if (hasLeftScreen()) {
        await disconnectSelectedTarget();
        return;
      }

      setupAdapterRef.current = readConnection(target).adapter;
      setStep('awaiting_signal');

      signalTimeoutRef.current = setTimeout(() => {
        if (!signalConfirmedRef.current) {
          clearSignalTimeout();
          setValidationError('no_live_signal');
          setStep('error');
          void disconnectSetupAdapter();
        }
      }, SIGNAL_TIMEOUT_MS);
    },
    [
      target,
      stopScanning,
      connectBike,
      connectHr,
      clearSignalTimeout,
      hasLeftScreen,
      disconnectSelectedTarget,
      disconnectSetupAdapter,
      releaseValidatedDevice,
      fallbackValidationError,
    ],
  );

  // Watch for first live signal after connection
  useEffect(() => {
    if (step !== 'awaiting_signal') {
      return;
    }

    function checkForSignal(state: ReturnType<typeof useDeviceConnectionStore.getState>) {
      // The armed timeout is what says setup still waits for a signal.
      if (signalTimeoutRef.current === null || signalConfirmedRef.current) {
        return;
      }

      const { adapter } = readConnection(target);
      if (target === 'bike' && (adapter === null || adapter !== setupAdapterRef.current)) {
        clearSignalTimeout();
        setValidationError('connection_lost');
        setStep('error');
        return;
      }

      // A saved strap can reconnect after the new one dropped; its heart rate proves nothing about the new one.
      if (adapter !== setupAdapterRef.current) {
        return;
      }

      const signal = target === 'bike' ? state.latestBikeMetrics : state.latestBluetoothHr;
      if (signal !== null) {
        clearSignalTimeout();
        signalConfirmedRef.current = true;
        setSignalConfirmed(true);
        setStep('ready');
      }
    }

    const unsubscribe = useDeviceConnectionStore.subscribe(checkForSignal);
    checkForSignal(useDeviceConnectionStore.getState());
    return unsubscribe;
  }, [step, target, clearSignalTimeout]);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      clearSignalTimeout();

      if (validatingDeviceIdRef.current !== null) {
        void releaseValidatedDevice(validatingDeviceIdRef.current);
      }

      void disconnectSetupAdapter();
    };
  }, [clearSignalTimeout, disconnectSetupAdapter, releaseValidatedDevice]);

  const save = useCallback(async () => {
    if (!selectedDevice || !signalConfirmed) {
      return;
    }

    const deviceName = selectedDevice.name ?? selectedDevice.id;
    const device = { id: selectedDevice.id, name: deviceName, type: target };

    if (target === 'bike') {
      await persistBike(device);
    } else {
      await persistHr(device);
    }

    setupAdapterRef.current = null;
  }, [selectedDevice, signalConfirmed, target, persistBike, persistHr]);

  return {
    step,
    devices,
    isScanning,
    scanError,
    selectedDevice,
    validationError,
    signalConfirmed,
    startScan,
    stopScan,
    selectDevice,
    save,
  };
}
