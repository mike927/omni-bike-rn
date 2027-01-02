import { renderHook, act, waitFor } from '@testing-library/react-native';

import { useGearSetup } from '../useGearSetup';
import * as bleDeviceValidator from '../../../../services/ble/bleDeviceValidator';
import { useDeviceConnectionStore } from '../../../../store/deviceConnectionStore';
import { useSavedGearStore } from '../../../../store/savedGearStore';
import { BIKE_SCAN_SERVICE_UUIDS } from '../../../../services/ble/bleUuids';
import { ConnectInProgressError } from '../../../../services/ble/bleErrors';
import { isLikelyHrCandidate } from '../../../../services/ble/scanFilters';
import type { GearValidationResult } from '../../../../types/gear';

jest.mock('../../../../services/ble/bleDeviceValidator');
jest.mock('../../../../services/gear/gearStorage');
const mockRequestBlePermission = jest.fn();
const mockScanForDevices = jest.fn();
const mockStopScanning = jest.fn();
const mockUseBleScanner = jest.fn(() => ({
  devices: [],
  isScanning: false,
  error: null,
  scanForDevices: mockScanForDevices,
  stopScanning: mockStopScanning,
}));
jest.mock('../useBlePermission', () => ({
  useBlePermission: () => ({ requestBlePermission: mockRequestBlePermission }),
}));
jest.mock('../useBleScanner', () => ({
  useBleScanner: (...args: unknown[]) => mockUseBleScanner(...(args as [])),
}));
const mockDisconnectBike = jest.fn();
const mockDisconnectHr = jest.fn();
jest.mock('../../../../features/training/hooks/useDeviceConnection', () => ({
  useDeviceConnection: () => ({
    connectBike: mockConnectBike,
    connectHr: mockConnectHr,
    disconnectBike: mockDisconnectBike,
    disconnectHr: mockDisconnectHr,
  }),
}));

const mockConnectBike = jest.fn();
const mockConnectHr = jest.fn();
const mockValidateBike = bleDeviceValidator.validateBikeDevice as jest.Mock;
const mockValidateHr = bleDeviceValidator.validateHrDevice as jest.Mock;
const mockCancelValidation = bleDeviceValidator.cancelDeviceValidation as jest.Mock;

const bikeDevice = { id: 'bike-id', name: 'Zipro Rave' };
const hrDevice = { id: 'hr-id', name: 'Garmin HRM' };
const mockBikeAdapter = {
  connect: jest.fn(),
  disconnect: jest.fn(),
  subscribeToMetrics: jest.fn(),
  setControlState: jest.fn(),
};

beforeEach(() => {
  jest.useFakeTimers();
  useDeviceConnectionStore.setState(useDeviceConnectionStore.getInitialState(), true);
  useSavedGearStore.setState({
    savedBike: null,
    savedHrSource: null,
    hydrated: false,
    bikeReconnectState: 'idle',
    hrReconnectState: 'idle',
  });
  mockConnectBike.mockImplementation(async () => {
    useDeviceConnectionStore.getState().setBikeAdapter(mockBikeAdapter);
  });
  mockConnectHr.mockResolvedValue(undefined);
  mockDisconnectBike.mockResolvedValue(undefined);
  mockDisconnectHr.mockResolvedValue(undefined);
  mockCancelValidation.mockResolvedValue(undefined);
  mockRequestBlePermission.mockResolvedValue('granted');
  mockScanForDevices.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('scan service filter', () => {
  it('uses the FTMS service filter and no client filter for bike scans', async () => {
    await renderHook(() => useGearSetup('bike'));
    expect(mockUseBleScanner).toHaveBeenCalledWith(BIKE_SCAN_SERVICE_UUIDS, null);
  });

  it('uses null (no OS filter) + isLikelyHrCandidate client filter for HR scans', async () => {
    // Regression guard: iOS scanForPeripherals(withServices:) filters by the
    // advertisement packet. Garmin Venu and similar watches do not advertise
    // 0x180D, so filtering silently drops them. The OS filter must stay null
    // and the client-side heuristic must stay wired in to keep the scan list
    // free of laptops/TVs/headphones.
    await renderHook(() => useGearSetup('hr'));
    expect(mockUseBleScanner).toHaveBeenCalledWith(null, isLikelyHrCandidate);
  });
});

describe('valid device flow (bike)', () => {
  it('transitions through validating → connecting → awaiting_signal → ready on live signal', async () => {
    mockValidateBike.mockResolvedValue({ valid: true });

    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    expect(result.current.step).toBe('awaiting_signal');

    await act(() => {
      useDeviceConnectionStore.setState({ latestBikeMetrics: { speed: 10, cadence: 80, power: 150 } });
    });

    expect(result.current.step).toBe('ready');
    expect(result.current.signalConfirmed).toBe(true);
  });
});

describe('selecting while a validation is running', () => {
  it('validates only the first device', async () => {
    mockValidateBike.mockReturnValue(Promise.withResolvers<GearValidationResult>().promise);
    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(() => {
      void result.current.selectDevice(bikeDevice as never);
      void result.current.selectDevice({ id: 'other-bike-id', name: 'Other bike' } as never);
    });

    expect(mockValidateBike).toHaveBeenCalledTimes(1);
    expect(result.current.selectedDevice).toBe(bikeDevice);
  });
});

describe('invalid device sets error', () => {
  it('sets validationError and step to error when bike validation fails', async () => {
    mockValidateBike.mockResolvedValue({ valid: false, reason: 'missing_ftms_service' });

    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    expect(result.current.step).toBe('error');
    expect(result.current.validationError).toBe('missing_ftms_service');
    expect(mockConnectBike).not.toHaveBeenCalled();
  });

  it('sets validationError and step to error when HR validation fails', async () => {
    mockValidateHr.mockResolvedValue({ valid: false, reason: 'missing_hr_service' });

    const { result } = await renderHook(() => useGearSetup('hr'));

    await act(async () => {
      await result.current.selectDevice(hrDevice as never);
    });

    expect(result.current.step).toBe('error');
    expect(result.current.validationError).toBe('missing_hr_service');
    expect(mockConnectHr).not.toHaveBeenCalled();
  });
});

describe('scan permissions', () => {
  it('does not start scanning when Bluetooth permission is denied', async () => {
    mockRequestBlePermission.mockResolvedValue('denied');

    const { result } = await renderHook(() => useGearSetup('bike'));

    let permissionResult: Awaited<ReturnType<typeof result.current.startScan>> | undefined;

    await act(async () => {
      permissionResult = await result.current.startScan();
    });

    expect(permissionResult).toBe('denied');
    expect(mockScanForDevices).not.toHaveBeenCalled();
  });
});

describe('signal timeout', () => {
  it('sets no_live_signal error after 8s with no data', async () => {
    mockValidateBike.mockResolvedValue({ valid: true });

    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    expect(result.current.step).toBe('awaiting_signal');

    await act(() => {
      jest.advanceTimersByTime(8000);
    });

    expect(result.current.step).toBe('error');
    expect(result.current.validationError).toBe('no_live_signal');
    await waitFor(() => {
      expect(mockDisconnectBike).toHaveBeenCalledTimes(1);
    });
    expect(mockDisconnectBike).toHaveBeenCalledTimes(1);
  });
});

describe('connection failures', () => {
  it('reports a bike disconnect during verification immediately and leaves cleanup to the transport owner', async () => {
    mockValidateBike.mockResolvedValue({ valid: true });
    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });
    expect(result.current.step).toBe('awaiting_signal');

    await act(() => {
      useDeviceConnectionStore.getState().clearBikeConnection();
    });

    expect(result.current.step).toBe('error');
    expect(result.current.validationError).toBe('connection_lost');
    await act(() => {
      jest.advanceTimersByTime(8000);
    });
    expect(result.current.validationError).toBe('connection_lost');
    expect(mockDisconnectBike).not.toHaveBeenCalled();
  });

  it('uses a generic connection_failed reason for HR connection errors', async () => {
    mockValidateHr.mockResolvedValue({ valid: true });
    mockConnectHr.mockRejectedValue(new Error('BLE timeout'));

    const { result } = await renderHook(() => useGearSetup('hr'));

    await act(async () => {
      await result.current.selectDevice(hrDevice as never);
    });

    expect(result.current.step).toBe('error');
    expect(result.current.validationError).toBe('connection_failed');
    expect(mockDisconnectHr).toHaveBeenCalledTimes(1);
  });
});

describe('cleanup', () => {
  it('releases the validated bike when another connect is already in progress', async () => {
    mockValidateBike.mockResolvedValue({ valid: true });
    mockConnectBike.mockRejectedValue(new ConnectInProgressError('bike'));
    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    expect(result.current.validationError).toBe('connection_failed');
    expect(mockCancelValidation).toHaveBeenCalledWith('bike-id');
  });

  it('disconnects the first bike when the rider leaves after a second one was refused', async () => {
    mockValidateBike.mockResolvedValueOnce({ valid: true });
    mockValidateBike.mockResolvedValueOnce({ valid: false, reason: 'missing_ftms_service' });
    const { result, unmount } = await renderHook(() => useGearSetup('bike'));
    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });
    await act(async () => {
      await result.current.selectDevice({ id: 'other-bike-id', name: 'Other bike' } as never);
    });
    expect(mockDisconnectBike).not.toHaveBeenCalled();

    await unmount();

    expect(mockDisconnectBike).toHaveBeenCalledTimes(1);
  });

  it('closes the connection of a bike that failed the validation', async () => {
    mockValidateBike.mockResolvedValue({ valid: false, reason: 'missing_ftms_service' });
    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    expect(mockCancelValidation).toHaveBeenCalledWith('bike-id');
  });

  it('keeps the connection of a saved bike that failed the validation', async () => {
    useSavedGearStore.setState({ savedBike: { id: 'bike-id', name: 'Zipro Rave', type: 'bike' } });
    useDeviceConnectionStore.getState().setBikeAdapter(mockBikeAdapter);
    mockValidateBike.mockResolvedValue({ valid: false, reason: 'connection_failed' });
    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    expect(result.current.validationError).toBe('connection_failed');
    expect(mockCancelValidation).not.toHaveBeenCalled();
  });

  it('leaves a reconnect of the saved bike alone when setup cannot connect it at the same time', async () => {
    useSavedGearStore.setState({ savedBike: { id: 'bike-id', name: 'Zipro Rave', type: 'bike' } });
    useDeviceConnectionStore.getState().setBikeConnectionInProgress(true);
    mockValidateBike.mockResolvedValue({ valid: true });
    mockConnectBike.mockRejectedValue(new ConnectInProgressError('bike'));
    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    expect(result.current.validationError).toBe('connection_failed');
    expect(mockCancelValidation).not.toHaveBeenCalled();
  });

  it('cancels the validation of a saved bike while the connected bike is the one setup opened', async () => {
    useSavedGearStore.setState({ savedBike: { id: 'saved-bike-id', name: 'Old bike', type: 'bike' } });
    mockValidateBike.mockResolvedValueOnce({ valid: true });
    mockValidateBike.mockReturnValueOnce(Promise.withResolvers<GearValidationResult>().promise);
    const { result, unmount } = await renderHook(() => useGearSetup('bike'));
    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });
    await act(() => {
      void result.current.selectDevice({ id: 'saved-bike-id', name: 'Old bike' } as never);
    });

    await unmount();

    expect(mockCancelValidation).toHaveBeenCalledWith('saved-bike-id');
    expect(mockDisconnectBike).toHaveBeenCalledTimes(1);
  });

  it('keeps a saved bike that reconnected after the setup connection dropped', async () => {
    mockValidateBike.mockResolvedValue({ valid: true });
    const { result, unmount } = await renderHook(() => useGearSetup('bike'));
    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });
    await act(() => {
      useDeviceConnectionStore.setState({ latestBikeMetrics: { speed: 10, cadence: 80, power: 150 } });
    });
    expect(result.current.step).toBe('ready');

    await act(() => {
      useDeviceConnectionStore.getState().setBikeAdapter({ ...mockBikeAdapter });
    });
    await unmount();

    expect(mockDisconnectBike).not.toHaveBeenCalled();
  });

  it('never confirms a strap by the heart rate of another one', async () => {
    const strapAdapter = { connect: jest.fn(), disconnect: jest.fn(), subscribeToHeartRate: jest.fn() };
    mockValidateHr.mockResolvedValue({ valid: true });
    mockConnectHr.mockImplementation(async () => {
      useDeviceConnectionStore.getState().setHrAdapter(strapAdapter);
    });
    const { result } = await renderHook(() => useGearSetup('hr'));
    await act(async () => {
      await result.current.selectDevice(hrDevice as never);
    });

    await act(() => {
      useDeviceConnectionStore.getState().setHrAdapter({ ...strapAdapter });
      useDeviceConnectionStore.getState().updateBluetoothHr(120);
    });
    expect(result.current.step).toBe('awaiting_signal');

    await act(() => {
      jest.advanceTimersByTime(8000);
    });
    expect(result.current.validationError).toBe('no_live_signal');
    expect(mockDisconnectHr).not.toHaveBeenCalled();
  });

  it('leaves the connection of a saved bike alone when the rider leaves while it is validating', async () => {
    useSavedGearStore.setState({ savedBike: { id: 'bike-id', name: 'Zipro Rave', type: 'bike' } });
    useDeviceConnectionStore.getState().setBikeAdapter(mockBikeAdapter);
    const validation = Promise.withResolvers<GearValidationResult>();
    mockValidateBike.mockReturnValue(validation.promise);
    const { result, unmount } = await renderHook(() => useGearSetup('bike'));

    await act(() => {
      void result.current.selectDevice(bikeDevice as never);
    });
    await unmount();
    await act(async () => {
      validation.resolve({ valid: true });
    });

    expect(mockCancelValidation).not.toHaveBeenCalled();
    expect(mockDisconnectBike).not.toHaveBeenCalled();
  });

  it('disconnects an unsaved setup connection when the hook unmounts', async () => {
    mockValidateBike.mockResolvedValue({ valid: true });

    const { result, unmount } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    await unmount();

    await waitFor(() => {
      expect(mockDisconnectBike).toHaveBeenCalledTimes(1);
    });

    expect(mockDisconnectBike).toHaveBeenCalledTimes(1);
  });

  it('cancels the validation and never connects the bike when the rider leaves while it is validating', async () => {
    const validation = Promise.withResolvers<GearValidationResult>();
    mockValidateBike.mockReturnValue(validation.promise);
    const { result, unmount } = await renderHook(() => useGearSetup('bike'));

    await act(() => {
      void result.current.selectDevice(bikeDevice as never);
    });
    await unmount();

    expect(mockCancelValidation).toHaveBeenCalledWith('bike-id');
    mockCancelValidation.mockClear();

    await act(async () => {
      validation.resolve({ valid: true });
    });

    expect(mockConnectBike).not.toHaveBeenCalled();
    // A connect that beat the cancellation left the bike connected.
    expect(mockCancelValidation).toHaveBeenCalledWith('bike-id');
  });

  it('disconnects the bike when the rider leaves while it is connecting', async () => {
    const connection = Promise.withResolvers<undefined>();
    mockValidateBike.mockResolvedValue({ valid: true });
    mockConnectBike.mockReturnValue(connection.promise);
    const { result, unmount } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      void result.current.selectDevice(bikeDevice as never);
    });
    expect(result.current.step).toBe('connecting');
    await unmount();

    await act(async () => {
      connection.resolve(undefined);
    });

    expect(mockDisconnectBike).toHaveBeenCalledTimes(1);
    expect(mockCancelValidation).not.toHaveBeenCalled();
  });
});

describe('save', () => {
  it('persists the bike after the signal is confirmed and keeps it connected', async () => {
    mockValidateBike.mockResolvedValue({ valid: true });
    const persistBike = jest.fn().mockResolvedValue(undefined);
    useSavedGearStore.setState({ persistBike } as never);

    const { result, unmount } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    await act(() => {
      useDeviceConnectionStore.setState({ latestBikeMetrics: { speed: 10, cadence: 80, power: 150 } });
    });

    await act(async () => {
      await result.current.save();
    });

    expect(persistBike).toHaveBeenCalledWith({ id: 'bike-id', name: 'Zipro Rave', type: 'bike' });

    await unmount();

    expect(mockDisconnectBike).not.toHaveBeenCalled();
  });

  it('does not save when signal not confirmed', async () => {
    mockValidateBike.mockResolvedValue({ valid: true });
    const persistBike = jest.fn().mockResolvedValue(undefined);
    useSavedGearStore.setState({ persistBike } as never);

    const { result } = await renderHook(() => useGearSetup('bike'));

    await act(async () => {
      await result.current.selectDevice(bikeDevice as never);
    });

    // do NOT trigger signal
    await act(async () => {
      await result.current.save();
    });

    expect(persistBike).not.toHaveBeenCalled();
  });
});
