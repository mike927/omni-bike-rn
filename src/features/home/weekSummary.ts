import type { PersistedTrainingSession } from '../../types/sessionPersistence';

type WeekDayState = 'past' | 'today' | 'future';

export interface WeekDay {
  /** One-letter weekday, Monday first. */
  readonly label: string;
  readonly distanceMeters: number;
  readonly state: WeekDayState;
}

export interface WeekSummary {
  /** e.g. `Dec 14 - 20`, or `Dec 28 - Jan 3` across months. */
  readonly rangeLabel: string;
  readonly rideCount: number;
  readonly totalDistanceMeters: number;
  readonly totalDurationSeconds: number;
  readonly days: readonly WeekDay[];
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short' });

/** Local midnight of the Monday that starts the week `date` falls in. */
export function startOfWeek(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function formatRange(first: Date, last: Date): string {
  const end =
    first.getMonth() === last.getMonth() ? `${last.getDate()}` : `${monthFormat.format(last)} ${last.getDate()}`;
  return `${monthFormat.format(first)} ${first.getDate()} - ${end}`;
}

/**
 * Rides, distance and time for the local calendar week (Monday to Sunday) that `now`
 * falls in, with the distance of each day. A ride counts on the day it started, as
 * History counts it. `now` is injectable so the summary is deterministic in tests.
 */
export function deriveWeekSummary(sessions: readonly PersistedTrainingSession[], now: Date): WeekSummary {
  const monday = startOfWeek(now);
  const dayStarts = DAY_LABELS.map((_, index) => addDays(monday, index));
  const nextMonday = addDays(monday, 7);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const distances = DAY_LABELS.map(() => 0);
  let rideCount = 0;
  let totalDistanceMeters = 0;
  let totalDurationSeconds = 0;

  for (const session of sessions) {
    if (session.startedAtMs < monday.getTime() || session.startedAtMs >= nextMonday.getTime()) {
      continue;
    }
    const dayIndex = dayStarts.findLastIndex((start) => start.getTime() <= session.startedAtMs);
    distances[dayIndex] = (distances[dayIndex] ?? 0) + session.totalDistanceMeters;
    rideCount += 1;
    totalDistanceMeters += session.totalDistanceMeters;
    totalDurationSeconds += session.elapsedSeconds;
  }

  return {
    rangeLabel: formatRange(monday, addDays(monday, 6)),
    rideCount,
    totalDistanceMeters,
    totalDurationSeconds,
    days: DAY_LABELS.map((label, index) => {
      const start = dayStarts[index]?.getTime() ?? 0;
      return {
        label,
        distanceMeters: distances[index] ?? 0,
        state: start === today ? 'today' : start < today ? 'past' : 'future',
      };
    }),
  };
}
