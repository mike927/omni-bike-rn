import Storage from 'expo-sqlite/kv-store';

import { useUserProfileStore } from '../userProfileStore';
import { EMPTY_USER_PROFILE, type UserProfile } from '../../types/userProfile';

// The real storage module over a mocked kv-store, so a failed read travels the
// same path it does on a device.
jest.mock('expo-sqlite/kv-store', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

const mockGetItem = Storage.getItem as jest.Mock;
const mockSetItem = Storage.setItem as jest.Mock;

const stored: UserProfile = {
  sex: 'female',
  dateOfBirth: '1990-05-12',
  weightKg: 62,
  heightCm: 168,
  sources: { sex: 'apple-health', dateOfBirth: 'apple-health', weightKg: 'manual', heightCm: 'apple-health' },
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  useUserProfileStore.setState({
    profile: { ...EMPTY_USER_PROFILE, sources: {} },
    hydrated: false,
    loaded: false,
  });
  mockSetItem.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('a failed read of the stored profile', () => {
  it('still lets the app boot', async () => {
    mockGetItem.mockRejectedValue(new Error('storage failure'));
    await useUserProfileStore.getState().hydrate();
    expect(useUserProfileStore.getState().hydrated).toBe(true);
  });

  it('never writes defaults over the stored profile on a manual edit', async () => {
    mockGetItem.mockRejectedValue(new Error('storage failure'));
    await useUserProfileStore.getState().hydrate();

    await useUserProfileStore.getState().setManual('weightKg', 75);

    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it('never writes defaults over the stored profile on a provider sync, and says why', async () => {
    mockGetItem.mockRejectedValue(new Error('storage failure'));
    await useUserProfileStore.getState().hydrate();

    await expect(useUserProfileStore.getState().applyProviderSync('strava', { weightKg: 60 })).rejects.toThrow(
      'Could not read your saved profile',
    );
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it('applies the edit on top of the stored record once a later read succeeds', async () => {
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));
    await useUserProfileStore.getState().hydrate();
    mockGetItem.mockResolvedValue(JSON.stringify(stored));

    await useUserProfileStore.getState().setManual('weightKg', 75);

    const expected: UserProfile = { ...stored, weightKg: 75, sources: { ...stored.sources, weightKg: 'manual' } };
    expect(mockSetItem).toHaveBeenCalledWith('omni:userProfile', JSON.stringify(expected));
    expect(useUserProfileStore.getState().profile).toEqual(expected);
  });
});

describe('an unparseable stored profile', () => {
  it('starts the next write from defaults', async () => {
    mockGetItem.mockResolvedValue('{not json');
    await useUserProfileStore.getState().hydrate();

    await useUserProfileStore.getState().setManual('weightKg', 75);

    const expected: UserProfile = { ...EMPTY_USER_PROFILE, weightKg: 75, sources: { weightKg: 'manual' } };
    expect(mockSetItem).toHaveBeenCalledWith('omni:userProfile', JSON.stringify(expected));
  });
});
