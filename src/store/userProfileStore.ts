import { create, type StoreApi } from 'zustand';

import { loadUserProfile, saveUserProfile } from '../services/profile/userProfileStorage';
import {
  EMPTY_USER_PROFILE,
  type UserProfile,
  type UserProfileField,
  type UserProfileFieldValueMap,
} from '../types/userProfile';

type ProviderSyncSource = 'apple-health' | 'strava';
type ProviderSyncPartial = Partial<{
  [F in UserProfileField]: UserProfileFieldValueMap[F];
}>;

interface UserProfileStore {
  profile: UserProfile;
  /** Boot may go on: set even when the read failed, so a storage error never stalls the app. */
  hydrated: boolean;
  /**
   * `profile` mirrors the stored record. False after a failed read: `profile` is then
   * a placeholder, and every write reads the record again first or aborts.
   */
  loaded: boolean;

  hydrate: () => Promise<void>;
  persistManualValue: <F extends UserProfileField>(
    field: F,
    value: UserProfileFieldValueMap[F] | null,
  ) => Promise<void>;
  applyProviderSync: (source: ProviderSyncSource, partial: ProviderSyncPartial) => Promise<void>;
}

function applyFieldUpdate<F extends UserProfileField>(
  profile: UserProfile,
  field: F,
  value: UserProfileFieldValueMap[F] | null,
  source: 'manual' | 'apple-health' | 'strava',
): UserProfile {
  const nextSources = { ...profile.sources, [field]: source };
  return { ...profile, [field]: value, sources: nextSources };
}

// One read at a time: overlapping edits wait on the same read and then apply in the
// order they were made.
let loadInFlight: Promise<void> | null = null;

/** Throws when the stored record cannot be read, so no write starts from the placeholder. */
async function ensureLoaded(
  get: StoreApi<UserProfileStore>['getState'],
  set: StoreApi<UserProfileStore>['setState'],
): Promise<void> {
  if (get().loaded) {
    return;
  }
  loadInFlight ??= loadUserProfile()
    .then((profile) => set({ profile, loaded: true }))
    .finally(() => {
      loadInFlight = null;
    });
  await loadInFlight;
}

export const useUserProfileStore = create<UserProfileStore>((set, get) => ({
  profile: { ...EMPTY_USER_PROFILE, sources: {} },
  hydrated: false,
  loaded: false,

  hydrate: async () => {
    if (get().hydrated) {
      return;
    }
    try {
      await ensureLoaded(get, set);
    } catch (error: unknown) {
      console.error('[userProfileStore] Failed to read the stored profile:', error);
    }
    set({ hydrated: true });
  },

  // The field editors fire and forget, so a failed read is logged and the edit dropped.
  persistManualValue: async (field, value) => {
    try {
      await ensureLoaded(get, set);
    } catch (error: unknown) {
      console.error('[userProfileStore] Edit not saved, the stored profile could not be read:', error);
      return;
    }
    const next = applyFieldUpdate(get().profile, field, value, 'manual');
    set({ profile: next });
    await saveUserProfile(next);
  },

  applyProviderSync: async (source, partial) => {
    // Explicit user-tapped sync. Overwrites whatever is in each returned
    // field, including a previously 'manual' value, because the user is
    // actively requesting the provider's value to win.
    if ((Object.keys(partial) as UserProfileField[]).every((key) => partial[key] === undefined)) {
      return;
    }
    try {
      await ensureLoaded(get, set);
    } catch (error: unknown) {
      console.error('[userProfileStore] Sync not saved, the stored profile could not be read:', error);
      // The profile screen shows this message to the rider.
      throw new Error('Could not read your saved profile, so nothing was changed. Try again.');
    }
    let next = get().profile;
    for (const key of Object.keys(partial) as UserProfileField[]) {
      const value = partial[key];
      if (value === undefined) {
        continue;
      }
      next = applyFieldUpdate(next, key, value, source);
    }
    set({ profile: next });
    await saveUserProfile(next);
  },
}));
