import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getFinishedSessions } from '../../../services/db/trainingSessionRepository';
import { deriveWeekSummary, type WeekSummary } from '../weekSummary';

/** This week's rides, read again every time Home comes into focus (a ride just finished, a day turned). */
export function useWeekSummary(): WeekSummary {
  const [summary, setSummary] = useState<WeekSummary>(() => deriveWeekSummary([], new Date()));

  useFocusEffect(
    useCallback(() => {
      try {
        setSummary(deriveWeekSummary(getFinishedSessions(), new Date()));
      } catch (err: unknown) {
        // Never crash Home on a failed read: show an empty week instead.
        console.error('[useWeekSummary] Failed to read this week’s rides:', err);
        setSummary(deriveWeekSummary([], new Date()));
      }
    }, []),
  );

  return summary;
}
