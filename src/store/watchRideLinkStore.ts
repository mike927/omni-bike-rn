import type { WatchRideStatus } from 'watch-connectivity';
import { create } from 'zustand';

export interface WatchRideLink {
  readonly attemptId: string;
  readonly rideId: string;
  readonly status: 'confirming' | 'active' | 'unconfirmed' | 'lost';
  readonly reason?: 'workout-interrupted';
}

interface WatchRideLinkStore {
  link: WatchRideLink | null;
  access: WatchRideStatus | null;
}

export const useWatchRideLinkStore = create<WatchRideLinkStore>(() => ({
  link: null,
  access: null,
}));
