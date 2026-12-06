/**
 * Training session types shared across store, engine, and feature hooks.
 */

import type { KeytelInputs } from './userProfile';

export const POWER_TREND_SECONDS = 60;

export enum TrainingPhase {
  Idle = 'idle',
  Active = 'active',
  Paused = 'paused',
  Finished = 'finished',
}

/**
 * Point-in-time snapshot of all training metrics.
 * Sources (bike, HR strap, watch, etc.) are merged by the MetronomeEngine
 * before writing here — consumers never need to know which device provided a value.
 */
export interface MetricSnapshot {
  /** Current speed in km/h. */
  speed: number;
  /** Pedalling cadence in RPM. */
  cadence: number;
  /** Instantaneous power in watts. */
  power: number;
  /** Heart rate in BPM, null when no HR source is available. */
  heartRate: number | null;
  /** Resistance level (machine-specific), null when not reported. */
  resistance: number | null;
  /** Total distance in meters, reported by the machine. Null if not reported. */
  distance: number | null;
}

export interface TrainingSessionRestoreInput {
  withoutHeartRate?: boolean;
  elapsedSeconds: number;
  totalDistance: number;
  totalCalories: number;
  currentMetrics: MetricSnapshot;
}

export interface TrainingTickInput {
  /** Point-in-time snapshot stored in the training session state and DB samples. */
  metrics: MetricSnapshot;
  /** Cumulative FTMS energy reported by the bike. */
  bikeTotalEnergyKcal: number | null;
  /**
   * Cumulative active-energy (kcal) reported by the paired Apple Watch's
   * HKLiveWorkoutBuilder for the current workout. Non-null when the Watch is
   * streaming and takes priority over app- and bike-based calorie sources.
   */
  watchActiveKcal: number | null;
  /** Whether an external HR source is actively reporting on this tick. */
  hasLiveExternalHr: boolean;
  /**
   * Whether `metrics.power` is a real power reading this tick.
   *
   * `MetricSnapshot.power` is a non-nullable number, so absence and a valid
   * 0 W reading from a coasting rider both look like `0` there. This flag is
   * what tells them apart. False means no reading at all: no bike connected,
   * a bike that does not report FTMS Instantaneous Power (a supported device
   * class, whose own reported energy is then the right calorie source), or a
   * bike that has stopped notifying. Gates the power-based calorie tier
   * independently of HR availability.
   */
  hasBikePower: boolean;
  /**
   * Profile-derived inputs for the Keytel HR-based calorie formula. Non-null
   * when the user's sex, date of birth, and weight are all set. The training
   * store uses this to switch the no-Watch + external-HR path from the generic
   * power formula to the personalized Keytel formula.
   */
  keytelInputs: KeytelInputs | null;
}

export type CalorieSourceMode = 'keytel' | 'app' | 'bike' | 'watch' | 'none';

/**
 * The running-total state the MetronomeEngine advances once per active second.
 * This is the subset of the training session store that the pure
 * `advanceSession` reducer reads and returns; the store holds it plus `phase`
 * and the action methods.
 */
export interface SessionAccumulator {
  elapsedSeconds: number;
  totalDistance: number; // meters
  totalCalories: number; // kcal
  currentMetrics: MetricSnapshot;
  initialDistance: number | null;
  bikeCaloriesOffset: number | null;
  lastBikeTotalEnergyKcal: number | null;
  lastBikeDistance: number | null;
  watchCaloriesOffset: number | null;
  lastWatchActiveKcal: number | null;
  lastCalorieSourceMode: CalorieSourceMode;
}

/** Allowed transitions for the training state machine. */
export const VALID_TRANSITIONS: Readonly<Record<TrainingPhase, readonly TrainingPhase[]>> = {
  [TrainingPhase.Idle]: [TrainingPhase.Active],
  [TrainingPhase.Active]: [TrainingPhase.Paused, TrainingPhase.Finished],
  [TrainingPhase.Paused]: [TrainingPhase.Active, TrainingPhase.Finished],
  [TrainingPhase.Finished]: [TrainingPhase.Idle],
} as const;
