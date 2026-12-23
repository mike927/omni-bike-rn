import { create } from 'zustand';

import { loadPrimaryHrSource, setPrimaryHrSource } from '../services/preferences/appPreferencesStorage';
import type { HrSource } from '../services/hr/hrSource';

interface HrSourceStore {
  primary: HrSource | null;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  setPrimary: (source: HrSource) => Promise<void>;
}

export const useHrSourceStore = create<HrSourceStore>((set, get) => ({
  primary: null,
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) {
      return;
    }
    const primary = await loadPrimaryHrSource();
    set({ primary, hydrated: true });
  },

  // Callers fire and forget; a failed write only means the choice is not
  // remembered after a restart.
  setPrimary: async (source: HrSource) => {
    set({ primary: source });
    try {
      await setPrimaryHrSource(source);
    } catch (err: unknown) {
      console.error('[hrSourceStore] Failed to save the heart rate source:', err);
    }
  },
}));
