import { useCallback } from 'react';

import { discardDraftSession } from '../../../services/db/trainingSessionRepository';
import { useInterruptedSessionStore } from '../../../store/interruptedSessionStore';
import type { PersistedTrainingSession } from '../../../types/sessionPersistence';
import { restoreSession } from '../sessionController';

interface UseInterruptedSessionReturn {
  interruptedSession: PersistedTrainingSession | null;
  resumeInterruptedSession: () => boolean;
  discardInterruptedSession: () => boolean;
}

export function useInterruptedSession(): UseInterruptedSessionReturn {
  const interruptedSession = useInterruptedSessionStore((state) => state.interruptedSession);

  const resumeInterruptedSession = useCallback(() => {
    if (!interruptedSession) {
      return false;
    }

    if (!restoreSession(interruptedSession)) {
      return false;
    }

    useInterruptedSessionStore.getState().clear();

    return true;
  }, [interruptedSession]);

  const discardInterruptedSession = useCallback(() => {
    if (!interruptedSession) {
      return false;
    }

    discardDraftSession(interruptedSession.id);
    useInterruptedSessionStore.getState().clear();

    return true;
  }, [interruptedSession]);

  return {
    interruptedSession,
    resumeInterruptedSession,
    discardInterruptedSession,
  };
}
