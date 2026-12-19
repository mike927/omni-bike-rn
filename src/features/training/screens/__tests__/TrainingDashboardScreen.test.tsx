import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { SavedDevice } from '../../../../types/gear';
import { useAppPreferencesStore } from '../../../../store/appPreferencesStore';
import { buildTrainingSummaryRoute, POST_FINISH_TRAINING_SUMMARY_SOURCE } from '../../navigation/trainingSummaryRoute';
import { TrainingDashboardScreen } from '../TrainingDashboardScreen';

const mockPush = jest.fn();
const mockReplace = jest.fn();

const mockSession = {
  phase: 'idle',
  elapsedSeconds: 0,
  totalDistance: 0,
  totalCalories: 0,
  currentMetrics: {
    speed: 0,
    cadence: 0,
    power: 0,
    heartRate: null,
    resistance: null,
    distance: null,
  },
  start: jest.fn(),
  pause: jest.fn(),
  resume: jest.fn(),
  finish: jest.fn(),
  finishAndDisconnect: jest.fn().mockResolvedValue({ status: 'completed', sessionId: 'session-1' }),
  retrySave: jest.fn().mockResolvedValue({ status: 'completed', sessionId: 'session-1' }),
  discardUnsaved: jest.fn().mockResolvedValue({ status: 'discarded' }),
  reset: jest.fn(),
};

// Where the ride stands on disk (audit A02). The screen reads this from the
// store, not from its own Finish call, so a ride ended from the wrist shows the
// same recovery state.
const mockSessionPersistenceStoreState = {
  status: 'idle' as string,
  droppedSampleCount: 0,
};

const mockDeviceConnection = {
  bikeConnected: false,
  hrConnected: false,
  latestBikeMetrics: null as null | { heartRate?: number },
  latestBluetoothHr: null,
  latestAppleWatchHr: null,
  lastAppleWatchSampleAtMs: null,
  watchAvailability: 'unavailable',
};

// Mutable store state for deviceConnectionStore fields not exposed by useDeviceConnection
const mockDeviceConnectionStoreState = {
  activeHrSource: null as string | null,
  lastBluetoothHrSampleAtMs: null as number | null,
  watchAvailability: 'unavailable' as string,
};

const mockHrSourceStoreState = {
  primary: null as string | null,
};

const mockSavedGear: {
  savedBike: SavedDevice | null;
  savedHrSource: SavedDevice | null;
} = {
  savedBike: null,
  savedHrSource: null,
};

const mockAutoReconnect = {
  bikeReconnectState: 'idle' as const,
  hrReconnectState: 'idle' as const,
  retryBike: jest.fn(),
  retryHr: jest.fn(),
};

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

jest.mock('../../hooks/useTrainingSession', () => ({
  useTrainingSession: () => mockSession,
}));

// The wrist remote belongs to the root-owned session lifecycle, not to this screen
// (AGENTS.md "Session ownership"): a ride, and the Watch workout driving it, outlive
// the Training dashboard. Stubbed so the screen test can assert it stays unmounted
// here instead of pulling the native bridge.
jest.mock('../../hooks/useWatchRemoteControl', () => ({
  useWatchRemoteControl: jest.fn(),
}));

function getUseWatchRemoteControlMock() {
  return (
    jest.requireMock('../../hooks/useWatchRemoteControl') as {
      useWatchRemoteControl: jest.Mock;
    }
  ).useWatchRemoteControl;
}

jest.mock('../../hooks/useDeviceConnection', () => ({
  useDeviceConnection: () => mockDeviceConnection,
}));

jest.mock('../../../gear/hooks/useSavedGear', () => ({
  useSavedGear: () => mockSavedGear,
}));

jest.mock('../../../gear/hooks/useAutoReconnect', () => ({
  useAutoReconnect: () => mockAutoReconnect,
}));

jest.mock('../../../../store/deviceConnectionStore', () => ({
  useDeviceConnectionStore: (selector: (s: typeof mockDeviceConnectionStoreState) => unknown) =>
    selector(mockDeviceConnectionStoreState),
}));

jest.mock('../../../../store/sessionPersistenceStore', () => ({
  useSessionPersistenceStore: (selector: (s: typeof mockSessionPersistenceStoreState) => unknown) =>
    selector(mockSessionPersistenceStoreState),
}));

jest.mock('../../../../store/hrSourceStore', () => ({
  useHrSourceStore: (selector: (s: typeof mockHrSourceStoreState) => unknown) => selector(mockHrSourceStoreState),
}));

// The featured-metric choice is real store state; only its disk write is stubbed.
jest.mock('../../../../services/preferences/appPreferencesStorage', () => ({
  ...jest.requireActual('../../../../services/preferences/appPreferencesStorage'),
  setFeaturedMetric: jest.fn().mockResolvedValue(undefined),
}));

// Watch candidacy is platform-based; mock it so tests can model both a
// watch-capable iPhone and a no-watch platform independent of live availability.
jest.mock('../../../../services/watch/isAppleWatchAvailable', () => ({
  isAppleWatchAvailable: jest.fn().mockReturnValue(true),
}));

function getIsAppleWatchAvailableMock() {
  return (
    jest.requireMock('../../../../services/watch/isAppleWatchAvailable') as {
      isAppleWatchAvailable: jest.Mock;
    }
  ).isAppleWatchAvailable;
}

describe('TrainingDashboardScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getIsAppleWatchAvailableMock().mockReturnValue(true);
    Object.assign(mockSession, {
      phase: 'idle',
      elapsedSeconds: 0,
      totalDistance: 0,
      totalCalories: 0,
      currentMetrics: {
        speed: 0,
        cadence: 0,
        power: 0,
        heartRate: null,
        resistance: null,
        distance: null,
      },
      finishAndDisconnect: jest.fn().mockResolvedValue({ status: 'completed', sessionId: 'session-1' }),
      retrySave: jest.fn().mockResolvedValue({ status: 'completed', sessionId: 'session-1' }),
      discardUnsaved: jest.fn().mockResolvedValue({ status: 'discarded' }),
    });
    Object.assign(mockDeviceConnection, {
      bikeConnected: false,
      hrConnected: false,
      latestBikeMetrics: null,
      latestBluetoothHr: null,
      latestAppleWatchHr: null,
      lastAppleWatchSampleAtMs: null,
      watchAvailability: 'unavailable',
    });
    mockSavedGear.savedBike = null;
    mockSavedGear.savedHrSource = null;
    Object.assign(mockAutoReconnect, {
      bikeReconnectState: 'idle',
      hrReconnectState: 'idle',
    });
    Object.assign(mockDeviceConnectionStoreState, {
      activeHrSource: null,
      lastBluetoothHrSampleAtMs: null,
      watchAvailability: 'unavailable',
    });
    Object.assign(mockHrSourceStoreState, {
      primary: null,
    });
    Object.assign(mockSessionPersistenceStoreState, {
      status: 'idle',
      droppedSampleCount: 0,
    });
    useAppPreferencesStore.setState({ featuredMetric: 'power' });
  });

  it('renders without crashing', async () => {
    await expect(render(<TrainingDashboardScreen />)).resolves.toBeDefined();
  });

  it('does not own the Watch remote: it stays with the root session lifecycle', async () => {
    Object.assign(mockSession, { phase: 'active', elapsedSeconds: 42 });

    await render(<TrainingDashboardScreen />);

    // Fails the moment the wrist remote is mounted from a screen again, which
    // would silently drop on-wrist Pause / Resume / End after Back.
    expect(getUseWatchRemoteControlMock()).not.toHaveBeenCalled();
  });

  describe('Smart Bike status pill', () => {
    it('reads "Not set up" when no bike is saved (finding #4)', async () => {
      mockSavedGear.savedBike = null;
      Object.assign(mockDeviceConnection, { bikeConnected: false });

      const { getByLabelText } = await render(<TrainingDashboardScreen />);

      expect(getByLabelText('No bike yet: Not set up')).toBeTruthy();
    });

    it('reads "Unavailable" when a bike is saved but not connected', async () => {
      mockSavedGear.savedBike = { id: 'bike-1', name: 'Zipro Rave', type: 'bike' };
      Object.assign(mockDeviceConnection, { bikeConnected: false });

      const { getByLabelText } = await render(<TrainingDashboardScreen />);

      expect(getByLabelText('Zipro Rave: Unavailable')).toBeTruthy();
    });
  });

  it('shows disconnected-bike recovery actions before a workout starts', async () => {
    const { getByText } = await render(<TrainingDashboardScreen />);

    expect(getByText('Smart Bike connection required')).toBeTruthy();

    await fireEvent.press(getByText('Start Ride'));
    expect(mockSession.start).not.toHaveBeenCalled();

    await fireEvent.press(getByText('Set Up Smart Bike'));
    expect(mockPush).toHaveBeenCalledWith('/gear-setup?target=bike');

    await fireEvent.press(getByText('Back Home'));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('shows the readiness card before the first live measurements', async () => {
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText, getByRole, queryByText } = await render(<TrainingDashboardScreen />);

    expect(getByText('Ready to ride?')).toBeTruthy();
    expect(getByRole('button', { name: 'Start Ride' })).toBeEnabled();
    expect(queryByText('Last 60 sec')).toBeNull();
  });

  it('starts the workout once the bike is connected', async () => {
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText } = await render(<TrainingDashboardScreen />);
    await fireEvent.press(getByText('Start Ride'));

    expect(mockSession.start).toHaveBeenCalledTimes(1);
  });

  it('shows Pause and Finish while active', async () => {
    Object.assign(mockSession, {
      phase: 'active',
      elapsedSeconds: 321,
      totalCalories: 45.6,
      totalDistance: 1234,
      currentMetrics: {
        speed: 31.2,
        cadence: 92,
        power: 248,
        heartRate: 151,
        resistance: 7,
        distance: 1234,
      },
    });
    Object.assign(mockDeviceConnection, {
      bikeConnected: true,
      hrConnected: true,
      latestBluetoothHr: 144,
    });
    Object.assign(mockDeviceConnectionStoreState, {
      activeHrSource: 'bluetooth',
    });

    const { getByText, queryByText } = await render(<TrainingDashboardScreen />);

    expect(getByText('Pause')).toBeTruthy();
    expect(getByText('Finish')).toBeTruthy();
    // Calories shown as a rounded whole-number chip (value + unit are separate nodes).
    expect(getByText('46')).toBeTruthy();
    expect(queryByText('Resume')).toBeNull();
    expect(queryByText('View Summary')).toBeNull();
  });

  it('shows the current power and labels the live trend with its time window', async () => {
    Object.assign(mockSession, {
      phase: 'active',
      elapsedSeconds: 42,
      currentMetrics: { ...mockSession.currentMetrics, power: 184 },
    });
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText, getByRole } = await render(<TrainingDashboardScreen />);

    expect(getByRole('tab', { name: 'Power', selected: true })).toBeTruthy();
    expect(getByText('184')).toBeTruthy();
    expect(getByText('Last 60 sec')).toBeTruthy();
  });

  describe('featured metric', () => {
    const riding = () => {
      Object.assign(mockSession, {
        phase: 'active',
        elapsedSeconds: 42,
        currentMetrics: { ...mockSession.currentMetrics, power: 184, heartRate: 151, cadence: 88 },
      });
      Object.assign(mockDeviceConnection, { bikeConnected: true });
    };

    it('replaces the header with the metric picker during a ride', async () => {
      riding();
      const { getAllByRole, queryByText } = await render(<TrainingDashboardScreen />);

      expect(getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual([
        'Power',
        'Heart rate',
        'Cadence',
        'Speed',
      ]);
      expect(queryByText('Training')).toBeNull();
    });

    it('keeps the header with Back, and no picker, before the ride starts', async () => {
      Object.assign(mockDeviceConnection, { bikeConnected: true });
      const { getByText, queryAllByRole } = await render(<TrainingDashboardScreen />);

      expect(getByText('Training')).toBeTruthy();
      expect(queryAllByRole('tab')).toHaveLength(0);
    });

    it('features the tapped metric and moves Power into its slot', async () => {
      riding();
      const { getByRole, getByText } = await render(<TrainingDashboardScreen />);

      await fireEvent.press(getByRole('tab', { name: 'Cadence' }));

      expect(useAppPreferencesStore.getState().featuredMetric).toBe('cadence');
      expect(getByRole('tab', { name: 'Cadence', selected: true })).toBeTruthy();
      // Power left the big card for the Cadence tile, and is still on screen once.
      expect(getByText('184')).toBeTruthy();
      expect(getByText('88')).toBeTruthy();
    });

    it('opens on the metric remembered from the last ride', async () => {
      riding();
      useAppPreferencesStore.setState({ featuredMetric: 'heartRate' });
      const { getByRole } = await render(<TrainingDashboardScreen />);

      expect(getByRole('tab', { name: 'Heart rate', selected: true })).toBeTruthy();
    });
  });

  it('marks a paused ride on the timer', async () => {
    Object.assign(mockSession, { phase: 'paused' });
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText } = await render(<TrainingDashboardScreen />);

    expect(getByText('Elapsed · Paused')).toBeTruthy();
  });

  it('renders a Calories tile that tracks the session total', async () => {
    Object.assign(mockSession, {
      phase: 'active',
      totalCalories: 123.4,
      currentMetrics: {
        speed: 28,
        cadence: 85,
        power: 210,
        heartRate: 140,
        resistance: 6,
        distance: 1000,
      },
    });
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText } = await render(<TrainingDashboardScreen />);

    expect(getByText('Energy')).toBeTruthy();
    expect(getByText('123')).toBeTruthy();
  });

  it('shows Resume and Finish while paused', async () => {
    Object.assign(mockSession, { phase: 'paused' });
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText, queryByText } = await render(<TrainingDashboardScreen />);

    expect(getByText('Resume')).toBeTruthy();
    expect(getByText('Finish')).toBeTruthy();
    expect(queryByText('Pause')).toBeNull();
  });

  it('shows reconnection guidance when a paused session has no bike connection', async () => {
    Object.assign(mockSession, { phase: 'paused' });
    Object.assign(mockDeviceConnection, { bikeConnected: false });

    const { getByText } = await render(<TrainingDashboardScreen />);

    expect(getByText('Smart Bike connection required')).toBeTruthy();
    expect(
      getByText('Reconnect your saved Smart Bike or choose one in setup before you resume this interrupted workout.'),
    ).toBeTruthy();
  });

  it('does not show a summary action once the session is already finished', async () => {
    Object.assign(mockSession, { phase: 'finished' });
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText, queryByText } = await render(<TrainingDashboardScreen />);

    expect(queryByText('Pause')).toBeNull();
    expect(queryByText('Resume')).toBeNull();
    expect(queryByText('Finish')).toBeNull();
    expect(queryByText('View Summary')).toBeNull();
    // Finished must NOT fall through to a Start Ride button mid-finish (review #1).
    expect(queryByText('Start Ride')).toBeNull();
    expect(getByText('Finishing...')).toBeTruthy();
  });

  it('finishes, disconnects, and routes directly to summary', async () => {
    let resolveFinish: ((value: { status: string; sessionId: string | null }) => void) | undefined;
    Object.assign(mockSession, {
      phase: 'active',
      finishAndDisconnect: jest.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveFinish = resolve;
          }),
      ),
    });
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText, queryByText } = await render(<TrainingDashboardScreen />);

    await fireEvent.press(getByText('Finish'));

    expect(getByText('Finishing...')).toBeTruthy();
    expect(queryByText('Finish')).toBeNull();

    resolveFinish?.({ status: 'completed', sessionId: 'session-77' });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        buildTrainingSummaryRoute('session-77', POST_FINISH_TRAINING_SUMMARY_SOURCE, '/'),
      );
    });
  });

  // Audit A02: a ride that could not be written must never be navigated away
  // from as if it had been saved.
  describe('unsaved ride recovery', () => {
    let alertSpy: jest.SpyInstance;

    beforeEach(() => {
      alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    });

    afterEach(() => {
      alertSpy.mockRestore();
    });

    it('warns while a running ride is not reaching storage', async () => {
      Object.assign(mockSession, { phase: 'active', elapsedSeconds: 42 });
      Object.assign(mockDeviceConnection, { bikeConnected: true });
      Object.assign(mockSessionPersistenceStoreState, { status: 'atRisk' });

      const { getByText } = await render(<TrainingDashboardScreen />);

      expect(getByText('Not saving to this device')).toBeTruthy();
    });

    it('reports dropped ride detail without claiming the ride is lost', async () => {
      Object.assign(mockSession, { phase: 'active', elapsedSeconds: 42 });
      Object.assign(mockDeviceConnection, { bikeConnected: true });
      Object.assign(mockSessionPersistenceStoreState, { status: 'recording', droppedSampleCount: 2 });

      const { getByText } = await render(<TrainingDashboardScreen />);

      expect(getByText('Some ride detail was dropped')).toBeTruthy();
      expect(getByText(/2 seconds of ride detail/)).toBeTruthy();
    });

    it('stays on the ride screen and offers recovery when the save fails', async () => {
      Object.assign(mockSession, {
        phase: 'active',
        finishAndDisconnect: jest.fn().mockResolvedValue({ status: 'unsaved', message: 'disk full' }),
      });
      Object.assign(mockDeviceConnection, { bikeConnected: true });

      const { getByText } = await render(<TrainingDashboardScreen />);

      await fireEvent.press(getByText('Finish'));

      await waitFor(() => {
        expect(mockSession.finishAndDisconnect).toHaveBeenCalledTimes(1);
      });
      expect(mockReplace).not.toHaveBeenCalled();

      // The finished phase plus the unsaved status is what the screen renders
      // against once the ride has ended.
      Object.assign(mockSession, { phase: 'finished' });
      Object.assign(mockSessionPersistenceStoreState, { status: 'unsaved' });

      const { getByText: getByTextAfter, queryByText } = await render(<TrainingDashboardScreen />);

      expect(getByTextAfter('Ride not saved')).toBeTruthy();
      expect(getByTextAfter('Retry Save')).toBeTruthy();
      expect(getByTextAfter('Discard Ride')).toBeTruthy();
      expect(queryByText('Finishing...')).toBeNull();
    });

    it('routes to the summary once a retried save succeeds', async () => {
      Object.assign(mockSession, {
        phase: 'finished',
        retrySave: jest.fn().mockResolvedValue({ status: 'completed', sessionId: 'session-88' }),
      });
      Object.assign(mockSessionPersistenceStoreState, { status: 'unsaved' });

      const { getByText } = await render(<TrainingDashboardScreen />);

      await fireEvent.press(getByText('Retry Save'));

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith(
          buildTrainingSummaryRoute('session-88', POST_FINISH_TRAINING_SUMMARY_SOURCE, '/'),
        );
      });
      expect(mockSession.discardUnsaved).not.toHaveBeenCalled();
    });

    it('drops the ride only through the explicit discard action', async () => {
      Object.assign(mockSession, { phase: 'finished' });
      Object.assign(mockSessionPersistenceStoreState, { status: 'unsaved' });

      const { getByText } = await render(<TrainingDashboardScreen />);

      await fireEvent.press(getByText('Discard Ride'));

      await waitFor(() => {
        expect(mockSession.discardUnsaved).toHaveBeenCalledTimes(1);
      });
      expect(mockReplace).toHaveBeenCalledWith('/');
      expect(alertSpy).not.toHaveBeenCalled();
    });

    it('tells the user when the discard could not remove the ride from the device', async () => {
      Object.assign(mockSession, {
        phase: 'finished',
        discardUnsaved: jest.fn().mockResolvedValue({ status: 'failed', message: 'disk full' }),
      });
      Object.assign(mockSessionPersistenceStoreState, { status: 'unsaved' });

      const { getByText } = await render(<TrainingDashboardScreen />);

      await fireEvent.press(getByText('Discard Ride'));

      // The ride left memory, so the user is not trapped, but they are told the
      // row survived instead of meeting it again as an "interrupted ride".
      await waitFor(() => {
        expect(alertSpy).toHaveBeenCalledWith('Ride not fully discarded', expect.stringContaining('ride history'));
      });
      expect(mockReplace).toHaveBeenCalledWith('/');
    });
  });

  it('shows the session HR from the engine as the big Heart Rate metric', async () => {
    Object.assign(mockSession, {
      phase: 'active',
      currentMetrics: {
        speed: 29.4,
        cadence: 86,
        power: 211,
        heartRate: 151,
        resistance: 5,
        distance: 950,
      },
    });
    Object.assign(mockDeviceConnection, {
      bikeConnected: true,
      hrConnected: true,
      latestBluetoothHr: 142,
    });
    Object.assign(mockDeviceConnectionStoreState, {
      activeHrSource: 'bluetooth',
    });

    const { getByText } = await render(<TrainingDashboardScreen />);

    // Engine HR wins; raw latestBluetoothHr is not surfaced separately.
    // Value + unit are separate nodes in the hero card.
    expect(getByText('151')).toBeTruthy();
  });

  it('shows -- for Heart Rate when session HR is null (engine has no value)', async () => {
    Object.assign(mockSession, {
      phase: 'active',
      currentMetrics: {
        speed: 29.4,
        cadence: 86,
        power: 211,
        heartRate: null,
        resistance: 5,
        distance: 950,
      },
    });
    Object.assign(mockDeviceConnection, { bikeConnected: true });

    const { getByText } = await render(<TrainingDashboardScreen />);

    expect(getByText('--')).toBeTruthy();
  });

  // HR tile read-only tests

  it('shows "Apple Watch · Ready" when watch is locked as activeHrSource and sample is fresh', async () => {
    Object.assign(mockSession, {
      phase: 'active',
      currentMetrics: {
        speed: 30,
        cadence: 90,
        power: 220,
        heartRate: 150,
        resistance: 6,
        distance: 1100,
      },
    });
    Object.assign(mockDeviceConnection, {
      bikeConnected: true,
      latestAppleWatchHr: 150,
      lastAppleWatchSampleAtMs: Date.now(),
      watchAvailability: 'connected',
    });
    Object.assign(mockDeviceConnectionStoreState, { activeHrSource: 'watch' });
    mockSavedGear.savedBike = { id: 'bike-1', name: 'Studio', type: 'bike' };

    const { getByLabelText } = await render(<TrainingDashboardScreen />);

    expect(getByLabelText('Smart Bike, Studio, Ready')).toBeVisible();
    expect(getByLabelText('Heart Rate, Apple Watch, Ready')).toBeVisible();
  });

  it('shows "Apple Watch · No signal" when watch is locked but sample is stale', async () => {
    Object.assign(mockSession, {
      phase: 'active',
      currentMetrics: {
        speed: 30,
        cadence: 90,
        power: 220,
        heartRate: null,
        resistance: 6,
        distance: 1100,
      },
    });
    Object.assign(mockDeviceConnection, {
      bikeConnected: true,
      latestAppleWatchHr: 150,
      lastAppleWatchSampleAtMs: Date.now() - 20_000, // stale > 15s timeout
      watchAvailability: 'connected',
    });
    Object.assign(mockDeviceConnectionStoreState, { activeHrSource: 'watch' });

    const { getByLabelText } = await render(<TrainingDashboardScreen />);

    expect(getByLabelText('Apple Watch: No signal')).toBeTruthy();
  });

  it('shows "Polar H10 · Ready" when BLE is locked as activeHrSource', async () => {
    Object.assign(mockDeviceConnection, {
      bikeConnected: true,
      hrConnected: true,
      latestBluetoothHr: 142,
      lastBluetoothHrSampleAtMs: Date.now(),
    });
    Object.assign(mockDeviceConnectionStoreState, {
      activeHrSource: 'bluetooth',
      lastBluetoothHrSampleAtMs: Date.now(),
    });
    mockSavedGear.savedHrSource = { id: 'x', name: 'Polar H10', type: 'hr' };

    const { getByLabelText } = await render(<TrainingDashboardScreen />);

    expect(getByLabelText('Polar H10: Ready')).toBeTruthy();
  });

  it('shows "Apple Watch · Unavailable" in idle on a watch-capable iPhone when the companion is unavailable (no primary, no strap)', async () => {
    // Watch candidacy is platform-based, so a watch-capable iPhone defaults to
    // Watch even while the companion is currently unavailable — never "nothing".
    Object.assign(mockDeviceConnection, { bikeConnected: true, watchAvailability: 'unavailable' });
    const { getByLabelText } = await render(<TrainingDashboardScreen />);

    expect(getByLabelText('Apple Watch: Unavailable')).toBeTruthy();
  });

  it('shows "Heart rate · Not set up" in idle when there is no HR source (no watch platform, no strap)', async () => {
    getIsAppleWatchAvailableMock().mockReturnValue(false);
    Object.assign(mockDeviceConnection, { bikeConnected: true });
    const { getByLabelText } = await render(<TrainingDashboardScreen />);

    expect(getByLabelText('Heart rate: Not set up')).toBeTruthy();
  });

  it('does not show Watch when bluetooth is locked mid-ride (locked source wins)', async () => {
    Object.assign(mockSession, {
      phase: 'active',
      currentMetrics: {
        speed: 30,
        cadence: 90,
        power: 220,
        heartRate: 142,
        resistance: 6,
        distance: 1100,
      },
    });
    Object.assign(mockDeviceConnection, {
      bikeConnected: true,
      hrConnected: true,
      latestBluetoothHr: 142,
      lastAppleWatchSampleAtMs: Date.now(), // fresh watch, but BLE is locked
      latestAppleWatchHr: 150,
      watchAvailability: 'connected',
    });
    Object.assign(mockDeviceConnectionStoreState, {
      activeHrSource: 'bluetooth',
      lastBluetoothHrSampleAtMs: Date.now(),
    });
    mockSavedGear.savedHrSource = { id: 'y', name: 'Polar H10', type: 'hr' };

    const { getByLabelText, queryByText } = await render(<TrainingDashboardScreen />);

    expect(getByLabelText('Polar H10: Ready')).toBeTruthy();
    expect(queryByText(/Apple Watch/)).toBeNull();
  });
});
