import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { BIKE_SIGNAL_STALE_TIMEOUT_MS } from '../../../services/ble/BikeAdapter';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useTrainingSessionStore } from '../../../store/trainingSessionStore';
import { TrainingPhase } from '../../../types/training';
import {
  freezeActiveSession,
  cancelWatchStart,
  onPhoneBackgrounded,
  isDisconnectPauseSuppressed,
  onTrainerConnectionChanged,
  stopSessionEngine,
  syncSessionEngineToPhase,
  syncSessionFromBikeStatus,
} from '../sessionController';
import { handleUnexpectedBikeDisconnect } from './useDeviceConnection';
import { useWatchRideRemote } from './useWatchRideRemote';
import { useHrSourceStore } from '../../../store/hrSourceStore';
import { getEffectivePrimary } from '../../../services/hr/useEffectiveHrSource';
import { finishWatchRideLink } from '../../../services/watch/watchRideStart';

/**
 * Root-only hook that owns the training session lifecycle.
 *
 * Mounted exactly once, from `useAppInitialization`, so the ride has a single
 * owner that outlives every screen. Screens mount `useTrainingSession`, which
 * only reads state and issues commands: a screen being pushed, popped or
 * revisited can therefore neither stop a running ride nor add a second clock.
 *
 * Responsibilities, all of them global:
 *  - keep exactly one recording clock in sync with the session phase;
 *  - mirror bike-reported status onto the session;
 *  - freeze a running ride when the bike disconnects or goes silent;
 *  - accept Pause / Resume / End from the Watch, which is a remote for the ride
 *    and not for a screen.
 */
export function useTrainingSessionLifecycle(): void {
  const phase = useTrainingSessionStore((state) => state.phase);
  const elapsedSeconds = useTrainingSessionStore((state) => state.elapsedSeconds);
  const bikeAdapter = useDeviceConnectionStore((state) => state.bikeAdapter);
  const lastBikeSignalAtMs = useDeviceConnectionStore((state) => state.lastBikeSignalAtMs);
  const activeSinceMs = useRef(0);

  // ── The wrist remote ──────────────────────────────────
  // Owned here, not by the Training dashboard: a ride (and the Watch workout
  // driving it) outlives that screen, so on-wrist controls must too.
  useWatchRideRemote();

  // ── The one recording clock ───────────────────────────
  useEffect(() => {
    if (phase === TrainingPhase.Active) {
      activeSinceMs.current = Date.now();
    }
    syncSessionEngineToPhase(phase);
  }, [phase]);

  // Teardown belongs to the root, not to a phase change: only the app tree
  // going away stops a ride that is still Active.
  useEffect(
    () => () => {
      stopSessionEngine();
    },
    [],
  );

  // ── Sync from bike to app ─────────────────────────────
  useEffect(() => {
    const applyStatus = useDeviceConnectionStore.subscribe((devices, previous) => {
      if (devices.bikeAdapter !== previous.bikeAdapter) {
        onTrainerConnectionChanged();
      }
      const { latestBikeMetrics } = devices;
      if (
        latestBikeMetrics?.status &&
        (latestBikeMetrics.status !== previous.latestBikeMetrics?.status ||
          latestBikeMetrics.statusEventSequence !== previous.latestBikeMetrics.statusEventSequence)
      ) {
        syncSessionFromBikeStatus(latestBikeMetrics.status);
      }
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        onPhoneBackgrounded();
      }
    });
    const source = useHrSourceStore.subscribe((state, previous) => {
      if (previous.hydrated && state.primary !== previous.primary) {
        cancelWatchStart();
        if (getEffectivePrimary() !== 'watch') {
          finishWatchRideLink();
        }
      }
    });
    return () => {
      applyStatus();
      appState.remove();
      source();
    };
  }, []);

  useEffect(() => {
    if (phase !== TrainingPhase.Active) {
      return;
    }

    if (bikeAdapter !== null || isDisconnectPauseSuppressed()) {
      return;
    }

    freezeActiveSession();
    void handleUnexpectedBikeDisconnect();
  }, [bikeAdapter, phase]);

  useEffect(() => {
    if (phase !== TrainingPhase.Active) {
      return;
    }

    if (bikeAdapter === null || lastBikeSignalAtMs === null || isDisconnectPauseSuppressed()) {
      return;
    }

    // The trainer may send its next packet only after FTMS Start or Resume.
    // Time spent waiting for Watch before entering Active cannot trip the watchdog.
    if (Date.now() - Math.max(activeSinceMs.current, lastBikeSignalAtMs) < BIKE_SIGNAL_STALE_TIMEOUT_MS) {
      return;
    }

    freezeActiveSession();
    void handleUnexpectedBikeDisconnect();
  }, [bikeAdapter, elapsedSeconds, lastBikeSignalAtMs, phase]);
}
