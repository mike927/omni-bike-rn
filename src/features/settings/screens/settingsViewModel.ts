import type { UserProfile } from '../../../types/userProfile';
import { SEX_LABELS } from './userProfileViewModel';

/** The profile on one line, e.g. `Male · DOB 1990-04-12 · 78 kg · 182 cm`. */
export function deriveProfileSummary({ sex, dateOfBirth, weightKg, heightCm }: UserProfile): string {
  const parts = [
    sex === null ? null : SEX_LABELS[sex],
    dateOfBirth === null ? null : `DOB ${dateOfBirth}`,
    weightKg === null ? null : `${Math.round(weightKg)} kg`,
    heightCm === null ? null : `${Math.round(heightCm)} cm`,
  ].filter((part) => part !== null);

  return parts.length === 0 ? 'Not set' : parts.join(' · ');
}
