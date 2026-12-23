import { act, renderHook } from '@testing-library/react-native';
import { useFocusEffect } from 'expo-router';

import { getProviderUploadsBySessionId } from '../../../../services/db/providerUploadRepository';
import { getFinishedSessions } from '../../../../services/db/trainingSessionRepository';
import { APPLE_HEALTH_PROVIDER_ID, STRAVA_PROVIDER_ID } from '../../../../services/export/providerIds';
import { deleteRide } from '../../../../services/training/deleteRide';
import type { PersistedProviderUpload, PersistedTrainingSession } from '../../../../types/sessionPersistence';
import { useWorkoutHistory } from '../useWorkoutHistory';

jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
}));

jest.mock('../../../../services/db/trainingSessionRepository', () => ({
  getFinishedSessions: jest.fn(),
}));

jest.mock('../../../../services/db/providerUploadRepository', () => ({
  getProviderUploadsBySessionId: jest.fn(),
}));

jest.mock('../../../../services/training/deleteRide', () => ({
  deleteRide: jest.fn(),
}));

const mockUseFocusEffect = useFocusEffect as jest.MockedFunction<typeof useFocusEffect>;
const mockDeleteRide = deleteRide as jest.MockedFunction<typeof deleteRide>;
const mockGetFinishedSessions = getFinishedSessions as jest.MockedFunction<typeof getFinishedSessions>;
const mockGetProviderUploadsBySessionId = getProviderUploadsBySessionId as jest.MockedFunction<
  typeof getProviderUploadsBySessionId
>;

function buildSession(id: string): PersistedTrainingSession {
  return {
    id,
    status: 'finished',
    startedAtMs: 100,
    endedAtMs: 200,
    elapsedSeconds: 300,
    totalDistanceMeters: 4000,
    totalCaloriesKcal: 50,
    currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
    savedBikeSnapshot: null,
    savedHrSnapshot: null,
    uploadState: 'ready',
    createdAtMs: 100,
    updatedAtMs: 200,
  };
}

function buildUpload(
  overrides: Partial<PersistedProviderUpload> & Pick<PersistedProviderUpload, 'providerId'>,
): PersistedProviderUpload {
  return {
    id: `upload-${overrides.providerId}`,
    sessionId: 'session-1',
    uploadState: 'uploaded',
    externalId: null,
    errorMessage: null,
    createdAtMs: 100,
    updatedAtMs: 100,
    ...overrides,
  };
}

function primeFocusCallback(): { trigger: () => void } {
  let focusCallback: (() => void) | undefined;
  mockUseFocusEffect.mockImplementation((callback) => {
    focusCallback = callback as unknown as () => void;
  });
  return {
    trigger: () => {
      focusCallback?.();
    },
  };
}

describe('useWorkoutHistory', () => {
  beforeEach(() => {
    mockGetProviderUploadsBySessionId.mockReturnValue([]);
  });

  it('refreshes items whenever the screen gains focus', async () => {
    const { trigger } = primeFocusCallback();
    mockGetFinishedSessions.mockReturnValueOnce([]).mockReturnValueOnce([buildSession('session-2')]);

    const { result } = await renderHook(() => useWorkoutHistory());

    await act(() => {
      trigger();
    });

    expect(result.current.items).toEqual([]);
    expect(result.current.isLoading).toBe(false);

    await act(() => {
      trigger();
    });

    expect(result.current.items.map((item) => item.session.id)).toEqual(['session-2']);
    expect(result.current.isLoading).toBe(false);
  });

  it('deletes a workout and refreshes the item list', async () => {
    const { trigger } = primeFocusCallback();
    mockGetFinishedSessions.mockReturnValueOnce([buildSession('session-1')]).mockReturnValueOnce([]);
    mockDeleteRide.mockReturnValue('deleted');

    const { result } = await renderHook(() => useWorkoutHistory());

    await act(() => {
      trigger();
    });

    expect(result.current.items.map((item) => item.session.id)).toEqual(['session-1']);

    await act(() => {
      result.current.deleteWorkout('session-1');
    });

    expect(mockDeleteRide).toHaveBeenCalledWith('session-1');
    expect(result.current.items).toEqual([]);
  });

  it('sets hasLoadError and keeps an empty list when fetching sessions fails', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { trigger } = primeFocusCallback();
    mockGetFinishedSessions.mockImplementation(() => {
      throw new Error('db read failed');
    });

    const { result } = await renderHook(() => useWorkoutHistory());

    await act(() => {
      trigger();
    });

    expect(result.current.hasLoadError).toBe(true);
    expect(result.current.items).toEqual([]);
    expect(result.current.isLoading).toBe(false);

    errorSpy.mockRestore();
  });

  it('keeps a workout in the list while one of its uploads runs', async () => {
    const { trigger } = primeFocusCallback();
    mockGetFinishedSessions.mockReturnValue([buildSession('session-1')]);
    mockDeleteRide.mockReturnValue('uploading');

    const { result } = await renderHook(() => useWorkoutHistory());

    await act(() => {
      trigger();
    });

    const outcome = result.current.deleteWorkout('session-1');

    expect(outcome).toBe('uploading');
    expect(result.current.items.map((item) => item.session.id)).toEqual(['session-1']);
  });

  it('reports a delete that fails', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { trigger } = primeFocusCallback();
    mockGetFinishedSessions.mockReturnValue([buildSession('session-1')]);
    mockDeleteRide.mockImplementation(() => {
      throw new Error('delete failed');
    });

    const { result } = await renderHook(() => useWorkoutHistory());

    await act(() => {
      trigger();
    });

    const outcome = result.current.deleteWorkout('session-1');

    expect(outcome).toBe('failed');

    errorSpy.mockRestore();
  });

  it('includes only providers whose uploadState is uploaded', async () => {
    const { trigger } = primeFocusCallback();
    mockGetFinishedSessions.mockReturnValueOnce([buildSession('session-1')]);
    mockGetProviderUploadsBySessionId.mockReturnValueOnce([
      buildUpload({ providerId: STRAVA_PROVIDER_ID, uploadState: 'uploaded' }),
      buildUpload({ providerId: APPLE_HEALTH_PROVIDER_ID, uploadState: 'failed' }),
    ]);

    const { result } = await renderHook(() => useWorkoutHistory());

    await act(() => {
      trigger();
    });

    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0]?.uploadedProviderIds).toEqual([STRAVA_PROVIDER_ID]);
  });

  it('returns uploadedProviderIds in canonical order regardless of DB row order', async () => {
    const { trigger } = primeFocusCallback();
    mockGetFinishedSessions.mockReturnValueOnce([buildSession('session-1')]);
    mockGetProviderUploadsBySessionId.mockReturnValueOnce([
      buildUpload({ providerId: APPLE_HEALTH_PROVIDER_ID, uploadState: 'uploaded', createdAtMs: 100 }),
      buildUpload({ providerId: STRAVA_PROVIDER_ID, uploadState: 'uploaded', createdAtMs: 200 }),
    ]);

    const { result } = await renderHook(() => useWorkoutHistory());

    await act(() => {
      trigger();
    });

    expect(result.current.items[0]?.uploadedProviderIds).toEqual([STRAVA_PROVIDER_ID, APPLE_HEALTH_PROVIDER_ID]);
  });

  it('filters out unknown provider IDs that are not in KNOWN_PROVIDER_DISPLAY_ORDER', async () => {
    const { trigger } = primeFocusCallback();
    mockGetFinishedSessions.mockReturnValueOnce([buildSession('session-1')]);
    mockGetProviderUploadsBySessionId.mockReturnValueOnce([
      buildUpload({ providerId: 'garmin_connect', uploadState: 'uploaded' }),
    ]);

    const { result } = await renderHook(() => useWorkoutHistory());

    await act(() => {
      trigger();
    });

    expect(result.current.items[0]?.uploadedProviderIds).toEqual([]);
  });
});
