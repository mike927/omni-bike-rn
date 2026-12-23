import Storage from 'expo-sqlite/kv-store';

import { DEFAULT_FEATURED_METRIC, isFeaturedMetric, type FeaturedMetric } from '../../types/training';
import { isHrSource, type HrSource } from '../hr/hrSource';

const STORAGE_KEY = 'omni:appPreferences';

export interface AppPreferences {
  onboardingCompleted: boolean;
  /**
   * The user's chosen primary HR source. Absent = no explicit preference set.
   * Stored as a string so a value later removed from `HrSource` (e.g. the legacy
   * 'bike') round-trips through JSON without a type lie; {@link loadPrimaryHrSource}
   * validates it on read.
   */
  primaryHrSource?: string;
  /**
   * The metric the rider last featured on the Training dashboard's chart card.
   * Stored as a string and validated on read, like `primaryHrSource`.
   */
  featuredMetric?: string;
}

const DEFAULT_PREFERENCES: AppPreferences = {
  onboardingCompleted: false,
};

export async function loadAppPreferences(): Promise<AppPreferences> {
  try {
    return parsePreferences(await Storage.getItem(STORAGE_KEY));
  } catch (err: unknown) {
    console.error('[appPreferencesStorage] Failed to load app preferences:', err);
    return { ...DEFAULT_PREFERENCES };
  }
}

function parsePreferences(raw: string | null): AppPreferences {
  if (!raw) {
    return { ...DEFAULT_PREFERENCES };
  }
  try {
    return { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<AppPreferences>) };
  } catch {
    // A corrupt record reads as defaults everywhere, so there is nothing left to keep.
    return { ...DEFAULT_PREFERENCES };
  }
}

/**
 * Read-modify-write of the one preferences record. Unlike
 * {@link loadAppPreferences}, a failed read throws: falling back to defaults
 * here would write them over every other saved preference (onboarding, HR
 * source) because of one transient storage error.
 */
async function updateAppPreferences(patch: Partial<AppPreferences>): Promise<void> {
  const current = parsePreferences(await Storage.getItem(STORAGE_KEY));
  await Storage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ...patch }));
}

export async function markOnboardingCompleted(): Promise<void> {
  await updateAppPreferences({ onboardingCompleted: true });
}

// Note: this replaces the legacy `watchHrEnabled` boolean. A pre-existing user's
// `watchHrEnabled` value is intentionally NOT migrated — `primaryHrSource` starts
// absent and is resolved to the default (watch > bluetooth) until the user picks
// one in Settings. A user who had explicitly disabled watch HR is reset to that
// default; this is a one-time, non-destructive reset.
//
// The stored value is validated through `isHrSource`, so a removed member (the
// legacy 'bike') — or any unrecognized string — resolves to null (no explicit
// preference), falling through to the availability default rather than leaking an
// invalid source.
export async function loadPrimaryHrSource(): Promise<HrSource | null> {
  const prefs = await loadAppPreferences();
  return isHrSource(prefs.primaryHrSource) ? prefs.primaryHrSource : null;
}

export async function setPrimaryHrSource(source: HrSource): Promise<void> {
  await updateAppPreferences({ primaryHrSource: source });
}

/** The stored featured metric, or Power when none (or an unknown one) is stored. */
export function resolveFeaturedMetric(prefs: AppPreferences): FeaturedMetric {
  return isFeaturedMetric(prefs.featuredMetric) ? prefs.featuredMetric : DEFAULT_FEATURED_METRIC;
}

export async function loadFeaturedMetric(): Promise<FeaturedMetric> {
  return resolveFeaturedMetric(await loadAppPreferences());
}

export async function setFeaturedMetric(metric: FeaturedMetric): Promise<void> {
  await updateAppPreferences({ featuredMetric: metric });
}
