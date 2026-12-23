import { AppState } from 'react-native';
import { BikeStatus } from '../../../services/ble/BikeAdapter';
import { getEffectiveHrSource } from '../../../services/hr/useEffectiveHrSource';
import {
  announceWatchRide,
  prepareWatchRide,
  queryWatchRide,
  stopWatchRideAttempt,
  WatchRideCheckError,
  type PreparedWatchRide,
} from '../../../services/watch/watchRideStart';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useHrSourceStore } from '../../../store/hrSourceStore';
import { useTrainingSessionStore } from '../../../store/trainingSessionStore';
import { TrainingPhase } from '../../../types/training';
import {
  cancelWatchStart,
  onPhoneBackgrounded,
  reconcileWatchContact,
  resumeSession,
  RIDE_START_HEART_RATE_WAIT_MS,
  startSession,
  syncSessionFromBikeStatus,
  useWatchStartState,
} from '../sessionController';

jest.mock('watch-connectivity', () => ({ isWatchConnectivityAvailable: true }));
jest.mock('../../../services/watch/watchRideStart', () => ({
  WatchRideCheckError: jest.requireActual('../../../services/watch/watchRideStart').WatchRideCheckError,
  announceWatchRide: jest.fn().mockResolvedValue(undefined),
  prepareWatchRide: jest.fn(),
  queryWatchRide: jest.fn(),
  stopWatchRideAttempt: jest.fn(),
  useWatchRideLink: { getState: () => ({ link: null }) },
}));

const setControlState = jest.fn().mockResolvedValue(undefined);

afterEach(() => {
  jest.useRealTimers();
});

beforeEach(() => {
  cancelWatchStart();
  jest.clearAllMocks();
  useTrainingSessionStore.getState().reset();
  useDeviceConnectionStore.setState(useDeviceConnectionStore.getInitialState(), true);
  useHrSourceStore.setState({ primary: 'watch', hydrated: true });
  useDeviceConnectionStore.getState().setBikeAdapter({
    connect: jest.fn(),
    disconnect: jest.fn(),
    subscribeToMetrics: jest.fn(),
    setControlState,
  });
  AppState.currentState = 'active';
  syncSessionFromBikeStatus(BikeStatus.Stopped);
});

it('keeps the ride idle when the trainer stops during a phone-origin watch check', async () => {
  jest.mocked(prepareWatchRide).mockImplementation(
    (attemptId) =>
      new Promise((resolve) => {
        queueMicrotask(() =>
          resolve({
            attemptId,
            bpm: 132,
            handoffDeadline: performance.now() + 1_000,
            commitDeadline: performance.now() + 500,
          }),
        );
      }),
  );

  startSession();
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  syncSessionFromBikeStatus(BikeStatus.Stopped);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));

  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  expect(setControlState).not.toHaveBeenCalled();
  expect(stopWatchRideAttempt).toHaveBeenCalled();
});

it('starts exactly once after a matching Watch attempt confirms live HR', async () => {
  jest.mocked(prepareWatchRide).mockImplementation(async (attemptId) => ({
    attemptId,
    bpm: 132,
    commitDeadline: performance.now() + 500,
    handoffDeadline: performance.now() + 1_000,
  }));
  startSession();
  startSession();
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  expect(setControlState).not.toHaveBeenCalled();

  await new Promise<void>((resolve) => setTimeout(resolve, 0));

  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  expect(useDeviceConnectionStore.getState().latestAppleWatchHr).toBe(132);
  expect(setControlState).toHaveBeenCalledWith(BikeStatus.Started);
  expect(setControlState).toHaveBeenCalledTimes(1);
  expect(announceWatchRide).toHaveBeenCalledTimes(1);
});

it('waits a bounded time for heart rate, then starts without it and attaches a late proof', async () => {
  jest.useFakeTimers();
  const watch: { prove?: (ride: PreparedWatchRide) => void } = {};
  jest.mocked(prepareWatchRide).mockImplementation(
    (attemptId) =>
      new Promise((resolve) => {
        watch.prove = (ride) => resolve({ ...ride, attemptId });
      }),
  );

  startSession();
  await jest.advanceTimersByTimeAsync(RIDE_START_HEART_RATE_WAIT_MS - 1);
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  expect(setControlState).not.toHaveBeenCalled();

  await jest.advanceTimersByTimeAsync(1);
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  expect(setControlState).toHaveBeenCalledWith(BikeStatus.Started);
  expect(getEffectiveHrSource()).toBe('watch');
  expect(announceWatchRide).not.toHaveBeenCalled();

  watch.prove?.({
    attemptId: '',
    bpm: 128,
    commitDeadline: performance.now() + 5_000,
    handoffDeadline: performance.now() + 10_000,
  });
  await jest.advanceTimersByTimeAsync(0);

  expect(announceWatchRide).toHaveBeenCalledTimes(1);
  expect(useDeviceConnectionStore.getState().latestAppleWatchHr).toBe(128);
  expect(setControlState).toHaveBeenCalledTimes(1);
  expect(useWatchStartState.getState().start).toEqual({ kind: 'idle' });
});

it('keeps the late heart-rate attach alive when the phone goes to the background', async () => {
  jest.useFakeTimers();
  const watch: { prove?: (ride: PreparedWatchRide) => void } = {};
  jest.mocked(prepareWatchRide).mockImplementation(
    (attemptId) =>
      new Promise((resolve) => {
        watch.prove = (ride) => resolve({ ...ride, attemptId });
      }),
  );

  startSession();
  await jest.advanceTimersByTimeAsync(RIDE_START_HEART_RATE_WAIT_MS);
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);

  AppState.currentState = 'background';
  onPhoneBackgrounded();
  watch.prove?.({
    attemptId: '',
    bpm: 121,
    commitDeadline: performance.now() + 5_000,
    handoffDeadline: performance.now() + 10_000,
  });
  await jest.advanceTimersByTimeAsync(0);

  expect(stopWatchRideAttempt).not.toHaveBeenCalled();
  expect(announceWatchRide).toHaveBeenCalledTimes(1);
  expect(useDeviceConnectionStore.getState().latestAppleWatchHr).toBe(121);
  expect(setControlState).toHaveBeenCalledTimes(1);
});

it('ends a start that has not started the ride when the phone goes to the background', async () => {
  watchThatNeverAnswers();

  startSession();
  AppState.currentState = 'background';
  onPhoneBackgrounded();

  expect(stopWatchRideAttempt).toHaveBeenCalled();
  expect(useWatchStartState.getState().start).toEqual({ kind: 'idle' });
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
});

it('shows the in-ride notice, not a quiet ride, when the start fails unexpectedly', async () => {
  jest.mocked(prepareWatchRide).mockRejectedValue(new Error('native module threw'));

  startSession();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));

  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  expect(useTrainingSessionStore.getState().withoutHeartRate).toBe(false);
  expect(useWatchStartState.getState().start).toEqual({ kind: 'failed', origin: 'phone', status: 'failed' });
});

it('starts at once without heart rate when the Watch check fails, keeping the reason for the ride', async () => {
  jest.mocked(prepareWatchRide).mockRejectedValue(new WatchRideCheckError('no-heart-rate'));

  startSession();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));

  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  expect(setControlState).toHaveBeenCalledWith(BikeStatus.Started);
  expect(setControlState).toHaveBeenCalledTimes(1);
  expect(stopWatchRideAttempt).toHaveBeenCalled();
  expect(announceWatchRide).not.toHaveBeenCalled();
  expect(getEffectiveHrSource()).toBe('watch');
  expect(useWatchStartState.getState().start).toEqual({ kind: 'failed', origin: 'phone', status: 'no-heart-rate' });
});

function watchThatNeverAnswers(): { fail: (status: WatchRideCheckError['status']) => void } {
  const watch: { fail: (status: WatchRideCheckError['status']) => void } = { fail: () => undefined };
  jest.mocked(prepareWatchRide).mockImplementation(
    () =>
      new Promise((_resolve, reject) => {
        watch.fail = (status) => reject(new WatchRideCheckError(status));
      }),
  );
  return watch;
}

it('keeps the ride idle when the start is cancelled during the heart-rate wait', async () => {
  jest.useFakeTimers();
  watchThatNeverAnswers();

  startSession();
  cancelWatchStart();
  await jest.advanceTimersByTimeAsync(RIDE_START_HEART_RATE_WAIT_MS * 2);

  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Idle);
  expect(setControlState).not.toHaveBeenCalled();
});

it('turns heart rate off quietly when the Watch never answers after the ride started', async () => {
  jest.useFakeTimers();
  const watch = watchThatNeverAnswers();

  startSession();
  await jest.advanceTimersByTimeAsync(RIDE_START_HEART_RATE_WAIT_MS);
  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);

  watch.fail('unreachable');
  await jest.advanceTimersByTimeAsync(0);

  expect(useTrainingSessionStore.getState().withoutHeartRate).toBe(true);
  expect(getEffectiveHrSource()).toBeNull();
  expect(useWatchStartState.getState().start).toEqual({ kind: 'idle' });
  expect(stopWatchRideAttempt).toHaveBeenCalled();
});

it('starts a trainer-origin ride after the wait without writing FTMS Start', async () => {
  jest.useFakeTimers();
  watchThatNeverAnswers();
  syncSessionFromBikeStatus(BikeStatus.Started);
  expect(useWatchStartState.getState().start).toEqual({ kind: 'trainer', origin: 'trainer' });

  startSession();
  await jest.advanceTimersByTimeAsync(RIDE_START_HEART_RATE_WAIT_MS);

  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  expect(setControlState).not.toHaveBeenCalled();
});

it('resumes a restored ride after the wait and leaves restoring', async () => {
  jest.useFakeTimers();
  watchThatNeverAnswers();
  useTrainingSessionStore.setState({ phase: TrainingPhase.Paused });
  useWatchStartState.setState({ restoring: true });

  resumeSession();
  await jest.advanceTimersByTimeAsync(RIDE_START_HEART_RATE_WAIT_MS);

  expect(useTrainingSessionStore.getState().phase).toBe(TrainingPhase.Active);
  expect(useWatchStartState.getState().restoring).toBe(false);
  expect(setControlState).toHaveBeenCalledWith(BikeStatus.Started);
});

it('ignores a Watch contact reply when a ride start began while it waited', async () => {
  watchThatNeverAnswers();
  const contact: { reply?: (attemptId: string) => void } = {};
  jest.mocked(queryWatchRide).mockImplementation(
    () =>
      new Promise((resolve) => {
        contact.reply = (attemptId) => resolve({ status: 'active', attemptId, rideId: 'ride-from-before' });
      }),
  );

  const reconcile = reconcileWatchContact();
  startSession();
  contact.reply?.('attempt-from-before');
  await reconcile;

  expect(stopWatchRideAttempt).not.toHaveBeenCalledWith('attempt-from-before');
});

it('stops an unlinked Watch attempt that the contact check finds', async () => {
  jest.mocked(queryWatchRide).mockResolvedValue({
    status: 'active',
    attemptId: 'attempt-from-before',
    rideId: 'ride-from-before',
  });

  await reconcileWatchContact();

  expect(stopWatchRideAttempt).toHaveBeenCalledWith('attempt-from-before');
});
