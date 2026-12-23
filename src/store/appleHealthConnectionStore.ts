import { create } from 'zustand';

import { loadAppleHealthConnected, saveAppleHealthConnected } from '../services/health/appleHealthConnectionStorage';

interface AppleHealthConnectionStore {
  connected: boolean;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  persistConnected: () => Promise<void>;
  persistDisconnected: () => Promise<void>;
}

export const useAppleHealthConnectionStore = create<AppleHealthConnectionStore>((set, get) => ({
  connected: false,
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) {
      return;
    }
    const connected = await loadAppleHealthConnected();
    set({ connected, hydrated: true });
  },

  persistConnected: async () => {
    await saveAppleHealthConnected(true);
    set({ connected: true });
  },

  persistDisconnected: async () => {
    await saveAppleHealthConnected(false);
    set({ connected: false });
  },
}));
