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

  it('applies overlapping edits in the order they were made', async () => {
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));
    await useUserProfileStore.getState().hydrate();
    const pendingRead: { finish?: (raw: string) => void } = {};
    mockGetItem.mockReturnValue(
      new Promise<string>((resolve) => {
        pendingRead.finish = resolve;
      }),
    );

    const first = useUserProfileStore.getState().setManual('sex', 'male');
    const second = useUserProfileStore.getState().setManual('sex', 'female');
    const third = useUserProfileStore.getState().setManual('weightKg', 75);
    pendingRead.finish?.(JSON.stringify(stored));
    await Promise.all([first, second, third]);

    expect(mockGetItem).toHaveBeenCalledTimes(2);
    const profile = useUserProfileStore.getState().profile;
    expect(profile.sex).toBe('female');
    expect(profile.weightKg).toBe(75);
    expect(profile.heightCm).toBe(168);
    expect(mockSetItem).toHaveBeenLastCalledWith('omni:userProfile', JSON.stringify(profile));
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
