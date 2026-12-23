import { Alert } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import {
  buildTrainingSummaryRoute,
  SAVED_SESSION_TRAINING_SUMMARY_SOURCE,
} from '../../../training/trainingSummaryRoute';
import { STRAVA_PROVIDER_ID } from '../../../../services/export/providerIds';
import { HistoryScreen } from '../HistoryScreen';
import { formatShortDate } from '../../../../ui/formatters';
import type { PersistedTrainingSession } from '../../../../types/sessionPersistence';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockDeleteWorkout = jest.fn();
const mockUseWorkoutHistory = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('../../hooks/useWorkoutHistory', () => ({
  useWorkoutHistory: () => mockUseWorkoutHistory(),
}));

function buildSession(id: string): PersistedTrainingSession {
  return {
    id,
    status: 'finished',
    startedAtMs: 1744200000000,
    endedAtMs: 1744203600000,
    elapsedSeconds: 60,
    totalDistanceMeters: 1000,
    totalCaloriesKcal: 10,
    currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
    savedBikeSnapshot: null,
    savedHrSnapshot: null,
    uploadState: 'ready',
    createdAtMs: 10,
    updatedAtMs: 20,
  };
}

describe('HistoryScreen', () => {
  beforeEach(() => {
    mockDeleteWorkout.mockReturnValue('deleted');
    mockUseWorkoutHistory.mockReturnValue({
      items: [],
      isLoading: false,
      hasLoadError: false,
      refresh: jest.fn(),
      deleteWorkout: mockDeleteWorkout,
    });
  });

  it('shows the empty state and routes home from Start Training', async () => {
    const { getByText } = await render(<HistoryScreen />);

    expect(getByText('No Workouts Yet')).toBeTruthy();
    expect(getByText('Your completed cycling sessions will appear here.')).toBeTruthy();

    await fireEvent.press(getByText('Start Training'));

    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('shows a load-error state with Retry instead of the empty state', async () => {
    const refresh = jest.fn();
    mockUseWorkoutHistory.mockReturnValue({
      items: [],
      isLoading: false,
      hasLoadError: true,
      refresh,
      deleteWorkout: mockDeleteWorkout,
    });

    const { getByText, queryByText } = await render(<HistoryScreen />);

    expect(getByText('Could Not Load Workouts')).toBeTruthy();
    expect(queryByText('No Workouts Yet')).toBeNull();

    await fireEvent.press(getByText('Retry'));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('alerts the user when a delete fails', async () => {
    const session = buildSession('session-7');
    mockDeleteWorkout.mockReturnValue('failed');
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.[1]?.onPress?.();
    });

    mockUseWorkoutHistory.mockReturnValue({
      items: [{ session, uploadedProviderIds: [] }],
      isLoading: false,
      hasLoadError: false,
      refresh: jest.fn(),
      deleteWorkout: mockDeleteWorkout,
    });

    const { getByLabelText } = await render(<HistoryScreen />);
    await fireEvent(getByLabelText(`Workout on ${formatShortDate(session.startedAtMs)}`), 'longPress');

    expect(mockDeleteWorkout).toHaveBeenCalledWith('session-7');
    expect(alertSpy).toHaveBeenCalledWith(
      'Couldn’t Delete Workout',
      'Something went wrong deleting this session. Please try again.',
    );

    alertSpy.mockRestore();
  });

  it('says that a workout is still being uploaded instead of deleting it', async () => {
    const session = buildSession('session-7');
    mockDeleteWorkout.mockReturnValue('uploading');
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    mockUseWorkoutHistory.mockReturnValue({
      items: [{ session, uploadedProviderIds: [] }],
      isLoading: false,
      hasLoadError: false,
      refresh: jest.fn(),
      deleteWorkout: mockDeleteWorkout,
    });

    const { getByLabelText } = await render(<HistoryScreen />);
    await fireEvent(getByLabelText(`Workout on ${formatShortDate(session.startedAtMs)}`), 'longPress');

    expect(alertSpy).toHaveBeenLastCalledWith(
      'Upload In Progress',
      'This workout is still being uploaded. Delete it when the upload has finished.',
    );

    alertSpy.mockRestore();
  });

  it('opens a saved workout summary from the list', async () => {
    const session = buildSession('session-7');

    mockUseWorkoutHistory.mockReturnValue({
      items: [{ session, uploadedProviderIds: [] }],
      isLoading: false,
      refresh: jest.fn(),
      deleteWorkout: mockDeleteWorkout,
    });

    const { getByLabelText } = await render(<HistoryScreen />);
    await fireEvent.press(getByLabelText(`Workout on ${formatShortDate(session.startedAtMs)}`));

    expect(mockPush).toHaveBeenCalledWith(
      buildTrainingSummaryRoute('session-7', SAVED_SESSION_TRAINING_SUMMARY_SOURCE, '/history'),
    );
  });

  it('prompts before deleting a workout via long press', async () => {
    const session = buildSession('session-7');
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
      buttons?.[1]?.onPress?.();
    });

    mockUseWorkoutHistory.mockReturnValue({
      items: [{ session, uploadedProviderIds: [] }],
      isLoading: false,
      refresh: jest.fn(),
      deleteWorkout: mockDeleteWorkout,
    });

    const { getByLabelText } = await render(<HistoryScreen />);
    await fireEvent(getByLabelText(`Workout on ${formatShortDate(session.startedAtMs)}`), 'longPress');

    expect(mockDeleteWorkout).toHaveBeenCalledWith('session-7');
    expect(mockPush).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledWith(
      'Delete Workout?',
      'Are you sure you want to delete this session? This cannot be undone.',
      expect.any(Array),
    );

    alertSpy.mockRestore();
  });

  it('shows the provider sync state for an uploaded session', async () => {
    const session = buildSession('session-7');

    mockUseWorkoutHistory.mockReturnValue({
      items: [{ session, uploadedProviderIds: [STRAVA_PROVIDER_ID] }],
      isLoading: false,
      refresh: jest.fn(),
      deleteWorkout: mockDeleteWorkout,
    });

    const { getByLabelText } = await render(<HistoryScreen />);

    expect(getByLabelText('Uploaded to Strava')).toBeTruthy();
    expect(getByLabelText('Not synced to Apple Health')).toBeTruthy();
  });

  it('renders the monthly summary strip and recent-rides section', async () => {
    const session = buildSession('session-7');

    mockUseWorkoutHistory.mockReturnValue({
      items: [{ session, uploadedProviderIds: [] }],
      isLoading: false,
      refresh: jest.fn(),
      deleteWorkout: mockDeleteWorkout,
    });

    const { getByText } = await render(<HistoryScreen />);

    expect(getByText('This Month')).toBeTruthy();
    expect(getByText('Recent rides')).toBeTruthy();
  });
});
