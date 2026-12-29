import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { getFinishedSessionsStartedBetween } from '../../../services/db/trainingSessionRepository';
import { addDays, deriveWeekSummary, startOfWeek, type WeekSummary } from '../weekSummary';

interface WeekResult extends WeekSummary {
  readonly isLoaded: boolean;
}

function unknownWeek(now: Date): WeekResult {
  return { ...deriveWeekSummary([], now), isLoaded: false };
}

function readWeek(): WeekResult {
  const now = new Date();
  const monday = startOfWeek(now);
  try {
    const start = monday.getTime();
    const end = addDays(monday, 7).getTime();
    const rides = getFinishedSessionsStartedBetween(start, end);
    return { ...deriveWeekSummary(rides, now), isLoaded: true };
  } catch (error: unknown) {
    // Never crash Home on a failed read: show an empty week instead.
    console.error('[useWeekSummary] Failed to read this week’s rides:', error);
    return unknownWeek(now);
  }
}

/**
 * This week's rides, read again whenever Home comes into focus (a ride just finished) and
 * whenever the app returns to the foreground while Home is focused (the week may have turned
 * overnight).
 */
export function useWeekSummary(): WeekResult {
  const [summary, setSummary] = useState(() => unknownWeek(new Date()));

  useFocusEffect(
    useCallback(() => {
      setSummary(readWeek());
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          setSummary(readWeek());
        }
      });
      return () => subscription.remove();
    }, []),
  );

  return summary;
}
