import { saveLanguage } from '../services/preferences/languageStorage';
import { create } from 'zustand';

import {
  loadAppPreferences,
  markOnboardingCompleted,
  resolveFeaturedMetric,
  saveFeaturedMetric,
} from '../services/preferences/appPreferencesStorage';
import { DEFAULT_FEATURED_METRIC, type FeaturedMetric } from '../types/training';

interface AppPreferencesStore {
  onboardingCompleted: boolean;
  /** The metric on the Training dashboard's big chart card; remembered between rides. */
  featuredMetric: FeaturedMetric;
  sessionLanguage: string | null;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  persistLanguage: (language: string) => void;
  completeOnboarding: () => Promise<void>;
  persistFeaturedMetric: (metric: FeaturedMetric) => Promise<void>;
}

export const useAppPreferencesStore = create<AppPreferencesStore>((set, get) => ({
  onboardingCompleted: false,
  featuredMetric: DEFAULT_FEATURED_METRIC,
  sessionLanguage: null,
  hydrated: false,

  // The router replaces the provider during error recovery. Keep even a failed write for this session.
  persistLanguage: (language) => {
    set({ sessionLanguage: language });
    try {
      saveLanguage(language);
    } catch (error: unknown) {
      console.error('[appPreferencesStore] Failed to save language:', error);
    }
  },

  hydrate: async () => {
    if (get().hydrated) {
      return;
    }
    const prefs = await loadAppPreferences();
    set({
      onboardingCompleted: prefs.onboardingCompleted,
      featuredMetric: resolveFeaturedMetric(prefs),
      hydrated: true,
    });
  },

  // The rider leaves onboarding even if the write fails; they will only see
  // it again on the next launch.
  completeOnboarding: async () => {
    set({ onboardingCompleted: true });
    try {
      await markOnboardingCompleted();
    } catch (error: unknown) {
      console.error('[appPreferencesStore] Failed to save onboarding completion:', error);
    }
  },

  // The switch happens mid-ride, so the screen follows the rider at once; a
  // failed write only means the choice is not remembered for the next ride.
  persistFeaturedMetric: async (metric) => {
    set({ featuredMetric: metric });
    try {
      await saveFeaturedMetric(metric);
    } catch (error: unknown) {
      console.error('[appPreferencesStore] Failed to save the featured metric:', error);
    }
  },
}));
