import { uploadSessionToProvider } from '../uploadOrchestrator';
import { getExportProvider } from '../exportProviderRegistry';
import { getSessionById, getSamplesBySessionId } from '../../db/trainingSessionRepository';
import {
  claimProviderUpload,
  getOrCreateProviderUpload,
  getProviderUpload,
  markProviderUploadInterrupted,
  updateProviderUploadState,
} from '../../db/providerUploadRepository';
import { loadProviderGearLink, markProviderGearLinkStale } from '../../providerGear/providerGearLinkStorage';
import { useProviderGearLinkStore } from '../../../store/providerGearLinkStore';

import type { ExportProvider } from '../ExportProvider';
import type { PersistedProviderUpload } from '../../../types/sessionPersistence';

jest.mock('../exportProviderRegistry', () => ({
  getExportProvider: jest.fn(),
}));

jest.mock('../../db/trainingSessionRepository', () => ({
  getSessionById: jest.fn(),
  getSamplesBySessionId: jest.fn(),
}));

jest.mock('../../db/providerUploadRepository', () => ({
  claimInterruptedProviderUpload: jest.fn(),
  claimProviderUpload: jest.fn(),
  getOrCreateProviderUpload: jest.fn(),
  getProviderUpload: jest.fn(),
  markInterruptedProviderUploadAcknowledged: jest.fn(),
  markProviderUploadInterrupted: jest.fn(),
  updateProviderUploadState: jest.fn(),
}));

jest.mock('../../providerGear/providerGearLinkStorage', () => ({
  loadProviderGearLink: jest.fn(),
  markProviderGearLinkStale: jest.fn(),
}));

const mockGetExportProvider = getExportProvider as jest.MockedFunction<typeof getExportProvider>;
const mockGetSessionById = getSessionById as jest.MockedFunction<typeof getSessionById>;
const mockGetSamplesBySessionId = getSamplesBySessionId as jest.MockedFunction<typeof getSamplesBySessionId>;
const mockClaimProviderUpload = claimProviderUpload as jest.MockedFunction<typeof claimProviderUpload>;
const mockGetOrCreateProviderUpload = getOrCreateProviderUpload as jest.MockedFunction<
  typeof getOrCreateProviderUpload
>;
const mockGetProviderUpload = getProviderUpload as jest.MockedFunction<typeof getProviderUpload>;
const mockMarkProviderUploadInterrupted = markProviderUploadInterrupted as jest.MockedFunction<
  typeof markProviderUploadInterrupted
>;
const mockUpdateProviderUploadState = updateProviderUploadState as jest.MockedFunction<
  typeof updateProviderUploadState
>;
const mockLoadProviderGearLink = loadProviderGearLink as jest.MockedFunction<typeof loadProviderGearLink>;
const mockMarkProviderGearLinkStale = markProviderGearLinkStale as jest.MockedFunction<
  typeof markProviderGearLinkStale
>;

const FINISHED_SESSION = {
  id: 'session-1',
  status: 'finished' as const,
  startedAtMs: 1000,
  endedAtMs: 2000,
  elapsedSeconds: 60,
  totalDistanceMeters: 500,
  totalCaloriesKcal: 10,
  currentMetrics: {
    speed: 0,
    cadence: 0,
    power: 0,
    heartRate: null,
    resistance: null,
    distance: 500,
  },
  savedBikeSnapshot: null,
  savedHrSnapshot: null,
  uploadState: 'ready' as const,
  createdAtMs: 1000,
  updatedAtMs: 2000,
};

const READY_UPLOAD: PersistedProviderUpload = {
  id: 'upload-1',
  sessionId: 'session-1',
  providerId: 'strava',
  uploadState: 'ready',
  externalId: null,
  errorMessage: null,
  createdAtMs: 3000,
  updatedAtMs: 3000,
};

function createMockProvider(overrides?: Partial<ExportProvider>): ExportProvider {
  return {
    id: 'strava',
    name: 'Strava',
    isConfigured: () => true,
    exportSession: jest.fn().mockResolvedValue({ success: true, externalId: 'ext-123' }),
    ...overrides,
  };
}

describe('uploadOrchestrator', () => {
  beforeEach(() => {
    mockLoadProviderGearLink.mockResolvedValue(null);
    mockMarkProviderGearLinkStale.mockResolvedValue([]);
    useProviderGearLinkStore.setState({ links: [], hydrated: false });
  });

  it('uploads successfully and transitions state through uploading to uploaded', async () => {
    const provider = createMockProvider();
    mockGetExportProvider.mockReturnValue(provider);
    mockGetSessionById.mockReturnValue(FINISHED_SESSION);
    mockGetOrCreateProviderUpload.mockReturnValue(READY_UPLOAD);
    mockClaimProviderUpload.mockReturnValue({
      ...READY_UPLOAD,
      uploadState: 'uploading',
    });
    mockGetSamplesBySessionId.mockReturnValue([]);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: true,
      externalId: 'ext-123',
    });
    expect(mockClaimProviderUpload).toHaveBeenCalledWith({
      sessionId: 'session-1',
      providerId: 'strava',
    });
    expect(mockUpdateProviderUploadState).toHaveBeenNthCalledWith(1, {
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'uploaded',
      externalId: 'ext-123',
      errorMessage: null,
    });
  });

  it('loads or creates the provider upload record through the repository helper', async () => {
    const provider = createMockProvider();
    mockGetExportProvider.mockReturnValue(provider);
    mockGetSessionById.mockReturnValue(FINISHED_SESSION);
    mockGetOrCreateProviderUpload.mockReturnValue(READY_UPLOAD);
    mockClaimProviderUpload.mockReturnValue({
      ...READY_UPLOAD,
      uploadState: 'uploading',
    });
    mockGetSamplesBySessionId.mockReturnValue([]);

    await uploadSessionToProvider('session-1', 'strava');

    expect(mockGetOrCreateProviderUpload).toHaveBeenCalledWith({
      sessionId: 'session-1',
      providerId: 'strava',
    });
  });

  it('fails gracefully when provider is not registered', async () => {
    mockGetExportProvider.mockReturnValue(undefined);

    const result = await uploadSessionToProvider('session-1', 'unknown');

    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain('not registered');
  });

  it('fails gracefully when provider is not configured', async () => {
    const provider = createMockProvider({ isConfigured: () => false });
    mockGetExportProvider.mockReturnValue(provider);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain('not configured');
  });

  it('fails gracefully when session is not found', async () => {
    mockGetExportProvider.mockReturnValue(createMockProvider());
    mockGetSessionById.mockReturnValue(null);

    const result = await uploadSessionToProvider('missing', 'strava');

    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain('not found');
  });

  it('fails gracefully when session is not finished', async () => {
    mockGetExportProvider.mockReturnValue(createMockProvider());
    mockGetSessionById.mockReturnValue({
      ...FINISHED_SESSION,
      status: 'active' as const,
    });

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain('not finished');
  });

  it('reclassifies an uploading row this process does not own as interrupted', async () => {
    const provider = createMockProvider();
    mockGetExportProvider.mockReturnValue(provider);
    mockGetSessionById.mockReturnValue(FINISHED_SESSION);
    mockGetOrCreateProviderUpload.mockReturnValue({
      ...READY_UPLOAD,
      uploadState: 'uploading',
    });
    mockMarkProviderUploadInterrupted.mockReturnValue({ ...READY_UPLOAD, uploadState: 'interrupted' });

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result.success).toBe(false);
    expect(result.needsInterruptionDecision).toBe(true);
    expect(mockMarkProviderUploadInterrupted).toHaveBeenCalledWith({ sessionId: 'session-1', providerId: 'strava' });
    expect(provider.exportSession).not.toHaveBeenCalled();
    expect(mockClaimProviderUpload).not.toHaveBeenCalled();
    expect(mockUpdateProviderUploadState).not.toHaveBeenCalled();
  });

  it('returns success for already uploaded session', async () => {
    mockGetExportProvider.mockReturnValue(createMockProvider());
    mockGetSessionById.mockReturnValue(FINISHED_SESSION);
    mockGetOrCreateProviderUpload.mockReturnValue({
      ...READY_UPLOAD,
      uploadState: 'uploaded',
      externalId: 'ext-99',
    });

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: true,
      externalId: 'ext-99',
      // Reported so the caller can say the ride was already there rather than
      // announcing an upload that never ran.
      alreadyUploaded: true,
    });
    expect(mockClaimProviderUpload).not.toHaveBeenCalled();
    expect(mockUpdateProviderUploadState).not.toHaveBeenCalled();
  });

  it('returns already in progress when another caller wins the upload claim race', async () => {
    mockGetExportProvider.mockReturnValue(createMockProvider());
    mockGetSessionById.mockReturnValue(FINISHED_SESSION);
    mockGetOrCreateProviderUpload.mockReturnValue(READY_UPLOAD);
    mockClaimProviderUpload.mockReturnValue(null);
    mockGetProviderUpload.mockReturnValue({
      ...READY_UPLOAD,
      uploadState: 'uploading',
    });

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: false,
      errorMessage: 'Upload already in progress.',
    });
    expect(mockGetProviderUpload).toHaveBeenCalledWith('session-1', 'strava');
    expect(mockUpdateProviderUploadState).not.toHaveBeenCalled();
  });

  it('transitions to failed when provider returns unsuccessful result', async () => {
    const provider = createMockProvider({
      exportSession: jest.fn().mockResolvedValue({ success: false, errorMessage: 'Rate limited' }),
    });
    mockGetExportProvider.mockReturnValue(provider);
    mockGetSessionById.mockReturnValue(FINISHED_SESSION);
    mockGetOrCreateProviderUpload.mockReturnValue(READY_UPLOAD);
    mockClaimProviderUpload.mockReturnValue({
      ...READY_UPLOAD,
      uploadState: 'uploading',
    });
    mockGetSamplesBySessionId.mockReturnValue([]);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: false,
      errorMessage: 'Rate limited',
    });
    expect(mockUpdateProviderUploadState).toHaveBeenLastCalledWith({
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'failed',
      externalId: null,
      errorMessage: 'Rate limited',
    });
  });

  it('transitions to failed when provider throws an error', async () => {
    const provider = createMockProvider({
      exportSession: jest.fn().mockRejectedValue(new Error('Network timeout')),
    });
    mockGetExportProvider.mockReturnValue(provider);
    mockGetSessionById.mockReturnValue(FINISHED_SESSION);
    mockGetOrCreateProviderUpload.mockReturnValue(READY_UPLOAD);
    mockClaimProviderUpload.mockReturnValue({
      ...READY_UPLOAD,
      uploadState: 'uploading',
    });
    mockGetSamplesBySessionId.mockReturnValue([]);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: false,
      errorMessage: 'Network timeout',
    });
    expect(mockUpdateProviderUploadState).toHaveBeenLastCalledWith({
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'failed',
      externalId: null,
      errorMessage: 'Network timeout',
    });
  });

  const LINKED_GEAR = {
    providerId: 'strava',
    localGearId: 'bike-1',
    localGearType: 'bike' as const,
    providerGearId: 'gear-1',
    providerGearName: 'Rave',
    providerGearType: 'bike' as const,
    stale: false,
    lastSyncedAtMs: 1,
  };

  const SESSION_WITH_BIKE = {
    ...FINISHED_SESSION,
    savedBikeSnapshot: { id: 'bike-1', name: 'Rave' },
  };

  function arrangeUpload(provider: ExportProvider) {
    mockGetExportProvider.mockReturnValue(provider);
    mockGetSessionById.mockReturnValue(SESSION_WITH_BIKE);
    mockGetOrCreateProviderUpload.mockReturnValue(READY_UPLOAD);
    mockClaimProviderUpload.mockReturnValue({ ...READY_UPLOAD, uploadState: 'uploading' });
    mockGetSamplesBySessionId.mockReturnValue([]);
  }

  it('reconciles linked gear after a successful upload when a link exists', async () => {
    const reconcileGear = jest.fn().mockResolvedValue({ status: 'ok' });
    arrangeUpload(createMockProvider({ reconcileGear }));
    mockLoadProviderGearLink.mockResolvedValue(LINKED_GEAR);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({ providerId: 'strava', success: true, externalId: 'ext-123' });
    expect(mockLoadProviderGearLink).toHaveBeenCalledWith('strava', 'bike-1', 'bike');
    expect(reconcileGear).toHaveBeenCalledWith('ext-123', 'gear-1');
    expect(mockMarkProviderGearLinkStale).not.toHaveBeenCalled();
  });

  it('reconciles with a null gear id when no link exists', async () => {
    const reconcileGear = jest.fn().mockResolvedValue({ status: 'ok' });
    arrangeUpload(createMockProvider({ reconcileGear }));
    mockLoadProviderGearLink.mockResolvedValue(null);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({ providerId: 'strava', success: true, externalId: 'ext-123' });
    expect(reconcileGear).toHaveBeenCalledWith('ext-123', null);
  });

  it('leaves the gear on the activity alone and warns the rider when the link cannot be read', async () => {
    const reconcileGear = jest.fn().mockResolvedValue({ status: 'ok' });
    arrangeUpload(createMockProvider({ reconcileGear }));
    mockLoadProviderGearLink.mockRejectedValue(new Error('storage failure'));

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: true,
      externalId: 'ext-123',
      warningMessage:
        'Workout uploaded, but the bike link could not be read, so the app did not set the bike. Check the bike on the activity.',
    });
    expect(reconcileGear).not.toHaveBeenCalled();
    expect(mockMarkProviderGearLinkStale).not.toHaveBeenCalled();
    expect(mockUpdateProviderUploadState).toHaveBeenLastCalledWith({
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'uploaded',
      externalId: 'ext-123',
      errorMessage: null,
    });
  });

  it('surfaces the reconcile warning without marking the link when linkInvalid is false', async () => {
    const reconcileGear = jest.fn().mockResolvedValue({
      status: 'warning',
      linkInvalid: false,
      message: 'Workout uploaded, but Strava could not attach the linked bike. Reconnect Strava once, then try again.',
    });
    arrangeUpload(createMockProvider({ reconcileGear }));
    mockLoadProviderGearLink.mockResolvedValue(LINKED_GEAR);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: true,
      externalId: 'ext-123',
      warningMessage:
        'Workout uploaded, but Strava could not attach the linked bike. Reconnect Strava once, then try again.',
    });
    expect(mockMarkProviderGearLinkStale).not.toHaveBeenCalled();
  });

  it('shows the link as stale and surfaces the warning when linkInvalid is true', async () => {
    const reconcileGear = jest.fn().mockResolvedValue({
      status: 'warning',
      linkInvalid: true,
      message: 'Workout uploaded, but the linked bike could not be attached. Relink it in Settings.',
    });
    arrangeUpload(createMockProvider({ reconcileGear }));
    mockLoadProviderGearLink.mockResolvedValue(LINKED_GEAR);
    const staleLinks = [{ ...LINKED_GEAR, stale: true }];
    mockMarkProviderGearLinkStale.mockResolvedValue(staleLinks);
    useProviderGearLinkStore.setState({ links: [LINKED_GEAR], hydrated: true });

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: true,
      externalId: 'ext-123',
      warningMessage: 'Workout uploaded, but the linked bike could not be attached. Relink it in Settings.',
    });
    expect(mockMarkProviderGearLinkStale).toHaveBeenCalledWith('strava', 'bike-1', 'bike', 'gear-1');
    expect(useProviderGearLinkStore.getState().links).toEqual(staleLinks);
  });

  it('marks no link when the bike was not linked at the time of the upload', async () => {
    const reconcileGear = jest.fn().mockResolvedValue({
      status: 'warning',
      linkInvalid: true,
      message: 'Workout uploaded, but the linked bike could not be attached. Relink it in Settings.',
    });
    arrangeUpload(createMockProvider({ reconcileGear }));
    mockLoadProviderGearLink.mockResolvedValue(null);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result.success).toBe(true);
    expect(mockMarkProviderGearLinkStale).not.toHaveBeenCalled();
  });

  it('keeps the upload successful even when marking the link stale throws', async () => {
    const reconcileGear = jest.fn().mockResolvedValue({
      status: 'warning',
      linkInvalid: true,
      message: 'Workout uploaded, but the linked bike could not be attached. Relink it in Settings.',
    });
    arrangeUpload(createMockProvider({ reconcileGear }));
    mockLoadProviderGearLink.mockResolvedValue(LINKED_GEAR);
    mockMarkProviderGearLinkStale.mockRejectedValue(new Error('storage failure'));

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({
      providerId: 'strava',
      success: true,
      externalId: 'ext-123',
      warningMessage: 'Workout uploaded, but the linked bike could not be attached. Relink it in Settings.',
    });
    expect(mockUpdateProviderUploadState).toHaveBeenLastCalledWith({
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'uploaded',
      externalId: 'ext-123',
      errorMessage: null,
    });
  });

  it('skips gear reconciliation when the provider does not support it', async () => {
    const provider = createMockProvider(); // no reconcileGear
    arrangeUpload(provider);
    mockLoadProviderGearLink.mockResolvedValue(LINKED_GEAR);

    const result = await uploadSessionToProvider('session-1', 'strava');

    expect(result).toEqual({ providerId: 'strava', success: true, externalId: 'ext-123' });
    expect(mockMarkProviderGearLinkStale).not.toHaveBeenCalled();
  });
});
