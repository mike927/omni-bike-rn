import { create } from 'zustand';
import {
  isWatchConnectivityAvailable,
  WatchConnectivity,
  type WatchRideReply,
  type WatchRideStatus,
} from 'watch-connectivity';
import { logWc } from './wcLog';

const ACTIVATION_TIMEOUT_MS = 10_000;
const REQUEST_TIMEOUT_MS = 3_000;
const WATCH_CONNECTION_TIMEOUT_MS = 25_000;
const WATCH_CONNECTION_RETRY_MS = 500;
const WATCH_START_GRANT_MS = 5_000;
const START_TIMEOUT_MS = 20_000;
const HANDOFF_TIMEOUT_MS = 25_000;

/** Why a Watch start, check or handoff did not succeed: a Watch status or a phone-side outcome. */
export type WatchRideFailure = WatchRideStatus | 'cancelled' | 'unconfirmed' | 'workout-interrupted';

export class WatchRideCheckError extends Error {
  constructor(readonly status: WatchRideFailure) {
    super(status);
  }
}

/**
 * True when the linked native module implements the ride protocol. False on Android
 * (no module) and for a native build that predates the protocol.
 */
export function hasWatchRideProtocol(): boolean {
  return (
    isWatchConnectivityAvailable &&
    typeof WatchConnectivity.requestRide === 'function' &&
    typeof WatchConnectivity.controlRide === 'function'
  );
}

export interface PreparedWatchRide {
  readonly attemptId: string;
  readonly bpm: number;
  readonly handoffDeadline: number;
  readonly commitDeadline: number;
}

export type WatchConnectionProgress = 'waiting-for-watch' | 'checking';
type ReportWatchConnectionProgress = (progress: WatchConnectionProgress) => void;

interface WatchRideLink {
  readonly attemptId: string;
  readonly rideId: string;
  readonly status: 'confirming' | 'active' | 'unconfirmed' | 'lost';
  readonly reason?: 'workout-interrupted';
}
let deferredControl: { attemptId: string; command: 'pause' | 'resume' } | null = null;
let accessRevision = 0;

export const useWatchRideLink = create<{ link: WatchRideLink | null; access: WatchRideStatus | null }>(() => ({
  link: null,
  access: null,
}));

function bounded<T>(work: Promise<T>, waitMs: number, status: WatchRideFailure, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const deadline = performance.now() + waitMs;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    };
    const abort = () => {
      cleanup();
      reject(new WatchRideCheckError('cancelled'));
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new WatchRideCheckError(status));
    }, waitMs);
    if (signal?.aborted) {
      abort();
    } else {
      signal?.addEventListener('abort', abort, { once: true });
    }
    void work.then(
      (value) => {
        cleanup();
        if (performance.now() >= deadline) {
          reject(new WatchRideCheckError(status));
        } else {
          resolve(value);
        }
      },
      (error: unknown) => {
        cleanup();
        reject(error);
      },
    );
  });
}

function activateWatchConnection(signal: AbortSignal): Promise<void> {
  if (!hasWatchRideProtocol()) {
    throw new WatchRideCheckError('unsupported');
  }
  return bounded(WatchConnectivity.activate(), ACTIVATION_TIMEOUT_MS, 'unreachable', signal);
}

function waitBeforeWatchRetry(waitMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      reachability.remove();
      signal.removeEventListener('abort', done);
      resolve();
    };
    const reachability = WatchConnectivity.addListener('onReachabilityChange', ({ reachable }) => {
      if (reachable) {
        done();
      }
    });
    const timer = setTimeout(done, waitMs);
    if (signal.aborted) {
      done();
    } else {
      signal.addEventListener('abort', done, { once: true });
    }
  });
}

async function waitForWatchReply(
  operation: 'check' | 'query' | 'start',
  attemptId: string,
  deadline: number,
  signal: AbortSignal,
  reportProgress?: ReportWatchConnectionProgress,
): Promise<WatchRideReply> {
  let waiting = false;
  while (!signal.aborted && performance.now() < deadline) {
    const request = WatchConnectivity.requestRide(operation, attemptId, '');
    const waitMs = Math.min(REQUEST_TIMEOUT_MS, deadline - performance.now());
    const reply = await bounded(request, waitMs, 'unreachable', signal).catch((error: unknown) => {
      if (error instanceof WatchRideCheckError && error.status === 'unreachable') {
        return { status: 'unreachable' } satisfies WatchRideReply;
      }
      throw error;
    });
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- the signal can abort during the await; TypeScript keeps the loop condition's narrowing
    if (signal.aborted) {
      break;
    }
    if (reply.status !== 'unreachable') {
      if (waiting) {
        reportProgress?.('checking');
      }
      return reply;
    }
    if (!waiting) {
      waiting = true;
      reportProgress?.('waiting-for-watch');
    }
    const retryMs = Math.min(WATCH_CONNECTION_RETRY_MS, deadline - performance.now());
    if (retryMs > 0) {
      await waitBeforeWatchRetry(retryMs, signal);
    }
  }
  throw new WatchRideCheckError(signal.aborted ? 'cancelled' : 'unreachable');
}

export async function prepareWatchRide(
  attemptId: string,
  signal: AbortSignal,
  reportProgress?: ReportWatchConnectionProgress,
): Promise<PreparedWatchRide> {
  await activateWatchConnection(signal);
  const connectionDeadline = performance.now() + WATCH_CONNECTION_TIMEOUT_MS;
  let readiness = await waitForWatchReply('check', attemptId, connectionDeadline, signal, reportProgress);
  if (readiness.status === 'busy' && readiness.attemptId) {
    await retireWatchRide(readiness.attemptId, signal);
    readiness = await waitForWatchReply('check', attemptId, connectionDeadline, signal, reportProgress);
  }
  if (readiness.status !== 'ready') {
    throw new WatchRideCheckError(readiness.status);
  }

  let markProof: () => void = () => undefined;
  const proof = new Promise<void>((resolve) => {
    markProof = resolve;
  });
  const subscription = WatchConnectivity.addListener('onWatchRideProof', ({ attemptId: proofId }) => {
    if (proofId === attemptId) {
      markProof();
    }
  });
  const startedAt = performance.now();
  const deadline = startedAt + START_TIMEOUT_MS;
  try {
    const started = await waitForWatchReply(
      'start',
      attemptId,
      startedAt + WATCH_START_GRANT_MS,
      signal,
      reportProgress,
    );
    if (started.status !== 'collecting') {
      throw new WatchRideCheckError(started.status);
    }
    await bounded(proof, deadline - performance.now(), 'no-heart-rate', signal);

    const bpm = await confirmWatchHeartRate(attemptId, deadline, signal);
    return { attemptId, bpm, handoffDeadline: startedAt + HANDOFF_TIMEOUT_MS, commitDeadline: deadline };
  } finally {
    subscription.remove();
  }
}

export async function confirmWatchHeartRate(attemptId: string, deadline: number, signal: AbortSignal): Promise<number> {
  const remaining = deadline - performance.now();
  if (remaining <= 0 || signal.aborted) {
    throw new WatchRideCheckError('no-heart-rate');
  }
  const confirmed = await bounded(
    WatchConnectivity.requestRide('confirm', attemptId, ''),
    Math.min(REQUEST_TIMEOUT_MS, remaining),
    'no-heart-rate',
    signal,
  );
  if (
    confirmed.status !== 'confirmed' ||
    confirmed.attemptId !== attemptId ||
    typeof confirmed.bpm !== 'number' ||
    !Number.isFinite(confirmed.bpm) ||
    confirmed.bpm <= 0 ||
    performance.now() >= deadline
  ) {
    throw new WatchRideCheckError('no-heart-rate');
  }
  return confirmed.bpm;
}

export function stopWatchRideAttempt(attemptId: string): void {
  if (hasWatchRideProtocol()) {
    void WatchConnectivity.controlRide('stop', attemptId).catch(() => undefined);
  }
}

export function queryWatchRide(signal?: AbortSignal): Promise<WatchRideReply> {
  return bounded(WatchConnectivity.requestRide('query', '', ''), REQUEST_TIMEOUT_MS, 'unreachable', signal);
}

export function waitForWatchRideOnReconnect(
  signal: AbortSignal,
  reportProgress: ReportWatchConnectionProgress,
): Promise<WatchRideReply> {
  return waitForWatchReply('query', '', performance.now() + WATCH_CONNECTION_TIMEOUT_MS, signal, reportProgress);
}

async function retireWatchRide(attemptId: string, signal: AbortSignal): Promise<void> {
  stopWatchRideAttempt(attemptId);
  const deadline = performance.now() + REQUEST_TIMEOUT_MS;
  while (!signal.aborted && performance.now() < deadline) {
    const reply = await queryWatchRide(signal);
    if (reply.status === 'ended') {
      return;
    }
    if (reply.status !== 'ending' && reply.attemptId !== attemptId) {
      break;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 200));
  }
  throw new WatchRideCheckError('ending');
}

export async function refreshWatchRideAccess(): Promise<void> {
  if (!hasWatchRideProtocol()) {
    return;
  }
  const revision = ++accessRevision;
  try {
    const request = WatchConnectivity.requestRide('check', '', '');
    const access = await bounded(request, REQUEST_TIMEOUT_MS, 'unreachable');
    if (revision === accessRevision) {
      updateWatchRideAccess(access.status);
    }
  } catch {
    if (revision === accessRevision) {
      updateWatchRideAccess('unreachable');
    }
  }
}

export function updateWatchRideAccess(access: WatchRideStatus | null): void {
  accessRevision += 1;
  useWatchRideLink.setState({ access });
}

export function finishWatchRideLink(): void {
  const { link } = useWatchRideLink.getState();
  if (!link) {
    return;
  }
  useWatchRideLink.setState({ link: null });
  deferredControl = null;
  stopWatchRideAttempt(link.attemptId);
}

export function sendWatchRideControl(command: 'pause' | 'resume'): Promise<void> {
  const { link } = useWatchRideLink.getState();
  if (link?.status === 'unconfirmed' || link?.status === 'confirming') {
    deferredControl = { attemptId: link.attemptId, command };
    return Promise.resolve();
  }
  return command === 'pause' ? WatchConnectivity.pauseMirroredWorkout() : WatchConnectivity.resumeMirroredWorkout();
}

export function confirmActiveWatchRide(attemptId: string): void {
  const { link } = useWatchRideLink.getState();
  if (link?.attemptId !== attemptId) {
    return;
  }
  useWatchRideLink.setState({ link: { ...link, status: 'active' } });
  if (deferredControl?.attemptId === attemptId) {
    const { command } = deferredControl;
    deferredControl = null;
    void sendWatchRideControl(command).catch(() => undefined);
  }
}

export function reportWatchRideLoss(attemptId: string, reason?: 'workout-interrupted'): void {
  const { link } = useWatchRideLink.getState();
  if (link?.attemptId === attemptId) {
    useWatchRideLink.setState({ link: { ...link, status: 'lost', reason: reason ?? link.reason } });
  }
}

export async function announceWatchRide(
  prepared: PreparedWatchRide,
  rideId: string,
  getElapsedSeconds: () => number,
): Promise<void> {
  const { attemptId, handoffDeadline } = prepared;
  const link: WatchRideLink = { attemptId, rideId, status: 'confirming' };
  useWatchRideLink.setState({ link });
  const isCurrent = () => {
    const current = useWatchRideLink.getState().link;
    return current?.attemptId === attemptId && current.status === 'confirming';
  };
  while (isCurrent() && performance.now() < handoffDeadline) {
    try {
      const elapsedMs = getElapsedSeconds() * 1000;
      const reply = await bounded(
        WatchConnectivity.requestRide('active', attemptId, rideId, elapsedMs),
        Math.min(handoffDeadline - performance.now(), REQUEST_TIMEOUT_MS),
        'unconfirmed',
      );
      if (!isCurrent()) {
        return;
      }
      if (reply.status === 'unreachable') {
        throw new WatchRideCheckError('unreachable');
      }
      const attached = reply.status === 'active' && reply.attemptId === attemptId && reply.rideId === rideId;
      if (attached) {
        confirmActiveWatchRide(attemptId);
      } else {
        reportWatchRideLoss(attemptId);
      }
      logWc(`watch ride ${attemptId} handoff ${attached ? 'active' : 'lost'}`);
      return;
    } catch {
      await new Promise<void>((resolve) => setTimeout(resolve, 250));
    }
  }
  if (isCurrent()) {
    useWatchRideLink.setState({ link: { ...link, status: 'unconfirmed' } });
  }
}
