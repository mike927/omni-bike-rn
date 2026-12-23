import { useEffect, useRef } from 'react';

import {
  finalizeStaleOpenSessions,
  getLatestOpenSession,
  normalizeRecoveredSessionToPaused,
} from '../../../services/db/trainingSessionRepository';
import { useInterruptedSessionStore } from '../../../store/interruptedSessionStore';
import { useTrainingSessionStore } from '../../../store/trainingSessionStore';
import { TrainingPhase } from '../../../types/training';

const STALE_SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function useInterruptedSessionRecoveryLifecycle(isEnabled: boolean): void {
  const hasRunRef = useRef(false);

  useEffect(() => {
    if (!isEnabled || hasRunRef.current) {
      return;
    }

    hasRunRef.current = true;

    try {
      if (useTrainingSessionStore.getState().phase !== TrainingPhase.Idle) {
        console.warn(
          '[useInterruptedSessionRecoveryLifecycle] Skipping recovery because an in-memory session already exists.',
        );
        return;
      }

      const finalizedSessions = finalizeStaleOpenSessions(Date.now(), STALE_SESSION_MAX_AGE_MS);
      if (finalizedSessions.length > 0) {
        console.warn(
          `[useInterruptedSessionRecoveryLifecycle] Auto-finalized ${finalizedSessions.length} stale interrupted session(s).`,
        );
      }

      const interruptedSession = getLatestOpenSession();
      if (!interruptedSession) {
        useInterruptedSessionStore.getState().clear();
        return;
      }

      if (interruptedSession.status === 'active') {
        const normalizedSession = normalizeRecoveredSessionToPaused(interruptedSession.id);
        if (!normalizedSession) {
          console.warn(
            '[useInterruptedSessionRecoveryLifecycle] Could not normalize active session to paused; skipping recovery.',
          );
          useInterruptedSessionStore.getState().clear();
          return;
        }
        useInterruptedSessionStore.getState().setInterruptedSession(normalizedSession);
        return;
      }

      useInterruptedSessionStore.getState().setInterruptedSession(interruptedSession);
    } catch (error: unknown) {
      // A corrupt or schema-drifted open-session row must never white-screen the
      // app on launch. Degrade to "no interrupted session" and continue boot.
      console.error(
        '[useInterruptedSessionRecoveryLifecycle] Recovery failed; continuing without interrupted-session restore:',
        error,
      );
      useInterruptedSessionStore.getState().clear();
    }
  }, [isEnabled]);
}
