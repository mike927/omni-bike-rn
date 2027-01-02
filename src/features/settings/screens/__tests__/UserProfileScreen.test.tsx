import { act, render, fireEvent, waitFor } from '@testing-library/react-native';

import { UserProfileScreen } from '../UserProfileScreen';
import { loadProfileFromAppleHealth } from '../../../../services/health/appleHealthAdapter';
import { loadProfileFromStrava } from '../../../../services/strava/stravaProfileService';
import { useAppleHealthConnectionStore } from '../../../../store/appleHealthConnectionStore';
import { useStravaConnectionStore } from '../../../../store/stravaConnectionStore';
import { useUserProfileStore } from '../../../../store/userProfileStore';
import { EMPTY_USER_PROFILE } from '../../../../types/userProfile';

const mockFeatureFlags = { stravaIntegration: true };
jest.mock('../../../../config/featureFlags', () => ({
  get featureFlags() {
    return mockFeatureFlags;
  },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
    canGoBack: jest.fn(),
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('../../../../services/profile/userProfileStorage', () => ({
  loadUserProfile: jest.fn().mockResolvedValue({
    sex: null,
    dateOfBirth: null,
    weightKg: null,
    heightCm: null,
    sources: {},
  }),
  saveUserProfile: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../../../services/health/appleHealthAdapter', () => ({
  loadProfileFromAppleHealth: jest.fn(),
}));

jest.mock('../../../../services/strava/stravaProfileService', () => ({
  loadProfileFromStrava: jest.fn(),
}));

const mockLoadAppleHealth = loadProfileFromAppleHealth as jest.Mock;
const mockLoadStrava = loadProfileFromStrava as jest.Mock;

beforeEach(() => {
  mockFeatureFlags.stravaIntegration = true;
  useUserProfileStore.setState({
    profile: { ...EMPTY_USER_PROFILE, sources: {} },
    hydrated: true,
    loaded: true,
  });
  useAppleHealthConnectionStore.setState({ connected: false, hydrated: true });
  useStravaConnectionStore.setState({
    connected: false,
    athlete: null,
    hydrated: true,
  });
  mockLoadAppleHealth.mockReset();
  mockLoadStrava.mockReset();
});

describe('UserProfileScreen', () => {
  it('shows a no-provider helper when neither Apple Health nor Strava is connected', async () => {
    const { getByText } = await render(<UserProfileScreen />);
    expect(
      getByText(
        'Connect Apple Health or Strava in Settings to sync your profile, or fill in the fields below manually.',
      ),
    ).toBeTruthy();
  });

  it('replaces the no-provider helper with the explicit-sync helper when a provider connects', async () => {
    useAppleHealthConnectionStore.setState({ connected: true, hydrated: true });
    const { queryByText, getByText } = await render(<UserProfileScreen />);
    expect(
      queryByText(
        'Connect Apple Health or Strava in Settings to sync your profile, or fill in the fields below manually.',
      ),
    ).toBeNull();
    expect(
      getByText(
        /Tap a provider to overwrite your profile fields with the latest values\. Fields the provider doesn't return are left untouched\./,
      ),
    ).toBeTruthy();
  });

  it('shows the source badge for fields auto-filled from Apple Health', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: 'female',
        dateOfBirth: '1990-05-12',
        weightKg: 65,
        heightCm: 170,
        sources: {
          sex: 'apple-health',
          dateOfBirth: 'apple-health',
          weightKg: 'apple-health',
          heightCm: 'apple-health',
        },
      },
      hydrated: true,
    });
    const { getAllByText } = await render(<UserProfileScreen />);
    // Badge appears once per row (4 rows, 4 badges).
    expect(getAllByText('Apple Health')).toHaveLength(4);
  });

  it('writes a manual sex selection through persistManualValue', async () => {
    const { getByLabelText } = await render(<UserProfileScreen />);
    await fireEvent.press(getByLabelText('Female'));
    await waitFor(() => {
      const profile = useUserProfileStore.getState().profile;
      expect(profile.sex).toBe('female');
      expect(profile.sources.sex).toBe('manual');
    });
  });

  it('clears a field via the Clear button and marks the source as manual', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: null,
        weightKg: 80,
        heightCm: null,
        sources: { weightKg: 'apple-health' },
      },
      hydrated: true,
    });
    const { getByLabelText } = await render(<UserProfileScreen />);
    await fireEvent.press(getByLabelText('Clear Weight'));
    await waitFor(() => {
      const profile = useUserProfileStore.getState().profile;
      expect(profile.weightKg).toBeNull();
      expect(profile.sources.weightKg).toBe('manual');
    });
  });

  it('preserves the previous weight when blurring with an empty or invalid draft', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: null,
        weightKg: 75,
        heightCm: null,
        sources: { weightKg: 'apple-health' },
      },
      hydrated: true,
    });
    const { getByDisplayValue } = await render(<UserProfileScreen />);
    const weightInput = getByDisplayValue('75');
    await fireEvent.changeText(weightInput, '');
    await fireEvent(weightInput, 'blur');
    await fireEvent.changeText(weightInput, 'abc');
    await fireEvent(weightInput, 'blur');
    const profile = useUserProfileStore.getState().profile;
    expect(profile.weightKg).toBe(75);
    expect(profile.sources.weightKg).toBe('apple-health');
  });

  it('preserves the previous DOB when blurring with an incomplete or invalid draft', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: '1990-05-12',
        weightKg: null,
        heightCm: null,
        sources: { dateOfBirth: 'apple-health' },
      },
      hydrated: true,
    });
    const { getByDisplayValue } = await render(<UserProfileScreen />);
    const dobInput = getByDisplayValue('1990-05-12');
    await fireEvent.changeText(dobInput, '199');
    await fireEvent(dobInput, 'blur');
    await fireEvent.changeText(dobInput, '');
    await fireEvent(dobInput, 'blur');
    const profile = useUserProfileStore.getState().profile;
    expect(profile.dateOfBirth).toBe('1990-05-12');
    expect(profile.sources.dateOfBirth).toBe('apple-health');
  });

  it('exposes accessibility labels on the numeric and date inputs', async () => {
    const { getByLabelText } = await render(<UserProfileScreen />);
    expect(getByLabelText('Weight')).toBeTruthy();
    expect(getByLabelText('Height')).toBeTruthy();
    expect(getByLabelText('Date of Birth')).toBeTruthy();
  });

  it('surfaces an inline error on an invalid numeric entry while keeping the saved value', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: null,
        weightKg: 75,
        heightCm: null,
        sources: { weightKg: 'manual' },
      },
      hydrated: true,
    });
    const { getByDisplayValue, getByText } = await render(<UserProfileScreen />);
    const weightInput = getByDisplayValue('75');
    await fireEvent.changeText(weightInput, 'abc');
    await fireEvent(weightInput, 'blur');
    expect(getByText('Enter a weight from 20 to 400 kg.')).toBeTruthy();
    expect(useUserProfileStore.getState().profile.weightKg).toBe(75);
  });

  it('surfaces an inline error on an invalid date format', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: '1990-05-12',
        weightKg: null,
        heightCm: null,
        sources: { dateOfBirth: 'manual' },
      },
      hydrated: true,
    });
    const { getByDisplayValue, getByText } = await render(<UserProfileScreen />);
    const dobInput = getByDisplayValue('1990-05-12');
    await fireEvent.changeText(dobInput, '12/05/1990');
    await fireEvent(dobInput, 'blur');
    expect(getByText('Enter a past date as yyyy-mm-dd.')).toBeTruthy();
  });

  it('does not show an error when a field is simply cleared by blurring an empty draft', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: null,
        weightKg: 75,
        heightCm: null,
        sources: { weightKg: 'manual' },
      },
      hydrated: true,
    });
    const { getByDisplayValue, queryByText } = await render(<UserProfileScreen />);
    const weightInput = getByDisplayValue('75');
    await fireEvent.changeText(weightInput, '');
    await fireEvent(weightInput, 'blur');
    expect(queryByText('Enter a weight from 20 to 400 kg.')).toBeNull();
  });

  it('clears the inline error once the user edits the field again', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: null,
        weightKg: 75,
        heightCm: null,
        sources: { weightKg: 'manual' },
      },
      hydrated: true,
    });
    const { getByDisplayValue, getByText, queryByText } = await render(<UserProfileScreen />);
    const weightInput = getByDisplayValue('75');
    await fireEvent.changeText(weightInput, 'abc');
    await fireEvent(weightInput, 'blur');
    expect(getByText('Enter a weight from 20 to 400 kg.')).toBeTruthy();
    await fireEvent.changeText(getByDisplayValue('75'), '8');
    expect(queryByText('Enter a weight from 20 to 400 kg.')).toBeNull();
  });

  it('clears a pending weight error when the field value changes (e.g. Clear)', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: null,
        weightKg: 75,
        heightCm: null,
        sources: { weightKg: 'manual' },
      },
      hydrated: true,
    });
    const { getByDisplayValue, getByText, queryByText, getByLabelText } = await render(<UserProfileScreen />);
    const weightInput = getByDisplayValue('75');
    await fireEvent.changeText(weightInput, 'abc');
    await fireEvent(weightInput, 'blur');
    expect(getByText('Enter a weight from 20 to 400 kg.')).toBeTruthy();
    await fireEvent.press(getByLabelText('Clear Weight'));
    await waitFor(() => expect(queryByText('Enter a weight from 20 to 400 kg.')).toBeNull());
  });

  it('clears a pending DOB error when the field value changes (e.g. Clear)', async () => {
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: '1990-05-12',
        weightKg: null,
        heightCm: null,
        sources: { dateOfBirth: 'manual' },
      },
      hydrated: true,
    });
    const { getByDisplayValue, getByText, queryByText, getByLabelText } = await render(<UserProfileScreen />);
    const dobInput = getByDisplayValue('1990-05-12');
    await fireEvent.changeText(dobInput, '12/05/1990');
    await fireEvent(dobInput, 'blur');
    expect(getByText('Enter a past date as yyyy-mm-dd.')).toBeTruthy();
    await fireEvent.press(getByLabelText('Clear Date of Birth'));
    await waitFor(() => expect(queryByText('Enter a past date as yyyy-mm-dd.')).toBeNull());
  });

  it('does not load from a provider when its sync button is disabled (provider not connected)', async () => {
    mockLoadAppleHealth.mockResolvedValue({});
    mockLoadStrava.mockResolvedValue({});
    const { getByText } = await render(<UserProfileScreen />);
    await fireEvent.press(getByText('Sync from Apple Health'));
    await fireEvent.press(getByText('Sync from Strava'));
    expect(mockLoadAppleHealth).not.toHaveBeenCalled();
    expect(mockLoadStrava).not.toHaveBeenCalled();
  });

  it('syncs from Apple Health on tap and overwrites profile fields', async () => {
    useAppleHealthConnectionStore.setState({ connected: true, hydrated: true });
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: null,
        weightKg: 70,
        heightCm: null,
        sources: { weightKg: 'manual' },
      },
      hydrated: true,
    });
    mockLoadAppleHealth.mockResolvedValue({
      sex: 'male',
      dateOfBirth: '1985-01-01',
      weightKg: 80,
      heightCm: 180,
    });
    const { getByText } = await render(<UserProfileScreen />);
    await fireEvent.press(getByText('Sync from Apple Health'));
    await waitFor(() => {
      expect(mockLoadAppleHealth).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      const profile = useUserProfileStore.getState().profile;
      expect(profile.weightKg).toBe(80);
      expect(profile.sources.weightKg).toBe('apple-health');
      expect(profile.sex).toBe('male');
    });
    expect(getByText('Updated 4 fields from Apple Health.')).toBeTruthy();
  });

  it('keeps the Apple Health button stable and accepts only one sync while it is pending', async () => {
    useAppleHealthConnectionStore.setState({ connected: true, hydrated: true });
    let finishSync = () => {};
    mockLoadAppleHealth.mockReturnValue(
      new Promise((resolve) => {
        finishSync = () => resolve({ weightKg: 76 });
      }),
    );
    const { getByRole, getByText } = await render(<UserProfileScreen />);
    const appleHealth = getByRole('button', { name: 'Sync from Apple Health' });

    await fireEvent.press(appleHealth);
    const busyButton = getByRole('button', {
      name: 'Sync from Apple Health',
      busy: true,
    });
    expect(busyButton).toBeDisabled();
    expect(getByText('Syncing from Apple Health…')).toBeVisible();
    await fireEvent.press(busyButton);
    expect(mockLoadAppleHealth).toHaveBeenCalledTimes(1);

    await act(() => finishSync());
    expect(getByText('Updated 1 field from Apple Health.')).toBeVisible();
    expect(getByRole('button', { name: 'Sync from Apple Health' })).toBeEnabled();
  });

  it('marks only Strava busy and blocks Apple Health while Strava syncs', async () => {
    useStravaConnectionStore.setState({
      connected: true,
      athlete: null,
      hydrated: true,
    });
    useAppleHealthConnectionStore.setState({ connected: true, hydrated: true });
    let finishSync = () => {};
    mockLoadStrava.mockReturnValue(
      new Promise((resolve) => {
        finishSync = () => resolve({});
      }),
    );
    const { getByRole } = await render(<UserProfileScreen />);

    await fireEvent.press(getByRole('button', { name: 'Sync from Strava' }));
    expect(getByRole('button', { name: 'Sync from Strava', busy: true })).toBeDisabled();
    const appleHealth = getByRole('button', {
      name: 'Sync from Apple Health',
      busy: false,
    });
    expect(appleHealth).toBeDisabled();
    await fireEvent.press(appleHealth);
    expect(mockLoadAppleHealth).not.toHaveBeenCalled();

    await act(() => finishSync());
    expect(getByRole('button', { name: 'Sync from Apple Health' })).toBeEnabled();
  });

  it('disables Strava profile sync even when a connection is already saved', async () => {
    mockFeatureFlags.stravaIntegration = false;
    useStravaConnectionStore.setState({
      connected: true,
      athlete: null,
      hydrated: true,
    });
    const { getByRole, getByText } = await render(<UserProfileScreen />);
    const strava = getByRole('button', { name: 'Sync from Strava' });

    expect(strava).toBeDisabled();
    expect(
      getByText('Connect Apple Health in Settings to sync your profile, or fill in the fields below manually.'),
    ).toBeVisible();
    await fireEvent.press(strava);
    expect(mockLoadStrava).not.toHaveBeenCalled();
  });

  it('syncs from Strava on tap (only sex + weight, leaving DOB and height untouched)', async () => {
    useStravaConnectionStore.setState({
      connected: true,
      athlete: null,
      hydrated: true,
    });
    useUserProfileStore.setState({
      profile: {
        sex: null,
        dateOfBirth: '1990-05-12',
        weightKg: null,
        heightCm: 170,
        sources: { dateOfBirth: 'manual', heightCm: 'manual' },
      },
      hydrated: true,
    });
    mockLoadStrava.mockResolvedValue({ sex: 'female', weightKg: 62 });
    const { getByText } = await render(<UserProfileScreen />);
    await fireEvent.press(getByText('Sync from Strava'));
    await waitFor(() => {
      expect(mockLoadStrava).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      const profile = useUserProfileStore.getState().profile;
      expect(profile.sex).toBe('female');
      expect(profile.sources.sex).toBe('strava');
      expect(profile.weightKg).toBe(62);
      expect(profile.sources.weightKg).toBe('strava');
      expect(profile.dateOfBirth).toBe('1990-05-12');
      expect(profile.sources.dateOfBirth).toBe('manual');
      expect(profile.heightCm).toBe(170);
      expect(profile.sources.heightCm).toBe('manual');
    });
    expect(getByText('Updated 2 fields from Strava.')).toBeTruthy();
  });

  it('shows an error message when the provider load fails', async () => {
    useAppleHealthConnectionStore.setState({ connected: true, hydrated: true });
    mockLoadAppleHealth.mockRejectedValue(new Error('hk read failed'));
    const { getByText } = await render(<UserProfileScreen />);
    await fireEvent.press(getByText('Sync from Apple Health'));
    await waitFor(() => {
      expect(getByText('Apple Health sync failed: hk read failed')).toBeTruthy();
    });
  });
});
