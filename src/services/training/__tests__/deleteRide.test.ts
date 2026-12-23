import { claimProviderUpload, getOrCreateProviderUpload } from '../../db/providerUploadRepository';
import { deleteSession, getSamplesBySessionId, getSessionById } from '../../db/trainingSessionRepository';
import { getExportProvider } from '../../export/exportProviderRegistry';
import type { ExportResult } from '../../export/ExportProvider';
import { uploadSessionToProvider } from '../../export/uploadOrchestrator';
import type { PersistedProviderUpload, PersistedTrainingSession } from '../../../types/sessionPersistence';
import { deleteRide } from '../deleteRide';

jest.mock('../../export/exportProviderRegistry', () => ({
  getExportProvider: jest.fn(),
}));

jest.mock('../../db/trainingSessionRepository', () => ({
  deleteSession: jest.fn(),
  getSessionById: jest.fn(),
  getSamplesBySessionId: jest.fn(),
}));

jest.mock('../../db/providerUploadRepository', () => ({
  claimProviderUpload: jest.fn(),
  getOrCreateProviderUpload: jest.fn(),
  updateProviderUploadState: jest.fn(),
}));

const SENT_RIDE_ID = 'session-1766484000000-a1b2c3';
const OTHER_RIDE_ID = 'session-1766397600000-d4e5f6';

const FINISHED_SESSION: PersistedTrainingSession = {
  id: SENT_RIDE_ID,
  status: 'finished',
  startedAtMs: 1766484000000,
  endedAtMs: 1766487600000,
  elapsedSeconds: 3600,
  totalDistanceMeters: 28000,
  totalCaloriesKcal: 540,
  currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: 28000 },
  savedBikeSnapshot: null,
  savedHrSnapshot: null,
  uploadState: 'ready',
  createdAtMs: 1766484000000,
  updatedAtMs: 1766487600000,
};

const READY_UPLOAD: PersistedProviderUpload = {
  id: 'upload-1766487600000-a1b2c3',
  sessionId: SENT_RIDE_ID,
  providerId: 'apple_health',
  uploadState: 'ready',
  externalId: null,
  errorMessage: null,
  createdAtMs: 1766487600000,
  updatedAtMs: 1766487600000,
};

const CLAIMED_UPLOAD: PersistedProviderUpload = { ...READY_UPLOAD, uploadState: 'uploading' };

function startHeldUpload(): { settle: (result: ExportResult) => Promise<unknown> } {
  let releaseExport!: (result: ExportResult) => void;
  const heldExport = new Promise<ExportResult>((resolve) => {
    releaseExport = resolve;
  });
  jest.mocked(getExportProvider).mockReturnValue({
    id: 'apple_health',
    name: 'Apple Health',
    isConfigured: () => true,
    exportSession: () => heldExport,
  });
  jest.mocked(getSessionById).mockReturnValue(FINISHED_SESSION);
  jest.mocked(getSamplesBySessionId).mockReturnValue([]);
  jest.mocked(getOrCreateProviderUpload).mockReturnValue(READY_UPLOAD);
  jest.mocked(claimProviderUpload).mockReturnValue(CLAIMED_UPLOAD);

  const upload = uploadSessionToProvider(SENT_RIDE_ID, 'apple_health');
  return {
    settle: (result) => {
      releaseExport(result);
      return upload;
    },
  };
}

describe('deleteRide', () => {
  test('keeps the ride when one of its uploads is running', async () => {
    const upload = startHeldUpload();

    const outcome = deleteRide(SENT_RIDE_ID);

    expect(outcome).toBe('uploading');
    expect(deleteSession).not.toHaveBeenCalled();
    await upload.settle({ success: true });
  });

  test.each([
    { ending: 'accepted', result: { success: true, externalId: 'workout-1' } },
    { ending: 'rejected', result: { success: false, errorMessage: 'Rate limited' } },
  ])('deletes the ride when its upload has been $ending', async ({ result }) => {
    const upload = startHeldUpload();
    await upload.settle(result);

    const outcome = deleteRide(SENT_RIDE_ID);

    expect(outcome).toBe('deleted');
    expect(deleteSession).toHaveBeenCalledWith(SENT_RIDE_ID);
  });

  test('deletes a ride when only another ride is being uploaded', async () => {
    const upload = startHeldUpload();

    const outcome = deleteRide(OTHER_RIDE_ID);

    expect(outcome).toBe('deleted');
    expect(deleteSession).toHaveBeenCalledWith(OTHER_RIDE_ID);
    await upload.settle({ success: true });
  });
});
