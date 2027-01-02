import { getValidAccessToken } from '../../strava/stravaAuthService';
import { uploadActivity, waitForProcessing } from '../../strava/stravaApiClient';
import {
  attachStravaGearToActivity,
  clearStravaGearFromActivity,
  listStravaGear,
} from '../../strava/stravaGearService';
import { useStravaConnectionStore } from '../../../store/stravaConnectionStore';
import { StravaConnectionLostError, StravaResponseError, StravaUnreachableError } from '../../strava/stravaErrors';
import { StravaExportProvider } from '../StravaExportProvider';
import type { PersistedTrainingSession, PersistedTrainingSample } from '../../../types/sessionPersistence';

jest.mock('../formats/tcxSerializer', () => ({
  serializeSessionToTcx: jest.fn().mockReturnValue('<tcx/>'),
}));

jest.mock('../../strava/stravaAuthService', () => ({
  getValidAccessToken: jest.fn(),
}));

jest.mock('../../strava/stravaApiClient', () => ({
  uploadActivity: jest.fn(),
  waitForProcessing: jest.fn(),
}));

jest.mock('../../strava/stravaGearService', () => ({
  attachStravaGearToActivity: jest.fn(),
  clearStravaGearFromActivity: jest.fn(),
  listStravaGear: jest.fn(),
}));

jest.mock('../../strava/stravaConstants', () => ({
  STRAVA_CLIENT_ID: 'test-client-id',
  STRAVA_RECONNECT_ERROR_MARKER: 'Reconnect Strava',
}));

jest.mock('../../../store/stravaConnectionStore', () => ({
  useStravaConnectionStore: {
    getState: jest.fn(),
  },
}));

const mockGetValidAccessToken = getValidAccessToken as jest.Mock;
const mockUploadActivity = uploadActivity as jest.Mock;
const mockWaitForProcessing = waitForProcessing as jest.Mock;
const mockAttachStravaGearToActivity = attachStravaGearToActivity as jest.Mock;
const mockClearStravaGearFromActivity = clearStravaGearFromActivity as jest.Mock;
const mockListStravaGear = listStravaGear as jest.Mock;
const mockGetState = useStravaConnectionStore.getState as jest.Mock;

const BASE_SESSION: PersistedTrainingSession = {
  id: 'session-1',
  status: 'finished',
  startedAtMs: 1_700_000_000_000,
  endedAtMs: 1_700_003_600_000,
  elapsedSeconds: 3600,
  totalDistanceMeters: 18000,
  totalCaloriesKcal: 450,
  currentMetrics: { speed: 20, cadence: 80, power: 150, heartRate: 140, resistance: null, distance: null },
  savedBikeSnapshot: null,
  savedHrSnapshot: null,
  uploadState: null,
  createdAtMs: 1_700_000_000_000,
  updatedAtMs: 1_700_003_600_000,
};

const SAMPLES: PersistedTrainingSample[] = [];

let provider: StravaExportProvider;

beforeEach(() => {
  provider = new StravaExportProvider();
});

describe('isConfigured', () => {
  it('returns false when store shows disconnected', () => {
    // Note: the mock always sets STRAVA_CLIENT_ID to 'test-client-id', so
    // the missing-client-id branch is not exercised here. This test covers
    // the connected-store check via the store mock.
    mockGetState.mockReturnValue({ connected: false });
    expect(provider.isConfigured()).toBe(false);
  });

  it('returns true when client ID present and store shows connected', () => {
    mockGetState.mockReturnValue({ connected: true });
    expect(provider.isConfigured()).toBe(true);
  });
});

describe('exportSession', () => {
  it('returns success with activityId on happy path', async () => {
    mockGetValidAccessToken.mockResolvedValue('access-token');
    mockUploadActivity.mockResolvedValue({ id: 111, status: 'processing', error: null, activity_id: null });
    mockWaitForProcessing.mockResolvedValue({ activityId: 99999, error: null });

    const result = await provider.exportSession(BASE_SESSION, SAMPLES);

    expect(result.success).toBe(true);
    expect(result.externalId).toBe('99999');
    expect(mockUploadActivity).toHaveBeenCalledWith(
      'access-token',
      '<tcx/>',
      'Indoor Cycling — Nov 14, 2023',
      'session-1.tcx',
    );
  });

  it('returns failure when getValidAccessToken throws', async () => {
    mockGetValidAccessToken.mockRejectedValue(
      new StravaConnectionLostError('[stravaAuthService] Not connected to Strava.'),
    );

    const result = await provider.exportSession(BASE_SESSION, SAMPLES);

    expect(result.success).toBe(false);
    expect(result.errorMessage).toBe(
      'The connection to Strava has expired. Disconnect Strava in Settings, then connect it again.',
    );
  });

  it('names a cause the rider can act on when Strava refuses the upload', async () => {
    mockGetValidAccessToken.mockResolvedValue('access-token');
    mockUploadActivity.mockRejectedValue(new StravaResponseError('[stravaApiClient] Upload failed (429): {}', 429));

    const result = await provider.exportSession(BASE_SESSION, SAMPLES);

    expect(result.errorMessage).toBe('Strava is limiting uploads right now. Try again later.');
  });

  it('returns failure when uploadActivity throws', async () => {
    mockGetValidAccessToken.mockResolvedValue('access-token');
    mockUploadActivity.mockRejectedValue(
      new StravaResponseError('[stravaApiClient] Upload failed (422): Bad request', 422),
    );

    const result = await provider.exportSession(BASE_SESSION, SAMPLES);

    expect(result.success).toBe(false);
    expect(result.errorMessage).toBeUndefined();
  });

  it('sends the rider to check Strava when the upload gets no answer', async () => {
    mockGetValidAccessToken.mockResolvedValue('access-token');
    mockUploadActivity.mockRejectedValue(new StravaUnreachableError());

    const result = await provider.exportSession(BASE_SESSION, SAMPLES);

    expect(result).toEqual({
      success: false,
      errorMessage:
        'Strava did not answer, so this ride may already be there. Check your internet connection and Strava before you try again.',
    });
  });

  it('does not claim that a ride Strava already received was not uploaded', async () => {
    mockGetValidAccessToken.mockResolvedValue('access-token');
    mockUploadActivity.mockResolvedValue({ id: 111, status: 'processing', error: null, activity_id: null });
    mockWaitForProcessing.mockRejectedValue(new StravaResponseError('[stravaApiClient] Poll failed (500): {}', 500));

    const result = await provider.exportSession(BASE_SESSION, SAMPLES);

    expect(result).toEqual({
      success: false,
      errorMessage: 'Strava did not confirm this ride, so it may already be there.',
    });
  });

  it('returns failure when waitForProcessing returns an error', async () => {
    mockGetValidAccessToken.mockResolvedValue('access-token');
    mockUploadActivity.mockResolvedValue({ id: 111, status: 'processing', error: null, activity_id: null });
    mockWaitForProcessing.mockResolvedValue({ activityId: null, error: 'Invalid file format.' });

    const result = await provider.exportSession(BASE_SESSION, SAMPLES);

    expect(result.success).toBe(false);
    expect(result.errorMessage).toBe('Invalid file format.');
  });

  it('returns failure when duplicate upload id cannot be parsed from the error string', async () => {
    mockGetValidAccessToken.mockResolvedValue('access-token');
    mockUploadActivity.mockResolvedValue({ id: 111, status: 'processing', error: null, activity_id: null });
    // waitForProcessing now surfaces an error when the duplicate activity id cannot be extracted.
    mockWaitForProcessing.mockResolvedValue({ activityId: null, error: 'duplicate of activity' });

    const result = await provider.exportSession(BASE_SESSION, SAMPLES);

    expect(result.success).toBe(false);
    expect(result.errorMessage).toBe('duplicate of activity');
  });
});

describe('gear operations', () => {
  it('lists available gear via the Strava gear service', async () => {
    mockListStravaGear.mockResolvedValue([
      { providerId: 'strava', gearType: 'bike', id: 'gear-1', name: 'Rave', isPrimary: true },
    ]);

    await expect(provider.listAvailableGear('bike')).resolves.toEqual([
      { providerId: 'strava', gearType: 'bike', id: 'gear-1', name: 'Rave', isPrimary: true },
    ]);
  });
});

describe('reconcileGear', () => {
  it('calls attachStravaGearToActivity and returns ok on success', async () => {
    mockAttachStravaGearToActivity.mockResolvedValue(undefined);

    const r = await provider.reconcileGear('act-1', 'gear-1');

    expect(mockAttachStravaGearToActivity).toHaveBeenCalledWith('act-1', 'gear-1');
    expect(mockClearStravaGearFromActivity).not.toHaveBeenCalled();
    expect(r).toEqual({ status: 'ok' });
  });

  it('calls clearStravaGearFromActivity and returns ok when id is null', async () => {
    mockClearStravaGearFromActivity.mockResolvedValue(undefined);

    const r = await provider.reconcileGear('act-1', null);

    expect(mockClearStravaGearFromActivity).toHaveBeenCalledWith('act-1');
    expect(mockAttachStravaGearToActivity).not.toHaveBeenCalled();
    expect(r).toEqual({ status: 'ok' });
  });

  it('returns warning with linkInvalid=true when attach throws a gear-not-found error', async () => {
    mockAttachStravaGearToActivity.mockRejectedValue(new Error('Gear not found (404)'));
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const r = await provider.reconcileGear('act-1', 'gear-1');

    consoleSpy.mockRestore();
    expect(r).toEqual({
      status: 'warning',
      linkInvalid: true,
      message: 'The linked bike could not be attached. Relink it in Settings.',
    });
  });

  it('returns warning with linkInvalid=false when attach throws a reconnect-needed error', async () => {
    mockAttachStravaGearToActivity.mockRejectedValue(
      new Error('Reconnect Strava to grant private activity edit access.'),
    );
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const r = await provider.reconcileGear('act-1', 'gear-1');

    consoleSpy.mockRestore();
    expect(r).toEqual({
      status: 'warning',
      linkInvalid: false,
      message: 'Strava could not attach the linked bike. Disconnect Strava in Settings, then connect it again.',
    });
  });

  it('returns warning (never linkInvalid) when clearing gear throws', async () => {
    mockClearStravaGearFromActivity.mockRejectedValue(
      new Error('Reconnect Strava to grant private activity edit access.'),
    );
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const r = await provider.reconcileGear('act-1', null);

    consoleSpy.mockRestore();
    expect(mockClearStravaGearFromActivity).toHaveBeenCalledWith('act-1');
    expect(r).toEqual({
      status: 'warning',
      linkInvalid: false,
      message: 'Strava could not clear its default bike. Disconnect Strava in Settings, then connect it again.',
    });
  });
});
