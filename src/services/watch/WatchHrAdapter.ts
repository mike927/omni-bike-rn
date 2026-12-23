import { WatchConnectivity } from 'watch-connectivity';
import type { HrAdapter, HrSubscription } from '../ble/HrAdapter';
import { logWc } from './wcLog';
import { useWatchRideLinkStore } from '../../store/watchRideLinkStore';

/**
 * HrAdapter implementation for Apple Watch HR streaming via WatchConnectivity.
 *
 * Unlike BLE adapters, this has no device ID — the Watch is always the user's
 * paired Apple Watch. A session is admitted by the pre-ride check before this
 * adapter subscribes. Connecting here only activates its delivery transport.
 * The ride link owns the Watch session: `finishWatchRideLink` ends it, so
 * disconnecting this adapter only stops listening.
 */
export class WatchHrAdapter implements HrAdapter {
  async connect(): Promise<void> {
    logWc('adapter.connect: activate');
    await WatchConnectivity.activate();
  }

  async disconnect(): Promise<void> {}

  subscribeToHeartRate(callback: (hr: number) => void): HrSubscription {
    const subscription = WatchConnectivity.addListener('onWatchHr', ({ hr, attemptId }) => {
      if (attemptId && attemptId === useWatchRideLinkStore.getState().link?.attemptId) {
        callback(hr);
      }
    });
    return subscription;
  }

  /**
   * Cumulative active-energy samples for the current Watch workout session.
   * Emitted at the same ~1 Hz cadence as HR and piggy-backed on the same WC
   * payload; subscribers receive the session-to-date kcal, not a per-tick delta.
   */
  subscribeToActiveKcal(callback: (kcal: number) => void): HrSubscription {
    const subscription = WatchConnectivity.addListener('onWatchActiveKcal', ({ activeKcal, attemptId }) => {
      if (attemptId && attemptId === useWatchRideLinkStore.getState().link?.attemptId) {
        callback(activeKcal);
      }
    });
    return subscription;
  }
}
