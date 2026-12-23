import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { WatchConnectivity } from 'watch-connectivity';
import { useAutoReconnectLifecycle } from '../../../gear/hooks/useAutoReconnectLifecycle';
import { useWatchHrLifecycle } from '../../../gear/hooks/useWatchHrLifecycle';
import { retryBikeConnection } from '../../../gear/reconnectController';
import { BikeStatus, type BikeMetrics } from '../../../../services/ble/BikeAdapter';
import { useWatchRideLinkStore } from '../../../../store/watchRideLinkStore';
import { useDeviceConnectionStore } from '../../../../store/deviceConnectionStore';
import { useHrSourceStore } from '../../../../store/hrSourceStore';
import { useSavedGearStore } from '../../../../store/savedGearStore';
import { useTrainingSessionStore } from '../../../../store/trainingSessionStore';
import { TrainingPhase } from '../../../../types/training';
import {
  finishSessionAndDisconnect,
  resetSession,
  RIDE_START_HEART_RATE_WAIT_MS,
  startSession,
} from '../../sessionController';
import { useWatchStartStore } from '../../../../store/watchStartStore';
import { useTrainingSessionLifecycle } from '../useTrainingSessionLifecycle';
import { useTrainingSessionPersistenceLifecycle } from '../useTrainingSessionPersistenceLifecycle';

const mockBikeMetrics = jest.fn((_: (metrics: BikeMetrics) => void) => ({ remove: jest.fn() }));
const mockBikeControl = jest.fn().mockResolvedValue(undefined);
const mockBikeDisconnect = jest.fn().mockResolvedValue(undefined);

jest.mock('watch-connectivity', () => ({
  isWatchConnectivityAvailable: true,
  WatchConnectivity: {
    activate: jest.fn().mockResolvedValue(undefined),
    requestRide: jest.fn(),
    controlRide: jest.fn().mockResolvedValue(undefined),
    addListener: jest.fn(),
  },
}));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.requireActual('node:crypto').randomUUID }));
jest.mock('../../../../services/ble/bleClient', () => ({
  bleManager: { onDeviceDisconnected: jest.fn(() => ({ remove: jest.fn() })) },
}));
jest.mock('../../../../services/ble/ZiproRaveAdapter', () => ({
  ZiproRaveAdapter: jest.fn().mockImplementation(() => ({
    connect: jest.fn().mockResolvedValue(undefined),
    disconnect: mockBikeDisconnect,
    setControlState: mockBikeControl,
    subscribeToMetrics: mockBikeMetrics,
  })),
}));
jest.mock('../../../../services/db/trainingSessionRepository', () => ({
  appendSample: jest.fn(),
  createDraftSession: jest.fn(),
  discardDraftSession: jest.fn(),
  finalizeSession: jest.fn(),
  updateSessionStatus: jest.fn(),
}));

afterEach(() => {
  jest.useRealTimers();
});

it('starts a new Watch workout with fresh heart rate after finishing and reconnecting the same trainer', async () => {
  jest.useFakeTimers();
  AppState.currentState = 'active';
  useSavedGearStore.setState({
    savedBike: { id: 'trainer', name: 'Rave', type: 'bike' },
    savedHrSource: null,
    hydrated: true,
  });
  useHrSourceStore.setState({ primary: 'watch', hydrated: true });

  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  jest.mocked(WatchConnectivity.addListener).mockImplementation((event, listener) => {
    const handler = listener as (payload: unknown) => void;
    const handlers = listeners.get(event) ?? new Set();
    handlers.add(handler);
    listeners.set(event, handlers);
    return { remove: () => handlers.delete(handler) };
  });
  const emit = (event: string, payload: unknown) => {
    for (const listener of [...(listeners.get(event) ?? [])]) {
      listener(payload);
    }
  };
  const request = jest.mocked(WatchConnectivity.requestRide);
  const startedAttempts: string[] = [];
  let reachable = true;
  request.mockImplementation(async (operation, attemptId, rideId) => {
    if (!reachable) {
      return { status: 'unreachable' };
    }
    switch (operation) {
      case 'check':
        return { status: 'ready' };
      case 'start':
        startedAttempts.push(attemptId);
        return { status: 'collecting', attemptId };
      case 'confirm':
        return { status: 'confirmed', attemptId, bpm: startedAttempts.length === 1 ? 132 : 145 };
      case 'active':
        return { status: 'active', attemptId, rideId };
      case 'query':
        return { status: 'ended' };
    }
  });

  await renderHook(() => {
    useAutoReconnectLifecycle();
    useTrainingSessionLifecycle();
    useTrainingSessionPersistenceLifecycle();
    useWatchHrLifecycle();
  });
  expect(useSavedGearStore.getState().bikeReconnectState).toBe('connected');
  await act(async () => {
    startSession();
    await jest.advanceTimersByTimeAsync(0);
  });

  const firstAttempt = startedAttempts[0];
  const firstAdapter = useDeviceConnectionStore.getState().bikeAdapter;
  const firstMetrics = mockBikeMetrics.mock.calls[0]?.[0];
  expect(useWatchStartStore.getState().start).toMatchObject({ kind: 'checking', origin: 'phone' });
  expect(firstAttempt).toBeDefined();
  expect(firstMetrics).toBeDefined();
  await act(async () => {
    emit('onWatchRideProof', { attemptId: firstAttempt });
    await jest.advanceTimersByTimeAsync(0);
    firstMetrics?.({ speed: 10, cadence: 60, status: BikeStatus.Started, statusEventSequence: 1 });
  });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  const firstRideId = useWatchRideLinkStore.getState().link?.rideId;
  expect(firstRideId).toBeDefined();
  expect(useTrainingSessionStore.getState().currentMetrics.heartRate).toBe(132);

  await act(async () => {
    await expect(finishSessionAndDisconnect()).resolves.toEqual({ status: 'completed', sessionId: firstRideId });
  });
  expect(mockBikeControl.mock.calls).toEqual([[BikeStatus.Started], [BikeStatus.Stopped], [BikeStatus.Reset]]);
  expect(mockBikeDisconnect).toHaveBeenCalledTimes(1);
  expect(mockBikeDisconnect.mock.invocationCallOrder[0]).toBeGreaterThan(
    Math.max(...mockBikeControl.mock.invocationCallOrder),
  );
  expect(jest.mocked(WatchConnectivity.controlRide).mock.calls.filter(([command]) => command === 'stop')).toEqual([
    ['stop', firstAttempt],
  ]);
  expect(useDeviceConnectionStore.getState().bikeAdapter).toBeNull();
  expect(useSavedGearStore.getState().bikeReconnectState).toBe('disconnected');
  expect(useWatchRideLinkStore.getState().link).toBeNull();

  reachable = false;
  await act(async () => {
    retryBikeConnection();
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(useSavedGearStore.getState().bikeReconnectState).toBe('connected');
  expect(useDeviceConnectionStore.getState().bikeAdapter).not.toBe(firstAdapter);

  await act(async () => {
    startSession();
    await jest.advanceTimersByTimeAsync(0);
    firstMetrics?.({ speed: 0, cadence: 0, status: BikeStatus.Reset, statusEventSequence: 2 });
    await jest.advanceTimersByTimeAsync(RIDE_START_HEART_RATE_WAIT_MS - 1);
  });
  expect(useWatchStartStore.getState().start).toMatchObject({ kind: 'checking', status: 'waiting-for-watch' });
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  expect(mockBikeControl).toHaveBeenCalledTimes(3);

  // The Watch is still asleep when the wait runs out: the ride starts without heart rate.
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1);
    mockBikeMetrics.mock.calls[1]?.[0]({ speed: 10, cadence: 60, status: BikeStatus.Started, statusEventSequence: 1 });
  });
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  expect(mockBikeControl).toHaveBeenLastCalledWith(BikeStatus.Started);
  expect(mockBikeControl).toHaveBeenCalledTimes(4);
  expect(useWatchRideLinkStore.getState().link).toBeNull();

  await act(async () => {
    reachable = true;
    emit('onReachabilityChange', { reachable });
    await jest.advanceTimersByTimeAsync(0);
  });
  const secondAttempt = startedAttempts[1];
  expect(startedAttempts).toHaveLength(2);
  expect(secondAttempt).not.toBe(firstAttempt);

  await act(async () => {
    emit('onWatchRideProof', { attemptId: firstAttempt });
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(useWatchRideLinkStore.getState().link).toBeNull();
  expect(request).not.toHaveBeenCalledWith('confirm', secondAttempt, '');

  // The late proof attaches heart rate to the running ride without a second bike Start.
  await act(async () => {
    emit('onWatchRideProof', { attemptId: secondAttempt });
    await jest.advanceTimersByTimeAsync(0);
    emit('onWatchHr', { attemptId: firstAttempt, hr: 200 });
  });
  expect(mockBikeControl).toHaveBeenCalledTimes(4);
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  expect(useWatchRideLinkStore.getState().link).toMatchObject({ attemptId: secondAttempt, status: 'active' });
  expect(useWatchRideLinkStore.getState().link?.rideId).not.toBe(firstRideId);
  expect(useDeviceConnectionStore.getState().latestAppleWatchHr).toBe(145);

  await act(async () => {
    mockBikeMetrics.mock.calls[1]?.[0]({ speed: 10, cadence: 60, status: BikeStatus.Started, statusEventSequence: 2 });
    emit('onWatchHr', { attemptId: secondAttempt, hr: 150 });
    await jest.advanceTimersByTimeAsync(1_000);
  });
  expect(useTrainingSessionStore.getState().currentMetrics.heartRate).toBe(150);

  await act(async () => {
    await resetSession();
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(
    jest.mocked(WatchConnectivity.controlRide).mock.calls.filter(([, attemptId]) => attemptId === secondAttempt),
  ).toEqual([['stop', secondAttempt]]);
  expect(useWatchRideLinkStore.getState().link).toBeNull();
});
