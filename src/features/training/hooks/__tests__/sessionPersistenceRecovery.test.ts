import { act, renderHook, waitFor } from '@testing-library/react-native';

import { getActiveSessionId, useTrainingSessionPersistenceLifecycle } from '../useTrainingSessionPersistenceLifecycle';
import { useInterruptedSession } from '../useInterruptedSession';
import {
  discardUnsavedSession,
  finishSessionAndDisconnect,
  resetSession,
  resumeSession,
  retryFinishSave,
  startSession,
  syncSessionFromBikeStatus,
  type DiscardSessionOutcome,
  type FinishSessionOutcome,
  type RestoreSessionOutcome,
} from '../../sessionController';
import { BikeStatus } from '../../../../services/ble/BikeAdapter';
import { useInterruptedSessionStore } from '../../../../store/interruptedSessionStore';
import { useSessionPersistenceStore } from '../../../../store/sessionPersistenceStore';
import { useDeviceConnectionStore } from '../../../../store/deviceConnectionStore';
import { useSavedGearStore } from '../../../../store/savedGearStore';
import { useTrainingSessionStore } from '../../../../store/trainingSessionStore';
import { useWatchStartStore } from '../../../../store/watchStartStore';
import type { PersistedTrainingSession } from '../../../../types/sessionPersistence';
import { TrainingPhase, type MetricSnapshot, type TrainingTickInput } from '../../../../types/training';
import * as trainingSessionRepository from '../../../../services/db/trainingSessionRepository';

jest.mock('../../../../services/db/trainingSessionRepository', () => ({
  appendSample: jest.fn(),
  createDraftSession: jest.fn(),
  discardDraftSession: jest.fn(),
  finalizeSession: jest.fn(),
  getLastSampleSequence: jest.fn(),
  getLatestOpenSession: jest.fn(),
  updateSessionStatus: jest.fn(),
}));

/**
 * Regression suite for audit A02: a completed ride must never be lost to a
 * silent write failure.
 *
 * The durable outcome is part of the session lifecycle, so these tests drive the
 * real `sessionController` commands with the real persistence subscriber mounted
 * and only the SQLite repository faked. What they assert is the contract between
 * the two: what is written, what the ride's persistence state says while it is
 * wrong, and what Finish is allowed to do when the write failed.
 */

const metrics: MetricSnapshot = {
  speed: 25,
  cadence: 80,
  power: 180,
  heartRate: 145,
  resistance: 7,
  distance: 525,
};

const interruptedRide: PersistedTrainingSession = {
  id: 'session-interrupted',
  status: 'paused',
  startedAtMs: 1,
  endedAtMs: null,
  elapsedSeconds: 999,
  totalDistanceMeters: 9000,
  totalCaloriesKcal: 400,
  currentMetrics: metrics,
  savedBikeSnapshot: null,
  savedHrSnapshot: null,
  uploadState: null,
  createdAtMs: 1,
  updatedAtMs: 2,
};

const tickInput: TrainingTickInput = {
  metrics,
  bikeTotalEnergyKcal: null,
  watchActiveKcal: null,
  hasLiveExternalHr: true,
  hasBikePower: false,
  hasBikeSpeed: false,
  hasBikeCadence: false,
  keytelInputs: null,
};

const mockCreateDraftSession = trainingSessionRepository.createDraftSession as jest.MockedFunction<
  typeof trainingSessionRepository.createDraftSession
>;
const mockAppendSample = trainingSessionRepository.appendSample as jest.MockedFunction<
  typeof trainingSessionRepository.appendSample
>;
const mockFinalizeSession = trainingSessionRepository.finalizeSession as jest.MockedFunction<
  typeof trainingSessionRepository.finalizeSession
>;
const mockDiscardDraftSession = trainingSessionRepository.discardDraftSession as jest.MockedFunction<
  typeof trainingSessionRepository.discardDraftSession
>;
const mockGetLastSampleSequence = trainingSessionRepository.getLastSampleSequence as jest.MockedFunction<
  typeof trainingSessionRepository.getLastSampleSequence
>;

const mockDisconnect = jest.fn().mockResolvedValue(undefined);

function seedConnectedBike(): void {
  useDeviceConnectionStore.getState().setBikeAdapter({
    connect: jest.fn().mockResolvedValue(undefined),
    disconnect: mockDisconnect,
    subscribeToMetrics: jest.fn(),
    setControlState: jest.fn().mockResolvedValue(undefined),
  });
}

async function mountPersistence() {
  return renderHook(() => useTrainingSessionPersistenceLifecycle());
}

async function rideOneSecond(): Promise<void> {
  await act(() => {
    useTrainingSessionStore.getState().tick(tickInput);
  });
}

/** Session id of the first draft write, which is the ride's stable identity. */
function firstDraftSessionId(): string {
  const sessionId = mockCreateDraftSession.mock.calls[0]?.[0].sessionId;
  expect(sessionId).toBeDefined();
  return sessionId as string;
}

describe('training session persistence failure recovery (A02)', () => {
  beforeEach(() => {
    // resetAllMocks, not clearAllMocks: these tests install throwing repository
    // implementations, and one test's injected disk failure must not leak into
    // the next one.
    jest.resetAllMocks();
    mockDisconnect.mockResolvedValue(undefined);
    useDeviceConnectionStore.setState(useDeviceConnectionStore.getInitialState(), true);
    useTrainingSessionStore.getState().reset();
    useSessionPersistenceStore.getState().clear();
    useWatchStartStore.setState(useWatchStartStore.getInitialState(), true);
    useSavedGearStore.setState({
      savedBike: { id: 'bike-1', name: 'Zipro Rave', type: 'bike' },
      savedHrSource: { id: 'hr-1', name: 'Garmin HRM', type: 'hr' },
      hydrated: true,
      bikeReconnectState: 'connected',
      hrReconnectState: 'connected',
      bikeAutoReconnectSuppressed: false,
      hrAutoReconnectSuppressed: false,
    });
    seedConnectedBike();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('saves a finished ride whose draft write failed at the start', async () => {
    mockCreateDraftSession.mockImplementationOnce(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    let outcome: FinishSessionOutcome | undefined;
    await act(async () => {
      outcome = await finishSessionAndDisconnect();
    });

    // The ride keeps its identity and is written under it at Finish, so the
    // failed draft costs the per-second samples, never the ride.
    const sessionId = firstDraftSessionId();
    expect(mockCreateDraftSession).toHaveBeenCalledTimes(2);
    expect(mockCreateDraftSession.mock.calls[1]?.[0].sessionId).toBe(sessionId);
    expect(mockFinalizeSession).toHaveBeenCalledWith(expect.objectContaining({ sessionId, elapsedSeconds: 1 }));
    expect(outcome).toEqual({ status: 'completed', sessionId });
  });

  it('reports the ride as at risk while it runs without a durable draft', async () => {
    mockCreateDraftSession.mockImplementationOnce(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });

    await waitFor(() => {
      expect(useSessionPersistenceStore.getState().status).toBe('atRisk');
    });
    expect(useSessionPersistenceStore.getState().sessionId).toBe(firstDraftSessionId());
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  });

  it('keeps a finished ride recoverable instead of resetting when the save fails', async () => {
    mockFinalizeSession.mockImplementation(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    let outcome: FinishSessionOutcome | undefined;
    await act(async () => {
      outcome = await finishSessionAndDisconnect();
    });

    expect(outcome?.status).toBe('unsaved');
    // The ride is still in memory, on the bike, and visible as unsaved: a failed
    // save must not look like a completed one.
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Finished);
    expect(useTrainingSessionStore.getState().elapsedSeconds).toBe(1);
    expect(useDeviceConnectionStore.getState().bikeAdapter).not.toBeNull();
    expect(mockDisconnect).not.toHaveBeenCalled();
    expect(useSessionPersistenceStore.getState().status).toBe('unsaved');
  });

  it('retries the save under the same identity without duplicating rows', async () => {
    mockFinalizeSession.mockImplementationOnce(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    await act(async () => {
      await finishSessionAndDisconnect();
    });
    expect(useSessionPersistenceStore.getState().status).toBe('unsaved');

    let retried: FinishSessionOutcome | undefined;
    await act(async () => {
      retried = await retryFinishSave();
    });

    const sessionId = firstDraftSessionId();
    expect(retried).toEqual({ status: 'completed', sessionId });
    // Same identity, one draft row, and the failed finalize simply repeated.
    expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    expect(mockFinalizeSession).toHaveBeenCalledTimes(2);
    expect(mockFinalizeSession.mock.calls[1]?.[0].sessionId).toBe(sessionId);
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
    expect(useSessionPersistenceStore.getState().status).toBe('idle');
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });

  it('drops a failed sample write without buffering it and still saves the ride', async () => {
    mockAppendSample.mockImplementationOnce(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });

    await rideOneSecond();
    await rideOneSecond();

    await waitFor(() => {
      expect(useSessionPersistenceStore.getState().droppedSampleCount).toBe(1);
    });
    // Bounded handling: the failed second is counted and abandoned, never retried
    // and never queued behind the live ride.
    expect(mockAppendSample).toHaveBeenCalledTimes(2);
    expect(mockAppendSample.mock.calls.map((call) => call[0].sequence)).toEqual([0, 1]);

    let outcome: FinishSessionOutcome | undefined;
    await act(async () => {
      outcome = await finishSessionAndDisconnect();
    });

    expect(outcome).toEqual({ status: 'completed', sessionId: firstDraftSessionId() });
    expect(mockFinalizeSession).toHaveBeenCalledWith(expect.objectContaining({ elapsedSeconds: 2 }));
  });

  it('drops an unsaved ride only when the user explicitly discards it', async () => {
    mockFinalizeSession.mockImplementation(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    await act(async () => {
      await finishSessionAndDisconnect();
    });
    expect(mockDiscardDraftSession).not.toHaveBeenCalled();

    await act(async () => {
      await discardUnsavedSession();
    });

    expect(mockDiscardDraftSession).toHaveBeenCalledWith(firstDraftSessionId());
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
    expect(useSessionPersistenceStore.getState().status).toBe('idle');
    expect(useDeviceConnectionStore.getState().bikeAdapter).toBeNull();
  });

  it('reports a normal ride as saved and clears the persistence state', async () => {
    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    expect(useSessionPersistenceStore.getState().status).toBe('recording');
    await rideOneSecond();

    let outcome: FinishSessionOutcome | undefined;
    await act(async () => {
      outcome = await finishSessionAndDisconnect();
    });

    expect(outcome).toEqual({ status: 'completed', sessionId: firstDraftSessionId() });
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
    expect(useSessionPersistenceStore.getState().status).toBe('idle');
    expect(mockDiscardDraftSession).not.toHaveBeenCalled();
  });

  it('does not claim a durable row before the draft write has landed', async () => {
    await mountPersistence();

    // Deliberately not wrapped in act(): the point is the state between the phase
    // transition and the queued write, which is exactly one microtask wide.
    startSession();

    expect(mockCreateDraftSession).not.toHaveBeenCalled();
    expect(useSessionPersistenceStore.getState().status).toBe('pending');
    expect(useSessionPersistenceStore.getState().sessionId).not.toBeNull();

    await waitFor(() => {
      expect(useSessionPersistenceStore.getState().status).toBe('recording');
    });
  });

  it('rescues a ride whose draft failed and whose finalize then failed too', async () => {
    mockCreateDraftSession.mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    mockFinalizeSession.mockImplementationOnce(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    let finished: FinishSessionOutcome | undefined;
    await act(async () => {
      finished = await finishSessionAndDisconnect();
    });
    expect(finished?.status).toBe('unsaved');

    let retried: FinishSessionOutcome | undefined;
    await act(async () => {
      retried = await retryFinishSave();
    });

    // The rescue row from the Finish attempt is the ride's only row: the retry
    // finds it and repeats just the finalize.
    const sessionId = firstDraftSessionId();
    expect(retried).toEqual({ status: 'completed', sessionId });
    expect(mockCreateDraftSession).toHaveBeenCalledTimes(2);
    expect(mockCreateDraftSession.mock.calls.every((call) => call[0].sessionId === sessionId)).toBe(true);
    expect(mockFinalizeSession).toHaveBeenCalledTimes(2);
    expect(mockFinalizeSession).toHaveBeenLastCalledWith(expect.objectContaining({ sessionId, elapsedSeconds: 1 }));
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  });

  it('writes the ride from the retry when storage was broken for the whole ride', async () => {
    mockCreateDraftSession
      .mockImplementationOnce(() => {
        throw new Error('disk full');
      })
      .mockImplementationOnce(() => {
        throw new Error('disk full');
      });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    let finished: FinishSessionOutcome | undefined;
    await act(async () => {
      finished = await finishSessionAndDisconnect();
    });
    expect(finished?.status).toBe('unsaved');
    expect(mockFinalizeSession).not.toHaveBeenCalled();

    let retried: FinishSessionOutcome | undefined;
    await act(async () => {
      retried = await retryFinishSave();
    });

    // Nothing durable ever existed, so this is the one path where the retry has
    // to create the row itself. It still does it under the original identity.
    const sessionId = firstDraftSessionId();
    expect(retried).toEqual({ status: 'completed', sessionId });
    expect(mockCreateDraftSession).toHaveBeenCalledTimes(3);
    expect(mockCreateDraftSession.mock.calls.every((call) => call[0].sessionId === sessionId)).toBe(true);
    expect(mockFinalizeSession).toHaveBeenCalledTimes(1);
    expect(mockFinalizeSession).toHaveBeenCalledWith(expect.objectContaining({ sessionId, elapsedSeconds: 1 }));
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  });

  it('refuses a new ride and a bike Started event while a finished ride is unsaved', async () => {
    mockFinalizeSession.mockImplementation(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    await act(async () => {
      await finishSessionAndDisconnect();
    });
    expect(useSessionPersistenceStore.getState().status).toBe('unsaved');

    // The bike is still connected, so both a tap on Start and a bike-reported
    // Started can arrive before the user has answered the recovery notice.
    await act(() => {
      startSession();
      syncSessionFromBikeStatus(BikeStatus.Started);
    });

    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Finished);
    expect(useTrainingSessionStore.getState().elapsedSeconds).toBe(1);
    expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    expect(useSessionPersistenceStore.getState().sessionId).toBe(firstDraftSessionId());
  });

  it('refuses to restore an interrupted ride into the unsaved window, identity included', async () => {
    mockFinalizeSession.mockImplementation(() => {
      throw new Error('disk full');
    });
    mockGetLastSampleSequence.mockReturnValue(11);

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    await act(async () => {
      await finishSessionAndDisconnect();
    });
    const sessionId = firstDraftSessionId();
    expect(getActiveSessionId()).toBe(sessionId);

    useInterruptedSessionStore.getState().setInterruptedSession(interruptedRide);

    const view = await renderHook(() => useInterruptedSession());

    let resumed: RestoreSessionOutcome | undefined;
    await act(() => {
      resumed = view.result.current.resumeInterruptedSession();
    });

    // A refused restore must leave nothing of the ride it refused behind: the
    // writes that follow still belong to the unsaved ride, not to this one.
    expect(resumed).toBe('refused');
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Finished);
    expect(useTrainingSessionStore.getState().elapsedSeconds).toBe(1);
    expect(getActiveSessionId()).toBe(sessionId);
    expect(useInterruptedSessionStore.getState().interruptedSession).not.toBeNull();

    useInterruptedSessionStore.getState().clear();
  });

  it('does no database read when a resume is refused', async () => {
    mockFinalizeSession.mockImplementation(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    await act(async () => {
      await finishSessionAndDisconnect();
    });

    useInterruptedSessionStore.getState().setInterruptedSession(interruptedRide);

    const view = await renderHook(() => useInterruptedSession());

    let resumed: RestoreSessionOutcome | undefined;
    await act(() => {
      resumed = view.result.current.resumeInterruptedSession();
    });

    // A refused resume must not touch storage at all: the guard has to come
    // before any database work, not just before the write that matters.
    expect(resumed).toBe('refused');
    expect(mockGetLastSampleSequence).not.toHaveBeenCalled();

    useInterruptedSessionStore.getState().clear();
  });

  it('does not let a throwing sample-sequence read escape a refused resume', async () => {
    mockFinalizeSession.mockImplementation(() => {
      throw new Error('disk full');
    });
    mockGetLastSampleSequence.mockImplementation(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    await act(async () => {
      await finishSessionAndDisconnect();
    });

    useInterruptedSessionStore.getState().setInterruptedSession(interruptedRide);

    const view = await renderHook(() => useInterruptedSession());

    // A resume that is refused must return `refused` and never even reach the
    // read that would throw: if it did, the throw would escape
    // `resumeInterruptedSession()` into the caller's press handler uncaught.
    let resumed: RestoreSessionOutcome | undefined;
    let caught: unknown;
    try {
      await act(() => {
        resumed = view.result.current.resumeInterruptedSession();
      });
    } catch (error: unknown) {
      caught = error;
    }

    expect(caught).toBeUndefined();
    expect(resumed).toBe('refused');

    useInterruptedSessionStore.getState().clear();
  });

  test('the interrupted ride can be resumed again when its last sample could not be read', async () => {
    mockGetLastSampleSequence.mockImplementationOnce(() => {
      throw new Error('database is locked');
    });
    mockGetLastSampleSequence.mockReturnValue(11);
    await mountPersistence();
    useInterruptedSessionStore.getState().setInterruptedSession(interruptedRide);
    const view = await renderHook(() => useInterruptedSession());

    await act(() => {
      expect(view.result.current.resumeInterruptedSession()).toBe('failed');
    });

    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
    expect(useWatchStartStore.getState().restoring).toBe(false);
    expect(getActiveSessionId()).toBeNull();
    expect(useInterruptedSessionStore.getState().interruptedSession).toEqual(interruptedRide);

    await act(() => {
      expect(view.result.current.resumeInterruptedSession()).toBe('restored');
    });
    await act(() => {
      resumeSession();
    });
    await rideOneSecond();

    expect(useInterruptedSessionStore.getState().interruptedSession).toBeNull();
    expect(mockAppendSample).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: interruptedRide.id, sequence: 12 }),
    );
    expect(mockDiscardDraftSession).not.toHaveBeenCalled();
  });

  test('the interrupted ride can be discarded again when its row could not be deleted', async () => {
    mockDiscardDraftSession.mockImplementationOnce(() => {
      throw new Error('database is locked');
    });
    useInterruptedSessionStore.getState().setInterruptedSession(interruptedRide);
    const view = await renderHook(() => useInterruptedSession());

    await act(() => {
      expect(view.result.current.discardInterruptedSession()).toBe(false);
    });

    expect(useInterruptedSessionStore.getState().interruptedSession).toEqual(interruptedRide);

    await act(() => {
      expect(view.result.current.discardInterruptedSession()).toBe(true);
    });

    expect(useInterruptedSessionStore.getState().interruptedSession).toBeNull();
    expect(mockDiscardDraftSession).toHaveBeenLastCalledWith(interruptedRide.id);
  });

  it('says so when an explicit discard could not remove the ride from storage', async () => {
    mockFinalizeSession.mockImplementation(() => {
      throw new Error('disk full');
    });
    mockDiscardDraftSession.mockImplementation(() => {
      throw new Error('disk full');
    });

    await mountPersistence();

    await act(() => {
      startSession();
    });
    await waitFor(() => {
      expect(mockCreateDraftSession).toHaveBeenCalledTimes(1);
    });
    await rideOneSecond();

    await act(async () => {
      await finishSessionAndDisconnect();
    });

    let discarded: DiscardSessionOutcome | undefined;
    await act(async () => {
      discarded = await discardUnsavedSession();
    });

    // The ride leaves memory either way, so the user is never trapped, but the
    // row survived and the caller has to be able to say that.
    expect(discarded).toEqual({ status: 'failed', message: 'disk full' });
    expect(mockDiscardDraftSession).toHaveBeenCalledWith(firstDraftSessionId());
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
    expect(useSessionPersistenceStore.getState().status).toBe('idle');
    expect(useDeviceConnectionStore.getState().bikeAdapter).toBeNull();
  });

  describe('restored ride that ends without Resume', () => {
    async function restoreInterruptedRide(): Promise<{ restoringWhenIdle?: boolean }> {
      mockGetLastSampleSequence.mockReturnValue(11);
      await mountPersistence();

      useInterruptedSessionStore.getState().setInterruptedSession(interruptedRide);
      const view = await renderHook(() => useInterruptedSession());
      await act(() => {
        view.result.current.resumeInterruptedSession();
      });
      expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Paused);
      expect(useWatchStartStore.getState().restoring).toBe(true);

      const observed: { restoringWhenIdle?: boolean } = {};
      const unsubscribe = useTrainingSessionStore.subscribe((session) => {
        if (session.phase === TrainingPhase.Idle) {
          observed.restoringWhenIdle = useWatchStartStore.getState().restoring;
          unsubscribe();
        }
      });
      return observed;
    }

    async function finishWithFailedSave(): Promise<void> {
      mockFinalizeSession.mockImplementationOnce(() => {
        throw new Error('disk full');
      });
      await act(async () => {
        const outcome = await finishSessionAndDisconnect();
        expect(outcome.status).toBe('unsaved');
      });
    }

    test('the next ride offers Start when Finish saved the ride', async () => {
      const observed = await restoreInterruptedRide();

      await act(async () => {
        const outcome = await finishSessionAndDisconnect();
        expect(outcome).toEqual({ status: 'completed', sessionId: interruptedRide.id });
      });

      expect(observed.restoringWhenIdle).toBe(false);
    });

    test('the next ride offers Start when a retry saved the ride', async () => {
      const observed = await restoreInterruptedRide();
      await finishWithFailedSave();

      await act(async () => {
        const outcome = await retryFinishSave();
        expect(outcome).toEqual({ status: 'completed', sessionId: interruptedRide.id });
      });

      expect(observed.restoringWhenIdle).toBe(false);
    });

    test('the next ride offers Start when the unsaved ride was discarded', async () => {
      const observed = await restoreInterruptedRide();
      await finishWithFailedSave();

      await act(async () => {
        const outcome = await discardUnsavedSession();
        expect(outcome).toEqual({ status: 'discarded' });
      });

      expect(observed.restoringWhenIdle).toBe(false);
    });

    test('the next ride offers Start when the discard could not delete the row', async () => {
      const observed = await restoreInterruptedRide();
      await finishWithFailedSave();
      mockDiscardDraftSession.mockImplementationOnce(() => {
        throw new Error('disk full');
      });

      await act(async () => {
        const outcome = await discardUnsavedSession();
        expect(outcome).toEqual({ status: 'failed', message: 'disk full' });
      });

      expect(observed.restoringWhenIdle).toBe(false);
    });

    test('the next ride offers Start when the paused ride was reset', async () => {
      const observed = await restoreInterruptedRide();

      await act(async () => {
        await resetSession();
      });

      expect(observed.restoringWhenIdle).toBe(false);
    });

    test('the next ride can start when a store subscriber throws during the disconnect', async () => {
      const observed = await restoreInterruptedRide();
      const disconnectStrap = jest.fn().mockResolvedValue(undefined);
      useDeviceConnectionStore.getState().setHrAdapter({
        connect: jest.fn().mockResolvedValue(undefined),
        disconnect: disconnectStrap,
        subscribeToHeartRate: jest.fn(),
      });
      const unsubscribe = useDeviceConnectionStore.subscribe((devices) => {
        if (devices.bikeAdapter === null) {
          throw new Error('store subscriber failed');
        }
      });

      let outcome: FinishSessionOutcome | undefined;
      try {
        await act(async () => {
          outcome = await finishSessionAndDisconnect();
        });
      } finally {
        unsubscribe();
      }

      expect(outcome).toEqual({ status: 'completed', sessionId: interruptedRide.id });
      expect(mockDisconnect).toHaveBeenCalled();
      expect(disconnectStrap).toHaveBeenCalled();
      expect(useDeviceConnectionStore.getState().bikeAdapter).toBeNull();
      expect(useDeviceConnectionStore.getState().hrAdapter).toBeNull();
      expect(observed.restoringWhenIdle).toBe(false);
      seedConnectedBike();
      await act(() => {
        startSession();
      });
      expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
    });
  });
});
