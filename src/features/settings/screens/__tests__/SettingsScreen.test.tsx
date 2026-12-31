import { useAppPreferencesStore } from '../../../../store/appPreferencesStore';
import Storage from 'expo-sqlite/kv-store';
import { LocaleProvider } from '../../components/LocaleProvider';
import { render, fireEvent, within, act } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { SettingsScreen } from '../SettingsScreen';
import { useTrainingSessionStore } from '../../../../store/trainingSessionStore';
import { useDeviceConnectionStore } from '../../../../store/deviceConnectionStore';
import { useAppleHealthConnectionStore } from '../../../../store/appleHealthConnectionStore';
import { useAppleHealthWriteAccessStore } from '../../../../store/appleHealthWriteAccessStore';
import { useSavedGearStore } from '../../../../store/savedGearStore';
import type { HrSource } from '../../../../services/hr/hrSource';
import type { WatchAvailability } from '../../../../types/watch';

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

const mockFeatureFlags = { stravaIntegration: false };
jest.mock('../../../../config/featureFlags', () => ({
  get featureFlags() {
    return mockFeatureFlags;
  },
}));

jest.mock('../../../../services/gear/gearStorage');

jest.mock('../../../../services/health/isAppleHealthSupported', () => ({
  isAppleHealthSupported: () => true,
}));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockStravaConnection = {
  isConnected: false,
  athleteName: null as string | null,
  isLoading: false,
  connect: jest.fn(),
  disconnect: jest.fn(),
};

const mockProviderBikeLinking = {
  currentLink: null,
  status: 'not_linked' as const,
  needsReconnect: false,
  errorMessage: null as string | null,
  openProviderGearManagement: jest.fn(),
};

const mockConnection = {
  bikeConnected: false,
  hrConnected: false,
  latestBikeMetrics: null,
  latestBluetoothHr: null,
  latestAppleWatchHr: null as number | null,
  watchAvailability: 'unavailable' as WatchAvailability,
  connectBike: jest.fn(),
  connectHr: jest.fn(),
};

const mockAutoReconnect = {
  bikeReconnectState: 'idle' as const,
  hrReconnectState: 'idle' as const,
  retryBike: jest.fn(),
  retryHr: jest.fn(),
};

const mockWatchHr = {
  effectivePrimary: null as HrSource | null,
  persistPrimary: jest.fn(),
  availableSources: [] as HrSource[],
};

const mockSavedGear = {
  savedBike: null as null | { id: string; name: string; type: 'bike' },
  savedHrSource: null as null | { id: string; name: string; type: 'hr' },
  hydrated: true,
  forgetBike: jest.fn(),
  forgetHr: jest.fn(),
};

jest.mock('../../../training/hooks/useDeviceConnection', () => ({
  useDeviceConnection: () => mockConnection,
}));

jest.mock('../../../gear/hooks/useSavedGear', () => ({
  useSavedGear: () => mockSavedGear,
}));

jest.mock('../../../integrations/hooks/useStravaConnection', () => ({
  useStravaConnection: () => mockStravaConnection,
}));

jest.mock('../../../integrations/hooks/useProviderBikeLinking', () => ({
  useProviderBikeLinking: () => mockProviderBikeLinking,
}));

jest.mock('../../../gear/hooks/useWatchHrControls', () => ({
  useWatchHrControls: () => mockWatchHr,
}));

jest.mock('../../../gear/hooks/useAutoReconnect', () => ({
  useAutoReconnect: () => mockAutoReconnect,
}));

describe('SettingsScreen', () => {
  beforeEach(() => {
    useAppPreferencesStore.setState({ sessionLanguage: null });
    mockFeatureFlags.stravaIntegration = false;
    Object.assign(mockConnection, {
      bikeConnected: false,
      hrConnected: false,
      latestAppleWatchHr: null,
      watchAvailability: 'unavailable',
    });
    Object.assign(mockSavedGear, {
      savedBike: null,
      savedHrSource: null,
      forgetBike: jest.fn(),
      forgetHr: jest.fn(),
    });
    Object.assign(mockStravaConnection, {
      isConnected: false,
      athleteName: null,
      isLoading: false,
      connect: jest.fn(),
      disconnect: jest.fn(),
    });
    Object.assign(mockProviderBikeLinking, {
      currentLink: null,
      status: 'not_linked',
      needsReconnect: false,
      errorMessage: null,
      openProviderGearManagement: jest.fn(),
    });
    Object.assign(mockAutoReconnect, {
      bikeReconnectState: 'idle',
      hrReconnectState: 'idle',
    });
    Object.assign(mockWatchHr, {
      effectivePrimary: null,
      persistPrimary: jest.fn(),
      availableSources: [] as HrSource[],
    });
    useSavedGearStore.setState({
      bikeReconnectState: 'idle',
      hrReconnectState: 'idle',
    });
  });

  afterEach(() => {
    useAppleHealthConnectionStore.setState({ connected: false });
    useAppleHealthWriteAccessStore.setState({ statuses: null });
    useDeviceConnectionStore.setState({ watchAvailability: 'unavailable' });
  });

  test('changes the demo language immediately when the rider selects English or Polish', async () => {
    const view = await render(
      <LocaleProvider preferences={['de-DE', 'pl-PL']}>
        <SettingsScreen />
      </LocaleProvider>,
    );
    const trigger = view.getByRole('button', { name: 'App language', expanded: false });
    expect(trigger).toHaveAccessibilityValue({ text: 'English' });
    expect(view.getByText('🇬🇧')).toBeTruthy();
    expect(view.queryByRole('radio')).toBeNull();
    await fireEvent.press(trigger);
    expect(view.getAllByRole('radio')).toHaveLength(2);
    expect(view.getByRole('radio', { name: 'English', checked: true })).toBeTruthy();
    expect(view.getByText('🇵🇱')).toBeTruthy();
    await fireEvent.press(view.getByRole('radio', { name: 'Polish' }));
    expect(view.queryByRole('radio')).toBeNull();
    expect(view.getByText('🇵🇱')).toBeTruthy();
    expect(view.getByText('Wypróbuj demo Zipro Rave')).toBeTruthy();
    const polish = view.getByRole('button', { name: 'Język aplikacji', expanded: false });
    expect(polish).toHaveAccessibilityValue({ text: 'Polish' });
    await fireEvent.press(polish);
    expect(view.getByRole('radio', { name: 'Polish', checked: true })).toBeTruthy();
    await fireEvent.press(view.getByRole('radio', { name: 'English' }));
    expect(view.getByRole('button', { name: 'App language', expanded: false })).toBeTruthy();
  });

  test('keeps the language unchanged when the rider closes the list without choosing', async () => {
    const view = await render(
      <LocaleProvider preferences={['pl-PL']}>
        <SettingsScreen />
      </LocaleProvider>,
    );
    await fireEvent.press(view.getByRole('button', { name: 'Język aplikacji', expanded: false }));
    await fireEvent.press(view.getByRole('button', { name: 'Język aplikacji', expanded: true }));
    expect(view.queryByRole('radio')).toBeNull();
    expect(view.getByText('Polish')).toBeTruthy();
  });

  test('restores a manual choice when the app reopens on a Polish phone', async () => {
    const saved = new Map<string, string>();
    const read = jest.mocked(Storage.getItemSync);
    const write = jest.mocked(Storage.setItemSync);
    read.mockImplementation((key) => saved.get(key) ?? null);
    write.mockImplementation((key, value) => saved.set(key, String(value)));
    try {
      const view = await render(
        <LocaleProvider preferences={['pl-PL']}>
          <SettingsScreen />
        </LocaleProvider>,
      );
      await fireEvent.press(view.getByRole('button', { name: 'Język aplikacji' }));
      expect(view.getByRole('radio', { name: 'Polish', checked: true })).toBeTruthy();
      await fireEvent.press(view.getByRole('radio', { name: 'English' }));
      await view.unmount();
      useAppPreferencesStore.setState({ sessionLanguage: null });
      const { getByRole, getByText } = await render(
        <LocaleProvider preferences={['pl']}>
          <SettingsScreen />
        </LocaleProvider>,
      );
      expect(getByRole('button', { name: 'App language' })).toHaveAccessibilityValue({ text: 'English' });
      expect(getByText('App language')).toBeTruthy();
    } finally {
      read.mockReset();
      write.mockReset();
    }
  });

  test('opens the demo from settings when the rider prefers Polish', async () => {
    const view = await render(
      <LocaleProvider preferences={['pl-PL']}>
        <SettingsScreen />
      </LocaleProvider>,
    );
    await fireEvent.press(view.getByText('Wypróbuj demo Zipro Rave'));
    expect(mockPush).toHaveBeenCalledWith('/ride-preview');
  });

  test('opens the demo when a returning rider wants to explore the dashboard', async () => {
    const { getByText } = await render(<SettingsScreen />);
    await fireEvent.press(getByText('Try the Zipro Rave demo'));
    expect(mockPush).toHaveBeenCalledWith('/ride-preview');
  });

  test('hides the demo when a real ride is active', async () => {
    const { queryByText } = await render(<SettingsScreen />);
    await act(() => useTrainingSessionStore.getState().start());
    expect(queryByText('Try the Zipro Rave demo')).toBeNull();
    await act(() => useTrainingSessionStore.getState().reset());
  });

  it('renders without crashing', async () => {
    await expect(render(<SettingsScreen />)).resolves.toBeDefined();
  });

  it('shows the Settings heading and My Gear section', async () => {
    const { getByText } = await render(<SettingsScreen />);
    expect(getByText('Settings')).toBeTruthy();
    expect(getByText('My Gear')).toBeTruthy();
  });

  it('shows Connect for both integrations with distinct accessible names', async () => {
    const { getByRole } = await render(<SettingsScreen />);

    expect(within(getByRole('button', { name: 'Connect Strava' })).getByText('Connect', { exact: true })).toBeVisible();
    expect(
      within(getByRole('button', { name: 'Connect Apple Health' })).getByText('Connect', { exact: true }),
    ).toBeVisible();
  });

  it('shows missing Apple Health write access with a fix and keeps Disconnect', async () => {
    useDeviceConnectionStore.setState({ watchAvailability: 'connected' });
    useAppleHealthConnectionStore.setState({ connected: true, hydrated: true });
    useAppleHealthWriteAccessStore.setState({
      statuses: {
        HKWorkoutTypeIdentifier: 2,
        HKQuantityTypeIdentifierActiveEnergyBurned: 1,
        HKQuantityTypeIdentifierHeartRate: 1,
      },
    });
    const { getByRole, getByText } = await render(<SettingsScreen />);

    expect(getByText('Access needed')).toBeVisible();
    expect(getByText('Turn on Active Energy, Heart Rate in Health')).toBeVisible();
    expect(getByRole('button', { name: 'Fix Apple Health access' })).toBeEnabled();
    expect(getByRole('button', { name: 'Disconnect' })).toBeEnabled();
  });

  it('keeps Strava visible and unavailable while Apple Health can still be connected', async () => {
    const { getByRole, getByText } = await render(<SettingsScreen />);
    const strava = getByRole('button', { name: 'Connect Strava' });

    expect(strava).toBeDisabled();
    expect(getByText('Unavailable')).toBeVisible();
    expect(getByRole('button', { name: 'Connect Apple Health' })).toBeEnabled();

    await fireEvent.press(strava);
    expect(mockStravaConnection.connect).not.toHaveBeenCalled();
  });

  it('lets a previously connected athlete disconnect while Strava is unavailable', async () => {
    mockStravaConnection.isConnected = true;
    mockStravaConnection.disconnect.mockResolvedValue({ success: true });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      const { getByRole, getByText, queryByRole } = await render(<SettingsScreen />);

      expect(getByText('Unavailable')).toBeVisible();
      expect(queryByRole('button', { name: 'Connect Strava' })).toBeNull();
      await fireEvent.press(getByRole('button', { name: 'Disconnect Strava' }));
      const confirm = alert.mock.calls.at(-1)?.[2]?.find((button) => button.text === 'Disconnect');
      expect(confirm).toBeDefined();
      await act(() => confirm?.onPress?.());
      expect(mockStravaConnection.disconnect).toHaveBeenCalledTimes(1);
    } finally {
      alert.mockRestore();
    }
  });

  it('restores Strava connection and bike linking when the flag is enabled', async () => {
    mockFeatureFlags.stravaIntegration = true;
    mockStravaConnection.connect.mockResolvedValue({ success: true });
    mockSavedGear.savedBike = { id: 'bike-1', name: 'Rave', type: 'bike' };
    const { getByRole } = await render(<SettingsScreen />);
    const strava = getByRole('button', { name: 'Connect Strava' });

    expect(strava).toBeEnabled();
    await fireEvent.press(strava);
    expect(mockStravaConnection.connect).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/provider-gear-link?provider=strava');
  });

  it('tells the rider when Strava Gear could not be opened', async () => {
    mockFeatureFlags.stravaIntegration = true;
    mockStravaConnection.isConnected = true;
    mockSavedGear.savedBike = { id: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E', name: 'Zipro Rave', type: 'bike' };
    Object.assign(mockProviderBikeLinking, {
      status: 'no_provider_gear',
      openProviderGearManagement: jest.fn().mockResolvedValue(false),
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      const { getByRole } = await render(<SettingsScreen />);
      await fireEvent.press(getByRole('button', { name: 'Open Strava Gear' }));

      expect(alert).toHaveBeenCalledWith('Open Failed', 'Could not open Strava Gear. Please try again.');
    } finally {
      alert.mockRestore();
    }
  });

  it('shows setup CTAs for unsaved gear', async () => {
    const { getByText } = await render(<SettingsScreen />);
    expect(getByText('Set Up Smart Bike')).toBeTruthy();
    expect(getByText('Add Bluetooth HR')).toBeTruthy();
  });

  it('shows the saved bike name with a Connect chip when saved and not connected', async () => {
    Object.assign(mockSavedGear, {
      savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
    });
    const { getByText, getByRole } = await render(<SettingsScreen />);
    expect(getByText('Zipro Rave')).toBeTruthy();
    // Swipe model: a disconnected saved row shows the inline Connect chip, not an "Unavailable" pill.
    expect(getByRole('button', { name: 'Connect' })).toBeTruthy();
  });

  it('shows saved bike name and Ready status when bike is connected', async () => {
    Object.assign(mockSavedGear, {
      savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
    });
    Object.assign(mockConnection, { bikeConnected: true });
    const { getByText, getAllByText } = await render(<SettingsScreen />);
    expect(getByText('Zipro Rave')).toBeTruthy();
    expect(getAllByText('Ready').length).toBeGreaterThan(0);
  });

  it('exposes Replace and Forget for the saved bike (swipe actions, always reachable)', async () => {
    Object.assign(mockSavedGear, {
      savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
    });
    const { getByText } = await render(<SettingsScreen />);
    expect(getByText('Replace')).toBeTruthy();
    expect(getByText('Forget')).toBeTruthy();
  });

  it('navigates to gear setup with bike target when Set Up Smart Bike is pressed', async () => {
    const { getByText } = await render(<SettingsScreen />);
    await fireEvent.press(getByText('Set Up Smart Bike'));
    expect(mockPush).toHaveBeenCalledWith('/gear-setup?target=bike');
  });

  it('navigates to gear setup with hr target when Add Bluetooth HR is pressed', async () => {
    const { getByText } = await render(<SettingsScreen />);
    await fireEvent.press(getByText('Add Bluetooth HR'));
    expect(mockPush).toHaveBeenCalledWith('/gear-setup?target=hr');
  });

  it('calls forgetBike when Forget is pressed on the saved bike', async () => {
    Object.assign(mockSavedGear, {
      savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
    });
    const { getByText } = await render(<SettingsScreen />);
    await fireEvent.press(getByText('Forget'));
    expect(mockSavedGear.forgetBike).toHaveBeenCalled();
  });

  it('tells the rider when the saved bike could not be forgotten', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    Object.assign(mockSavedGear, {
      savedBike: { id: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E', name: 'Zipro Rave', type: 'bike' },
      forgetBike: jest.fn().mockRejectedValue(new Error('storage failure')),
    });
    try {
      const { getByText } = await render(<SettingsScreen />);
      await fireEvent.press(getByText('Forget'));
      expect(alert).toHaveBeenCalledWith('Couldn’t Forget Device', 'Forgetting this device failed. Please try again.');
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('tells the rider when the saved HR strap could not be forgotten', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    Object.assign(mockSavedGear, {
      savedHrSource: { id: '0F0E3C52-7D1B-4B7E-9B0E-2C1D5A6F8E11', name: 'HRM-Dual:031993', type: 'hr' },
      forgetHr: jest.fn().mockRejectedValue(new Error('storage failure')),
    });
    Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
    try {
      const { getByText } = await render(<SettingsScreen />);
      await fireEvent.press(getByText('Forget'));
      expect(alert).toHaveBeenCalledWith('Couldn’t Forget Device', 'Forgetting this device failed. Please try again.');
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('shows the saved HR strap name with a Connect chip when not connected', async () => {
    Object.assign(mockSavedGear, {
      savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
    });
    Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
    const { getByText, getByRole } = await render(<SettingsScreen />);
    expect(getByText('Polar H10')).toBeTruthy();
    // Swipe model: a disconnected saved strap shows the inline Connect chip, not an "Unavailable" pill.
    expect(getByRole('button', { name: 'Connect' })).toBeTruthy();
  });

  it('shows saved HR source name in the HR source row with Ready readiness when hr is connected', async () => {
    Object.assign(mockSavedGear, {
      savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
    });
    Object.assign(mockConnection, { hrConnected: true });
    Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
    const { getAllByText } = await render(<SettingsScreen />);
    expect(getAllByText('Polar H10').length).toBeGreaterThan(0);
    expect(getAllByText('Ready').length).toBeGreaterThan(0);
  });

  it('does not render the Disconnect Active Gear button', async () => {
    const { queryByText } = await render(<SettingsScreen />);
    expect(queryByText('Disconnect Active Gear')).toBeNull();
  });

  describe('Connect button for saved-but-disconnected gear', () => {
    it('shows an inline Connect chip for the bike when saved and not connected', async () => {
      Object.assign(mockSavedGear, {
        savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
      });
      Object.assign(mockConnection, { bikeConnected: false });
      const { getByRole } = await render(<SettingsScreen />);
      expect(getByRole('button', { name: 'Connect' })).toBeTruthy();
    });

    it('calls retryBike when the bike Connect chip is pressed', async () => {
      Object.assign(mockSavedGear, {
        savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
      });
      Object.assign(mockConnection, {
        bikeConnected: false,
        hrConnected: false,
      });
      const { getByRole } = await render(<SettingsScreen />);
      await fireEvent.press(getByRole('button', { name: 'Connect' }));
      expect(mockAutoReconnect.retryBike).toHaveBeenCalled();
    });

    it('shows a disabled Connecting... chip for the bike while connecting', async () => {
      Object.assign(mockSavedGear, {
        savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
      });
      Object.assign(mockConnection, { bikeConnected: false });
      Object.assign(mockAutoReconnect, { bikeReconnectState: 'connecting' });
      const { getByText, queryByRole } = await render(<SettingsScreen />);
      expect(getByText('Connecting...')).toBeTruthy();
      expect(queryByRole('button', { name: 'Connect' })).toBeNull();
      expect(mockAutoReconnect.retryBike).not.toHaveBeenCalled();
    });

    it('shows a disabled Connecting... chip for the HR strap while connecting', async () => {
      Object.assign(mockSavedGear, {
        savedBike: null,
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      Object.assign(mockConnection, {
        bikeConnected: false,
        hrConnected: false,
      });
      Object.assign(mockAutoReconnect, { hrReconnectState: 'connecting' });
      Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
      const { getByText, queryByRole } = await render(<SettingsScreen />);
      expect(getByText('Connecting...')).toBeTruthy();
      expect(queryByRole('button', { name: 'Connect' })).toBeNull();
      await fireEvent.press(getByText('Connecting...'));
      expect(mockAutoReconnect.retryHr).not.toHaveBeenCalled();
    });

    it('does not show a Connect chip for the bike when connected', async () => {
      Object.assign(mockSavedGear, {
        savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
        savedHrSource: null,
      });
      Object.assign(mockConnection, {
        bikeConnected: true,
        hrConnected: false,
      });
      const { queryByRole } = await render(<SettingsScreen />);
      expect(queryByRole('button', { name: 'Connect' })).toBeNull();
    });

    it('shows an inline Connect chip for the HR strap when saved and not connected', async () => {
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      Object.assign(mockConnection, { hrConnected: false });
      Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
      const { getByRole } = await render(<SettingsScreen />);
      expect(getByRole('button', { name: 'Connect' })).toBeVisible();
    });

    it('calls retryHr when the HR strap Connect chip is pressed', async () => {
      Object.assign(mockSavedGear, {
        savedBike: null,
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      Object.assign(mockConnection, {
        bikeConnected: false,
        hrConnected: false,
      });
      Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
      const { getByRole } = await render(<SettingsScreen />);
      await fireEvent.press(getByRole('button', { name: 'Connect' }));
      expect(mockAutoReconnect.retryHr).toHaveBeenCalled();
    });

    it('does not show a Connect chip for the HR strap when connected', async () => {
      Object.assign(mockSavedGear, {
        savedBike: null,
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      Object.assign(mockConnection, {
        bikeConnected: false,
        hrConnected: true,
      });
      Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
      const { queryByRole } = await render(<SettingsScreen />);
      expect(queryByRole('button', { name: 'Connect' })).toBeNull();
    });
  });

  describe('Primary HR source selector', () => {
    it('does not render the old Apple Watch HR toggle', async () => {
      Object.assign(mockWatchHr, {
        availableSources: ['watch'],
      });
      const { queryByText } = await render(<SettingsScreen />);
      expect(queryByText('Enable')).toBeNull();
      expect(queryByText('Disable')).toBeNull();
    });

    it('renders the Heart Rate Source section label', async () => {
      const { getByText } = await render(<SettingsScreen />);
      expect(getByText('Heart Rate Source')).toBeTruthy();
    });

    it('shows Apple Watch option when the Watch is an available source', async () => {
      Object.assign(mockWatchHr, {
        availableSources: ['watch'],
      });
      const { getByText } = await render(<SettingsScreen />);
      expect(getByText('Apple Watch')).toBeTruthy();
    });

    it('does not show Apple Watch option when the Watch is not an available source', async () => {
      Object.assign(mockWatchHr, {
        availableSources: [],
      });
      const { queryByText } = await render(<SettingsScreen />);
      expect(queryByText('Apple Watch')).toBeNull();
    });

    it('shows saved strap name when bluetooth is available', async () => {
      Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      const { getAllByText } = await render(<SettingsScreen />);
      // The strap name appears at least once as the selector option label
      expect(getAllByText('Polar H10').length).toBeGreaterThan(0);
    });

    it('calls persistPrimary with "watch" when Apple Watch option is pressed', async () => {
      Object.assign(mockWatchHr, {
        availableSources: ['watch'],
        persistPrimary: jest.fn(),
      });
      const { getByText } = await render(<SettingsScreen />);
      await fireEvent.press(getByText('Apple Watch'));
      expect(mockWatchHr.persistPrimary).toHaveBeenCalledWith('watch');
    });

    it('calls persistPrimary with "bluetooth" when strap option is pressed', async () => {
      Object.assign(mockWatchHr, {
        availableSources: ['bluetooth'],
        persistPrimary: jest.fn(),
      });
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      const { getAllByText } = await render(<SettingsScreen />);
      const [hrOption] = getAllByText('Polar H10');
      if (!hrOption) {
        throw new Error('expected Bluetooth HR option');
      }
      await fireEvent.press(hrOption);
      expect(mockWatchHr.persistPrimary).toHaveBeenCalledWith('bluetooth');
    });

    it.each([
      ['watch', 'connected', 'Selected', 'Check Watch'],
      ['bluetooth', 'connected', 'Not selected', 'Check Watch'],
      ['watch', 'unavailable', 'Selected', 'Unavailable'],
      ['bluetooth', 'unavailable', 'Not selected', 'Unavailable'],
    ] as const)(
      'separates Watch readiness from selection (%s, %s)',
      async (primary, availability, selection, status) => {
        Object.assign(mockWatchHr, {
          availableSources: ['watch', 'bluetooth'],
          effectivePrimary: primary,
        });
        Object.assign(mockSavedGear, {
          savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
        });
        Object.assign(mockConnection, {
          watchAvailability: availability,
          hrConnected: true,
        });
        const { getByTestId, getByLabelText } = await render(<SettingsScreen />);
        expect(within(getByTestId('hr-tile-watch')).getByText(`Heart rate · ${selection}`)).toBeTruthy();
        expect(getByLabelText(`Apple Watch: ${status}`)).toBeTruthy();
        expect(
          within(getByTestId('hr-tile-bluetooth')).getByText(
            `Heart rate · ${primary === 'bluetooth' ? 'Selected' : 'Not selected'}`,
          ),
        ).toBeTruthy();
        expect(getByLabelText('Polar H10: Ready')).toBeTruthy();
      },
    );
  });

  describe('My Gear — role-based layout', () => {
    it('strap name appears exactly once when saved strap is in availableSources', async () => {
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'HRM-Dual:031993', type: 'hr' },
      });
      Object.assign(mockWatchHr, {
        availableSources: ['bluetooth'],
      });
      const { getAllByText } = await render(<SettingsScreen />);
      // Name must appear exactly once — no duplicate standalone management row
      expect(getAllByText('HRM-Dual:031993')).toHaveLength(1);
    });

    it('exposes Replace and Forget for the saved HR strap (swipe actions, always reachable)', async () => {
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'HRM-Dual:031993', type: 'hr' },
      });
      Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
      const { getByText } = await render(<SettingsScreen />);
      expect(getByText('Replace')).toBeTruthy();
      expect(getByText('Forget')).toBeTruthy();
    });

    it('pressing Forget on the HR strap calls forgetHr and does NOT call persistPrimary', async () => {
      Object.assign(mockSavedGear, {
        savedBike: null,
        savedHrSource: { id: 'hr-1', name: 'HRM-Dual:031993', type: 'hr' },
      });
      Object.assign(mockWatchHr, {
        availableSources: ['bluetooth'],
        persistPrimary: jest.fn(),
      });
      const { getByText } = await render(<SettingsScreen />);
      await fireEvent.press(getByText('Forget'));
      expect(mockSavedGear.forgetHr).toHaveBeenCalled();
      expect(mockWatchHr.persistPrimary).not.toHaveBeenCalled();
    });

    it('shows an inline Connect chip for the HR strap when disconnected; pressing it calls retryHr', async () => {
      Object.assign(mockSavedGear, {
        savedBike: null,
        savedHrSource: { id: 'hr-1', name: 'HRM-Dual:031993', type: 'hr' },
      });
      Object.assign(mockConnection, {
        bikeConnected: false,
        hrConnected: false,
      });
      Object.assign(mockWatchHr, { availableSources: ['bluetooth'] });
      const { getByRole } = await render(<SettingsScreen />);
      expect(getByRole('button', { name: 'Connect' })).toBeTruthy();
      await fireEvent.press(getByRole('button', { name: 'Connect' }));
      expect(mockAutoReconnect.retryHr).toHaveBeenCalled();
    });

    it('shows Add Bluetooth HR button (not bluetooth row) when no strap is saved; pressing it routes to gear-setup?target=hr', async () => {
      Object.assign(mockSavedGear, { savedHrSource: null });
      Object.assign(mockWatchHr, { availableSources: [] });
      const { getByText, queryByText } = await render(<SettingsScreen />);
      // No bluetooth row label (strap name absent)
      expect(queryByText('HRM-Dual:031993')).toBeNull();
      // Add Bluetooth HR present
      expect(getByText('Add Bluetooth HR')).toBeTruthy();
      await fireEvent.press(getByText('Add Bluetooth HR'));
      expect(mockPush).toHaveBeenCalledWith('/gear-setup?target=hr');
    });

    it('only the HR strap is swipeable — Apple Watch has no management actions', async () => {
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      Object.assign(mockConnection, { hrConnected: true });
      Object.assign(mockWatchHr, {
        availableSources: ['watch', 'bluetooth'],
      });
      const { getAllByText } = await render(<SettingsScreen />);
      // Replace/Forget appear exactly once — for the strap only (Apple Watch can't be removed)
      expect(getAllByText('Replace')).toHaveLength(1);
      expect(getAllByText('Forget')).toHaveLength(1);
    });

    it('selecting an HR source row calls persistPrimary with the correct source', async () => {
      Object.assign(mockWatchHr, {
        availableSources: ['watch', 'bluetooth'],
        persistPrimary: jest.fn(),
      });
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'HRM-Dual:031993', type: 'hr' },
      });
      const { getByText } = await render(<SettingsScreen />);
      await fireEvent.press(getByText('Apple Watch'));
      expect(mockWatchHr.persistPrimary).toHaveBeenCalledWith('watch');
    });

    // --- Swipe-model spec (tap-to-select + swipe-to-manage, no expand) ---

    it('tapping bike tile body does NOT call persistPrimary', async () => {
      Object.assign(mockSavedGear, {
        savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
      });
      Object.assign(mockWatchHr, {
        availableSources: [],
        persistPrimary: jest.fn(),
      });
      const { getByText } = await render(<SettingsScreen />);
      await fireEvent.press(getByText('Zipro Rave'));
      expect(mockWatchHr.persistPrimary).not.toHaveBeenCalled();
    });

    it('tapping HR strap tile body selects it (persistPrimary bluetooth)', async () => {
      Object.assign(mockSavedGear, {
        savedBike: null,
        savedHrSource: { id: 'hr-1', name: 'HRM-Dual:031993', type: 'hr' },
      });
      Object.assign(mockWatchHr, {
        availableSources: ['bluetooth'],
        persistPrimary: jest.fn(),
      });
      const { getByTestId } = await render(<SettingsScreen />);
      await fireEvent.press(getByTestId('hr-tile-bluetooth'));
      expect(mockWatchHr.persistPrimary).toHaveBeenCalledWith('bluetooth');
    });

    it('selected HR source tile has accessibilityState selected=true', async () => {
      Object.assign(mockWatchHr, {
        availableSources: ['watch'],
        effectivePrimary: 'watch',
      });
      const { getByTestId } = await render(<SettingsScreen />);
      const watchHrTile = getByTestId('hr-tile-watch');
      expect(watchHrTile.props.accessibilityState).toMatchObject({
        selected: true,
      });
    });

    it('unselected HR source tile has accessibilityState selected=false', async () => {
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      Object.assign(mockWatchHr, {
        availableSources: ['watch', 'bluetooth'],
        effectivePrimary: 'bluetooth',
      });
      const { getByTestId } = await render(<SettingsScreen />);
      const watchTile = getByTestId('hr-tile-watch');
      expect(watchTile.props.accessibilityState).toMatchObject({
        selected: false,
      });
    });

    it('selects the effective-default tile when no explicit primary is set (finding #1)', async () => {
      // No explicit choice: the resolved default (Watch, here connected) is shown
      // as selected so the UI never renders "nothing selected".
      Object.assign(mockSavedGear, {
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
      });
      Object.assign(mockWatchHr, {
        availableSources: ['watch', 'bluetooth'],
        effectivePrimary: 'watch',
      });
      const { getByTestId } = await render(<SettingsScreen />);
      expect(getByTestId('hr-tile-watch').props.accessibilityState).toMatchObject({ selected: true });
      expect(getByTestId('hr-tile-bluetooth').props.accessibilityState).toMatchObject({ selected: false });
    });

    it('bike tile body does NOT have accessibilityState.selected', async () => {
      Object.assign(mockSavedGear, {
        savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
      });
      const { getByTestId } = await render(<SettingsScreen />);
      const bikeTileBody = getByTestId('bike-tile-header');
      expect(bikeTileBody.props.accessibilityState?.selected).toBeUndefined();
    });

    it('no saved bike shows the Set Up Smart Bike CTA (no chevron)', async () => {
      Object.assign(mockSavedGear, { savedBike: null });
      const { getByText, queryByTestId } = await render(<SettingsScreen />);
      expect(getByText('Set Up Smart Bike')).toBeTruthy();
      expect(queryByTestId('bike-tile-chevron')).toBeNull();
    });

    it('saved bike is swipeable (Replace/Forget present) and has no chevron', async () => {
      Object.assign(mockSavedGear, {
        savedBike: { id: 'uuid', name: 'Zipro Rave', type: 'bike' },
      });
      const { getByText, queryByTestId } = await render(<SettingsScreen />);
      expect(getByText('Replace')).toBeTruthy();
      expect(getByText('Forget')).toBeTruthy();
      expect(queryByTestId('bike-tile-chevron')).toBeNull();
    });

    it('Apple Watch HR tile has no chevron', async () => {
      Object.assign(mockWatchHr, {
        availableSources: ['watch'],
      });
      const { queryByTestId } = await render(<SettingsScreen />);
      expect(queryByTestId('hr-watch-chevron')).toBeNull();
    });
  });
});
