import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { Alert } from 'react-native';

import { useAppPreferencesStore } from '../../../../store/appPreferencesStore';
import { useAppleHealthConnection } from '../../../integrations/hooks/useAppleHealthConnection';
import { useOnboardingRows, type OnboardingRows } from '../../hooks/useOnboardingRows';
import type { OnboardingRowView } from '../onboardingViewModel';
import { OnboardingScreen } from '../OnboardingScreen';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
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

function rows(bike: OnboardingRowView, ios: boolean): OnboardingRows {
  const sections = [
    { title: 'Ride', rows: [bike, HR] },
    { title: 'Calories & history', rows: ios ? [HEALTH, PROFILE] : [PROFILE] },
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
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue({ replace, push });
    (useAppPreferencesStore as unknown as jest.Mock).mockImplementation((selector: (s: object) => unknown) =>
      selector({ completeOnboarding }),
    );
    (useAppleHealthConnection as jest.Mock).mockReturnValue({ connect });
    (useOnboardingRows as jest.Mock).mockReturnValue(rows(BIKE_EMPTY, true));
    connect.mockResolvedValue({ success: true });
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  afterEach(() => alertSpy.mockRestore());

  async function openChecklist() {
    const view = await render(<OnboardingScreen />);
    await fireEvent.press(screen.getByText('Get started'));
    return view;
  }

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
