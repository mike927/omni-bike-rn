import { useCallback } from 'react';

import { discardDraftSession } from '../../../services/db/trainingSessionRepository';
import { useInterruptedSessionStore } from '../../../store/interruptedSessionStore';
import type { PersistedTrainingSession } from '../../../types/sessionPersistence';
import { restoreSession, type RestoreSessionOutcome } from '../sessionController';

interface UseInterruptedSessionReturn {
  interruptedSession: PersistedTrainingSession | null;
  resumeInterruptedSession: () => RestoreSessionOutcome;
  discardInterruptedSession: () => boolean;
}

export function useInterruptedSession(): UseInterruptedSessionReturn {
  const interruptedSession = useInterruptedSessionStore((state) => state.interruptedSession);

  const resumeInterruptedSession = useCallback((): RestoreSessionOutcome => {
    if (!interruptedSession) {
      return 'refused';
    }

    const outcome = restoreSession(interruptedSession);
    if (outcome === 'restored') {
      useInterruptedSessionStore.getState().clear();
    }

    return outcome;
  }, [interruptedSession]);

  const discardInterruptedSession = useCallback(() => {
    if (!interruptedSession) {
      return false;
    }

    try {
      discardDraftSession(interruptedSession.id);
    } catch (error: unknown) {
      console.error('[useInterruptedSession] Failed to discard the interrupted ride:', error);
      return false;
    }
    useInterruptedSessionStore.getState().clear();

    return true;
  }, [interruptedSession]);

  return {
    interruptedSession,
    resumeInterruptedSession,
    discardInterruptedSession,
  };
}
