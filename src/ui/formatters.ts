import { english } from './localization';

export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
}

export function formatDistanceKm(distanceMeters: number): string {
  return `${(distanceMeters / 1000).toFixed(2)} km`;
}

export function formatKilometers(distanceMeters: number, locale = english): string {
  return locale.decimal(distanceMeters / 1000);
}

/** One-decimal kilometers for compact rows, e.g. `18.4 km`. */
export function formatDistanceKmShort(distanceMeters: number): string {
  return `${formatKilometers(distanceMeters)} km`;
}

/** Human-readable duration for history rows + aggregates, e.g. `1h 2m`, `38m`. */
export function formatCompactDuration(totalSeconds: number, { t } = english): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (hours > 0) {
    return minutes > 0 ? t('training.hoursMinutes', { hours, minutes }) : t('training.hours', { hours });
  }
  return t('training.minutes', { minutes });
}

export function formatRideLine(ride: {
  readonly totalDistanceMeters: number;
  readonly elapsedSeconds: number;
  readonly totalCaloriesKcal: number;
}): string {
  return [
    formatDistanceKmShort(ride.totalDistanceMeters),
    formatCompactDuration(ride.elapsedSeconds),
    `${Math.round(ride.totalCaloriesKcal)} kcal`,
  ].join(' · ');
}

// A missing reading is never shown as 0 (docs/domain-model.md "Missing reading").
export const MISSING_READING = '--';

export function formatShortDate(timestampMs: number, language = 'en-US'): string {
  return new Intl.DateTimeFormat(language, { weekday: 'short', month: 'short', day: 'numeric' }).format(
    new Date(timestampMs),
  );
}

export function formatSessionDate(timestampMs: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).format(new Date(timestampMs));
}
