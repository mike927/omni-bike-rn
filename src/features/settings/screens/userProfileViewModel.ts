import { APPLE_HEALTH_PROVIDER_ID, PROVIDER_NAMES, STRAVA_PROVIDER_ID } from '../../../services/export/providerIds';
import {
  deriveAgeYears,
  toKeytelInputs,
  toMifflinInputs,
  type BiologicalSex,
  type ProfileFieldSource,
  type UserProfile,
} from '../../../types/userProfile';

type AccuracyTone = 'good' | 'working' | 'inactive';

interface ProfileStat {
  readonly key: 'sex' | 'age' | 'weight' | 'height';
  readonly label: string;
  readonly value: string;
  readonly unit: string | null;
}

export interface ProfileAccuracy {
  readonly label: string;
  readonly tone: AccuracyTone;
  readonly caption: string;
}

export interface ProfileViewModel {
  readonly stats: readonly ProfileStat[];
  readonly accuracy: ProfileAccuracy;
}

export type ProfileSyncSource = Exclude<ProfileFieldSource, 'manual'>;

export type ProfileSyncStatus =
  | { kind: 'idle' }
  | { kind: 'syncing'; source: ProfileSyncSource }
  | { kind: 'success'; source: ProfileSyncSource; fieldCount: number }
  | { kind: 'error'; source: ProfileSyncSource; message: string };

interface SyncFeedback {
  readonly tone: 'progress' | 'success' | 'error';
  readonly message: string;
}

export const SEX_LABELS: Readonly<Record<BiologicalSex, string>> = { male: 'Male', female: 'Female' };

export const PROFILE_SOURCE_LABELS: Readonly<Record<ProfileFieldSource, string>> = {
  'apple-health': PROVIDER_NAMES[APPLE_HEALTH_PROVIDER_ID],
  strava: PROVIDER_NAMES[STRAVA_PROVIDER_ID],
  manual: 'Manual',
};

const DASH = '—';
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Wide on purpose: they only catch a wrong unit or separator, such as "1,80" m or "1,234" kg.
const WEIGHT_RANGE_KG = { min: 20, max: 400 };
const HEIGHT_RANGE_CM = { min: 50, max: 260 };

export function parseWeightKg(draft: string): number | null {
  return parseNumberWithin(draft, WEIGHT_RANGE_KG);
}

export function parseHeightCm(draft: string): number | null {
  return parseNumberWithin(draft, HEIGHT_RANGE_CM);
}

function parseNumberWithin(draft: string, range: { readonly min: number; readonly max: number }): number | null {
  const normalizedDraft = draft.trim().replace(',', '.');
  const parsed = Number(normalizedDraft);
  return parsed >= range.min && parsed <= range.max ? parsed : null;
}

export function parseBirthDate(draft: string, nowMs: number = Date.now()): string | null {
  const trimmed = draft.trim();
  const startOfToday = new Date(nowMs).setHours(0, 0, 0, 0);
  // Without an offset the time is local, so the day is compared on the rider's own calendar.
  const birthDayMs = Date.parse(`${trimmed}T00:00:00`);
  return ISO_DATE_PATTERN.test(trimmed) && birthDayMs < startOfToday ? trimmed : null;
}

export function isProfileEmpty(profile: UserProfile): boolean {
  return profile.sex === null && profile.dateOfBirth === null && profile.weightKg === null && profile.heightCm === null;
}

export function deriveSyncSetupHelp(availableSources: readonly ProfileSyncSource[]): string {
  if (availableSources.length === 0) {
    return 'Fill in the fields below manually.';
  }
  const providerNames = availableSources.map((source) => PROFILE_SOURCE_LABELS[source]).join(' or ');
  return `Connect ${providerNames} in Settings to sync your profile, or fill in the fields below manually.`;
}

export function deriveSyncFeedback(status: ProfileSyncStatus): SyncFeedback | null {
  if (status.kind === 'idle') {
    return null;
  }
  const providerName = PROFILE_SOURCE_LABELS[status.source];
  if (status.kind === 'syncing') {
    return { tone: 'progress', message: `Syncing from ${providerName}…` };
  }
  if (status.kind === 'error') {
    return { tone: 'error', message: `${providerName} sync failed: ${status.message}` };
  }
  if (status.fieldCount === 0) {
    return { tone: 'success', message: `${providerName} returned no profile data.` };
  }
  const fieldNoun = status.fieldCount === 1 ? 'field' : 'fields';
  return { tone: 'success', message: `Updated ${status.fieldCount} ${fieldNoun} from ${providerName}.` };
}

export function deriveProfileView(profile: UserProfile, nowMs: number): ProfileViewModel {
  const ageYears = profile.dateOfBirth ? deriveAgeYears(profile.dateOfBirth, nowMs) : null;

  const stats: ProfileStat[] = [
    { key: 'sex', label: 'SEX', value: profile.sex ? SEX_LABELS[profile.sex] : DASH, unit: null },
    {
      key: 'age',
      label: 'AGE',
      value: ageYears === null ? DASH : String(Math.floor(ageYears)),
      unit: ageYears === null ? null : 'yrs',
    },
    {
      key: 'weight',
      label: 'WEIGHT',
      value: profile.weightKg === null ? DASH : String(profile.weightKg),
      unit: profile.weightKg === null ? null : 'kg',
    },
    {
      key: 'height',
      label: 'HEIGHT',
      value: profile.heightCm === null ? DASH : String(profile.heightCm),
      unit: profile.heightCm === null ? null : 'cm',
    },
  ];

  const keytel = toKeytelInputs(profile, nowMs);
  const mifflin = toMifflinInputs(profile, nowMs);

  const accuracy: ProfileAccuracy =
    keytel && mifflin
      ? { label: 'Best', tone: 'good', caption: 'Heart-rate calorie estimation enabled' }
      : keytel
        ? { label: 'Good', tone: 'working', caption: 'Add height for resting-calorie accuracy' }
        : { label: 'Set up', tone: 'inactive', caption: 'Add sex, birth date & weight for HR calories' };

  return { stats, accuracy };
}
