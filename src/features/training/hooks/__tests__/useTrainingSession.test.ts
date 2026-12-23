import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useTrainingSession } from '../useTrainingSession';
import type { FinishSessionOutcome } from '../../sessionController';
import { useTrainingSessionLifecycle } from '../useTrainingSessionLifecycle';
import * as deviceConnectionModule from '../useDeviceConnection';
import * as trainingSessionPersistenceModule from '../useTrainingSessionPersistenceLifecycle';
import { useDeviceConnectionStore } from '../../../../store/deviceConnectionStore';
import { useSavedGearStore } from '../../../../store/savedGearStore';
import { useTrainingSessionStore } from '../../../../store/trainingSessionStore';
import { BikeStatus } from '../../../../services/ble/BikeAdapter';
import { TrainingPhase } from '../../../../types/training';

const mockEngineStart = jest.fn();
const mockEngineStop = jest.fn();
const mockSetControlState = jest.fn();
const mockDisconnect = jest.fn().mockResolvedValue(undefined);
const mockHrDisconnect = jest.fn().mockResolvedValue(undefined);

// The root lifecycle also owns the wrist remote, so this suite loads the native
// bridge and the router. Neither is exercised here; ownership has its own suite.
jest.mock('watch-connectivity', () => ({
  isWatchConnectivityAvailable: false,
  WatchConnectivity: { addListener: jest.fn(() => ({ remove: jest.fn() })) },
}));

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() } }));

jest.mock('../../../../services/metronome/MetronomeEngine', () => ({
  MetronomeEngine: jest.fn().mockImplementation(() => ({
    start: mockEngineStart,
    stop: mockEngineStop,
    isRunning: jest.fn().mockReturnValue(false),
  })),
}));

/**
 * Renders the root-owned lifecycle alongside a screen consumer, the way the app
 * does: `useAppInitialization` mounts the lifecycle once, screens mount the
 * consumer. The consumer alone owns no engine and no observers.
 */
async function renderTrainingSession() {
  await renderHook(() => useTrainingSessionLifecycle());
  return renderHook(() => useTrainingSession());
}

describe('useTrainingSession', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetControlState.mockResolvedValue(undefined);
    useDeviceConnectionStore.setState(useDeviceConnectionStore.getInitialState(), true);
    useTrainingSessionStore.setState({
      phase: TrainingPhase.Idle,
      elapsedSeconds: 0,
      totalDistance: 0,
      totalCalories: 0,
      initialDistance: null,
      currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
    });
    useSavedGearStore.setState({
      savedBike: { id: 'bike-uuid', name: 'Zipro Rave', type: 'bike' },
      savedHrSource: { id: 'hr-uuid', name: 'Garmin HRM', type: 'hr' },
      hydrated: true,
      bikeReconnectState: 'connected',
      hrReconnectState: 'connected',
      bikeAutoReconnectSuppressed: false,
      hrAutoReconnectSuppressed: false,
    });

    useDeviceConnectionStore.getState().setBikeAdapter({
      connect: jest.fn().mockResolvedValue(undefined),
      disconnect: mockDisconnect,
      subscribeToMetrics: jest.fn(),
      setControlState: mockSetControlState,
    });

    useDeviceConnectionStore.getState().setHrAdapter({
      connect: jest.fn().mockResolvedValue(undefined),
      disconnect: mockHrDisconnect,
      subscribeToHeartRate: jest.fn(),
    });
  });

  it('should not echo control writes when syncing a bike-started status', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      useDeviceConnectionStore.getState().updateBikeMetrics({
        speed: 25,
        cadence: 80,
        power: 150,
        status: BikeStatus.Started,
      });
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Active);
    });

    expect(mockSetControlState).not.toHaveBeenCalled();
    expect(mockEngineStart).toHaveBeenCalledTimes(1);
  });

  it('should still send a control write for a user-initiated start', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    expect(result.current.phase).toBe(TrainingPhase.Active);
    expect(mockSetControlState).toHaveBeenCalledWith(BikeStatus.Started);
    expect(mockEngineStart).toHaveBeenCalledTimes(1);
  });

  it('should not start a session when the bike is not connected', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    useDeviceConnectionStore.getState().setBikeAdapter(null);

    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    expect(result.current.phase).toBe(TrainingPhase.Idle);
    expect(mockSetControlState).not.toHaveBeenCalled();
    expect(mockEngineStart).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalledWith('[sessionController] Cannot start session: bike not connected');

    warnSpy.mockRestore();
  });

  it('should not resume a paused session when the bike is not connected', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    useDeviceConnectionStore.getState().setBikeAdapter(null);

    const { result } = await renderTrainingSession();

    await act(() => {
      useTrainingSessionStore.setState({ phase: TrainingPhase.Paused });
    });

    expect(result.current.phase).toBe(TrainingPhase.Paused);

    await act(() => {
      result.current.resume();
    });

    expect(result.current.phase).toBe(TrainingPhase.Paused);
    expect(mockEngineStart).not.toHaveBeenCalled();
    expect(mockSetControlState).not.toHaveBeenCalledWith(BikeStatus.Started);
    expect(warnSpy).toHaveBeenCalledWith('[sessionController] Cannot resume session: bike not connected');

    warnSpy.mockRestore();
  });

  it('should stop the bike when finishing an active session', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    mockSetControlState.mockClear();
    mockEngineStop.mockClear();

    await act(() => {
      result.current.finish();
    });

    await waitFor(() => {
      expect(mockSetControlState).toHaveBeenCalledWith(BikeStatus.Stopped);
    });

    expect(result.current.phase).toBe(TrainingPhase.Finished);
    expect(mockEngineStop).toHaveBeenCalledTimes(1);
    expect(useDeviceConnectionStore.getState().bikeAdapter).not.toBeNull();
    expect(useDeviceConnectionStore.getState().hrAdapter).not.toBeNull();
  });

  it('should not disconnect bike or HR when finishing an active session', async () => {
    let resolveStop!: () => void;
    const stopPromise = new Promise<void>((resolve) => {
      resolveStop = resolve;
    });
    mockSetControlState.mockReturnValueOnce(stopPromise);

    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    mockSetControlState.mockClear();
    mockDisconnect.mockClear();

    await act(() => {
      result.current.finish();
    });

    expect(mockDisconnect).not.toHaveBeenCalled();
    expect(mockHrDisconnect).not.toHaveBeenCalled();

    resolveStop();

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Finished);
    });

    expect(mockDisconnect).not.toHaveBeenCalled();
    expect(mockHrDisconnect).not.toHaveBeenCalled();
    expect(useDeviceConnectionStore.getState().bikeAdapter).not.toBeNull();
  });

  it('should keep the bike adapter connected after finish so summary done can disconnect cleanly', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    mockSetControlState.mockClear();
    mockDisconnect.mockClear();
    mockHrDisconnect.mockClear();

    await act(() => {
      result.current.finish();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Finished);
    });

    expect(mockDisconnect).not.toHaveBeenCalled();
    expect(mockHrDisconnect).not.toHaveBeenCalled();
    expect(useDeviceConnectionStore.getState().bikeAdapter).not.toBeNull();
    expect(useDeviceConnectionStore.getState().hrAdapter).not.toBeNull();
  });

  it('should freeze (pause) the session when the bike reports Stopped while Active', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    await act(() => {
      useDeviceConnectionStore.getState().updateBikeMetrics({
        speed: 0,
        cadence: 0,
        power: 0,
        status: BikeStatus.Stopped,
      });
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Paused);
    });

    expect(mockDisconnect).not.toHaveBeenCalled();
  });

  it('should ignore a bike Stopped echo when already Paused', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    await act(() => {
      result.current.pause();
    });

    expect(result.current.phase).toBe(TrainingPhase.Paused);

    await act(() => {
      useDeviceConnectionStore.getState().updateBikeMetrics({
        speed: 0,
        cadence: 0,
        power: 0,
        status: BikeStatus.Stopped,
      });
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Paused);
    });

    expect(mockDisconnect).not.toHaveBeenCalled();
  });

  it('should freeze (pause) the session when the bike disconnects while Active', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    mockSetControlState.mockClear();
    mockEngineStop.mockClear();

    await act(() => {
      useDeviceConnectionStore.getState().clearBikeConnection();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Paused);
    });

    expect(mockSetControlState).not.toHaveBeenCalled();
    expect(mockEngineStop).toHaveBeenCalledTimes(1);
  });

  it('should freeze (pause) the session and mark the bike disconnected when telemetry goes stale while Active', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-04-14T12:00:00.000Z'));

    try {
      const { result } = await renderTrainingSession();

      await act(() => {
        useDeviceConnectionStore.getState().updateBikeMetrics({
          speed: 25,
          cadence: 80,
          power: 150,
        });
        result.current.start();
      });

      mockSetControlState.mockClear();
      mockEngineStop.mockClear();

      await act(() => {
        jest.advanceTimersByTime(5000);
        useTrainingSessionStore.setState({ elapsedSeconds: 5 });
      });

      expect(result.current.phase).toBe(TrainingPhase.Paused);
      expect(mockSetControlState).not.toHaveBeenCalled();
      expect(mockEngineStop).toHaveBeenCalledTimes(1);
      expect(mockDisconnect).toHaveBeenCalledTimes(1);
      expect(useDeviceConnectionStore.getState().bikeAdapter).toBeNull();
      expect(useSavedGearStore.getState().bikeReconnectState).toBe('disconnected');
      expect(useSavedGearStore.getState().bikeAutoReconnectSuppressed).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('should keep a paused session paused when the bike disconnects', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    await act(() => {
      result.current.pause();
    });

    mockSetControlState.mockClear();
    mockEngineStop.mockClear();

    await act(() => {
      useDeviceConnectionStore.getState().clearBikeConnection();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Paused);
    });

    expect(mockSetControlState).not.toHaveBeenCalled();
    expect(mockEngineStop).not.toHaveBeenCalled();
  });

  it('should send bike reset, disconnect devices, and reset the session', async () => {
    const disconnectAllSpy = jest.spyOn(deviceConnectionModule, 'disconnectAllDeviceConnections');
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    mockSetControlState.mockClear();
    mockEngineStop.mockClear();

    await act(async () => {
      await result.current.reset();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Idle);
    });

    // Exactly two: the deliberate early stop inside `resetSessionAndConnections`
    // (so an abandoned ride stops accumulating while the bike disconnects), then
    // the phase reaching Idle reconciling the engine. Stopping is idempotent, but
    // the count is pinned: dropping the early stop is a silent behaviour change.
    expect(mockEngineStop).toHaveBeenCalledTimes(2);
    expect(mockSetControlState).toHaveBeenCalledWith(BikeStatus.Reset);
    expect(disconnectAllSpy).toHaveBeenCalledWith({ updateReconnectState: true, suppressAutoReconnect: true });
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
    expect(mockHrDisconnect).toHaveBeenCalledTimes(1);
    expect(useDeviceConnectionStore.getState().bikeAdapter).toBeNull();
    expect(useDeviceConnectionStore.getState().hrAdapter).toBeNull();
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('disconnected');
    expect(useSavedGearStore.getState().hrReconnectState).toBe('disconnected');
    expect(useSavedGearStore.getState().bikeAutoReconnectSuppressed).toBe(true);
    expect(useSavedGearStore.getState().hrAutoReconnectSuppressed).toBe(true);

    disconnectAllSpy.mockRestore();
  });

  it('should not transiently pause when reset intentionally disconnects an active workout', async () => {
    const phaseTransitions: TrainingPhase[] = [];
    const unsubscribe = useTrainingSessionStore.subscribe((state, previousState) => {
      if (state.phase !== previousState.phase) {
        phaseTransitions.push(state.phase);
      }
    });

    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    await act(async () => {
      await result.current.reset();
    });

    expect(result.current.phase).toBe(TrainingPhase.Idle);
    expect(phaseTransitions).toEqual([TrainingPhase.Active, TrainingPhase.Idle]);

    unsubscribe();
  });

  it('should wait for the pending bike stop command before disconnecting on summary done', async () => {
    let resolveStop!: () => void;
    const stopPromise = new Promise<void>((resolve) => {
      resolveStop = resolve;
    });
    mockSetControlState.mockReturnValue(stopPromise);

    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    await act(() => {
      result.current.finish();
    });

    let resetPromise: Promise<void> | null = null;
    await act(async () => {
      resetPromise = result.current.reset();
    });

    expect(mockDisconnect).not.toHaveBeenCalled();

    resolveStop();

    await act(async () => {
      await resetPromise;
    });

    expect(mockSetControlState).toHaveBeenCalledWith(BikeStatus.Stopped);
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('disconnected');
    expect(useSavedGearStore.getState().bikeAutoReconnectSuppressed).toBe(true);
  });

  it('should send bike reset and disconnect when done is pressed from summary', async () => {
    const disconnectAllSpy = jest.spyOn(deviceConnectionModule, 'disconnectAllDeviceConnections');
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    await act(() => {
      result.current.finish();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Finished);
    });

    mockSetControlState.mockClear();
    mockDisconnect.mockClear();
    mockHrDisconnect.mockClear();

    await act(async () => {
      await result.current.reset();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Idle);
    });

    expect(mockSetControlState).toHaveBeenCalledWith(BikeStatus.Reset);
    expect(disconnectAllSpy).toHaveBeenCalledWith({ updateReconnectState: true, suppressAutoReconnect: true });
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
    expect(mockHrDisconnect).toHaveBeenCalledTimes(1);
    expect(useDeviceConnectionStore.getState().bikeAdapter).toBeNull();
    expect(useDeviceConnectionStore.getState().hrAdapter).toBeNull();
    expect(useDeviceConnectionStore.getState().latestBikeMetrics).toBeNull();
    expect(useSavedGearStore.getState().bikeReconnectState).toBe('disconnected');
    expect(useSavedGearStore.getState().hrReconnectState).toBe('disconnected');
    expect(useSavedGearStore.getState().bikeAutoReconnectSuppressed).toBe(true);
    expect(useSavedGearStore.getState().hrAutoReconnectSuppressed).toBe(true);

    disconnectAllSpy.mockRestore();
  });

  it('should finish, disconnect, reset, and return the active session id', async () => {
    const disconnectAllSpy = jest.spyOn(deviceConnectionModule, 'disconnectAllDeviceConnections');
    jest.spyOn(trainingSessionPersistenceModule, 'getActiveSessionId').mockReturnValue('session-22');

    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    let outcome: FinishSessionOutcome | undefined;
    await act(async () => {
      outcome = await result.current.finishAndDisconnect();
    });

    // The ride reached storage, so Finish reports a completed teardown with the
    // id the summary route needs (audit A02).
    expect(outcome).toEqual({ status: 'completed', sessionId: 'session-22' });
    expect(result.current.phase).toBe(TrainingPhase.Idle);
    expect(disconnectAllSpy).toHaveBeenCalledWith({ updateReconnectState: true, suppressAutoReconnect: true });
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
    expect(mockHrDisconnect).toHaveBeenCalledTimes(1);
    expect(useDeviceConnectionStore.getState().bikeAdapter).toBeNull();
    expect(useDeviceConnectionStore.getState().hrAdapter).toBeNull();
  });

  it('should stay finished if the bike disconnects after finish', async () => {
    const { result } = await renderTrainingSession();

    await act(() => {
      result.current.start();
    });

    await act(() => {
      result.current.finish();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Finished);
    });

    mockEngineStop.mockClear();

    await act(() => {
      useDeviceConnectionStore.getState().clearBikeConnection();
    });

    await waitFor(() => {
      expect(result.current.phase).toBe(TrainingPhase.Finished);
    });

    expect(mockEngineStop).not.toHaveBeenCalled();
  });

  it('should report nothing to show from finishAndDisconnect when idle', async () => {
    const { result } = await renderTrainingSession();

    let outcome: FinishSessionOutcome | undefined;
    await act(async () => {
      outcome = await result.current.finishAndDisconnect();
    });

    expect(outcome).toEqual({ status: 'completed', sessionId: null });
    expect(result.current.phase).toBe(TrainingPhase.Idle);
  });

  it('should avoid issuing a bike reset command when already idle', async () => {
    const { result } = await renderTrainingSession();

    await act(async () => {
      await result.current.reset();
    });

    expect(result.current.phase).toBe(TrainingPhase.Idle);
    expect(mockSetControlState).not.toHaveBeenCalled();
  });
});
