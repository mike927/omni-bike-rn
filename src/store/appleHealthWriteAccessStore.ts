import { create } from 'zustand';

import {
  readWriteAuthorizationStatuses,
  subscribeToAuthorizationRequests,
} from '../services/health/appleHealthAdapter';
import type { WriteStatuses } from '../services/health/appleHealthWriteAccess';

/**
 * The last native read of Apple Health write grants. Kept apart from the persisted
 * connection flag: the flag is the rider's choice, this is what iOS currently allows.
 * Refreshing only reads; it never presents a permission sheet.
 */
export interface AppleHealthWriteAccessStore {
  statuses: WriteStatuses | null;
  refresh: () => void;
}

export const useAppleHealthWriteAccessStore = create<AppleHealthWriteAccessStore>((set) => ({
  statuses: null,
  refresh: () => set({ statuses: readWriteAuthorizationStatuses() }),
}));

// Every settled HealthKit request, whoever made it, re-reads the grants.
subscribeToAuthorizationRequests(() => useAppleHealthWriteAccessStore.getState().refresh());
