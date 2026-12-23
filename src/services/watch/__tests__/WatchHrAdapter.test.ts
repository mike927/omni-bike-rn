import { WatchHrAdapter } from '../WatchHrAdapter';
import { useWatchRideLinkStore } from '../../../store/watchRideLinkStore';
import { WatchConnectivity } from 'watch-connectivity';
import type { HrAdapter } from '../../ble/HrAdapter';

jest.mock('watch-connectivity', () => ({
  WatchConnectivity: {
    activate: jest.fn(),
    requestRide: jest.fn(),
    controlRide: jest.fn(),
    addListener: jest.fn(),
  },
}));

describe('WatchHrAdapter', () => {
  let adapter: WatchHrAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    (WatchConnectivity.activate as jest.Mock).mockResolvedValue(undefined);
    jest.mocked(WatchConnectivity.controlRide).mockResolvedValue(undefined);
    useWatchRideLinkStore.setState({ link: { attemptId: 'current', rideId: 'ride', status: 'active' } });
    adapter = new WatchHrAdapter();
  });

  describe('connect', () => {
    it('activates transport without creating a Watch session', async () => {
      await adapter.connect();

      expect(WatchConnectivity.activate).toHaveBeenCalledTimes(1);
      expect(WatchConnectivity.requestRide).not.toHaveBeenCalled();
    });

    it('rejects if WCSession activation fails', async () => {
      const error = new Error('WCSession not supported');
      (WatchConnectivity.activate as jest.Mock).mockRejectedValue(error);

      await expect(adapter.connect()).rejects.toThrow('WCSession not supported');
      expect(WatchConnectivity.requestRide).not.toHaveBeenCalled();
    });
  });

  describe('disconnect', () => {
    it('stops listening without ending the Watch session, which the ride link owns', async () => {
      await adapter.connect();
      await adapter.disconnect();

      expect(WatchConnectivity.controlRide).not.toHaveBeenCalled();
    });
  });

  describe('subscribeToHeartRate', () => {
    it('registers a listener on the onWatchHr event and forwards HR values', () => {
      const hrCallback = jest.fn();
      const removeFn = jest.fn();
      (WatchConnectivity.addListener as jest.Mock).mockReturnValue({ remove: removeFn });

      const sub = adapter.subscribeToHeartRate(hrCallback);

      expect(WatchConnectivity.addListener).toHaveBeenCalledWith('onWatchHr', expect.any(Function));

      const listenerCallback = (WatchConnectivity.addListener as jest.Mock).mock.calls[0][1] as (payload: {
        hr: number;
        attemptId?: string;
      }) => void;
      listenerCallback({ hr: 71, attemptId: 'old' });
      listenerCallback({ hr: 72, attemptId: 'current' });

      expect(hrCallback).toHaveBeenCalledTimes(1);
      expect(hrCallback).toHaveBeenCalledWith(72);

      sub.remove();
      expect(removeFn).toHaveBeenCalled();
    });
  });

  describe('subscribeToActiveKcal', () => {
    it('registers a listener on the onWatchActiveKcal event and forwards kcal values', () => {
      const kcalCallback = jest.fn();
      const removeFn = jest.fn();
      (WatchConnectivity.addListener as jest.Mock).mockReturnValue({ remove: removeFn });

      const sub = adapter.subscribeToActiveKcal(kcalCallback);

      expect(WatchConnectivity.addListener).toHaveBeenCalledWith('onWatchActiveKcal', expect.any(Function));

      const listenerCallback = (WatchConnectivity.addListener as jest.Mock).mock.calls[0][1] as (payload: {
        activeKcal: number;
        attemptId: string;
      }) => void;
      listenerCallback({ activeKcal: 12.5, attemptId: 'current' });

      expect(kcalCallback).toHaveBeenCalledWith(12.5);

      sub.remove();
      expect(removeFn).toHaveBeenCalled();
    });
  });

  describe('HrAdapter contract', () => {
    it('exposes the optional active-kcal capability through the shared HrAdapter type', () => {
      // Reachable via the contract — no concrete-type knowledge needed.
      const hrAdapter: HrAdapter = adapter;
      const kcalCallback = jest.fn();
      const removeFn = jest.fn();
      (WatchConnectivity.addListener as jest.Mock).mockReturnValue({ remove: removeFn });

      const sub = hrAdapter.subscribeToActiveKcal?.(kcalCallback);

      expect(sub).toBeDefined();
      expect(WatchConnectivity.addListener).toHaveBeenCalledWith('onWatchActiveKcal', expect.any(Function));
    });
  });
});
