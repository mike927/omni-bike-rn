import { useAppPreferencesStore } from '../appPreferencesStore';
import {
  loadAppPreferences,
  markOnboardingCompleted,
  saveFeaturedMetric,
} from '../../services/preferences/appPreferencesStorage';

jest.mock('../../services/preferences/appPreferencesStorage', () => ({
  ...jest.requireActual('../../services/preferences/appPreferencesStorage'),
  loadAppPreferences: jest.fn(),
  saveFeaturedMetric: jest.fn(),
  markOnboardingCompleted: jest.fn(),
}));

const mockLoad = loadAppPreferences as jest.Mock;
const mockSaveFeatured = saveFeaturedMetric as jest.Mock;
const mockMarkOnboarding = markOnboardingCompleted as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useAppPreferencesStore.setState({ onboardingCompleted: false, featuredMetric: 'power', hydrated: false });
});

describe('appPreferencesStore featured metric', () => {
  it('hydrates the stored featured metric', async () => {
    mockLoad.mockResolvedValue({ onboardingCompleted: true, featuredMetric: 'speed' });
    await useAppPreferencesStore.getState().hydrate();
    expect(useAppPreferencesStore.getState().featuredMetric).toBe('speed');
  });

  it('hydrates an unrecognized stored value as power', async () => {
    mockLoad.mockResolvedValue({ onboardingCompleted: true, featuredMetric: 'bogus' });
    await useAppPreferencesStore.getState().hydrate();
    expect(useAppPreferencesStore.getState().featuredMetric).toBe('power');
  });

  it('switches the metric at once and persists it', async () => {
    mockSaveFeatured.mockResolvedValue(undefined);
    const saving = useAppPreferencesStore.getState().setFeaturedMetric('heartRate');
    expect(useAppPreferencesStore.getState().featuredMetric).toBe('heartRate');
    await saving;
    expect(mockSaveFeatured).toHaveBeenCalledWith('heartRate');
  });

  it('keeps the new metric on screen when saving it fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockSaveFeatured.mockRejectedValue(new Error('disk full'));
    await useAppPreferencesStore.getState().setFeaturedMetric('cadence');
    expect(useAppPreferencesStore.getState().featuredMetric).toBe('cadence');
  });
});

describe('appPreferencesStore onboarding', () => {
  it('lets the rider out of onboarding even when saving it fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockMarkOnboarding.mockRejectedValue(new Error('database is locked'));

    await expect(useAppPreferencesStore.getState().completeOnboarding()).resolves.toBeUndefined();
    expect(useAppPreferencesStore.getState().onboardingCompleted).toBe(true);
  });
});
