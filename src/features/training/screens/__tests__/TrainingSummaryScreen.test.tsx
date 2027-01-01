import { LocaleProvider } from '../../../settings/components/LocaleProvider';
import { Alert, type AlertButton } from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';

import { POST_FINISH_TRAINING_SUMMARY_SOURCE, SAVED_SESSION_TRAINING_SUMMARY_SOURCE } from '../../trainingSummaryRoute';
import { TrainingSummaryScreen } from '../TrainingSummaryScreen';

const mockReplace = jest.fn();
const mockDeleteRide = jest.fn();
const mockGetSessionById = jest.fn();
const mockGetSamplesBySessionId = jest.fn();
const mockLoadProviderUpload = jest.fn();
const mockUploadSessionToProvider = jest.fn();
const mockResendInterruptedUpload = jest.fn();
const mockAcknowledgeInterruptedUpload = jest.fn();

const mockFeatureFlags = { stravaIntegration: true };
jest.mock('../../../../config/featureFlags', () => ({
  get featureFlags() {
    return mockFeatureFlags;
  },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: jest.fn(), canGoBack: jest.fn() }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('../../../../services/db/trainingSessionRepository', () => ({
  getSessionById: (...args: unknown[]) => mockGetSessionById(...args),
  getSamplesBySessionId: (...args: unknown[]) => mockGetSamplesBySessionId(...args),
}));

jest.mock('../../../../services/training/deleteRide', () => ({
  deleteRide: (...args: unknown[]) => mockDeleteRide(...args),
}));

jest.mock('../../../../services/export/uploadOrchestrator', () => ({
  loadProviderUpload: (...args: unknown[]) => mockLoadProviderUpload(...args),
  uploadSessionToProvider: (...args: unknown[]) => mockUploadSessionToProvider(...args),
  resendInterruptedUpload: (...args: unknown[]) => mockResendInterruptedUpload(...args),
  acknowledgeInterruptedUpload: (...args: unknown[]) => mockAcknowledgeInterruptedUpload(...args),
}));

const mockStravaGetState = jest.fn();
jest.mock('../../../../store/stravaConnectionStore', () => ({
  useStravaConnectionStore: {
    getState: (...args: unknown[]) => mockStravaGetState(...args),
  },
}));

const mockAppleHealthGetState = jest.fn();
jest.mock('../../../../store/appleHealthConnectionStore', () => ({
  useAppleHealthConnectionStore: {
    getState: (...args: unknown[]) => mockAppleHealthGetState(...args),
  },
}));

describe('TrainingSummaryScreen', () => {
  const session = {
    id: 'session-1',
    status: 'finished' as const,
    startedAtMs: 100,
    endedAtMs: 200,
    elapsedSeconds: 120,
    totalDistanceMeters: 1000,
    totalCaloriesKcal: 50,
    currentMetrics: { speed: 20, cadence: 80, power: 200, heartRate: 145, resistance: 6, distance: 1000 },
    savedBikeSnapshot: null,
    savedHrSnapshot: null,
    uploadState: 'ready' as const,
    createdAtMs: 100,
    updatedAtMs: 200,
  };

  beforeEach(() => {
    mockFeatureFlags.stravaIntegration = true;
    mockGetSessionById.mockReturnValue(session);
    mockGetSamplesBySessionId.mockReturnValue([]);
    mockDeleteRide.mockReturnValue('deleted');
    mockLoadProviderUpload.mockReturnValue(null);
    mockUploadSessionToProvider.mockResolvedValue({ providerId: 'strava', success: true, externalId: 'upload-1' });
    mockResendInterruptedUpload.mockResolvedValue({ providerId: 'strava', success: true, externalId: 'upload-1' });
    mockAcknowledgeInterruptedUpload.mockReturnValue({ providerId: 'strava', success: true });
    // Default: providers connected so upload guards pass in most tests.
    mockStravaGetState.mockReturnValue({ connected: true });
    mockAppleHealthGetState.mockReturnValue({ connected: true });
  });

  it('shows a missing-session state when no persisted session exists', async () => {
    mockGetSessionById.mockReturnValue(null);

    const { getByText } = await render(
      <TrainingSummaryScreen sessionId="missing" source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE} returnTo={null} />,
    );

    expect(getByText('Ride Not Found')).toBeTruthy();
    expect(getByText('Back Home')).toBeTruthy();
  });

  test.each(['pl-PL', 'en-GB'])(
    'keeps a saved ride consistent with History when the device prefers %s',
    async (language) => {
      const startedAtMs = new Date(2021, 0, 1).getTime();
      mockGetSessionById.mockReturnValue({ ...session, startedAtMs });
      const { getByLabelText } = await render(
        <LocaleProvider preferences={[language]}>
          <TrainingSummaryScreen
            sessionId="session-1"
            source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
            returnTo="/history"
          />
        </LocaleProvider>,
      );
      expect(getByLabelText('Ride complete, 1.0 kilometres, Fri, Jan 1')).toBeTruthy();
    },
  );

  it('renders the ride-complete hero, effort averages and share row', async () => {
    const { getByText } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={POST_FINISH_TRAINING_SUMMARY_SOURCE} returnTo="/" />,
    );

    expect(getByText('Ride complete')).toBeTruthy();
    expect(getByText('Your effort')).toBeTruthy();
    expect(getByText('Avg power')).toBeTruthy();
    expect(getByText('200')).toBeTruthy(); // falls back to final power when no samples
    expect(getByText('Save')).toBeTruthy();
    expect(getByText('Strava')).toBeTruthy();
    expect(getByText('Apple Health')).toBeTruthy();
  });

  it('charts power through the ride with its average and lists each maximum', async () => {
    mockGetSamplesBySessionId.mockReturnValue(
      [140, 160].map((power, sequence) => ({
        id: `x${sequence}`,
        sessionId: 'session-1',
        sequence,
        recordedAtMs: sequence * 1000,
        elapsedSeconds: sequence,
        metrics: { speed: 25, cadence: 85, power, heartRate: 130, resistance: null, distance: null },
      })),
    );

    const { getByText } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={POST_FINISH_TRAINING_SUMMARY_SOURCE} returnTo="/" />,
    );

    expect(getByText('Power through the ride')).toBeTruthy();
    expect(getByText('Avg 150 W')).toBeTruthy();
    expect(getByText('Max 160 W')).toBeTruthy();
    expect(getByText('00:02:00')).toBeTruthy();
  });

  it('leaves the power chart out when the ride stored no samples', async () => {
    const { queryByText } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={POST_FINISH_TRAINING_SUMMARY_SOURCE} returnTo="/" />,
    );

    expect(queryByText('Power through the ride')).toBeNull();
  });

  it('deletes the session after confirming discard', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.[1]?.onPress?.();
    });

    const { getByText } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={POST_FINISH_TRAINING_SUMMARY_SOURCE} returnTo="/" />,
    );

    await fireEvent.press(getByText('Discard'));

    expect(mockDeleteRide).toHaveBeenCalledWith('session-1');
    expect(mockReplace).toHaveBeenCalledWith('/');

    alertSpy.mockRestore();
  });

  it('returns to the provided route when discarding a saved workout summary', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.[1]?.onPress?.();
    });

    const { getByText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByText('Discard'));

    expect(mockDeleteRide).toHaveBeenCalledWith('session-1');
    expect(mockReplace).toHaveBeenCalledWith('/history');

    alertSpy.mockRestore();
  });

  it.each(['Strava', 'Apple Health'])('blocks Discard while this screen sends the ride to %s', async (provider) => {
    let settleUpload!: (result: { providerId: string; success: boolean }) => void;
    const runningUpload = new Promise((resolve) => {
      settleUpload = resolve;
    });
    mockUploadSessionToProvider.mockReturnValue(runningUpload);
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText, getByRole } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={POST_FINISH_TRAINING_SUMMARY_SOURCE} returnTo="/" />,
    );

    await fireEvent.press(getByLabelText(`Upload to ${provider}`));
    const discard = getByRole('button', { name: 'Discard' });

    expect(discard).toBeDisabled();

    await act(async () => {
      settleUpload({ providerId: 'strava', success: true });
      await runningUpload;
    });

    expect(discard).toBeEnabled();

    alertSpy.mockRestore();
  });

  it('keeps the ride open and says why when an earlier upload still runs at Discard', async () => {
    mockDeleteRide.mockReturnValue('uploading');
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    const { getByText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByText('Discard'));

    expect(alertSpy).toHaveBeenLastCalledWith(
      'Upload In Progress',
      'This ride is still being uploaded. Discard it when the upload has finished.',
    );
    expect(mockReplace).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('keeps the ride open and says so when deleting it fails at Discard', async () => {
    mockDeleteRide.mockImplementation(() => {
      throw new Error('database is locked');
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    const { getByText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByText('Discard'));

    expect(alertSpy).toHaveBeenLastCalledWith(
      'Couldn’t Delete Ride',
      'Something went wrong deleting this ride. Please try again.',
    );
    expect(mockReplace).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('returns home when save is pressed after finishing a ride', async () => {
    const { getByText } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={POST_FINISH_TRAINING_SUMMARY_SOURCE} returnTo="/" />,
    );

    await fireEvent.press(getByText('Save'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/');
    });
  });

  it('shows Done for already-saved workouts and returns to the previous screen', async () => {
    const { getByText, queryByText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    expect(getByText('Done')).toBeTruthy();
    expect(queryByText('Save')).toBeNull();

    await fireEvent.press(getByText('Done'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/history');
    });
  });

  it('falls back to home when a saved workout summary has no explicit return route', async () => {
    const { getByText } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE} returnTo={null} />,
    );

    await fireEvent.press(getByText('Done'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/');
    });
  });

  it('disables Strava uploads while leaving Apple Health available', async () => {
    mockFeatureFlags.stravaIntegration = false;
    const { getByRole } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={POST_FINISH_TRAINING_SUMMARY_SOURCE} returnTo="/" />,
    );
    const strava = getByRole('button', { name: 'Upload to Strava' });

    expect(strava).toBeDisabled();
    expect(getByRole('button', { name: 'Upload to Apple Health' })).toBeEnabled();
    await fireEvent.press(strava);
    expect(mockUploadSessionToProvider).not.toHaveBeenCalled();
  });

  it('uploads a workout to Strava from the summary screen', async () => {
    const uploadedUpload = {
      id: 'upload-1',
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'uploaded' as const,
      externalId: 'strava-activity-1',
      errorMessage: null,
      createdAtMs: 100,
      updatedAtMs: 200,
    };
    const stravaCalls: number[] = [];
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) => {
      if (providerId !== 'strava') {
        return null;
      }
      stravaCalls.push(1);
      return stravaCalls.length === 1 ? null : uploadedUpload;
    });

    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText, getByTestId } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Upload to Strava'));

    await waitFor(() => {
      expect(mockUploadSessionToProvider).toHaveBeenCalledWith('session-1', 'strava');
    });
    expect(within(getByTestId('share-strava')).getByText('Uploaded')).toBeTruthy();
    expect(alertSpy).toHaveBeenCalledWith('Upload Complete', 'This ride was uploaded to Strava.');

    alertSpy.mockRestore();
  });

  it('shows the upload warning when the first upload succeeds without its bike', async () => {
    mockUploadSessionToProvider.mockResolvedValue({
      providerId: 'strava',
      success: true,
      externalId: 'strava-activity-1',
      warningMessage: 'The linked bike could not be attached. Relink it in Settings.',
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Upload to Strava'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Upload Complete',
        'This ride was uploaded to Strava. The linked bike could not be attached. Relink it in Settings.',
      );
    });

    alertSpy.mockRestore();
  });

  it('does not claim a fresh upload when the ride was already uploaded', async () => {
    mockUploadSessionToProvider.mockResolvedValue({
      providerId: 'strava',
      success: true,
      externalId: 'strava-activity-1',
      alreadyUploaded: true,
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Upload to Strava'));

    expect(alertSpy).toHaveBeenLastCalledWith(
      'Already Uploaded',
      'This ride was already marked as uploaded to Strava, so nothing was sent again.',
    );

    alertSpy.mockRestore();
  });

  it.each([
    { provider: 'Strava', message: 'This ride is still being uploaded to Strava.' },
    { provider: 'Apple Health', message: 'This ride is still being saved to Apple Health.' },
  ])('does not call an upload to $provider that is still running a failure', async ({ provider, message }) => {
    mockLoadProviderUpload.mockImplementation((sessionId: string, providerId: string) => ({
      id: 'upload-1',
      sessionId,
      providerId,
      uploadState: 'uploading' as const,
      externalId: null,
      errorMessage: null,
      createdAtMs: 100,
      updatedAtMs: 200,
    }));
    mockUploadSessionToProvider.mockImplementation(async (_sessionId: string, providerId: string) => ({
      providerId,
      success: false,
      alreadyUploading: true,
    }));
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText(`Check ${provider}`));

    expect(alertSpy).toHaveBeenLastCalledWith('Upload In Progress', message);

    alertSpy.mockRestore();
  });

  it('shows a not-connected alert when upload is tapped without Strava connected', async () => {
    mockStravaGetState.mockReturnValue({ connected: false });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Upload to Strava'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith('Strava Not Connected', expect.any(String), expect.any(Array));
    });
    expect(mockUploadSessionToProvider).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('uploads a workout to Apple Health from the summary screen', async () => {
    const uploadedUpload = {
      id: 'upload-2',
      sessionId: 'session-1',
      providerId: 'apple_health',
      uploadState: 'uploaded' as const,
      externalId: 'workout-uuid',
      errorMessage: null,
      createdAtMs: 100,
      updatedAtMs: 200,
    };
    const appleCalls: number[] = [];
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) => {
      if (providerId !== 'apple_health') {
        return null;
      }
      appleCalls.push(1);
      return appleCalls.length === 1 ? null : uploadedUpload;
    });
    mockUploadSessionToProvider.mockResolvedValue({
      providerId: 'apple_health',
      success: true,
      externalId: 'workout-uuid',
    });

    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText, getByTestId } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Upload to Apple Health'));

    await waitFor(() => {
      expect(mockUploadSessionToProvider).toHaveBeenCalledWith('session-1', 'apple_health');
    });
    expect(within(getByTestId('share-apple-health')).getByText('Uploaded')).toBeTruthy();
    expect(alertSpy).toHaveBeenCalledWith('Saved to Apple Health', 'This ride was saved to Apple Health.');

    alertSpy.mockRestore();
  });

  it('shows a not-connected alert when Apple Health upload is tapped without connection', async () => {
    mockAppleHealthGetState.mockReturnValue({ connected: false });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Upload to Apple Health'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith('Apple Health Not Connected', expect.any(String), expect.any(Array));
    });
    expect(mockUploadSessionToProvider).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('shows a retry state when the latest Strava upload failed', async () => {
    mockLoadProviderUpload.mockReturnValue({
      id: 'upload-1',
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'failed',
      externalId: null,
      errorMessage: 'Rate limited',
      createdAtMs: 100,
      updatedAtMs: 200,
    });

    const { getByText, getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    expect(getByLabelText('Retry Strava')).toBeTruthy();
    expect(getByText('Strava upload failed: Rate limited.')).toBeTruthy();
  });

  it('shows a retry state when the latest Apple Health upload failed', async () => {
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
      providerId === 'apple_health'
        ? {
            id: 'upload-2',
            sessionId: 'session-1',
            providerId: 'apple_health',
            uploadState: 'failed',
            externalId: null,
            errorMessage: 'HealthKit denied',
            createdAtMs: 100,
            updatedAtMs: 200,
          }
        : null,
    );

    const { getByText, getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    expect(getByLabelText('Retry Apple Health')).toBeTruthy();
    expect(getByText('Apple Health upload failed: HealthKit denied.')).toBeTruthy();
  });

  it('drops the failure caption while a retry runs and shows it again when the retry fails', async () => {
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
      providerId === 'strava'
        ? {
            id: 'upload-1',
            sessionId: 'session-1',
            providerId: 'strava',
            uploadState: 'failed',
            externalId: null,
            errorMessage: 'Rate limited',
            createdAtMs: 100,
            updatedAtMs: 200,
          }
        : null,
    );
    let finishRetry!: (outcome: { providerId: string; success: boolean; errorMessage: string }) => void;
    mockUploadSessionToProvider.mockReturnValue(
      new Promise((resolve) => {
        finishRetry = resolve;
      }),
    );
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByText, getByLabelText, queryByText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Retry Strava'));

    expect(getByLabelText('Uploading to Strava')).toBeDisabled();
    expect(queryByText('Strava upload failed: Rate limited.')).toBeNull();

    await act(async () => finishRetry({ providerId: 'strava', success: false, errorMessage: 'Rate limited' }));

    expect(getByText('Strava upload failed: Rate limited.')).toBeTruthy();

    alertSpy.mockRestore();
  });

  it('re-reads a stored uploading row on Check and never resends an attempt that has since failed', async () => {
    const stored = {
      id: 'upload-1',
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'uploading' as const,
      externalId: null,
      errorMessage: null,
      createdAtMs: 100,
      updatedAtMs: 200,
    };
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
      providerId === 'strava' ? stored : null,
    );

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
      providerId === 'strava' ? { ...stored, uploadState: 'failed', errorMessage: 'Rate limited' } : null,
    );
    await fireEvent.press(getByLabelText('Check Strava'));

    expect(mockUploadSessionToProvider).not.toHaveBeenCalled();
    expect(getByLabelText('Retry Strava')).toBeTruthy();
  });

  it('says that a stored uploading row could not be checked when storage fails, and sends nothing', async () => {
    const stored = {
      id: 'upload-1',
      sessionId: 'session-1',
      providerId: 'strava',
      uploadState: 'uploading' as const,
      externalId: null,
      errorMessage: null,
      createdAtMs: 100,
      updatedAtMs: 200,
    };
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
      providerId === 'strava' ? stored : null,
    );
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    mockLoadProviderUpload.mockImplementation(() => {
      throw new Error('database is locked');
    });
    await fireEvent.press(getByLabelText('Check Strava'));

    expect(alertSpy).toHaveBeenLastCalledWith('Upload Not Checked', 'The state of this upload could not be read.');
    expect(mockUploadSessionToProvider).not.toHaveBeenCalled();
    expect(getByLabelText('Check Strava')).toBeEnabled();

    alertSpy.mockRestore();
  });

  it.each([
    {
      button: 'Check Strava',
      uploadState: 'uploading' as const,
      title: 'Upload Not Checked',
      message: 'The state of this upload could not be read.',
    },
    {
      button: 'Check Strava',
      uploadState: 'interrupted' as const,
      title: 'Upload Not Checked',
      message: 'The state of this upload could not be read.',
    },
    {
      button: 'Retry Strava',
      uploadState: 'failed' as const,
      title: 'Upload Failed',
      message: 'This ride could not be uploaded to Strava.',
    },
  ])(
    'shows $title when storage fails behind $button on a stored $uploadState row',
    async ({ button, uploadState, title, message }) => {
      mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
        providerId === 'strava'
          ? {
              id: 'upload-1',
              sessionId: 'session-1',
              providerId: 'strava',
              uploadState,
              externalId: null,
              errorMessage: null,
              createdAtMs: 100,
              updatedAtMs: 200,
            }
          : null,
      );
      mockUploadSessionToProvider.mockRejectedValue(new Error('database is locked'));
      const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
      const { getByLabelText } = await render(
        <TrainingSummaryScreen
          sessionId="session-1"
          source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
          returnTo="/history"
        />,
      );

      await fireEvent.press(getByLabelText(button));

      expect(alertSpy).toHaveBeenLastCalledWith(title, message);

      alertSpy.mockRestore();
    },
  );

  const INTERRUPTED_STRAVA_UPLOAD = {
    id: 'upload-1',
    sessionId: 'session-1',
    providerId: 'strava',
    uploadState: 'interrupted' as const,
    externalId: null,
    errorMessage: null,
    createdAtMs: 100,
    updatedAtMs: 200,
  };

  const INTERRUPTION_NOTICE =
    'The last upload to Strava was interrupted before it finished, so the app cannot tell whether Strava already has this ride.';

  it('does not blame the read when a send behind Check fails without a reason', async () => {
    arrangeInterruptedStravaUpload();
    mockUploadSessionToProvider.mockResolvedValue({ providerId: 'strava', success: false });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));

    expect(alertSpy).toHaveBeenLastCalledWith('Upload Not Checked', 'This ride could not be uploaded to Strava.');

    alertSpy.mockRestore();
  });

  function arrangeInterruptedStravaUpload(): void {
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
      providerId === 'strava' ? INTERRUPTED_STRAVA_UPLOAD : null,
    );
    mockUploadSessionToProvider.mockResolvedValue({
      providerId: 'strava',
      success: false,
      errorMessage: INTERRUPTION_NOTICE,
      needsInterruptionDecision: true,
    });
  }

  it('shows an unresolved state when the last Strava upload was interrupted', async () => {
    arrangeInterruptedStravaUpload();

    const { getByText, getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    expect(getByLabelText('Check Strava')).toBeTruthy();
    expect(getByText('Strava upload was interrupted. Check Strava before uploading this ride again.')).toBeTruthy();
  });

  it('surfaces a failed retry on an interrupted upload without claiming to know the remote outcome', async () => {
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
      providerId === 'strava' ? { ...INTERRUPTED_STRAVA_UPLOAD, errorMessage: 'Network request failed' } : null,
    );
    mockUploadSessionToProvider.mockResolvedValue({
      providerId: 'strava',
      success: false,
      errorMessage: INTERRUPTION_NOTICE,
      needsInterruptionDecision: true,
    });

    const { getByText, getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    // Still "Check Strava", still framed as interrupted (never a plain "Retry"): the reason
    // the retry failed is a known fact about our own attempt, not about what Strava holds.
    expect(getByLabelText('Check Strava')).toBeTruthy();
    expect(
      getByText(
        'Strava upload was interrupted. The retry failed: Network request failed. Check Strava before uploading this ride again.',
      ),
    ).toBeTruthy();
  });

  it('asks the user to settle an interrupted upload instead of resending it', async () => {
    arrangeInterruptedStravaUpload();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Upload Interrupted',
        expect.stringContaining(INTERRUPTION_NOTICE),
        expect.any(Array),
      );
    });
    expect(mockResendInterruptedUpload).not.toHaveBeenCalled();
    expect(mockAcknowledgeInterruptedUpload).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('records the answer that the provider already has the ride, without exporting again', async () => {
    arrangeInterruptedStravaUpload();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.[1]?.onPress?.();
    });

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));

    await waitFor(() => {
      expect(mockAcknowledgeInterruptedUpload).toHaveBeenCalledWith('session-1', 'strava');
    });
    expect(mockResendInterruptedUpload).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('resends an interrupted upload only when the user accepts the duplicate risk', async () => {
    arrangeInterruptedStravaUpload();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((title, _, buttons) => {
      if (title === 'Upload Interrupted') {
        buttons?.[2]?.onPress?.();
      }
    });

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));

    await waitFor(() => {
      expect(mockResendInterruptedUpload).toHaveBeenCalledWith('session-1', 'strava');
    });
    expect(mockAcknowledgeInterruptedUpload).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('shows the upload warning when a resent upload succeeds without its bike', async () => {
    arrangeInterruptedStravaUpload();
    mockResendInterruptedUpload.mockResolvedValue({
      providerId: 'strava',
      success: true,
      externalId: 'strava-activity-1',
      warningMessage: 'The linked bike could not be attached. Relink it in Settings.',
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((title, _, buttons) => {
      if (title === 'Upload Interrupted') {
        buttons?.[2]?.onPress?.();
      }
    });

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Upload Complete',
        'This ride was uploaded to Strava. The linked bike could not be attached. Relink it in Settings.',
      );
    });

    alertSpy.mockRestore();
  });

  // Answers the prompt after the tap that opened it has settled, as on a device.
  async function answerInterruptionPrompt(
    alertSpy: jest.SpyInstance,
    answer: 'Already There' | 'Upload Again',
  ): Promise<void> {
    const promptCall = alertSpy.mock.calls.find(([title]) => title === 'Upload Interrupted');
    const buttons = promptCall?.[2] as AlertButton[];
    const answerButton = buttons.find((button) => button.text === answer);
    await act(async () => answerButton?.onPress?.());
  }

  it('shows the upload as failed when a storage error stops the resend before it starts', async () => {
    arrangeInterruptedStravaUpload();
    mockResendInterruptedUpload.mockRejectedValue(new Error('database is locked'));
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));
    await answerInterruptionPrompt(alertSpy, 'Upload Again');

    expect(alertSpy).toHaveBeenLastCalledWith('Upload Failed', 'This ride could not be uploaded to Strava.');
    expect(getByLabelText('Check Strava')).toBeEnabled();

    alertSpy.mockRestore();
  });

  it.each([
    {
      outcome: 'failed',
      arrangeResend: () => mockResendInterruptedUpload.mockRejectedValue(new Error('database is locked')),
      alert: ['Upload Failed', 'This ride could not be uploaded to Strava.'],
    },
    {
      outcome: 'complete',
      arrangeResend: () => mockResendInterruptedUpload.mockResolvedValue({ providerId: 'strava', success: true }),
      alert: ['Upload Complete', 'This ride was uploaded to Strava.'],
    },
  ])('reports the resend as $outcome when the stored upload cannot be read back', async ({ arrangeResend, alert }) => {
    arrangeInterruptedStravaUpload();
    arrangeResend();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));
    mockLoadProviderUpload.mockImplementation(() => {
      throw new Error('disk I/O error');
    });
    await answerInterruptionPrompt(alertSpy, 'Upload Again');

    expect(alertSpy).toHaveBeenLastCalledWith(...alert);
    expect(getByLabelText('Check Strava')).toBeEnabled();

    alertSpy.mockRestore();
  });

  it('shows the upload as running until the resend settles', async () => {
    arrangeInterruptedStravaUpload();
    let finishResend!: (outcome: { providerId: string; success: boolean }) => void;
    mockResendInterruptedUpload.mockReturnValue(
      new Promise((resolve) => {
        finishResend = resolve;
      }),
    );
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText, queryByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));
    await answerInterruptionPrompt(alertSpy, 'Upload Again');

    expect(getByLabelText('Uploading to Strava')).toBeDisabled();

    await act(async () => finishResend({ providerId: 'strava', success: true }));

    expect(queryByLabelText('Uploading to Strava')).toBeNull();

    alertSpy.mockRestore();
  });

  const INTERRUPTED_APPLE_HEALTH_UPLOAD = {
    id: 'upload-2',
    sessionId: 'session-1',
    providerId: 'apple_health',
    uploadState: 'interrupted' as const,
    externalId: null,
    errorMessage: null,
    createdAtMs: 100,
    updatedAtMs: 200,
  };

  const APPLE_HEALTH_INTERRUPTION_NOTICE =
    'The last upload to Apple Health was interrupted before it finished, so the app cannot tell whether Apple Health already has this ride.';

  function arrangeInterruptedAppleHealthUpload(): void {
    mockLoadProviderUpload.mockImplementation((_sessionId: string, providerId: string) =>
      providerId === 'apple_health' ? INTERRUPTED_APPLE_HEALTH_UPLOAD : null,
    );
    mockUploadSessionToProvider.mockResolvedValue({
      providerId: 'apple_health',
      success: false,
      errorMessage: APPLE_HEALTH_INTERRUPTION_NOTICE,
      needsInterruptionDecision: true,
    });
  }

  it('shows an unresolved state when the last Apple Health upload was interrupted', async () => {
    arrangeInterruptedAppleHealthUpload();

    const { getByText, getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    expect(getByLabelText('Check Apple Health')).toBeTruthy();
    expect(
      getByText('Apple Health upload was interrupted. Check Apple Health before uploading this ride again.'),
    ).toBeTruthy();
  });

  it('asks the user to settle an interrupted Apple Health upload instead of resending it', async () => {
    arrangeInterruptedAppleHealthUpload();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Apple Health'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Upload Interrupted',
        expect.stringContaining(APPLE_HEALTH_INTERRUPTION_NOTICE),
        expect.any(Array),
      );
    });
    expect(mockResendInterruptedUpload).not.toHaveBeenCalled();
    expect(mockAcknowledgeInterruptedUpload).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('resends an interrupted Apple Health upload only when the user accepts the duplicate risk', async () => {
    arrangeInterruptedAppleHealthUpload();
    mockResendInterruptedUpload.mockResolvedValue({
      providerId: 'apple_health',
      success: true,
      externalId: 'workout-uuid',
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((title, _, buttons) => {
      if (title === 'Upload Interrupted') {
        buttons?.[2]?.onPress?.();
      }
    });

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Apple Health'));

    await waitFor(() => {
      expect(mockResendInterruptedUpload).toHaveBeenCalledWith('session-1', 'apple_health');
    });
    expect(mockAcknowledgeInterruptedUpload).not.toHaveBeenCalled();

    alertSpy.mockRestore();
  });

  it('says the ride was saved when an Apple Health resend succeeds', async () => {
    arrangeInterruptedAppleHealthUpload();
    mockResendInterruptedUpload.mockResolvedValue({
      providerId: 'apple_health',
      success: true,
      externalId: 'workout-uuid',
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Apple Health'));
    await answerInterruptionPrompt(alertSpy, 'Upload Again');

    expect(alertSpy).toHaveBeenLastCalledWith('Saved to Apple Health', 'This ride was saved to Apple Health.');

    alertSpy.mockRestore();
  });

  it('tells the user when an already-there answer arrives too late to be recorded', async () => {
    arrangeInterruptedStravaUpload();
    mockAcknowledgeInterruptedUpload.mockReturnValue({
      providerId: 'strava',
      success: false,
      errorMessage: 'This upload is no longer waiting on a decision.',
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((title, _, buttons) => {
      if (title === 'Upload Interrupted') {
        buttons?.[1]?.onPress?.();
      }
    });

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith('Upload Not Updated', 'This upload is no longer waiting on a decision.');
    });

    alertSpy.mockRestore();
  });

  it('says that an already-there answer was not recorded when storage fails', async () => {
    arrangeInterruptedStravaUpload();
    mockAcknowledgeInterruptedUpload.mockImplementation(() => {
      throw new Error('database is locked');
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));
    await answerInterruptionPrompt(alertSpy, 'Already There');

    expect(alertSpy).toHaveBeenLastCalledWith('Upload Not Updated', 'This answer could not be recorded.');
    expect(getByLabelText('Check Strava')).toBeEnabled();

    alertSpy.mockRestore();
  });

  it('does not call an already-there answer lost when only reading the upload back fails', async () => {
    arrangeInterruptedStravaUpload();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));
    mockLoadProviderUpload.mockImplementation(() => {
      throw new Error('disk I/O error');
    });
    await answerInterruptionPrompt(alertSpy, 'Already There');

    expect(mockAcknowledgeInterruptedUpload).toHaveBeenCalledWith('session-1', 'strava');
    expect(alertSpy).not.toHaveBeenCalledWith('Upload Not Updated', expect.anything());

    alertSpy.mockRestore();
  });

  it('does not claim a fresh upload when the interrupted row was already settled', async () => {
    arrangeInterruptedStravaUpload();
    mockResendInterruptedUpload.mockResolvedValue({
      providerId: 'strava',
      success: true,
      externalId: 'ext-9',
      alreadyUploaded: true,
    });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((title, _, buttons) => {
      if (title === 'Upload Interrupted') {
        buttons?.[2]?.onPress?.();
      }
    });

    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    await fireEvent.press(getByLabelText('Check Strava'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Already Uploaded',
        'This ride was already marked as uploaded to Strava, so nothing was sent again.',
      );
    });

    alertSpy.mockRestore();
  });

  it('hides the header back control right after finishing a ride', async () => {
    const { queryByLabelText } = await render(
      <TrainingSummaryScreen sessionId="session-1" source={POST_FINISH_TRAINING_SUMMARY_SOURCE} returnTo="/" />,
    );

    expect(queryByLabelText('Go back')).toBeNull();
  });

  it('shows the header back control when viewing an already-saved workout', async () => {
    const { getByLabelText } = await render(
      <TrainingSummaryScreen
        sessionId="session-1"
        source={SAVED_SESSION_TRAINING_SUMMARY_SOURCE}
        returnTo="/history"
      />,
    );

    expect(getByLabelText('Go back')).toBeTruthy();
  });
});
