import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getLatestFinishedSession } from '../../../services/db/trainingSessionRepository';
import type { PersistedTrainingSession } from '../../../types/sessionPersistence';

export function useLatestWorkout(): PersistedTrainingSession | null {
  const [latestWorkout, setLatestWorkout] = useState<PersistedTrainingSession | null>(null);

  useFocusEffect(
    useCallback(() => {
      try {
        setLatestWorkout(getLatestFinishedSession());
      } catch (error: unknown) {
        // Never crash the Home screen on a failed read — show no latest workout.
        console.error('[useLatestWorkout] Failed to read latest workout:', error);
        setLatestWorkout(null);
      }
    }, []),
  );

  return latestWorkout;
}
