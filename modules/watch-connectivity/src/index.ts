import { NativeModule, requireOptionalNativeModule } from 'expo-modules-core';

export type WatchHrPayload = { hr: number; attemptId?: string };
export type WatchActiveKcalPayload = { activeKcal: number; attemptId?: string };
export type WatchReachabilityPayload = {
  reachable: boolean;
  activationState?: number;
  paired?: boolean;
  installed?: boolean;
};
export type WatchSessionStatePayload = {
  state: 'started' | 'ended' | 'failed';
  sentAtMs: number;
  attemptId?: string;
  reason?: 'workout-interrupted';
};
/** Stable presence of the companion: the Watch is paired and the app is installed. */
export type WatchCompanionStatePayload = {
  available: boolean;
  paired?: boolean;
  installed?: boolean;
  activationState?: number;
  reachable?: boolean;
};
export type WatchAppStatePayload = { state: string };
/** A ride-control request initiated on the Watch (the wrist acting as a remote). */
export type WatchControlAction = 'pause' | 'resume' | 'end';
export type WatchControlRequestPayload = { action: WatchControlAction; sentAtMs?: number; attemptId?: string };

export type WatchRideOperation = 'check' | 'start' | 'confirm' | 'active' | 'query';
/**
 * Every status a ride request or `rideAccess` update can carry. Mirrors `WatchRideStatus`
 * in `ios/OmniBikeWatch Watch App/WatchLifecycle.swift` (the Watch's replies), plus the
 * statuses this module produces itself: `unavailable` (no paired companion), and
 * `unreachable` / `unsupported` for undelivered or legacy replies.
 */
export type WatchRideStatus =
  // Health access
  | 'ready'
  | 'permissions'
  | 'workout-denied'
  | 'health-unknown'
  | 'setting-up'
  | 'setup-pending'
  | 'unsupported'
  // Request eligibility and session progress
  | 'busy'
  | 'unreachable'
  | 'unavailable'
  | 'expired'
  | 'failed'
  | 'collecting'
  | 'no-heart-rate'
  | 'confirmed'
  | 'active'
  | 'ended'
  | 'ending';
export type WatchRideReply = { status: WatchRideStatus; attemptId?: string; rideId?: string; bpm?: number };

type WatchConnectivityModuleEvents = {
  onWatchHr: (payload: WatchHrPayload) => void;
  onWatchActiveKcal: (payload: WatchActiveKcalPayload) => void;
  onReachabilityChange: (payload: WatchReachabilityPayload) => void;
  onWatchSessionState: (payload: WatchSessionStatePayload) => void;
  onWatchCompanionStateChange: (payload: WatchCompanionStatePayload) => void;
  onWatchAppState: (payload: WatchAppStatePayload) => void;
  onWatchRideProof: (payload: { attemptId: string }) => void;
  onWatchRideAccess: (payload: { status: WatchRideStatus }) => void;
  /**
   * The Watch app requested a ride-control action (Pause / Resume / End) from the
   * wrist. The iPhone is the source of truth, so the handler runs the same training
   * actions a phone tap would — the existing iPhone→Watch command path then pauses /
   * ends the Watch's own HKWorkoutSession in turn.
   */
  onWatchControlRequest: (payload: WatchControlRequestPayload) => void;
};

declare class WatchConnectivityNativeModule extends NativeModule<WatchConnectivityModuleEvents> {
  /** Activates the WCSession. Safe to call multiple times — no-op if already active. */
  activate(): Promise<void>;
  requestRide(
    operation: WatchRideOperation,
    attemptId: string,
    rideId: string,
    rideElapsedMs?: number,
  ): Promise<WatchRideReply>;
  controlRide(command: 'pause' | 'resume' | 'stop', attemptId: string): Promise<void>;
  /**
   * Tells the paired Watch to pause its active workout session. The Watch owns the
   * HKWorkoutSession, so only it can pause — pausing stops its workout timer and HR
   * collection. Queued via transferUserInfo when the Watch is unreachable.
   */
  pauseMirroredWorkout(): Promise<void>;
  /** Tells the paired Watch to resume its paused workout session. */
  resumeMirroredWorkout(): Promise<void>;
}

const watchConnectivityModule = requireOptionalNativeModule<WatchConnectivityNativeModule>('WatchConnectivity');

/**
 * True when the WatchConnectivity native module is linked (iOS). Consumers that
 * are NOT already behind an `isAppleWatchAvailable` guard MUST check this before
 * dereferencing `WatchConnectivity` — on Android the module is absent.
 */
export const isWatchConnectivityAvailable: boolean = watchConnectivityModule !== null;

/**
 * The WatchConnectivity native module. Typed non-null for the iOS-gated call
 * sites (useWatchHrLifecycle, WatchHrAdapter) that only run when `isAppleWatchAvailable`.
 * On Android this is null at runtime; never dereference it without first
 * checking `isWatchConnectivityAvailable` / `isAppleWatchAvailable`.
 */
export const WatchConnectivity = watchConnectivityModule as WatchConnectivityNativeModule;
