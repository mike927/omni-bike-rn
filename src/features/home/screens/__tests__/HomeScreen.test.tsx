import { LocaleProvider } from '../../../settings/components/LocaleProvider';
import { fireEvent, render, within } from '@testing-library/react-native';
import { Alert } from 'react-native';

import {
  buildTrainingSummaryRoute,
  SAVED_SESSION_TRAINING_SUMMARY_SOURCE,
} from '../../../training/trainingSummaryRoute';
import { TrainingPhase } from '../../../../types/training';
import { HomeScreen } from '../HomeScreen';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('../../../gear/hooks/useAutoReconnect');
jest.mock('../../../gear/hooks/useSavedGear');
jest.mock('../../../training/hooks/useTrainingSession');
jest.mock('../../../training/hooks/useDeviceConnection');

const mockSession = {
  phase: TrainingPhase.Idle,
  elapsedSeconds: 0,
  totalDistance: 0,
  totalCalories: 0,
  currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null },
  start: jest.fn(),
  pause: jest.fn(),
  resume: jest.fn(),
  finish: jest.fn(),
  finishAndDisconnect: jest.fn(),
  reset: jest.fn(),
};

const mockConnection = {
  bikeConnected: false,
  hrConnected: false,
  latestBikeMetrics: null,
  latestBluetoothHr: null,
  latestAppleWatchHr: null,
  watchAvailability: 'unavailable',
};

const mockWatchHrControls = {
  watchAvailable: true,
  primary: null as null | 'watch' | 'bluetooth',
  effectivePrimary: null as null | 'watch' | 'bluetooth',
  persistPrimary: jest.fn(),
  availableSources: [] as ('watch' | 'bluetooth')[],
};

const mockSavedGear = {
  isGearLoaded: true,
  hasGearReadFailed: false,
  savedBike: null as null | { id: string; name: string; type: 'bike' },
  savedHrSource: null as null | { id: string; name: string; type: 'hr' },
  forgetBike: jest.fn(),
  forgetHr: jest.fn(),
};

const mockAutoReconnect = {
  bikeReconnectState: 'idle' as const,
  hrReconnectState: 'idle' as const,
  retryBike: jest.fn(),
  retryHr: jest.fn(),
};

const mockLatestWorkoutHook = jest.fn();
const mockInterruptedSessionHook = jest.fn();

jest.mock('../../../training/hooks/useTrainingSession', () => ({
  useTrainingSession: () => mockSession,
}));

jest.mock('../../../training/hooks/useDeviceConnection', () => ({
  useDeviceConnection: () => mockConnection,
}));

jest.mock('../../../gear/hooks/useSavedGear', () => ({
  useSavedGear: () => mockSavedGear,
}));

jest.mock('../../../gear/hooks/useAutoReconnect', () => ({
  useAutoReconnect: () => mockAutoReconnect,
}));

jest.mock('../../hooks/useLatestWorkout', () => ({
  useLatestWorkout: () => mockLatestWorkoutHook(),
}));

jest.mock('../../../training/hooks/useInterruptedSession', () => ({
  useInterruptedSession: () => mockInterruptedSessionHook(),
}));

const mockWeek = { isLoaded: true };
jest.mock('../../hooks/useWeekSummary', () => ({
  useWeekSummary: () => ({
    isLoaded: mockWeek.isLoaded,
    rangeLabel: 'Dec 14 - 20',
    rideCount: 0,
    totalDistanceMeters: 0,
    totalDurationSeconds: 0,
    days: [],
  }),
}));

jest.mock('../../../gear/hooks/useWatchHrControls', () => ({
  useWatchHrControls: () => mockWatchHrControls,
}));

const interruptedRide = {
  id: 'session-interrupted',
  status: 'paused',
  startedAtMs: 100,
  endedAtMs: null,
  elapsedSeconds: 600,
  totalDistanceMeters: 5400,
  totalCaloriesKcal: 88.4,
  currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
  savedBikeSnapshot: null,
  savedHrSnapshot: null,
  uploadState: null,
  createdAtMs: 100,
  updatedAtMs: 700,
};

describe('HomeScreen', () => {
  beforeEach(() => {
    Object.assign(mockSession, {
      phase: TrainingPhase.Idle,
    });
    Object.assign(mockConnection, {
      bikeConnected: false,
      hrConnected: false,
      latestBluetoothHr: null,
      latestAppleWatchHr: null,
      watchAvailability: 'unavailable',
    });
    Object.assign(mockWatchHrControls, {
      watchAvailable: true,
      primary: null,
      effectivePrimary: null,
    });
    Object.assign(mockSavedGear, {
      isGearLoaded: true,
      hasGearReadFailed: false,
      savedBike: null,
      savedHrSource: null,
    });
    Object.assign(mockAutoReconnect, {
      bikeReconnectState: 'idle',
      hrReconnectState: 'idle',
    });
    mockWeek.isLoaded = true;
    mockLatestWorkoutHook.mockReturnValue(null);
    mockInterruptedSessionHook.mockReturnValue({
      interruptedSession: null,
      resumeInterruptedSession: jest.fn(),
      discardInterruptedSession: jest.fn(),
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the setup hero when no bike is saved', async () => {
    // savedBike null (default mock), idle phase
    const { getByText } = await render(<HomeScreen />);
    expect(getByText('Set up your Smart Bike')).toBeTruthy();
  });

  it.each([
    ['connected', 'Check Watch'],
    ['unavailable', 'Unavailable'],
  ] as const)(
    'shows the Apple Watch chip with its readiness when it is the source (%s)',
    async (availability, status) => {
      Object.assign(mockWatchHrControls, { effectivePrimary: 'watch' });
      Object.assign(mockConnection, { watchAvailability: availability });
      const { getByTestId, getByText } = await render(<HomeScreen />);
      const chip = within(getByTestId('device-hr-watch'));
      expect(chip.getByText('Apple Watch')).toBeTruthy();
      expect(chip.getByText(status)).toBeTruthy();
      expect(getByText('Your gear')).toBeTruthy();
    },
  );

  it.each([
    [true, 'Ready'],
    [false, 'Unavailable'],
  ] as const)(
    'shows the strap chip with its readiness when it is the source (connected %s)',
    async (connected, status) => {
      Object.assign(mockWatchHrControls, { effectivePrimary: 'bluetooth' });
      Object.assign(mockSavedGear, { savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' } });
      Object.assign(mockConnection, { hrConnected: connected });
      const { getByTestId } = await render(<HomeScreen />);
      const chip = within(getByTestId('device-hr-bluetooth'));
      expect(chip.getByText('Polar H10')).toBeTruthy();
      expect(chip.getByText(status)).toBeTruthy();
    },
  );

  it('shows only the selected heart-rate source, never the other one', async () => {
    Object.assign(mockWatchHrControls, { effectivePrimary: 'watch' });
    Object.assign(mockSavedGear, { savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' } });
    const { queryByText, queryByTestId } = await render(<HomeScreen />);
    expect(queryByText('Polar H10')).toBeNull();
    expect(queryByTestId('device-hr-bluetooth')).toBeNull();
  });

  it('shows a muted "No sensor yet" chip when no heart-rate source is set up', async () => {
    const { getByTestId } = await render(<HomeScreen />);
    const chip = within(getByTestId('device-hr-none'));
    expect(chip.getByText('No sensor yet')).toBeTruthy();
    expect(chip.getByText('Not set up')).toBeTruthy();
  });

  it('shows Start Ride and navigates to training when bike connected and idle', async () => {
    Object.assign(mockSavedGear, {
      savedBike: { id: 'bike-1', name: 'KICKR Bike', type: 'bike' },
    });
    Object.assign(mockConnection, { bikeConnected: true });

    const { getByText } = await render(<HomeScreen />);
    expect(getByText('Start Ride')).toBeTruthy();
    await fireEvent.press(getByText('Start Ride'));
    expect(mockPush).toHaveBeenCalledWith('/training');
  });

  it('shows Resume Ride when a session is active', async () => {
    Object.assign(mockSavedGear, {
      savedBike: { id: 'bike-1', name: 'KICKR Bike', type: 'bike' },
    });
    Object.assign(mockConnection, { bikeConnected: true });
    Object.assign(mockSession, { phase: TrainingPhase.Active });

    const { getByText } = await render(<HomeScreen />);
    expect(getByText('Resume Ride')).toBeTruthy();
  });

  it('shows Resume Ride when a session is paused', async () => {
    Object.assign(mockSavedGear, {
      savedBike: { id: 'bike-1', name: 'KICKR Bike', type: 'bike' },
    });
    Object.assign(mockConnection, { bikeConnected: true });
    Object.assign(mockSession, { phase: TrainingPhase.Paused });

    const { getByText } = await render(<HomeScreen />);
    expect(getByText('Resume Ride')).toBeTruthy();
  });

  it('renders the bike chip and one heart-rate chip', async () => {
    const { getByTestId } = await render(<HomeScreen />);
    expect(getByTestId('device-bike')).toBeTruthy();
    expect(getByTestId('device-hr-none')).toBeTruthy();
  });

  it('shows saved bike name in the bike device card', async () => {
    Object.assign(mockSavedGear, {
      savedBike: { id: 'bike-1', name: 'Zipro Rave', type: 'bike' },
    });
    const { getByText } = await render(<HomeScreen />);
    expect(getByText('Zipro Rave')).toBeTruthy();
  });

  it('shows saved HR source name in the HR chip when it is the source', async () => {
    Object.assign(mockWatchHrControls, { effectivePrimary: 'bluetooth' });
    Object.assign(mockSavedGear, {
      savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
    });
    const { getByText } = await render(<HomeScreen />);
    expect(getByText('Polar H10')).toBeTruthy();
  });

  it('navigates to settings when Manage is pressed', async () => {
    const { getByText } = await render(<HomeScreen />);
    await fireEvent.press(getByText('Manage'));
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/settings');
  });

  it('navigates to the saved-session summary from the latest ride card', async () => {
    mockLatestWorkoutHook.mockReturnValue({
      id: 's1',
      status: 'finished',
      startedAtMs: 100,
      endedAtMs: 200,
      elapsedSeconds: 900,
      totalDistanceMeters: 12345,
      totalCaloriesKcal: 321.5,
      currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
      savedBikeSnapshot: null,
      savedHrSnapshot: null,
      uploadState: 'ready',
      createdAtMs: 100,
      updatedAtMs: 200,
    });

    const { getByLabelText, getByText } = await render(<HomeScreen />);
    expect(getByText('This week')).toBeTruthy();
    await fireEvent.press(getByLabelText(/^View summary/));
    expect(mockPush).toHaveBeenCalledWith(buildTrainingSummaryRoute('s1', SAVED_SESSION_TRAINING_SUMMARY_SOURCE, '/'));
  });

  test('opens the demo from home when the rider prefers Polish', async () => {
    const view = await render(
      <LocaleProvider preferences={['pl-PL']}>
        <HomeScreen />
      </LocaleProvider>,
    );
    expect(view.getByText('Przykładowa moc · W', { exact: false })).toBeTruthy();
    await fireEvent.press(view.getByText('Wypróbuj demo'));
    expect(mockPush).toHaveBeenCalledWith('/ride-preview');
  });

  test('shows regular Home panels after a failed gear read', async () => {
    mockSavedGear.hasGearReadFailed = true;
    const { getByText, queryByText } = await render(<HomeScreen />);
    expect(queryByText('Try the demo')).toBeNull();
    expect(getByText('This week')).toBeTruthy();
  });

  test('keeps the demo hidden when gear is loading', async () => {
    mockSavedGear.isGearLoaded = false;
    const { queryByText } = await render(<HomeScreen />);
    expect(queryByText('Try the demo')).toBeNull();
    expect(queryByText('This week')).toBeNull();
    expect(queryByText('No rides yet')).toBeNull();
  });

  test('keeps the demo hidden when the week is unknown', async () => {
    mockWeek.isLoaded = false;
    const { queryByText } = await render(<HomeScreen />);
    expect(queryByText('Try the demo')).toBeNull();
    expect(queryByText('This week')).toBeNull();
    expect(queryByText('No rides yet')).toBeNull();
  });

  test('keeps the demo hidden when the latest ride is unknown', async () => {
    mockLatestWorkoutHook.mockReturnValue(undefined);
    const { queryByText } = await render(<HomeScreen />);
    expect(queryByText('Try the demo')).toBeNull();
    expect(queryByText('This week')).toBeNull();
    expect(queryByText('No rides yet')).toBeNull();
  });

  test('shows the empty latest ride panel when a bike is saved without rides', async () => {
    mockSavedGear.savedBike = { id: '980783e4-84bc-49bd-9592-8b5a992a80a8', type: 'bike', name: 'Rave' };
    const { getByText, queryByText } = await render(<HomeScreen />);
    expect(getByText('No rides yet')).toBeTruthy();
    expect(queryByText('Try the demo')).toBeNull();
  });

  test('offers the demo instead of empty stats when there are no rides', async () => {
    const { getByText, queryByText } = await render(<HomeScreen />);
    expect(getByText('Sample power · W')).toBeTruthy();
    expect(queryByText('No rides yet')).toBeNull();
    expect(queryByText('This week')).toBeNull();
    await fireEvent.press(getByText('Try the demo'));
    expect(mockPush).toHaveBeenCalledWith('/ride-preview');
  });

  it('renders and resumes an interrupted session from Home', async () => {
    const resumeInterruptedSession = jest.fn(() => 'restored');
    mockInterruptedSessionHook.mockReturnValue({
      interruptedSession: interruptedRide,
      resumeInterruptedSession,
      discardInterruptedSession: jest.fn(),
    });

    const { getByText } = await render(<HomeScreen />);

    expect(getByText('Resume interrupted ride')).toBeTruthy();
    expect(getByText('This week')).toBeTruthy();

    await fireEvent.press(getByText('Resume'));
    expect(resumeInterruptedSession).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/training');
  });

  test.each([
    ['another ride is open', 'refused', 'Another ride is still open. Finish or discard it in Training first.'],
    ['the ride could not be read', 'failed', 'Something went wrong loading this ride. Please try again.'],
  ])('Resume says why the interrupted ride did not open when %s', async (_reason, outcome, message) => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation();
    mockInterruptedSessionHook.mockReturnValue({
      interruptedSession: interruptedRide,
      resumeInterruptedSession: () => outcome,
      discardInterruptedSession: jest.fn(),
    });

    const { getByText } = await render(<HomeScreen />);
    await fireEvent.press(getByText('Resume'));

    expect(alertSpy).toHaveBeenCalledWith('Couldn’t Resume Ride', message);
    expect(mockPush).not.toHaveBeenCalled();
  });

  test.each([
    ['was not deleted', false, 'Couldn’t Discard Ride', 'Something went wrong deleting this ride. Please try again.'],
    [
      'was deleted',
      true,
      'Discard Interrupted Ride',
      'This interrupted ride and its saved samples will be permanently deleted.',
    ],
  ])('Discard ends with the right alert when the interrupted ride %s', async (_result, isDiscarded, title, message) => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.[1]?.onPress?.();
    });
    mockInterruptedSessionHook.mockReturnValue({
      interruptedSession: interruptedRide,
      resumeInterruptedSession: jest.fn(),
      discardInterruptedSession: () => isDiscarded,
    });

    const { getByText } = await render(<HomeScreen />);
    await fireEvent.press(getByText('Discard'));

    expect(alertSpy.mock.lastCall?.slice(0, 2)).toEqual([title, message]);
  });

  it('does not show the interrupted session card when no session is interrupted', async () => {
    const { queryByText } = await render(<HomeScreen />);
    expect(queryByText('Resume interrupted ride')).toBeNull();
  });

  it('disables Start and says why while the saved bike is not connected', async () => {
    Object.assign(mockSavedGear, { savedBike: { id: 'b1', name: 'Zipro Rave', type: 'bike' } });
    const { getByRole, getByText } = await render(<HomeScreen />);
    expect(getByRole('button', { name: 'Start Ride' })).toBeDisabled();
    expect(getByText('Zipro Rave not connected')).toBeTruthy();
  });

  it('opens gear setup from the setup action when no bike is saved', async () => {
    const { getByText } = await render(<HomeScreen />);
    await fireEvent.press(getByText('Set up your Smart Bike'));
    expect(mockPush).toHaveBeenCalledWith('/gear-setup');
  });

  test('keeps the week visible when a ride is underway', async () => {
    mockSession.phase = TrainingPhase.Active;
    const { getByTestId } = await render(<HomeScreen />);
    expect(within(getByTestId('week-hero')).getByText('This week')).toBeTruthy();
  });
});
