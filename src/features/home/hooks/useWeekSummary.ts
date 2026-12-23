import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { getFinishedSessionsStartedBetween } from '../../../services/db/trainingSessionRepository';
import { addDays, deriveWeekSummary, startOfWeek, type WeekSummary } from '../weekSummary';

function readWeek(): WeekSummary {
  const now = new Date();
  const monday = startOfWeek(now);
  try {
    return deriveWeekSummary(getFinishedSessionsStartedBetween(monday.getTime(), addDays(monday, 7).getTime()), now);
  } catch (error: unknown) {
    // Never crash Home on a failed read: show an empty week instead.
    console.error('[useWeekSummary] Failed to read this week’s rides:', error);
    return deriveWeekSummary([], now);
  }
}

/**
 * This week's rides, read again whenever Home comes into focus (a ride just finished) and
 * whenever the app returns to the foreground while Home is focused (the week may have turned
 * overnight).
 */
export function useWeekSummary(): WeekSummary {
  const [summary, setSummary] = useState<WeekSummary>(() => deriveWeekSummary([], new Date()));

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
