import Storage from 'expo-sqlite/kv-store';

import {
  resolveFeaturedMetric,
  loadAppPreferences,
  loadPrimaryHrSource,
  saveFeaturedMetric,
  savePrimaryHrSource,
} from '../appPreferencesStorage';

jest.mock('expo-sqlite/kv-store', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

const mockGetItem = Storage.getItem as jest.Mock;
const mockSetItem = Storage.setItem as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockSetItem.mockResolvedValue(undefined);
});

describe('loadPrimaryHrSource', () => {
  it('returns null when nothing is stored', async () => {
    mockGetItem.mockResolvedValue(null);
    expect(await loadPrimaryHrSource()).toBeNull();
  });

  it('returns null when the key is absent from stored preferences', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ onboardingCompleted: true }));
    expect(await loadPrimaryHrSource()).toBeNull();
  });

  it('returns "watch" when stored', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ primaryHrSource: 'watch' }));
    expect(await loadPrimaryHrSource()).toBe('watch');
  });

  it('returns "bluetooth" when stored', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ primaryHrSource: 'bluetooth' }));
    expect(await loadPrimaryHrSource()).toBe('bluetooth');
  });

  it('migrates a legacy "bike" value to null (source removed)', async () => {
    // Pre-existing installs may have persisted the now-removed 'bike' source.
    mockGetItem.mockResolvedValue(JSON.stringify({ primaryHrSource: 'bike' }));
    expect(await loadPrimaryHrSource()).toBeNull();
  });

  it('returns null for an unrecognized stored value', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ primaryHrSource: 'garbage' }));
    expect(await loadPrimaryHrSource()).toBeNull();
  });
});

describe('savePrimaryHrSource', () => {
  it('persists "watch" under the canonical key', async () => {
    mockGetItem.mockResolvedValue(null);
    await savePrimaryHrSource('watch');
    const [key, value] = mockSetItem.mock.calls[0] as [string, string];
    expect(key).toBe('omni:appPreferences');
    expect(JSON.parse(value).primaryHrSource).toBe('watch');
  });

  it('persists "bluetooth" under the canonical key', async () => {
    mockGetItem.mockResolvedValue(null);
    await savePrimaryHrSource('bluetooth');
    const [key, value] = mockSetItem.mock.calls[0] as [string, string];
    expect(key).toBe('omni:appPreferences');
    expect(JSON.parse(value).primaryHrSource).toBe('bluetooth');
  });

  it('does not clobber existing preferences when writing', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ onboardingCompleted: true }));
    await savePrimaryHrSource('watch');
    const [, value] = mockSetItem.mock.calls[0] as [string, string];
    const written = JSON.parse(value);
    expect(written.onboardingCompleted).toBe(true);
    expect(written.primaryHrSource).toBe('watch');
  });
});

describe('round-trip', () => {
  it.each(['watch', 'bluetooth'] as const)('round-trips %s correctly', async (source) => {
    let stored: string | null = null;
    mockSetItem.mockImplementation((_key: string, value: string) => {
      stored = value;
      return Promise.resolve();
    });
    mockGetItem.mockImplementation(() => Promise.resolve(stored));

    await savePrimaryHrSource(source);
    expect(await loadPrimaryHrSource()).toBe(source);
  });
});

describe('resolveFeaturedMetric', () => {
  it('defaults to power when nothing is stored', async () => {
    mockGetItem.mockResolvedValue(null);
    expect(resolveFeaturedMetric(await loadAppPreferences())).toBe('power');
  });

  it('returns the stored metric', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ featuredMetric: 'heartRate' }));
    expect(resolveFeaturedMetric(await loadAppPreferences())).toBe('heartRate');
  });

  it('falls back to power for an unrecognized stored value', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ featuredMetric: 'distance' }));
    expect(resolveFeaturedMetric(await loadAppPreferences())).toBe('power');
  });
});

describe('saveFeaturedMetric', () => {
  it('persists the metric without touching the other preferences', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ onboardingCompleted: true, primaryHrSource: 'watch' }));
    await saveFeaturedMetric('cadence');
    const [key, value] = mockSetItem.mock.calls[0] as [string, string];
    expect(key).toBe('omni:appPreferences');
    expect(JSON.parse(value)).toEqual({
      onboardingCompleted: true,
      primaryHrSource: 'watch',
      featuredMetric: 'cadence',
    });
  });
});

describe('writing a preference when storage cannot be read', () => {
  it('writes nothing rather than replacing the saved preferences with defaults', async () => {
    mockGetItem.mockRejectedValue(new Error('database is locked'));

    await expect(saveFeaturedMetric('speed')).rejects.toThrow('database is locked');
    await expect(savePrimaryHrSource('watch')).rejects.toThrow('database is locked');
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it('stores an unreadable (corrupt) record over again, since there is nothing left to keep', async () => {
    mockGetItem.mockResolvedValue('{not json');
    await saveFeaturedMetric('speed');
    const [, value] = mockSetItem.mock.calls[0] as [string, string];
    expect(JSON.parse(value)).toEqual({ onboardingCompleted: false, featuredMetric: 'speed' });
  });
});
