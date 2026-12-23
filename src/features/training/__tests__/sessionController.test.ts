import * as deviceConnectionModule from '../hooks/useDeviceConnection';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useTrainingSessionStore } from '../../../store/trainingSessionStore';
import { BikeStatus } from '../../../services/ble/BikeAdapter';
import type { PersistedTrainingSession } from '../../../types/sessionPersistence';
import { TrainingPhase } from '../../../types/training';
import {
  finishSession,
  isDisconnectPauseSuppressed,
  pauseSession,
  resetSession,
  resumeSession,
  restoreSession,
  startSession,
  syncSessionFromBikeStatus,
} from '../sessionController';

/**
 * Regression suite for audit A06: manual pause must outrank bike telemetry.
 *
 * `syncSessionFromBikeStatus` is the seam under test. A user-initiated pause
 * (from a screen or the Watch remote, both of which call `pauseSession`) must
 * survive a bike `Started` event until the user explicitly resumes; a
 * bike-driven pause (via `freezeActiveSession`, reached here through
 * `syncSessionFromBikeStatus` itself) remains eligible for bike-driven resume.
 */

jest.mock('../../../services/db/trainingSessionRepository', () => ({
  getLastSampleSequence: jest.fn(() => 119),
}));

const interruptedRide: PersistedTrainingSession = {
  id: 'session-interrupted',
  status: 'paused',
  startedAtMs: 1,
  endedAtMs: null,
  elapsedSeconds: 120,
  totalDistanceMeters: 500,
  totalCaloriesKcal: 10,
  currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: 500 },
  savedBikeSnapshot: null,
  savedHrSnapshot: null,
  uploadState: null,
  createdAtMs: 1,
  updatedAtMs: 2,
};

function seedConnectedBike(): void {
  useDeviceConnectionStore.getState().setBikeAdapter({
    connect: jest.fn().mockResolvedValue(undefined),
    disconnect: jest.fn().mockResolvedValue(undefined),
    subscribeToMetrics: jest.fn(),
    setControlState: jest.fn().mockResolvedValue(undefined),
  });
}

describe('sessionController manual pause precedence (A06)', () => {
  beforeEach(() => {
    useDeviceConnectionStore.setState(useDeviceConnectionStore.getInitialState(), true);
    useTrainingSessionStore.getState().reset();
    seedConnectedBike();
  });

  it('keeps a manually paused session Paused when the bike reports Started', () => {
    startSession();
    pauseSession();
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Paused);

    syncSessionFromBikeStatus(BikeStatus.Started);

    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Paused);
  });

  it('auto-resumes an eligible bike-driven pause when the bike reports Started', () => {
    startSession();
    // Bike-driven pause: the bike itself reports Paused, not a user pause command.
    syncSessionFromBikeStatus(BikeStatus.Paused);
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Paused);

    syncSessionFromBikeStatus(BikeStatus.Started);

    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  });

  it('clears the manual-pause reason on explicit Resume, so a later bike-driven pause can auto-resume', () => {
    startSession();
    pauseSession();
    resumeSession();
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);

    // A fresh bike-driven pause after the explicit resume is not manual.
    syncSessionFromBikeStatus(BikeStatus.Paused);
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Paused);

    syncSessionFromBikeStatus(BikeStatus.Started);
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  });

  it('requires an explicit Resume after restoring an interrupted session before a bike Started event can resume it', () => {
    restoreSession(interruptedRide);
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Paused);

    syncSessionFromBikeStatus(BikeStatus.Started);
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Paused);

    resumeSession();
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  });
});

/**
 * Teardown and restore guards (audit A02).
 *
 * A ride can now be ended, retried and discarded from more than one place, so
 * the teardown must behave like every other command in this file: one owner,
 * one run, and a self-guard against being called from the wrong phase.
 */
describe('sessionController teardown and restore guards (A02)', () => {
  beforeEach(() => {
    useDeviceConnectionStore.setState(useDeviceConnectionStore.getInitialState(), true);
    useTrainingSessionStore.getState().reset();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('collapses overlapping teardowns into one instead of clearing disconnect suppression early', async () => {
    let releaseDisconnect: (() => void) | undefined;
    const disconnectGate = new Promise<void>((resolve) => {
      releaseDisconnect = resolve;
    });
    const disconnect = jest.fn().mockReturnValue(disconnectGate);
    useDeviceConnectionStore.getState().setBikeAdapter({
      connect: jest.fn().mockResolvedValue(undefined),
      disconnect,
      subscribeToMetrics: jest.fn(),
      setControlState: jest.fn().mockResolvedValue(undefined),
    });

    startSession();

    const first = resetSession();
    const second = resetSession();

    // Still tearing down: a bike drop here is deliberate, not an unexpected one.
    expect(isDisconnectPauseSuppressed()).toBe(true);

    releaseDisconnect?.();
    await Promise.all([first, second]);

    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(isDisconnectPauseSuppressed()).toBe(false);
    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  });

  it('disarms the native disconnect observers before the teardown waits on the bike', async () => {
    const releaseObservers = jest.spyOn(deviceConnectionModule, 'releaseDeviceDisconnectObservers');
    let releaseStop!: () => void;
    const setControlState = jest.fn().mockImplementation((status: BikeStatus) => {
      if (status !== BikeStatus.Stopped) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        releaseStop = resolve;
      });
    });
    const disconnect = jest.fn().mockResolvedValue(undefined);
    useDeviceConnectionStore.getState().setBikeAdapter({
      connect: jest.fn().mockResolvedValue(undefined),
      disconnect,
      subscribeToMetrics: jest.fn(),
      setControlState,
    });

    startSession();
    // Queue an FTMS Stop the bike will not answer yet, so the teardown parks in
    // awaitPendingFinishStop for the whole FINISH_STOP_COMMAND_TIMEOUT_MS.
    finishSession();

    const teardown = resetSession();

    // The suppressed window is already open and nothing has been disconnected
    // yet. Both observers must be gone by now: a device dropping anywhere in
    // this window belongs to the teardown, and handling it as an unexpected
    // drop would lift the suppression the teardown just applied.
    expect(isDisconnectPauseSuppressed()).toBe(true);
    expect(disconnect).not.toHaveBeenCalled();
    expect(releaseObservers).toHaveBeenCalledTimes(1);

    releaseStop();
    await teardown;

    expect(isDisconnectPauseSuppressed()).toBe(false);
  });

  it('refuses to restore an interrupted session over a ride that is already in memory', () => {
    seedConnectedBike();
    startSession();

    restoreSession(interruptedRide);

    expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
    expect(useTrainingSessionStore.getState().elapsedSeconds).toBe(0);
  });
});
