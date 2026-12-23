import { create } from 'zustand';

import type { WatchConnectionProgress, WatchRideFailure } from '../services/watch/watchRideStart';

type WatchStartState =
  | { kind: 'idle' }
  | { kind: 'trainer'; origin: 'trainer' }
  | { kind: 'checking'; origin: 'phone' | 'trainer'; status: WatchConnectionProgress }
  | { kind: 'failed'; origin: 'phone' | 'trainer'; status: WatchRideFailure };

interface WatchStartStore {
  start: WatchStartState;
  restoring: boolean;
}

export const useWatchStartStore = create<WatchStartStore>(() => ({
  start: { kind: 'idle' },
  restoring: false,
}));
