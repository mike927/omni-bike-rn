import { LocaleProvider } from '../../../settings/components/LocaleProvider';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type React from 'react';
import { Alert, BackHandler } from 'react-native';

import { useWatchStartStore } from '../../../../store/watchStartStore';
import { useAppPreferencesStore } from '../../../../store/appPreferencesStore';
import { useAppleHealthConnection } from '../../../integrations/hooks/useAppleHealthConnection';
import { useOnboardingRows, type OnboardingRows } from '../../hooks/useOnboardingRows';
import type { OnboardingRowView } from '../onboardingViewModel';
import { OnboardingScreen } from '../OnboardingScreen';

// Models expo-router focus: the effect runs while focused and cleans up on blur.
let mockFocused = true;
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof React>('react');
  return {
    useRouter: jest.fn(),
    useFocusEffect: (effect: () => undefined | void | (() => void)) => {
      const focused = mockFocused;
      useEffect(() => (focused ? effect() : undefined), [effect, focused]);
    },
  };
});
jest.mock('../../../../store/appPreferencesStore', () => ({ useAppPreferencesStore: jest.fn() }));
jest.mock('../../hooks/useOnboardingRows', () => ({ useOnboardingRows: jest.fn() }));
jest.mock('../../../integrations/hooks/useAppleHealthConnection', () => ({ useAppleHealthConnection: jest.fn() }));

const BIKE_EMPTY: OnboardingRowView = {
  id: 'bike',
  icon: 'bike',
  name: 'Smart Bike',
  kind: 'Live power, speed and cadence',
  pill: { kind: 'device', status: 'notSetUp' },
  ready: false,
};
const BIKE_READY: OnboardingRowView = {
  id: 'bike',
  icon: 'bike',
  name: 'KICKR CORE 5A1F',
  kind: 'Smart Bike',
  pill: { kind: 'device', status: 'ready' },
  ready: true,
};
const HR: OnboardingRowView = {
  id: 'hr',
  icon: 'heart',
  name: 'Heart rate',
  kind: 'Bluetooth sensor',
  pill: { kind: 'device', status: 'notSetUp' },
  ready: false,
};
const HEALTH: OnboardingRowView = {
  id: 'health',
  icon: 'fitness',
  name: 'Apple Health',
  kind: 'Save rides as workouts',
  pill: { kind: 'tone', tone: 'inactive', label: 'Not connected' },
  ready: false,
};
const PROFILE: OnboardingRowView = {
  id: 'profile',
  icon: 'person',
  name: 'Body profile',
  kind: 'Add your details',
  pill: { kind: 'tone', tone: 'inactive', label: 'Set up' },
  ready: false,
};

function rows(bike: OnboardingRowView, ios: boolean, healthReady = false): OnboardingRows {
  const sections = [
    { title: 'Ride', rows: [bike, HR] },
    {
      title: 'Calories & history',
      rows: ios ? [healthReady ? { ...HEALTH, ready: true } : HEALTH, PROFILE] : [PROFILE],
    },
  ];
  const all = sections.flatMap((s) => s.rows);
  return { sections, ready: all.filter((r) => r.ready).length, total: all.length, watchSupported: ios };
}

describe('OnboardingScreen', () => {
  const replace = jest.fn();
  const push = jest.fn();
  const completeOnboarding = jest.fn().mockResolvedValue(undefined);
  const connect = jest.fn();
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    mockFocused = true;
    (useRouter as jest.Mock).mockReturnValue({ replace, push });
    (useAppPreferencesStore as unknown as jest.Mock).mockImplementation((selector: (s: object) => unknown) =>
      selector({ completeOnboarding }),
    );
    (useAppleHealthConnection as jest.Mock).mockReturnValue({ connect });
    (useOnboardingRows as jest.Mock).mockReturnValue(rows(BIKE_EMPTY, true));
    connect.mockResolvedValue({ success: true });
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  afterEach(() => {
    alertSpy.mockRestore();
    useWatchStartStore.setState({ start: { kind: 'idle' } });
  });

  async function openChecklist() {
    const view = await render(<OnboardingScreen />);
    await fireEvent.press(screen.getByText('Get started'));
    return view;
  }

  test('opens the demo from onboarding when the rider prefers Polish', async () => {
    const view = await render(
      <LocaleProvider preferences={['pl-PL']}>
        <OnboardingScreen />
      </LocaleProvider>,
    );
    expect(view.getByText('Trenuj w domu.', { exact: false })).toBeTruthy();
    await fireEvent.press(view.getByText('Wypróbuj demo'));
    expect(push).toHaveBeenCalledWith('/ride-preview');
  });

  test('keeps setup available without offering a demo during a trainer start', async () => {
    await render(<OnboardingScreen />);
    await act(() => useWatchStartStore.setState({ start: { kind: 'trainer', origin: 'trainer' } }));
    expect(screen.queryByText('Try the demo')).toBeNull();
    expect(screen.getByText('Get started')).toBeTruthy();
  });

  test('opens the Zipro Rave demo without completing setup when the visitor tries a ride', async () => {
    await render(<OnboardingScreen />);
    expect(screen.getByText('Zipro Rave')).toBeTruthy();
    expect(screen.getByText(/heart rate from Apple Watch or a Bluetooth sensor/i)).toBeTruthy();
    await fireEvent.press(screen.getByText('Try the demo'));
    expect(push).toHaveBeenCalledWith('/ride-preview');
    expect(completeOnboarding).not.toHaveBeenCalled();
  });

  test('only advertises sensor heart rate when Apple Watch is unsupported', async () => {
    (useOnboardingRows as jest.Mock).mockReturnValue(rows(BIKE_EMPTY, false));
    await render(<OnboardingScreen />);
    expect(screen.getByText(/heart rate from a Bluetooth sensor/i)).toBeTruthy();
    expect(screen.queryByText(/Apple Watch/)).toBeNull();
  });

  it('starts on Welcome and opens the checklist', async () => {
    await render(<OnboardingScreen />);
    expect(screen.getByText(/Ride indoors\./)).toBeTruthy();
    await fireEvent.press(screen.getByText('Get started'));
    expect(screen.getByText('Set up your ride')).toBeTruthy();
    expect(screen.getByText('0 of 4 ready')).toBeTruthy();
  });

  it('goes back from the checklist to Welcome', async () => {
    await openChecklist();
    await fireEvent.press(screen.getByLabelText('Go back'));
    expect(screen.getByText('Get started')).toBeTruthy();
  });

  it('routes the bike row to pairing', async () => {
    await openChecklist();
    await fireEvent.press(screen.getByText('Smart Bike'));
    expect(push).toHaveBeenCalledWith('/onboarding-gear-setup?target=bike');
  });

  it('routes the ios heart-rate row to the HR screen', async () => {
    await openChecklist();
    await fireEvent.press(screen.getByText('Heart rate'));
    expect(push).toHaveBeenCalledWith('/onboarding-hr');
  });

  it('android hides Apple Health and routes HR to pairing', async () => {
    (useOnboardingRows as jest.Mock).mockReturnValue(rows(BIKE_EMPTY, false));
    await openChecklist();
    expect(screen.queryByText('Apple Health')).toBeNull();
    expect(screen.getByText('0 of 3 ready')).toBeTruthy();
    await fireEvent.press(screen.getByText('Heart rate'));
    expect(push).toHaveBeenCalledWith('/onboarding-gear-setup?target=hr');
  });

  it('routes the profile row', async () => {
    await openChecklist();
    await fireEvent.press(screen.getByText('Body profile'));
    expect(push).toHaveBeenCalledWith('/onboarding-profile');
  });

  it('connects Apple Health in place', async () => {
    await openChecklist();
    await fireEvent.press(screen.getByText('Apple Health'));
    await waitFor(() => expect(connect).toHaveBeenCalledTimes(1));
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('shows how to restore write access that is still denied after the request', async () => {
    connect.mockResolvedValue({ success: true, recoveryMessage: 'Turn it on in Health.' });
    await openChecklist();
    await fireEvent.press(screen.getByText('Apple Health'));
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Apple Health Access', 'Turn it on in Health.'));
  });

  it('ignores the Apple Health row once connected', async () => {
    (useAppleHealthConnection as jest.Mock).mockReturnValue({ connect, isLoading: false });
    (useOnboardingRows as jest.Mock).mockReturnValue(rows(BIKE_EMPTY, true, true));
    await openChecklist();
    await fireEvent.press(screen.getByText('Apple Health'));
    expect(connect).not.toHaveBeenCalled();
  });

  it('ignores the Apple Health row while a connect is in flight', async () => {
    (useAppleHealthConnection as jest.Mock).mockReturnValue({ connect, isLoading: true });
    await openChecklist();
    await fireEvent.press(screen.getByText('Apple Health'));
    expect(connect).not.toHaveBeenCalled();
  });

  it('returns to Welcome on hardware back from the checklist', async () => {
    const remove = jest.fn();
    const addSpy = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    await render(<OnboardingScreen />);
    expect(addSpy).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Get started'));
    const handler = addSpy.mock.calls[0]?.[1] as () => boolean;
    expect(addSpy.mock.calls[0]?.[0]).toBe('hardwareBackPress');
    let handled = false;
    await act(async () => {
      handled = handler();
    });
    expect(handled).toBe(true);
    expect(screen.getByText('Get started')).toBeTruthy();
    expect(remove).toHaveBeenCalled();
    addSpy.mockRestore();
  });

  it('stops intercepting hardware back once a setup screen covers the checklist', async () => {
    const remove = jest.fn();
    const addSpy = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    const view = await openChecklist();
    expect(addSpy).toHaveBeenCalledTimes(1);
    mockFocused = false;
    await view.rerender(<OnboardingScreen />);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(addSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Set up your ride')).toBeTruthy();
    addSpy.mockRestore();
  });

  it('alerts when Apple Health connect fails', async () => {
    connect.mockResolvedValue({ success: false, errorMessage: 'Denied' });
    await openChecklist();
    await fireEvent.press(screen.getByText('Apple Health'));
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Connection Failed', 'Denied'));
    expect(screen.getByText('Not connected')).toBeTruthy();
  });

  it('shows the paired bike name and Ready after the store updates', async () => {
    const view = await openChecklist();
    (useOnboardingRows as jest.Mock).mockReturnValue(rows(BIKE_READY, true));
    await view.rerender(<OnboardingScreen />);
    expect(screen.getByText('KICKR CORE 5A1F')).toBeTruthy();
    expect(screen.getByText('Ready')).toBeTruthy();
    expect(screen.getByText('1 of 4 ready')).toBeTruthy();
  });

  it('continue completes onboarding with nothing set up', async () => {
    await openChecklist();
    await fireEvent.press(screen.getByText('Continue'));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(completeOnboarding).toHaveBeenCalledTimes(1);
  });
});
