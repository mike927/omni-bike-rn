import type { ExportProvider, ExportResult, GearReconcileOutcome } from './ExportProvider';
import { serializeSessionToTcx } from './formats/tcxSerializer';
import { getValidAccessToken } from '../strava/stravaAuthService';
import { attachStravaGearToActivity, clearStravaGearFromActivity, listStravaGear } from '../strava/stravaGearService';
import {
  describeStravaUploadFailure,
  STRAVA_UNANSWERED_UPLOAD_MESSAGE,
  STRAVA_UNCONFIRMED_MESSAGE,
  StravaUnreachableError,
} from '../strava/stravaErrors';
import { classifyStravaGearFailure } from '../strava/stravaGearReconcile';
import { uploadActivity, waitForProcessing } from '../strava/stravaApiClient';
import { STRAVA_CLIENT_ID } from '../strava/stravaConstants';
import { useStravaConnectionStore } from '../../store/stravaConnectionStore';
import type { GearType } from '../../types/gear';
import type { ProviderGearSummary } from '../../types/providerGear';
import type { PersistedTrainingSession, PersistedTrainingSample } from '../../types/sessionPersistence';

const PROVIDER_ID = 'strava';
const PROVIDER_NAME = 'Strava';

function buildActivityName(session: PersistedTrainingSession): string {
  const date = new Date(session.startedAtMs);
  const formatted = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `Indoor Cycling \u2014 ${formatted}`;
}

export class StravaExportProvider implements ExportProvider {
  readonly id = PROVIDER_ID;
  readonly name = PROVIDER_NAME;

  isConfigured(): boolean {
    if (!STRAVA_CLIENT_ID) {
      return false;
    }
    return useStravaConnectionStore.getState().connected;
  }

  async exportSession(session: PersistedTrainingSession, samples: PersistedTrainingSample[]): Promise<ExportResult> {
    let accessToken: string;
    try {
      accessToken = await getValidAccessToken();
    } catch (error: unknown) {
      console.error('[StravaExportProvider] Failed to get access token:', error);
      return { success: false, errorMessage: describeStravaUploadFailure(error) };
    }

    const tcxData = serializeSessionToTcx(session, samples);
    const activityName = buildActivityName(session);
    const externalId = `${session.id}.tcx`;

    let uploadResponse;
    try {
      uploadResponse = await uploadActivity(accessToken, tcxData, activityName, externalId);
    } catch (error: unknown) {
      console.error('[StravaExportProvider] Upload request failed:', error);
      // The file may have reached Strava before the connection dropped.
      const isUnanswered = error instanceof StravaUnreachableError;
      const errorMessage = isUnanswered ? STRAVA_UNANSWERED_UPLOAD_MESSAGE : describeStravaUploadFailure(error);
      return { success: false, errorMessage };
    }

    let processedUpload;
    try {
      processedUpload = await waitForProcessing(accessToken, uploadResponse.id);
    } catch (error: unknown) {
      console.error('[StravaExportProvider] Processing poll failed:', error);
      return { success: false, errorMessage: STRAVA_UNCONFIRMED_MESSAGE };
    }

    if (processedUpload.error) {
      return { success: false, errorMessage: processedUpload.error };
    }

    return {
      success: true,
      externalId: processedUpload.activityId === null ? undefined : String(processedUpload.activityId),
    };
  }

  async listAvailableGear(gearType: GearType): Promise<ProviderGearSummary[]> {
    return listStravaGear(gearType);
  }

  async reconcileGear(activityId: string, desiredProviderGearId: string | null): Promise<GearReconcileOutcome> {
    const isClear = desiredProviderGearId === null;

    try {
      if (isClear) {
        await clearStravaGearFromActivity(activityId);
      } else {
        await attachStravaGearToActivity(activityId, desiredProviderGearId);
      }
      return { status: 'ok' };
    } catch (error: unknown) {
      const rawMessage =
        error instanceof Error
          ? error.message
          : isClear
            ? 'Failed to clear provider gear.'
            : 'Failed to attach provider gear.';
      console.error(`[StravaExportProvider] Gear reconciliation failed for activity "${activityId}":`, error);

      const { linkInvalid, message } = classifyStravaGearFailure({ isClear, rawMessage });
      return { status: 'warning', linkInvalid, message };
    }
  }
}
