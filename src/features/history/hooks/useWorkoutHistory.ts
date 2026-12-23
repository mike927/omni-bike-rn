import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getProviderUploadsBySessionId } from '../../../services/db/providerUploadRepository';
import { getFinishedSessions } from '../../../services/db/trainingSessionRepository';
import { KNOWN_PROVIDER_DISPLAY_ORDER, type KnownProviderId } from '../../../services/export/providerIds';
import { deleteRide, type RideDeletionOutcome } from '../../../services/training/deleteRide';
import type { PersistedTrainingSession } from '../../../types/sessionPersistence';

interface HistoryListItem {
  session: PersistedTrainingSession;
  uploadedProviderIds: readonly KnownProviderId[];
}

function deriveUploadedProviderIds(session: PersistedTrainingSession): readonly KnownProviderId[] {
  const uploads = getProviderUploadsBySessionId(session.id);
  const uploadedSet = new Set<string>(
    uploads.filter((upload) => upload.uploadState === 'uploaded').map((upload) => upload.providerId),
  );
  return KNOWN_PROVIDER_DISPLAY_ORDER.filter((providerId) => uploadedSet.has(providerId));
}

function buildHistoryItems(sessions: PersistedTrainingSession[]): HistoryListItem[] {
  return sessions.map((session) => ({
    session,
    uploadedProviderIds: deriveUploadedProviderIds(session),
  }));
}

export function useWorkoutHistory() {
  const [items, setItems] = useState<HistoryListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);

  const fetchSessions = useCallback(() => {
    setIsLoading(true);
    try {
      setItems(buildHistoryItems(getFinishedSessions()));
      setHasLoadError(false);
    } catch (error: unknown) {
      console.error('[useWorkoutHistory] Failed to fetch sessions:', error);
      setHasLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchSessions();
    }, [fetchSessions]),
  );

  const deleteWorkout = useCallback(
    (sessionId: string): RideDeletionOutcome | 'failed' => {
      try {
        const outcome = deleteRide(sessionId);
        fetchSessions();
        return outcome;
      } catch (error: unknown) {
        console.error('[useWorkoutHistory] Failed to delete session:', error);
        return 'failed';
      }
    },
    [fetchSessions],
  );

  return { items, isLoading, hasLoadError, refresh: fetchSessions, deleteWorkout };
}
