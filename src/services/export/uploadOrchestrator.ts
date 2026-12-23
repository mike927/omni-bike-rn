import { getExportProvider } from './exportProviderRegistry';
import { getSessionById, getSamplesBySessionId } from '../db/trainingSessionRepository';
import {
  claimInterruptedProviderUpload,
  claimProviderUpload,
  getOrCreateProviderUpload,
  getProviderUpload,
  markInterruptedProviderUploadAcknowledged,
  markProviderUploadInterrupted,
  updateProviderUploadState,
} from '../db/providerUploadRepository';
import { loadProviderGearLink } from '../providerGear/providerGearLinkStorage';
import { useProviderGearLinkStore } from '../../store/providerGearLinkStore';
import type { ExportProvider, ExportResult, GearReconcileOutcome } from './ExportProvider';
import type { LinkedProviderGear } from '../../types/providerGear';
import type {
  PersistedProviderUpload,
  PersistedTrainingSession,
  SessionUploadState,
  UpdateProviderUploadStateInput,
} from '../../types/sessionPersistence';

interface UploadSessionResult {
  providerId: string;
  success: boolean;
  externalId?: string;
  errorMessage?: string;
  warningMessage?: string;
  /**
   * A previous attempt was interrupted before the app learned its outcome, so the
   * app cannot tell whether the provider already has this ride. The caller must
   * let the user settle it: {@link resendInterruptedUpload} or
   * {@link acknowledgeInterruptedUpload}. Never resolved by guessing here.
   */
  needsInterruptionDecision?: boolean;
  /**
   * The row was already settled as uploaded before this call, so nothing was sent
   * to the provider. Callers use it to avoid reporting an upload that never ran.
   */
  alreadyUploaded?: boolean;
  /**
   * Another call in this process is still sending the ride, so this one did nothing.
   * Its outcome is not known yet; callers must not report it as a failure.
   */
  alreadyUploading?: boolean;
}

const UPLOAD_NOT_STARTED_MESSAGE = 'Upload could not be started.';
const GEAR_LINK_UNREADABLE_MESSAGE =
  'Workout uploaded, but the bike link could not be read, so the app did not set the bike. Check the bike on the activity.';
const RESULT_NOT_STORED_MESSAGE =
  'The app could not store this result, so it will ask about this ride again. The ride itself does not need to be sent again.';

/**
 * Keys of the uploads this process is currently running. A persisted `uploading`
 * row is only trustworthy while its key is in here: anything else was left behind
 * by a process that was killed, which is a different situation with a different
 * recovery. This is deliberately not a job queue, just the liveness fact the
 * persisted state cannot carry across a launch.
 */
const liveUploads = new Set<string>();

/**
 * Failures the app was told about but could not store. Each left its row `uploading`
 * with no live owner, which on its own reads as an unknown outcome. Like the set
 * above, this fact ends with the process: after a restart the row becomes `interrupted`.
 */
const unstoredFailureByKey = new Map<string, UpdateProviderUploadStateInput>();

function uploadKey(sessionId: string, providerId: string): string {
  return `${sessionId}::${providerId}`;
}

export function isRideUploading(sessionId: string): boolean {
  const ridePrefix = uploadKey(sessionId, '');
  const belongsToRide = (key: string) => key.startsWith(ridePrefix);
  return [...liveUploads].some(belongsToRide);
}

function interruptionNotice(providerName: string): string {
  return `The last upload to ${providerName} was interrupted before it finished, so the app cannot tell whether ${providerName} already has this ride.`;
}

function interruptionDecision(providerId: string, providerName: string): UploadSessionResult {
  return {
    providerId,
    success: false,
    errorMessage: interruptionNotice(providerName),
    needsInterruptionDecision: true,
  };
}

function alreadyUploadedResult(providerId: string, upload: PersistedProviderUpload): UploadSessionResult {
  return { providerId, success: true, externalId: upload.externalId ?? undefined, alreadyUploaded: true };
}

function alreadyUploadingResult(providerId: string): UploadSessionResult {
  return { providerId, success: false, alreadyUploading: true };
}

/**
 * Reports what happened to a call whose claim was refused, from the row as it
 * stands now. An `interrupted` row never reaches here: both callers check that
 * state and hand the decision to the user before attempting a claim.
 */
function describeUpload(providerId: string, upload: PersistedProviderUpload | null): UploadSessionResult {
  if (upload?.uploadState === 'uploaded') {
    return alreadyUploadedResult(providerId, upload);
  }

  if (upload?.uploadState === 'uploading') {
    return alreadyUploadingResult(providerId);
  }

  return { providerId, success: false, errorMessage: UPLOAD_NOT_STARTED_MESSAGE };
}

interface UploadContext {
  provider: ExportProvider;
  session: PersistedTrainingSession;
}

type UploadContextResult = { ok: true; context: UploadContext } | { ok: false; failure: UploadSessionResult };

function resolveUploadContext(sessionId: string, providerId: string): UploadContextResult {
  const provider = getExportProvider(providerId);
  if (!provider) {
    return {
      ok: false,
      failure: { providerId, success: false, errorMessage: `Provider "${providerId}" is not registered.` },
    };
  }

  if (!provider.isConfigured()) {
    return {
      ok: false,
      failure: { providerId, success: false, errorMessage: `Provider "${providerId}" is not configured.` },
    };
  }

  const session = getSessionById(sessionId);
  if (!session) {
    return { ok: false, failure: { providerId, success: false, errorMessage: `Session "${sessionId}" not found.` } };
  }

  if (session.status !== 'finished') {
    return {
      ok: false,
      failure: { providerId, success: false, errorMessage: `Session "${sessionId}" is not finished.` },
    };
  }

  return { ok: true, context: { provider, session } };
}

async function applyGearReconciliation(
  sessionId: string,
  providerId: string,
  activityId: string,
  bikeId: string,
  reconcileGear: (activityId: string, gearId: string | null) => Promise<GearReconcileOutcome>,
): Promise<string | undefined> {
  let linkedGear: LinkedProviderGear | null;
  try {
    linkedGear = await loadProviderGearLink(providerId, bikeId, 'bike');
  } catch (readError: unknown) {
    // The provider already has the ride: letting this throw would store the upload as failed and invite a duplicate.
    console.error(`[uploadOrchestrator] Failed to read the provider gear link for session "${sessionId}":`, readError);
    return GEAR_LINK_UNREADABLE_MESSAGE;
  }

  const outcome = await reconcileGear(activityId, linkedGear?.providerGearId ?? null);

  if (outcome.status !== 'warning') {
    return undefined;
  }

  if (outcome.linkInvalid && linkedGear) {
    try {
      await useProviderGearLinkStore.getState().markLinkStale(providerId, bikeId, 'bike', linkedGear.providerGearId);
    } catch (markError: unknown) {
      console.error(
        `[uploadOrchestrator] Failed to mark provider gear link stale for session "${sessionId}":`,
        markError,
      );
    }
  }

  return outcome.message;
}

// Finishes an upload the provider has accepted. From here on `failed` would be a lie
// a plain retry turns into a duplicate, so an error lands the row in `interrupted`,
// without its text: the ride was sent, only the local record is missing.
async function settleAcceptedUpload(
  sessionId: string,
  providerId: string,
  { provider, session }: UploadContext,
  externalId: string | undefined,
): Promise<UploadSessionResult> {
  let gearWarning: string | undefined;

  try {
    if (externalId && session.savedBikeSnapshot && provider.reconcileGear) {
      gearWarning = await applyGearReconciliation(
        sessionId,
        providerId,
        externalId,
        session.savedBikeSnapshot.id,
        provider.reconcileGear.bind(provider),
      );
    }

    updateProviderUploadState({
      sessionId,
      providerId,
      uploadState: 'uploaded',
      externalId: externalId ?? null,
      // Gear-reconciliation warnings are surfaced once via the return value but not stored
      // permanently, so the upload record stays clean and doesn't block future retries.
      errorMessage: null,
    });
    return { providerId, success: true, externalId, warningMessage: gearWarning };
  } catch (error: unknown) {
    console.error(`[uploadOrchestrator] Failed to store the accepted upload for session "${sessionId}":`, error);

    try {
      markProviderUploadInterrupted({ sessionId, providerId });
    } catch (markError: unknown) {
      // The row stays `uploading` with no live owner, which the next send or launch turns into `interrupted`.
      console.error(
        `[uploadOrchestrator] Failed to mark the accepted upload interrupted for session "${sessionId}":`,
        markError,
      );
    }

    const warningMessage = gearWarning ? `${gearWarning} ${RESULT_NOT_STORED_MESSAGE}` : RESULT_NOT_STORED_MESSAGE;
    return { providerId, success: true, externalId, warningMessage };
  }
}

/**
 * Where a claimed upload lands when the export does not succeed. An ordinary attempt goes
 * to `failed`, which a plain retry may claim. A resend of an interrupted attempt
 * goes back to `interrupted`: this attempt failing says nothing about whether the
 * *earlier* one reached the provider, so the uncertainty has to survive it and the
 * next send has to pass through the same explicit decision.
 */
type UploadFailureState = Extract<SessionUploadState, 'failed' | 'interrupted'>;

async function exportClaimedRide({ provider, session }: UploadContext): Promise<ExportResult> {
  try {
    const samples = getSamplesBySessionId(session.id);
    return await provider.exportSession(session, samples);
  } catch (error: unknown) {
    console.error(`[uploadOrchestrator] Upload to "${provider.id}" failed for session "${session.id}":`, error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown upload error';
    return { success: false, errorMessage };
  }
}

function settleFailedUpload(failure: UpdateProviderUploadStateInput): UploadSessionResult {
  try {
    updateProviderUploadState(failure);
  } catch (error: unknown) {
    console.error(`[uploadOrchestrator] Failed to store the failed upload for session "${failure.sessionId}":`, error);
    unstoredFailureByKey.set(uploadKey(failure.sessionId, failure.providerId), failure);
  }

  return { providerId: failure.providerId, success: false, errorMessage: failure.errorMessage ?? undefined };
}

/**
 * Runs a claimed upload. The row is already `uploading`; registering the key here
 * is what lets a later call tell this live operation apart from an abandoned row,
 * and the `finally` is what stops a crashed attempt from looking live forever.
 */
async function runClaimedUpload(
  sessionId: string,
  providerId: string,
  context: UploadContext,
  failureState: UploadFailureState,
): Promise<UploadSessionResult> {
  const key = uploadKey(sessionId, providerId);
  liveUploads.add(key);

  try {
    const exportResult = await exportClaimedRide(context);

    if (exportResult.success) {
      return await settleAcceptedUpload(sessionId, providerId, context, exportResult.externalId);
    }

    return settleFailedUpload({
      sessionId,
      providerId,
      uploadState: failureState,
      externalId: null,
      errorMessage: exportResult.errorMessage ?? null,
    });
  } finally {
    liveUploads.delete(key);
  }
}

/** The upload as the app knows it: a failure it could not store replaces the row's stale `uploading`. */
export function loadProviderUpload(sessionId: string, providerId: string): PersistedProviderUpload | null {
  const upload = getProviderUpload(sessionId, providerId);
  const unstoredFailure = unstoredFailureByKey.get(uploadKey(sessionId, providerId));
  return upload && unstoredFailure ? { ...upload, ...unstoredFailure } : upload;
}

// Settles an `uploading` row nothing in this process owns. Without a remembered failure the
// outcome is not on record, and guessing it either way is a duplicate activity or a lost ride.
function settleOwnerlessUpload(sessionId: string, providerId: string): PersistedProviderUpload | null {
  const key = uploadKey(sessionId, providerId);
  const unstoredFailure = unstoredFailureByKey.get(key);
  if (!unstoredFailure) {
    return markProviderUploadInterrupted({ sessionId, providerId });
  }

  updateProviderUploadState(unstoredFailure);
  unstoredFailureByKey.delete(key);
  return getProviderUpload(sessionId, providerId);
}

export async function uploadSessionToProvider(sessionId: string, providerId: string): Promise<UploadSessionResult> {
  const contextResult = resolveUploadContext(sessionId, providerId);
  if (!contextResult.ok) {
    return contextResult.failure;
  }

  const { context } = contextResult;
  const providerName = context.provider.name;
  let upload = getOrCreateProviderUpload({ sessionId, providerId });

  if (upload.uploadState === 'uploaded') {
    return alreadyUploadedResult(providerId, upload);
  }

  if (upload.uploadState === 'uploading' && !liveUploads.has(uploadKey(sessionId, providerId))) {
    upload = settleOwnerlessUpload(sessionId, providerId) ?? upload;
  }

  if (upload.uploadState === 'uploading') {
    return alreadyUploadingResult(providerId);
  }

  if (upload.uploadState === 'interrupted') {
    return interruptionDecision(providerId, providerName);
  }

  const claimedUpload = claimProviderUpload({ sessionId, providerId });
  if (!claimedUpload) {
    return describeUpload(providerId, getProviderUpload(sessionId, providerId));
  }

  return runClaimedUpload(sessionId, providerId, context, 'failed');
}

/**
 * Sends an interrupted attempt again, after the user has checked the provider and
 * accepted that a duplicate is possible. Never called on the app's own initiative.
 * A resend that fails lands back in `interrupted` rather than `failed`, so the next
 * send still has to be asked for: nothing here settles what the provider holds.
 */
export async function resendInterruptedUpload(sessionId: string, providerId: string): Promise<UploadSessionResult> {
  const contextResult = resolveUploadContext(sessionId, providerId);
  if (!contextResult.ok) {
    return contextResult.failure;
  }

  const { context } = contextResult;
  const claimedUpload = claimInterruptedProviderUpload({ sessionId, providerId });
  if (!claimedUpload) {
    return describeUpload(providerId, getProviderUpload(sessionId, providerId));
  }

  return runClaimedUpload(sessionId, providerId, context, 'interrupted');
}

/**
 * Records the user's answer that the provider already has this ride. Local
 * bookkeeping only: it settles the uncertainty without touching the provider.
 */
export function acknowledgeInterruptedUpload(sessionId: string, providerId: string): UploadSessionResult {
  const acknowledged = markInterruptedProviderUploadAcknowledged({ sessionId, providerId });
  if (acknowledged) {
    return { providerId, success: true, externalId: acknowledged.externalId ?? undefined };
  }

  const latestUpload = getProviderUpload(sessionId, providerId);
  if (latestUpload?.uploadState === 'uploaded') {
    return { providerId, success: true, externalId: latestUpload.externalId ?? undefined };
  }

  return { providerId, success: false, errorMessage: 'This upload is no longer waiting on a decision.' };
}
