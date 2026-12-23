import {
  AppleHealthWorkout,
  isAppleHealthWorkoutAvailable,
  type CyclingQuantitySampleInput,
  type HeartRateSampleInput,
  type SaveCyclingWorkoutOptions,
} from 'apple-health-workout';
import { appendAppleHealthDiagnostic, getAppleHealthDiagnosticsRelativePath } from './appleHealthDiagnostics';
import { basalKcalForWindow } from '../calories/mifflinStJeor';
import { samplesWithMeasuredPower } from '../training/measuredPower';
import { impliedActiveSeconds, toWorkoutEvents } from './workoutPauseEvents';
import type { PersistedTrainingSample, PersistedTrainingSession } from '../../types/sessionPersistence';
import { toMifflinInputs, type BiologicalSex, type UserProfileField } from '../../types/userProfile';
import { useUserProfileStore } from '../../store/userProfileStore';
import {
  HEALTHKIT_NOT_DETERMINED,
  HEALTHKIT_SHARING_DENIED,
  WRITE_TYPE_LABELS,
  writeAccessRecoveryMessage,
  type WriteStatuses,
  type WriteTypeIdentifier,
} from './appleHealthWriteAccess';

interface HealthKitErrorObject {
  message?: string;
  code?: number | string;
  domain?: string;
  userInfo?: Record<string, unknown>;
  nativeStackIOS?: string[];
}

type HealthKitErrorLike = HealthKitErrorObject | string | null | undefined;

function assertAppleHealthAvailable(): void {
  if (!isAppleHealthWorkoutAvailable) {
    throw new Error('Apple Health is only available on iOS.');
  }
}

function formatHealthKitErrorMessage(error: HealthKitErrorLike, fallbackMessage: string): string {
  if (error === null || error === undefined || error === '') {
    return fallbackMessage;
  }

  if (typeof error === 'string') {
    return error;
  }

  if (typeof error.message === 'string' && error.message.length > 0) {
    return error.message;
  }

  try {
    return JSON.stringify(error);
  } catch {
    return fallbackMessage;
  }
}

function normalizeHealthKitError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error) {
    return error;
  }

  const normalizedError = new Error(formatHealthKitErrorMessage(error as HealthKitErrorLike, fallbackMessage));

  if (error && typeof error === 'object') {
    Object.assign(normalizedError, { details: error });
  }

  return normalizedError;
}

const HEALTHKIT_STATUS_LABELS = ['NotDetermined', 'SharingDenied', 'SharingAuthorized'] as const;

function readWriteStatuses(context: string): WriteStatuses | null {
  try {
    return AppleHealthWorkout.getWriteAuthorizationStatus();
  } catch (error: unknown) {
    // The native save still enforces permissions if this optional check fails.
    appendAppleHealthDiagnostic('auth-status-read-failed', { context, error });
    return null;
  }
}

function logHealthKitAuthorizationStatus(context: string): void {
  if (!__DEV__) {
    return;
  }

  const raw = readWriteStatuses(context);
  if (raw) {
    const writeStatuses = Object.fromEntries(
      Object.entries(raw).map(([identifier, code]) => [
        identifier,
        HEALTHKIT_STATUS_LABELS[code] ?? `Unknown(${code})`,
      ]),
    );
    appendAppleHealthDiagnostic('auth-status', {
      context,
      writeStatuses,
      raw,
      diagnosticsFile: getAppleHealthDiagnosticsRelativePath(),
    });
    console.warn('[appleHealthAdapter] HealthKit authorization status', { context, writeStatuses, raw });
  }
}

async function requestHealthKitAuthorization(): Promise<void> {
  appendAppleHealthDiagnostic('requestAuthorization-payload', {
    diagnosticsFile: getAppleHealthDiagnosticsRelativePath(),
  });

  try {
    await AppleHealthWorkout.requestHealthKitAuthorization();
    appendAppleHealthDiagnostic('requestAuthorization-success', {});
    logHealthKitAuthorizationStatus('after-init');
  } catch (error: unknown) {
    appendAppleHealthDiagnostic('requestAuthorization-error', { error });
    throw normalizeHealthKitError(error, 'Failed to authorize Apple Health.');
  }
}

// Whoever shows the current write grants listens here, so a request from any caller
// (launch, a tap, an export) updates them as soon as the sheet closes.
const authorizationRequestListeners = new Set<() => void>();

export function subscribeToAuthorizationRequests(listener: () => void): () => void {
  authorizationRequestListeners.add(listener);
  return () => authorizationRequestListeners.delete(listener);
}

function notifyAuthorizationRequestSettled(): void {
  for (const listener of authorizationRequestListeners) {
    listener();
  }
}

// Startup and profile sync share a request, even after the sheet closes.
// Export can request again if a write permission is still undetermined.
let authorizationRequest: Promise<void> | 'requested' | null = null;

export async function initWithWritePermissions({ refresh = false } = {}): Promise<void> {
  assertAppleHealthAvailable();
  if (authorizationRequest !== null && authorizationRequest !== 'requested') {
    return authorizationRequest;
  }
  if (authorizationRequest === 'requested' && !refresh) {
    return;
  }
  authorizationRequest = requestHealthKitAuthorization()
    .then(() => {
      authorizationRequest = 'requested';
    })
    .catch((error: unknown) => {
      authorizationRequest = null;
      throw error;
    })
    .finally(notifyAuthorizationRequestSettled);
  return authorizationRequest;
}

/**
 * The current native write status of every type the app saves, or `null` when Apple
 * Health is unavailable or the read fails. Never presents a sheet.
 */
export function readWriteAuthorizationStatuses(): WriteStatuses | null {
  if (!isAppleHealthWorkoutAvailable) {
    return null;
  }
  return readWriteStatuses('status-snapshot');
}

// Test seam: reset the memoized init promise so each test starts from a
// known state.
export function resetHealthKitInitPromiseForTests(): void {
  authorizationRequest = null;
}

interface SaveWorkoutResult {
  workoutId: string;
}

// km/h → m/s conversion factor for cyclingSpeed samples. HealthKit's canonical
// unit for `cyclingSpeed` is m/s; our bike ticks report speed in km/h.
const KMH_TO_MPS = 1 / 3.6;

function mapHeartRateSamples(samples: PersistedTrainingSample[]): HeartRateSampleInput[] {
  const mapped: HeartRateSampleInput[] = [];
  for (const sample of samples) {
    const bpm = sample.metrics.heartRate;
    if (typeof bpm === 'number' && Number.isFinite(bpm) && bpm > 0) {
      mapped.push({ bpm, timestampMs: sample.recordedAtMs });
    }
  }
  return mapped;
}

function mapCyclingSamples(
  samples: PersistedTrainingSample[],
  extract: (metrics: PersistedTrainingSample['metrics']) => number,
): CyclingQuantitySampleInput[] {
  const mapped: CyclingQuantitySampleInput[] = [];
  for (const sample of samples) {
    const value = extract(sample.metrics);
    if (Number.isFinite(value) && value >= 0) {
      mapped.push({ value, timestampMs: sample.recordedAtMs });
    }
  }
  return mapped;
}

/**
 * Sums HealthKit `basalEnergyBurned` for the workout interval via the native
 * module, which filters out this app's own prior basal writes so a re-export
 * doesn't compound. Returns 0 on any failure — the native save then skips
 * emitting the Basal sample and Apple Fitness renders Active = Total, matching
 * pre-split behavior.
 */
async function queryBasalEnergyKcal(startedAtMs: number, endedAtMs: number): Promise<number> {
  const options = {
    startDate: new Date(startedAtMs).toISOString(),
    endDate: new Date(endedAtMs).toISOString(),
  };
  try {
    const kcal = await AppleHealthWorkout.queryBasalEnergyKcal(options);
    appendAppleHealthDiagnostic('basalEnergy-query-success', { options, totalKcal: kcal });
    return Number.isFinite(kcal) && kcal > 0 ? kcal : 0;
  } catch (error: unknown) {
    appendAppleHealthDiagnostic('basalEnergy-query-error', { error, options });
    return 0;
  }
}

interface ResolveBasalArgs {
  queriedBasalKcal: number;
  durationSeconds: number;
}

/**
 * Picks the basal kcal value for the workout. HealthKit is the source of truth
 * when it returns a positive number; when it returns 0 (no samples for the
 * window) we fall back to a Mifflin–St Jeor estimate computed from the user
 * profile so Apple Fitness still renders a real Resting figure. With no
 * profile, we pass through 0 — Apple Fitness falls back to Active = Total,
 * which matches pre-fallback behaviour.
 */
function resolveBasalKcal({ queriedBasalKcal, durationSeconds }: ResolveBasalArgs): number {
  if (queriedBasalKcal > 0) {
    return queriedBasalKcal;
  }
  if (durationSeconds <= 0) {
    return 0;
  }
  const profile = useUserProfileStore.getState().profile;
  const mifflinInputs = toMifflinInputs(profile);
  if (mifflinInputs === null) {
    return 0;
  }
  const estimate = basalKcalForWindow(mifflinInputs, durationSeconds);
  appendAppleHealthDiagnostic('basalEnergy-mifflin-fallback', { estimate, durationSeconds });
  return estimate;
}

async function ensureWorkoutWriteAccess(workout: SaveCyclingWorkoutOptions, startMs: number, endMs: number) {
  const hasSamples = (samples: readonly { timestampMs: number }[]) =>
    samples.some(({ timestampMs }) => timestampMs >= startMs && timestampMs <= endMs);
  const required = (
    [
      ['HKWorkoutTypeIdentifier', true],
      ['HKQuantityTypeIdentifierActiveEnergyBurned', workout.activeEnergyKcal > 0],
      ['HKQuantityTypeIdentifierBasalEnergyBurned', workout.basalEnergyKcal > 0],
      ['HKQuantityTypeIdentifierDistanceCycling', workout.totalDistanceMeters > 0],
      ['HKQuantityTypeIdentifierHeartRate', hasSamples(workout.heartRateSamples)],
      ['HKQuantityTypeIdentifierCyclingPower', hasSamples(workout.cyclingPowerSamples)],
      ['HKQuantityTypeIdentifierCyclingCadence', hasSamples(workout.cyclingCadenceSamples)],
      ['HKQuantityTypeIdentifierCyclingSpeed', hasSamples(workout.cyclingSpeedSamples)],
    ] as const satisfies readonly (readonly [WriteTypeIdentifier, boolean])[]
  )
    .filter(([, needed]) => needed)
    .map(([identifier]) => identifier);
  const initial = readWriteStatuses('before-export');
  if (!initial) {
    return;
  }
  const needsRequest = required.some((identifier) => initial[identifier] === HEALTHKIT_NOT_DETERMINED);
  if (needsRequest) {
    await initWithWritePermissions({ refresh: true });
  }
  const statuses = needsRequest ? readWriteStatuses('after-export-request') : initial;
  if (!statuses) {
    return;
  }

  const labelsFor = (status: number) =>
    required.filter((identifier) => statuses[identifier] === status).map((identifier) => WRITE_TYPE_LABELS[identifier]);
  const denied = labelsFor(HEALTHKIT_SHARING_DENIED);
  const pending = labelsFor(HEALTHKIT_NOT_DETERMINED);
  const messages = [];
  if (denied.length > 0) {
    messages.push(`${writeAccessRecoveryMessage(denied)} Then retry.`);
  }
  if (pending.length > 0) {
    messages.push(`Permission still pending for ${pending.join(', ')}. Retry the export to request access.`);
  }
  if (messages.length > 0) {
    throw new Error(messages.join(' '));
  }
}

export async function saveWorkout(
  session: PersistedTrainingSession,
  samples: PersistedTrainingSample[],
): Promise<SaveWorkoutResult> {
  assertAppleHealthAvailable();
  const startDate = new Date(session.startedAtMs).toISOString();
  const endDateMs = session.endedAtMs ?? session.startedAtMs + session.elapsedSeconds * 1000;
  const endDate = new Date(endDateMs).toISOString();
  const heartRateSamples = mapHeartRateSamples(samples);
  const measuredPowerSamples = samplesWithMeasuredPower(samples);
  const cyclingPowerSamples = mapCyclingSamples(measuredPowerSamples, (metrics) => metrics.power);
  const cyclingCadenceSamples = mapCyclingSamples(samples, (metrics) => metrics.cadence);
  const cyclingSpeedSamples = mapCyclingSamples(samples, (metrics) => metrics.speed * KMH_TO_MPS);
  // The workout keeps its real start and end; the pause events are what tell
  // HealthKit which parts of that window were not effort. See
  // `toWorkoutEvents` for why an old ride without a pause history stays whole.
  const workoutEvents = toWorkoutEvents(session.pauseEvents, session.startedAtMs, endDateMs);
  const queriedBasalKcal = await queryBasalEnergyKcal(session.startedAtMs, endDateMs);
  const basalEnergyKcal = resolveBasalKcal({
    queriedBasalKcal,
    durationSeconds: Math.max(0, (endDateMs - session.startedAtMs) / 1000),
  });

  try {
    const workout = {
      startDate,
      endDate,
      activeEnergyKcal: session.totalCaloriesKcal,
      basalEnergyKcal,
      totalDistanceMeters: session.totalDistanceMeters,
      heartRateSamples,
      cyclingPowerSamples,
      cyclingCadenceSamples,
      cyclingSpeedSamples,
      workoutEvents,
    };
    await ensureWorkoutWriteAccess(workout, session.startedAtMs, endDateMs);
    const workoutId = await AppleHealthWorkout.saveCyclingWorkout(workout);
    appendAppleHealthDiagnostic('saveWorkout-success', {
      workoutId,
      startDate,
      endDate,
      activeEnergyKcal: session.totalCaloriesKcal,
      basalEnergyKcal,
      distanceMeters: session.totalDistanceMeters,
      hrSampleCount: heartRateSamples.length,
      powerSampleCount: cyclingPowerSamples.length,
      cadenceSampleCount: cyclingCadenceSamples.length,
      speedSampleCount: cyclingSpeedSamples.length,
      workoutEvents,
      // What HealthKit should report as the workout's duration, next to what the
      // app recorded, so a device check can compare the two without arithmetic.
      impliedActiveSeconds: impliedActiveSeconds(workoutEvents, session.startedAtMs, endDateMs),
      recordedElapsedSeconds: session.elapsedSeconds,
    });
    return { workoutId };
  } catch (error: unknown) {
    appendAppleHealthDiagnostic('saveWorkout-error', {
      error,
      startDate,
      endDate,
      activeEnergyKcal: session.totalCaloriesKcal,
      basalEnergyKcal,
      distanceMeters: session.totalDistanceMeters,
      hrSampleCount: heartRateSamples.length,
      powerSampleCount: cyclingPowerSamples.length,
      cadenceSampleCount: cyclingCadenceSamples.length,
      speedSampleCount: cyclingSpeedSamples.length,
      workoutEvents,
    });
    throw normalizeHealthKitError(error, 'Failed to save Apple Health workout.');
  }
}

type AppleHealthProfilePartial = Partial<{
  [F in UserProfileField]: F extends 'sex' ? BiologicalSex : F extends 'dateOfBirth' ? string : number;
}>;

async function readHealthValue<R>(query: () => Promise<R>): Promise<R | null> {
  try {
    return await query();
  } catch {
    return null;
  }
}

export async function getBiologicalSex(): Promise<BiologicalSex | null> {
  const sex = await readHealthValue(() => AppleHealthWorkout.getBiologicalSex());
  return sex === 'male' || sex === 'female' ? sex : null;
}

export async function getDateOfBirth(): Promise<string | null> {
  const date = await readHealthValue(() => AppleHealthWorkout.getDateOfBirth());
  return typeof date === 'string' && date.length > 0 ? date.slice(0, 10) : null;
}

export async function getLatestWeightKg(): Promise<number | null> {
  const weight = await readHealthValue(() => AppleHealthWorkout.getLatestWeightKg());
  return typeof weight === 'number' && Number.isFinite(weight) && weight > 0 ? weight : null;
}

export async function getLatestHeightCm(): Promise<number | null> {
  const height = await readHealthValue(() => AppleHealthWorkout.getLatestHeightCm());
  return typeof height === 'number' && Number.isFinite(height) && height > 0 ? height : null;
}

export async function loadProfileFromAppleHealth(): Promise<AppleHealthProfilePartial> {
  assertAppleHealthAvailable();
  // Block on init so the four characteristic-type reads don't run before iOS
  // has prompted for the new Sex / DOB / Weight / Height read permissions.
  // Without this, on app upgrade the auto-sync runs to completion before the
  // user has a chance to grant the new types and silently returns no fields.
  await initWithWritePermissions();
  const [sex, dateOfBirth, weightKg, heightCm] = await Promise.all([
    getBiologicalSex(),
    getDateOfBirth(),
    getLatestWeightKg(),
    getLatestHeightCm(),
  ]);
  const partial: AppleHealthProfilePartial = {};
  if (sex !== null) {
    partial.sex = sex;
  }
  if (dateOfBirth !== null) {
    partial.dateOfBirth = dateOfBirth;
  }
  if (weightKg !== null) {
    partial.weightKg = weightKg;
  }
  if (heightCm !== null) {
    partial.heightCm = heightCm;
  }
  return partial;
}
