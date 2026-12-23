import Storage from 'expo-sqlite/kv-store';

import { EMPTY_USER_PROFILE, type UserProfile } from '../../types/userProfile';

const STORAGE_KEY = 'omni:userProfile';

/**
 * Reads the stored profile. A missing or unparseable record reads as the empty
 * profile; a failed storage read throws, because the caller writes the whole
 * record back and must not write defaults over a profile it never saw.
 */
export async function loadUserProfile(): Promise<UserProfile> {
  return parseUserProfile(await Storage.getItem(STORAGE_KEY));
}

function parseUserProfile(raw: string | null): UserProfile {
  if (!raw) {
    return { ...EMPTY_USER_PROFILE, sources: {} };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      sex: parsed.sex ?? null,
      dateOfBirth: parsed.dateOfBirth ?? null,
      weightKg: parsed.weightKg ?? null,
      heightCm: parsed.heightCm ?? null,
      sources: parsed.sources ?? {},
    };
  } catch (error: unknown) {
    // A corrupt record holds nothing left to keep, so it starts from defaults.
    console.error('[userProfileStorage] Stored profile is unparseable:', error);
    return { ...EMPTY_USER_PROFILE, sources: {} };
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  await Storage.setItem(STORAGE_KEY, JSON.stringify(profile));
}
