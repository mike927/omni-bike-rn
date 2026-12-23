import { renderHook } from '@testing-library/react-native';

import { useInterruptedSessionRecoveryLifecycle } from '../useInterruptedSessionRecoveryLifecycle';
import { useInterruptedSessionStore } from '../../../../store/interruptedSessionStore';
import { useTrainingSessionStore } from '../../../../store/trainingSessionStore';
import { TrainingPhase } from '../../../../types/training';
import * as trainingSessionRepository from '../../../../services/db/trainingSessionRepository';

jest.mock('../../../../services/db/trainingSessionRepository', () => ({
  finalizeStaleOpenSessions: jest.fn(),
  getLatestOpenSession: jest.fn(),
  normalizeRecoveredSessionToPaused: jest.fn(),
}));

describe('useInterruptedSessionRecoveryLifecycle', () => {
  const mockFinalizeStaleOpenSessions = trainingSessionRepository.finalizeStaleOpenSessions as jest.MockedFunction<
    typeof trainingSessionRepository.finalizeStaleOpenSessions
  >;
  const mockGetLatestOpenSession = trainingSessionRepository.getLatestOpenSession as jest.MockedFunction<
    typeof trainingSessionRepository.getLatestOpenSession
  >;
  const mockNormalizeRecoveredSessionToPaused =
    trainingSessionRepository.normalizeRecoveredSessionToPaused as jest.MockedFunction<
      typeof trainingSessionRepository.normalizeRecoveredSessionToPaused
    >;

  beforeEach(() => {
    jest.clearAllMocks();
    useInterruptedSessionStore.getState().clear();
    useTrainingSessionStore.setState({
      phase: TrainingPhase.Idle,
      elapsedSeconds: 0,
      totalDistance: 0,
      totalCalories: 0,
      initialDistance: null,
      bikeCaloriesOffset: null,
      lastBikeTotalEnergyKcal: null,
      lastBikeDistance: null,
      lastCalorieSourceMode: 'none',
      currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
    });
    mockFinalizeStaleOpenSessions.mockReturnValue([]);
    mockGetLatestOpenSession.mockReturnValue(null);
    mockNormalizeRecoveredSessionToPaused.mockReturnValue(null);
  });

  it('runs the stale-session sweep when enabled', async () => {
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1234);

    await renderHook(() => useInterruptedSessionRecoveryLifecycle(true));

    expect(mockFinalizeStaleOpenSessions).toHaveBeenCalledWith(1234, 24 * 60 * 60 * 1000);

    nowSpy.mockRestore();
  });

  it('stores the latest paused interrupted session for Home recovery', async () => {
    mockGetLatestOpenSession.mockReturnValue({
      id: 'session-1',
      status: 'paused',
      startedAtMs: 100,
      endedAtMs: null,
      elapsedSeconds: 90,
      totalDistanceMeters: 2000,
      totalCaloriesKcal: 40,
      currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: 2000 },
      savedBikeSnapshot: null,
      savedHrSnapshot: null,
      uploadState: null,
      createdAtMs: 100,
      updatedAtMs: 300,
    });

    await renderHook(() => useInterruptedSessionRecoveryLifecycle(true));

    expect(useInterruptedSessionStore.getState().interruptedSession?.id).toBe('session-1');
  });

  it('normalizes recovered active sessions before exposing them', async () => {
    mockGetLatestOpenSession.mockReturnValue({
      id: 'session-active',
      status: 'active',
      startedAtMs: 100,
      endedAtMs: null,
      elapsedSeconds: 90,
      totalDistanceMeters: 2000,
      totalCaloriesKcal: 40,
      currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: 2000 },
      savedBikeSnapshot: null,
      savedHrSnapshot: null,
      uploadState: null,
      createdAtMs: 100,
      updatedAtMs: 300,
    });
    mockNormalizeRecoveredSessionToPaused.mockReturnValue({
      id: 'session-active',
      status: 'paused',
      startedAtMs: 100,
      endedAtMs: null,
      elapsedSeconds: 90,
      totalDistanceMeters: 2000,
      totalCaloriesKcal: 40,
      currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: 2000 },
      savedBikeSnapshot: null,
      savedHrSnapshot: null,
      uploadState: null,
      createdAtMs: 100,
      updatedAtMs: 300,
    });

    await renderHook(() => useInterruptedSessionRecoveryLifecycle(true));

    expect(mockNormalizeRecoveredSessionToPaused).toHaveBeenCalledWith('session-active');
    expect(useInterruptedSessionStore.getState().interruptedSession?.status).toBe('paused');
  });

  it('skips recovery when an in-memory session is already active', async () => {
    useTrainingSessionStore.setState({ phase: TrainingPhase.Active });

    await renderHook(() => useInterruptedSessionRecoveryLifecycle(true));

    expect(mockFinalizeStaleOpenSessions).not.toHaveBeenCalled();
    expect(mockGetLatestOpenSession).not.toHaveBeenCalled();
  });

  it('degrades gracefully (no throw) when a recovery DB read fails on launch', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockFinalizeStaleOpenSessions.mockImplementation(() => {
      throw new Error('corrupt open-session row');
    });
    useInterruptedSessionStore.getState().setInterruptedSession({
      id: 'stale',
      status: 'paused',
      startedAtMs: 100,
      endedAtMs: null,
      elapsedSeconds: 10,
      totalDistanceMeters: 0,
      totalCaloriesKcal: 0,
      currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
      savedBikeSnapshot: null,
      savedHrSnapshot: null,
      uploadState: null,
      createdAtMs: 100,
      updatedAtMs: 100,
    });

    await expect(renderHook(() => useInterruptedSessionRecoveryLifecycle(true))).resolves.toBeDefined();
    expect(useInterruptedSessionStore.getState().interruptedSession).toBeNull();
    expect(errorSpy).toHaveBeenCalled();

    errorSpy.mockRestore();
  });
});
