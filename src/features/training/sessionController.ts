import { AppState } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { isWatchConnectivityAvailable } from 'watch-connectivity';

import { MetronomeEngine } from '../../services/metronome/MetronomeEngine';
import { useTrainingSessionStore } from '../../store/trainingSessionStore';
import { useDeviceConnectionStore } from '../../store/deviceConnectionStore';
import { BikeStatus, type BikeAdapter } from '../../services/ble/BikeAdapter';
import { getEffectivePrimary } from '../../services/hr/effectiveHrSource';
import {
  announceWatchRide,
  confirmActiveWatchRide,
  confirmWatchHeartRate,
  finishWatchRideLink,
  prepareWatchRide,
  queryWatchRide,
  reportWatchRideLoss,
  stopWatchRideAttempt,
  waitForWatchRideOnReconnect,
  type PreparedWatchRide,
  type WatchConnectionProgress,
  WatchRideCheckError,
  type WatchRideFailure,
} from '../../services/watch/watchRideStart';
import { useWatchRideLinkStore } from '../../store/watchRideLinkStore';
import { logWc } from '../../services/watch/wcLog';
import { useHrSourceStore } from '../../store/hrSourceStore';
import { useWatchStartStore } from '../../store/watchStartStore';
import { getLastSampleSequence } from '../../services/db/trainingSessionRepository';
import type { PersistedTrainingSession } from '../../types/sessionPersistence';
import { isRideInProgress, TrainingPhase, type TrainingSessionRestoreInput } from '../../types/training';
import { disconnectAllDeviceConnections, releaseDeviceDisconnectObservers } from './hooks/useDeviceConnection';
import {
  awaitSessionSave,
  discardUnsavedSessionRecord,
  getActiveSessionId,
  retrySessionSave,
  seedFromPersistedSession,
} from './hooks/useTrainingSessionPersistenceLifecycle';

const FINISH_STOP_COMMAND_TIMEOUT_MS = 2000;
const TRAINER_DECISION_TIMEOUT_MS = 30_000;
/**
 * How long a Start waits for Watch heart rate before the ride starts without it.
 * Measured on the physical pair: the first BPM proof arrived 7.2 s and 7.5 s after
 * the Watch started its session. The Watch attempt keeps running after this, so a
 * later proof still attaches heart rate to the running ride.
 */
export const RIDE_START_HEART_RATE_WAIT_MS = 10_000;

type StartPhase = TrainingPhase.Idle | TrainingPhase.Paused | TrainingPhase.Active;
type PendingWatchStart = {
  id: string;
  bike: BikeAdapter;
  origin: 'phone' | 'trainer';
  phase: StartPhase;
  abort: AbortController;
  bikeStarted: boolean;
  /** Starts the ride without heart rate once the wait runs out; null once the ride runs. */
  heartRateWait: ReturnType<typeof setTimeout> | null;
  /** This attempt started the ride before it had heart rate. */
  startedRide: boolean;
};

let pendingWatchStart: PendingWatchStart | null = null;
let trainerDecisionTimer: ReturnType<typeof setTimeout> | null = null;
let lastBikeStatus: BikeStatus | undefined;
let checkingWatchContact = false;
let watchStartGeneration = 0;

/**
 * Single owner of the training session lifecycle.
 *
 * A ride is global state: it survives navigation, it is driven from Home, from
 * the Training dashboard and from the Watch, and it must be recorded by exactly
 * one 1 Hz clock. So the {@link MetronomeEngine} and the in-flight command state
 * live here, at module scope, instead of inside a screen-mounted hook. Screens
 * mount consumer hooks (`useTrainingSession`) that only read store state and
 * call these commands; they own nothing and clean up nothing.
 *
 * The engine is switched on and off by exactly one caller: the root-owned
 * `useTrainingSessionLifecycle`, which reconciles it against the store phase.
 * Commands therefore only move the phase, they never touch the engine.
 * `advanceSession` remains the pure per-tick reducer behind the store.
 */

/** Lazily created, then reused for the lifetime of the app process. */
let engine: MetronomeEngine | null = null;

/** In-flight FTMS Stop issued by finish, awaited before we disconnect. */
let pendingFinishStop: Promise<void> | null = null;

/** In-flight teardown, so overlapping callers join it instead of starting a second one. */
let pendingTeardown: Promise<void> | null = null;

/** True while an intentional teardown is disconnecting the bike on purpose. */
let disconnectPauseSuppressed = false;

/**
 * True while the current Paused phase carries manual intent: a Pause issued by
 * the user (a screen or the Watch remote, both via {@link pauseSession}), or a
 * restored interrupted session (via {@link restoreSession}) waiting for the
 * user to deliberately resume it. Manual intent outranks bike telemetry, so
 * `syncSessionFromBikeStatus` must not auto-resume while this is true; only an
 * explicit {@link resumeSession} clears it. A bike-driven pause (reached via
 * `freezeActiveSession`) never sets it, so it stays eligible for bike-driven
 * resume.
 *
 * Scoped to one ride: both places a ride starts from Idle (`startSession` and
 * the Idle branch of `syncSessionFromBikeStatus`) clear it first, so a manual
 * pause from a previous ride can never carry over into the next one.
 */
let manualPauseActive = false;

// ── Engine supervision (root lifecycle only) ─────────────

/**
 * Reconcile the recording clock with the session phase: running while Active,
 * stopped otherwise. Idempotent, so a repeated phase notification is harmless.
 */
export function syncSessionEngineToPhase(phase: TrainingPhase): void {
  if (phase !== TrainingPhase.Active) {
    engine?.stop();
    return;
  }

  engine ??= new MetronomeEngine();
  engine.start();
}

/** Stop the recording clock. Safe to call when it was never started. */
export function stopSessionEngine(): void {
  engine?.stop();
}

/**
 * Whether the single recording clock is currently ticking.
 *
 * Observation seam for the module singleton, not dead code: it is the only way
 * to assert that Pause, Finish and Reset actually stop the timer rather than
 * merely leaving the store to discard its ticks (see
 * `__tests__/trainingSessionOwnership.test.ts`). Keep it.
 */
export function isSessionEngineRunningForTests(): boolean {
  return engine?.isRunning() ?? false;
}

/** True while a deliberate disconnect is in progress, so a bike drop is not an error. */
export function isDisconnectPauseSuppressed(): boolean {
  return disconnectPauseSuppressed;
}

// ── Commands ─────────────────────────────────────────────

export function startSession(): void {
  if (useTrainingSessionStore.getState().phase !== TrainingPhase.Idle) {
    return;
  }

  const bikeAdapter = useDeviceConnectionStore.getState().bikeAdapter;
  if (!bikeAdapter) {
    console.warn('[sessionController] Cannot start session: bike not connected');
    return;
  }

  if (requiresWatchCheck()) {
    const state = useWatchStartStore.getState().start;
    const origin = state.kind === 'idle' ? 'phone' : state.origin;
    if (origin === 'trainer' && lastBikeStatus !== BikeStatus.Started) {
      return;
    }
    void startWithWatch(bikeAdapter, origin, TrainingPhase.Idle);
    return;
  }
  commitStart(bikeAdapter, TrainingPhase.Idle, true);
}

function requiresWatchCheck(): boolean {
  return isWatchConnectivityAvailable && getEffectivePrimary() === 'watch';
}

function commitStart(
  bike: BikeAdapter,
  phase: TrainingPhase.Idle | TrainingPhase.Paused,
  writeBikeStart: boolean,
): void {
  const session = useTrainingSessionStore.getState();
  manualPauseActive = false;
  if (useWatchStartStore.getState().restoring) {
    useWatchStartStore.setState({ restoring: false });
  }
  if (phase === TrainingPhase.Paused) {
    session.resume();
  } else {
    session.start();
  }
  if (writeBikeStart) {
    void bike.setControlState(BikeStatus.Started);
  }
}

function clearTrainerDecisionTimer(): void {
  if (trainerDecisionTimer !== null) {
    clearTimeout(trainerDecisionTimer);
  }
  trainerDecisionTimer = null;
}

export function cancelWatchStart(): void {
  clearTrainerDecisionTimer();
  const pending = pendingWatchStart;
  pendingWatchStart = null;
  if (pending) {
    clearHeartRateWait(pending);
    pending.abort.abort();
    stopWatchRideAttempt(pending.id);
  }
  if (useWatchStartStore.getState().start.kind !== 'idle') {
    useWatchStartStore.setState({ start: { kind: 'idle' } });
  }
}

/**
 * The phone left the foreground. An attempt that would still start or resume the ride
 * ends, since the rider must see that commit. An attempt for a ride that already runs
 * (a late heart-rate attach or an in-ride reconnect) carries on and attaches in the
 * background.
 */
export function onPhoneBackgrounded(): void {
  if (pendingWatchStart?.phase === TrainingPhase.Active) {
    return;
  }
  cancelWatchStart();
}

/** The attempt attaches heart rate to a ride that already runs, so it starts nothing. */
function attachesToRunningRide(pending: PendingWatchStart): boolean {
  return pending.phase === TrainingPhase.Active;
}

export function onTrainerConnectionChanged(): void {
  lastBikeStatus = undefined;
  cancelWatchStart();
}

export async function reconcileWatchContact(): Promise<void> {
  if (checkingWatchContact || pendingWatchStart) {
    return;
  }
  const generation = watchStartGeneration;
  checkingWatchContact = true;
  try {
    const reply = await queryWatchRide();
    if (generation !== watchStartGeneration) {
      return;
    }
    const { link } = useWatchRideLinkStore.getState();
    if (reply.attemptId && reply.attemptId === link?.attemptId && reply.rideId === link.rideId) {
      if (reply.status === 'active') {
        confirmActiveWatchRide(link.attemptId);
      }
    } else if (reply.attemptId && link === null) {
      stopWatchRideAttempt(reply.attemptId);
    } else if (link && (reply.status === 'ended' || reply.status === 'ending')) {
      reportWatchRideLoss(link.attemptId);
    }
  } catch {
    // Lack of a live response does not establish that the Watch session ended.
  } finally {
    checkingWatchContact = false;
  }
}

export function reconnectWatchDuringRide(): void {
  const session = useTrainingSessionStore.getState();
  const { bikeAdapter } = useDeviceConnectionStore.getState();
  if (session.phase !== TrainingPhase.Active || session.withoutHeartRate || !bikeAdapter || !requiresWatchCheck()) {
    return;
  }
  void startWithWatch(bikeAdapter, 'phone', TrainingPhase.Active);
}

function waitForActivePhone(deadline: number, signal: AbortSignal): Promise<boolean> {
  if (AppState.currentState !== 'inactive' || signal.aborted) {
    return Promise.resolve(AppState.currentState === 'active' && !signal.aborted);
  }
  return new Promise((resolve) => {
    const finish = (active: boolean) => {
      subscription.remove();
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      resolve(active && performance.now() < deadline);
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'inactive') {
        finish(state === 'active');
      }
    });
    const timer = setTimeout(() => finish(false), Math.max(0, deadline - performance.now()));
    const abort = () => finish(false);
    signal.addEventListener('abort', abort, { once: true });
  });
}

function mayCommitWatchStart(pending: PendingWatchStart): boolean {
  return (
    pendingWatchStart === pending &&
    (attachesToRunningRide(pending) || AppState.currentState === 'active') &&
    useTrainingSessionStore.getState().phase === pending.phase &&
    useDeviceConnectionStore.getState().bikeAdapter === pending.bike &&
    (pending.origin === 'phone' || lastBikeStatus === BikeStatus.Started)
  );
}

function phoneIsActive(): boolean {
  return AppState.currentState === 'active';
}

async function recoverHealthyWatchLink(pending: PendingWatchStart): Promise<boolean> {
  const { link } = useWatchRideLinkStore.getState();
  const current = await waitForWatchRideOnReconnect(pending.abort.signal, (status) =>
    reportWatchStartProgress(pending, status),
  );
  if (pendingWatchStart !== pending) {
    return true;
  }
  if (current.status === 'unreachable') {
    throw new WatchRideCheckError('unreachable');
  }
  if (current.status !== 'active' || !link || current.attemptId !== link.attemptId || current.rideId !== link.rideId) {
    return false;
  }
  if (typeof current.bpm !== 'number' || current.bpm <= 0) {
    return false;
  }
  if (!mayCommitWatchStart(pending)) {
    cancelWatchStart();
    return true;
  }
  pendingWatchStart = null;
  confirmActiveWatchRide(link.attemptId);
  useDeviceConnectionStore.getState().updateAppleWatchHr(current.bpm);
  useWatchStartStore.setState({ start: { kind: 'idle' } });
  return true;
}

function reportWatchStartProgress(pending: PendingWatchStart, status: WatchConnectionProgress): void {
  if (pendingWatchStart !== pending) {
    return;
  }
  useWatchStartStore.setState({ start: { kind: 'checking', origin: pending.origin, status } });
}

async function startWithWatch(
  bike: BikeAdapter,
  origin: PendingWatchStart['origin'],
  phase: PendingWatchStart['phase'],
): Promise<void> {
  const pending = beginWatchStart(bike, origin, phase);
  if (!pending) {
    return;
  }
  try {
    const preference = useHrSourceStore.getState();
    if (!preference.hydrated) {
      await preference.hydrate();
    }
    if (pendingWatchStart !== pending) {
      return;
    }
    if (!requiresWatchCheck()) {
      startWithoutWatchCheck(pending);
      return;
    }

    if (phase === TrainingPhase.Active && (await recoverHealthyWatchLink(pending))) {
      return;
    }
    const prepared = await prepareWatchRide(pending.id, pending.abort.signal, (status) =>
      reportWatchStartProgress(pending, status),
    );
    if (attachesToRunningRide(pending)) {
      commitWithWatch(pending, prepared);
    } else {
      await commitWhenPhoneActive(pending, prepared);
    }
  } catch (error) {
    failWatchStart(pending, error);
  }
}

/**
 * A commit that starts or resumes the ride waits for the phone to be in front; after
 * an inactive spell (a system sheet) the heart rate is confirmed again.
 */
async function commitWhenPhoneActive(pending: PendingWatchStart, prepared: PreparedWatchRide): Promise<void> {
  const needsFreshConfirmation = AppState.currentState === 'inactive';
  const isActive = await waitForActivePhone(prepared.commitDeadline, pending.abort.signal);
  if (!isActive) {
    if (pendingWatchStart === pending) {
      cancelWatchStart();
    }
    return;
  }
  if (attachesToRunningRide(pending) || !needsFreshConfirmation) {
    commitWithWatch(pending, prepared);
    return;
  }
  const bpm = await confirmWatchHeartRate(pending.id, prepared.commitDeadline, pending.abort.signal);
  commitWithWatch(pending, { ...prepared, bpm });
}

/**
 * Open the attempt, unless one is already open or the phone is not in front; a ride
 * start also arms the bounded wait for heart rate.
 */
function beginWatchStart(
  bike: BikeAdapter,
  origin: PendingWatchStart['origin'],
  phase: PendingWatchStart['phase'],
): PendingWatchStart | null {
  if (pendingWatchStart !== null || !phoneIsActive()) {
    return null;
  }
  clearTrainerDecisionTimer();
  const pending: PendingWatchStart = {
    id: randomUUID(),
    bike,
    origin,
    phase,
    abort: new AbortController(),
    bikeStarted: lastBikeStatus === BikeStatus.Started,
    heartRateWait: null,
    startedRide: false,
  };
  watchStartGeneration += 1;
  pendingWatchStart = pending;
  useWatchStartStore.setState({ start: { kind: 'checking', origin, status: 'checking' } });
  if (phase !== TrainingPhase.Active) {
    pending.heartRateWait = setTimeout(() => startRideBeforeHeartRate(pending), RIDE_START_HEART_RATE_WAIT_MS);
  }
  return pending;
}

/** The source moved off the Watch while the preference loaded: start as a plain ride. */
function startWithoutWatchCheck(pending: PendingWatchStart): void {
  if (pending.phase !== TrainingPhase.Active && mayCommitWatchStart(pending)) {
    commitStart(pending.bike, pending.phase, pending.origin === 'phone' && !pending.bikeStarted);
  }
  cancelWatchStart();
}

/**
 * When the Watch cannot give heart rate, a ride start still starts the ride, and the
 * attempt is retired.
 */
function failWatchStart(pending: PendingWatchStart, error: unknown): void {
  if (pendingWatchStart !== pending) {
    return;
  }
  startRideBeforeHeartRate(pending);
  pendingWatchStart = null;
  clearHeartRateWait(pending);
  stopWatchRideAttempt(pending.id);
  // An unexpected error is no evidence that the Watch is gone, so it gets the in-ride
  // notice rather than a quiet ride without heart rate.
  const status = error instanceof WatchRideCheckError ? error.status : 'failed';
  settleRideWithoutWatch(pending, status);
}

/** Watch statuses that mean no Watch to measure with, rather than something the rider can fix. */
const NO_WATCH: ReadonlySet<WatchRideFailure> = new Set(['unreachable', 'unavailable']);

/**
 * Decide how a ride that got no Watch heart rate carries on. Without a Watch it is a
 * quiet ride without heart rate; a cause the rider can fix stays for the in-ride notice.
 */
function settleRideWithoutWatch(pending: PendingWatchStart, status: WatchRideFailure): void {
  const quietRide = pending.startedRide && NO_WATCH.has(status);
  if (quietRide) {
    useTrainingSessionStore.getState().disableHeartRate();
  }
  const rideRuns = useTrainingSessionStore.getState().phase !== TrainingPhase.Idle;
  useWatchStartStore.setState({
    start: rideRuns && !quietRide ? { kind: 'failed', origin: pending.origin, status } : { kind: 'idle' },
  });
}

function clearHeartRateWait(pending: PendingWatchStart): void {
  if (pending.heartRateWait !== null) {
    clearTimeout(pending.heartRateWait);
  }
  pending.heartRateWait = null;
}

/**
 * Start the ride while the Watch attempt is still collecting. The attempt carries on
 * as an in-ride one: its proof, if it comes, attaches heart rate without a second
 * bike Start.
 */
function startRideBeforeHeartRate(pending: PendingWatchStart): void {
  if (pending.phase === TrainingPhase.Active) {
    return;
  }
  clearHeartRateWait(pending);
  if (!mayCommitWatchStart(pending)) {
    return;
  }
  const { bike, phase, origin, bikeStarted } = pending;
  commitStart(bike, phase, origin === 'phone' && !bikeStarted);
  pending.phase = TrainingPhase.Active;
  pending.startedRide = true;
  logWc(`ride started before heart rate attempt=${pending.id}`);
}

function commitWithWatch(pending: PendingWatchStart, prepared: Awaited<ReturnType<typeof prepareWatchRide>>): void {
  if (pendingWatchStart !== pending) {
    return;
  }
  if (!mayCommitWatchStart(pending) || !requiresWatchCheck()) {
    cancelWatchStart();
    return;
  }
  if (performance.now() >= prepared.commitDeadline) {
    throw new WatchRideCheckError('no-heart-rate');
  }
  pendingWatchStart = null;
  clearHeartRateWait(pending);
  useWatchStartStore.setState({ start: { kind: 'idle' } });
  const devices = useDeviceConnectionStore.getState();
  devices.updateAppleWatchActiveKcal(null);
  devices.updateAppleWatchHr(prepared.bpm);
  const { bike, phase, origin, bikeStarted } = pending;
  if (phase !== TrainingPhase.Active) {
    commitStart(bike, phase, origin === 'phone' && !bikeStarted);
  }
  logWc(`ride commit attempt=${pending.id}`);
  void announceWatchRide(
    prepared,
    getActiveSessionId() ?? pending.id,
    () => useTrainingSessionStore.getState().elapsedSeconds,
  );
}

export function pauseSession(): void {
  if (useTrainingSessionStore.getState().phase !== TrainingPhase.Active) {
    return;
  }

  cancelWatchStart();
  useTrainingSessionStore.getState().pause();
  manualPauseActive = true;
  void useDeviceConnectionStore.getState().bikeAdapter?.setControlState(BikeStatus.Paused);
}

export function resumeSession(): void {
  if (useTrainingSessionStore.getState().phase !== TrainingPhase.Paused) {
    return;
  }

  const bikeAdapter = useDeviceConnectionStore.getState().bikeAdapter;
  if (!bikeAdapter) {
    console.warn('[sessionController] Cannot resume session: bike not connected');
    return;
  }

  if (
    useWatchStartStore.getState().restoring &&
    !useTrainingSessionStore.getState().withoutHeartRate &&
    requiresWatchCheck()
  ) {
    void startWithWatch(bikeAdapter, 'phone', TrainingPhase.Paused);
    return;
  }
  commitStart(bikeAdapter, TrainingPhase.Paused, true);
}

function toRestoreInput(session: PersistedTrainingSession): TrainingSessionRestoreInput {
  return {
    elapsedSeconds: session.elapsedSeconds,
    totalDistance: session.totalDistanceMeters,
    totalCalories: session.totalCaloriesKcal,
    currentMetrics: session.currentMetrics,
    ...(session.withoutHeartRate ? { withoutHeartRate: true } : {}),
  };
}

/**
 * `refused`: another ride is in memory, so trying again fails until that ride
 * ends. `failed`: storage could not be read, so trying again can work.
 */
export type RestoreSessionOutcome = 'restored' | 'refused' | 'failed';

/**
 * Restore a persisted, interrupted session as Paused.
 *
 * Like a manual pause, the restored ride waits for the user to deliberately
 * resume it: the user chose to bring this ride back, so a bike Started event
 * arriving before that choice must not resume it on its own.
 *
 * Self-guards like every sibling command: a ride already in memory (including a
 * finished one still waiting to be saved) outranks a restore, and overwriting it
 * would discard ride data the user can never get back.
 *
 * A refused restore does no database work and leaves no trace of the ride it
 * refused: handing the persistence hook that ride's identity would point every
 * later write at its row while a different ride is in memory.
 *
 * The sample-sequence read is the only step that can fail, so it runs before
 * anything is restored: a ride in memory without its identity is never stored,
 * yet still finishes as `completed`.
 */
export function restoreSession(session: PersistedTrainingSession): RestoreSessionOutcome {
  if (useTrainingSessionStore.getState().phase !== TrainingPhase.Idle) {
    console.warn('[sessionController] Cannot restore session: a ride is already in memory');
    return 'refused';
  }

  let lastSampleSequence: number;
  try {
    lastSampleSequence = getLastSampleSequence(session.id);
  } catch (error: unknown) {
    console.error('[sessionController] Cannot restore session: reading its samples failed:', error);
    return 'failed';
  }

  const restoreInput = toRestoreInput(session);
  useTrainingSessionStore.getState().restore(restoreInput);
  useWatchStartStore.setState({ restoring: true });
  manualPauseActive = true;
  seedFromPersistedSession(session.id, lastSampleSequence);

  return 'restored';
}

export function finishSession(): void {
  const phase = useTrainingSessionStore.getState().phase;
  if (!isRideInProgress(phase)) {
    return;
  }

  finishInternal();
}

/**
 * How a Finish ended.
 *
 * `completed` means the ride is on disk (or there was nothing to store) and the
 * session has been torn down; `sessionId` is what the summary route needs, and
 * is null when no ride was recorded. `unsaved` means the ride is over but its
 * write failed: it stays in memory, connected, and the caller must surface it
 * rather than navigate on as if it had been saved.
 */
export type FinishSessionOutcome =
  | { readonly status: 'completed'; readonly sessionId: string | null }
  | { readonly status: 'unsaved'; readonly message: string };

export async function finishSessionAndDisconnect(): Promise<FinishSessionOutcome> {
  const phase = useTrainingSessionStore.getState().phase;
  if (!isRideInProgress(phase)) {
    return { status: 'completed', sessionId: null };
  }

  finishInternal();

  return completeFinish();
}

/**
 * Write a finished ride again after its save failed, keeping its identity.
 *
 * The ride is still the one in memory, so a retry updates its row instead of
 * creating a second one; on success the teardown that the failed Finish skipped
 * runs here.
 */
export async function retryFinishSave(): Promise<FinishSessionOutcome> {
  if (useTrainingSessionStore.getState().phase !== TrainingPhase.Finished) {
    return { status: 'completed', sessionId: null };
  }

  const save = await retrySessionSave();
  if (!save.saved) {
    return { status: 'unsaved', message: save.message ?? 'Storage write failed' };
  }

  const sessionId = getActiveSessionId();
  await resetSessionAndConnections();

  return { status: 'completed', sessionId };
}

/**
 * How a Discard ended.
 *
 * `discarded` means the ride is gone from memory and from the device. `failed`
 * means it is gone from memory, because that is what the user asked for and it
 * always succeeds, but its row survived the delete and will be offered again at
 * the next boot as an interrupted ride. The caller has to say so.
 */
export type DiscardSessionOutcome =
  { readonly status: 'discarded' } | { readonly status: 'failed'; readonly message: string };

/**
 * Abandon a finished ride whose save failed, because the user said so.
 *
 * The only way out of the unsaved state other than a successful retry: nothing
 * else may drop a ride the user has not been shown.
 */
export async function discardUnsavedSession(): Promise<DiscardSessionOutcome> {
  if (useTrainingSessionStore.getState().phase !== TrainingPhase.Finished) {
    return { status: 'discarded' };
  }

  const discard = await discardUnsavedSessionRecord();

  // The teardown runs either way: the user asked to be rid of this ride, and
  // trapping them on the ride screen because the disk is broken would leave them
  // with no way out at all. What changes is what we then tell them.
  await resetSessionAndConnections();

  if (!discard.discarded) {
    return { status: 'failed', message: discard.message ?? 'Storage delete failed' };
  }

  return { status: 'discarded' };
}

export async function resetSession(): Promise<void> {
  cancelWatchStart();
  if (useTrainingSessionStore.getState().phase === TrainingPhase.Idle) {
    pendingFinishStop = null;
    return;
  }

  await resetSessionAndConnections();
}

/**
 * Pause a running ride without touching the bike: used when the bike stops
 * reporting, disconnects, or reports its own Paused/Stopped state.
 */
export function freezeActiveSession(): void {
  if (useTrainingSessionStore.getState().phase !== TrainingPhase.Active) {
    return;
  }

  cancelWatchStart();
  useTrainingSessionStore.getState().pause();
}

/** Mirror a bike-reported status onto the session phase. */
export function syncSessionFromBikeStatus(status: BikeStatus): void {
  const phase = useTrainingSessionStore.getState().phase;
  const previousBikeStatus = lastBikeStatus;
  lastBikeStatus = status;
  if (pendingWatchStart && status === BikeStatus.Started) {
    pendingWatchStart.bikeStarted = true;
    return;
  }
  if (status !== BikeStatus.Started) {
    cancelWatchStart();
  }

  if (status === BikeStatus.Started) {
    if (phase === TrainingPhase.Idle) {
      if (requiresWatchCheck()) {
        if (previousBikeStatus === BikeStatus.Started || AppState.currentState !== 'active') {
          return;
        }
        useWatchStartStore.setState({ start: { kind: 'trainer', origin: 'trainer' } });
        clearTrainerDecisionTimer();
        trainerDecisionTimer = setTimeout(cancelWatchStart, TRAINER_DECISION_TIMEOUT_MS);
        return;
      }
      manualPauseActive = false;
      useTrainingSessionStore.getState().start();
    } else if (phase === TrainingPhase.Paused && !manualPauseActive) {
      // Manual intent outranks the bike: a user-initiated pause (or a restored
      // interrupted session) only clears via an explicit resumeSession() call.
      useTrainingSessionStore.getState().resume();
    }
    return;
  }

  // Ignore when already Paused: a Stopped echo can come from our own setControlState(Stopped) call.
  // When Active, both Paused and Stopped should freeze the session until the user resumes or finishes.
  if ((status === BikeStatus.Paused || status === BikeStatus.Stopped) && phase === TrainingPhase.Active) {
    freezeActiveSession();
  }
}

// ── Internals ────────────────────────────────────────────

/**
 * Settle the durable write of the ride that just finished, then tear down.
 *
 * The save is part of the lifecycle, not a side effect of it: teardown resets
 * the store, so it must not run until the ride is known to be on disk.
 */
async function completeFinish(): Promise<FinishSessionOutcome> {
  const save = await awaitSessionSave();
  if (!save.saved) {
    return { status: 'unsaved', message: save.message ?? 'Storage write failed' };
  }

  const sessionId = getActiveSessionId();
  await resetSessionAndConnections();

  return { status: 'completed', sessionId };
}

function finishInternal(): void {
  cancelWatchStart();
  finishWatchRideLink();
  const bikeAdapter = useDeviceConnectionStore.getState().bikeAdapter;
  if (bikeAdapter) {
    pendingFinishStop = bikeAdapter.setControlState(BikeStatus.Stopped).catch((error: unknown) => {
      console.error('[sessionController] Bike stop failed before disconnect:', error);
    });
  } else {
    pendingFinishStop = null;
  }

  useTrainingSessionStore.getState().finish();
}

async function awaitPendingFinishStop(): Promise<void> {
  const stopCommand = pendingFinishStop;
  if (!stopCommand) {
    return;
  }

  let timeoutId: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      stopCommand,
      new Promise<void>((resolve) => {
        timeoutId = setTimeout(resolve, FINISH_STOP_COMMAND_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    pendingFinishStop = null;
  }
}

/**
 * Tear the ride down once, however many callers ask at the same time.
 *
 * A ride can be ended from a screen, from the wrist, and from the retry and
 * discard paths of a failed save. Without the latch two overlapping teardowns
 * would each disconnect the bike, and the first to finish would clear
 * `disconnectPauseSuppressed` while the second was still disconnecting, so the
 * deliberate drop would be reported as an unexpected one.
 */
async function resetSessionAndConnections(): Promise<void> {
  pendingTeardown ??= runResetSessionAndConnections().finally(() => {
    pendingTeardown = null;
  });

  return pendingTeardown;
}

async function runResetSessionAndConnections(): Promise<void> {
  disconnectPauseSuppressed = true;

  try {
    // The suppressed window starts here, not at disconnectAllDeviceConnections:
    // the pending finish Stop and the FTMS Reset below are each bounded by
    // timeouts of seconds, and a device dropping inside them is part of this
    // teardown. Disarm the transport observers for the whole window, so none of
    // it can be handled as an unexpected drop that lifts the suppression.
    releaseDeviceDisconnectObservers();

    // Teardown is the one place the owner stops the clock ahead of the phase:
    // a reset from Active keeps phase Active until the very end (so the ride
    // never flickers through Paused), and we must not keep accumulating into a
    // session that is being abandoned while the bike disconnects.
    stopSessionEngine();
    finishWatchRideLink();

    await awaitPendingFinishStop();

    // Release FTMS control so the bike exits "APP" mode and clears its display metrics.
    // Queued fire-and-forget so a stalled Stop cannot block this path; disconnect()'s own
    // command-queue drain (bounded by CONTROL_COMMAND_DRAIN_TIMEOUT_MS) flushes it before
    // cancelling BLE.
    const adapter = useDeviceConnectionStore.getState().bikeAdapter;
    adapter?.setControlState(BikeStatus.Reset).catch((error: unknown) => {
      console.error('[sessionController] Bike reset failed before disconnect:', error);
    });

    try {
      await disconnectAllDeviceConnections({ updateReconnectState: true, suppressAutoReconnect: true });
    } catch (error: unknown) {
      // The ride is already saved or discarded, so it has to end here either way.
      console.error('[sessionController] Device disconnect failed during teardown:', error);
    }
    // Before the phase turns Idle: a screen must never see an idle ride that still asks to be resumed.
    useWatchStartStore.setState({ restoring: false });
    useTrainingSessionStore.getState().reset();
  } finally {
    disconnectPauseSuppressed = false;
  }
}
