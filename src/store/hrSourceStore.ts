import { create } from 'zustand';

import { loadPrimaryHrSource, savePrimaryHrSource } from '../services/preferences/appPreferencesStorage';
import type { HrSource } from '../services/hr/hrSource';

interface HrSourceStore {
  primary: HrSource | null;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  persistPrimary: (source: HrSource) => Promise<void>;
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
  persistPrimary: async (source: HrSource) => {
    set({ primary: source });
    try {
      await savePrimaryHrSource(source);
    } catch (error: unknown) {
      console.error('[hrSourceStore] Failed to save the heart rate source:', error);
    }
  },
}));
