import type { PersistedTrainingSession } from '../../../types/sessionPersistence';
import { deriveWeekSummary } from '../weekSummary';

function ride(startedAt: Date, distanceMeters: number, elapsedSeconds: number): PersistedTrainingSession {
  return {
    id: `r${startedAt.getTime()}`,
    status: 'finished',
    startedAtMs: startedAt.getTime(),
    endedAtMs: startedAt.getTime() + elapsedSeconds * 1000,
    elapsedSeconds,
    totalDistanceMeters: distanceMeters,
    totalCaloriesKcal: 100,
    currentMetrics: { speed: 0, cadence: 0, power: 0, heartRate: null, resistance: null, distance: null },
    savedBikeSnapshot: null,
    savedHrSnapshot: null,
    uploadState: 'ready',
    createdAtMs: 0,
    updatedAtMs: 0,
  };
}

// Saturday, Dec 19 2026, local time. Its week runs Monday Dec 14 to Sunday Dec 20.
const now = new Date(2026, 11, 19, 21, 30);

describe('deriveWeekSummary', () => {
  it('adds up the rides of the local Monday-to-Sunday week and puts each on its start day', () => {
    const summary = deriveWeekSummary(
      [
        ride(new Date(2026, 11, 14, 0, 0), 12100, 1500), // Monday, first minute of the week
        ride(new Date(2026, 11, 17, 18, 0), 18400, 2520),
        ride(new Date(2026, 11, 17, 7, 0), 5000, 600),
        ride(new Date(2026, 11, 13, 23, 59), 9999, 999), // Sunday before: last week
        ride(new Date(2026, 11, 21, 0, 0), 9999, 999), // Monday after: next week
      ],
      now,
    );

    expect(summary.rideCount).toBe(3);
    expect(summary.totalDistanceMeters).toBe(35500);
    expect(summary.totalDurationSeconds).toBe(4620);
    expect(summary.days.map((day) => day.distanceMeters)).toEqual([12100, 0, 0, 23400, 0, 0, 0]);
  });

  it('marks the days before today as past and those after it as future', () => {
    const summary = deriveWeekSummary([], now);

    expect(summary.days.map((day) => day.label)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(summary.days.map((day) => day.state)).toEqual(['past', 'past', 'past', 'past', 'past', 'today', 'future']);
    expect(summary.rideCount).toBe(0);
  });

  it('starts the week on Monday when today is Sunday', () => {
    const sunday = new Date(2026, 11, 20, 9, 0);
    expect(deriveWeekSummary([], sunday).rangeLabel).toBe('Dec 14 - 20');
    expect(deriveWeekSummary([], sunday).days.at(-1)?.state).toBe('today');
  });

  it('names both months when the week crosses into the next one', () => {
    expect(deriveWeekSummary([], new Date(2026, 11, 30)).rangeLabel).toBe('Dec 28 - Jan 3');
  });
});
