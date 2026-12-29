import { create } from 'zustand';

import {
  loadSavedGear,
  saveBikeDevice,
  saveHrDevice,
  removeBikeDevice,
  removeHrDevice,
} from '../services/gear/gearStorage';
import type { SavedDevice, ReconnectState } from '../types/gear';

interface SavedGearStore {
  savedBike: SavedDevice | null;
  savedHrSource: SavedDevice | null;
  hydrated: boolean;
  hasGearReadFailed: boolean;
  bikeReconnectState: ReconnectState;
  hrReconnectState: ReconnectState;
  bikeAutoReconnectSuppressed: boolean;
  hrAutoReconnectSuppressed: boolean;

  hydrate: () => Promise<void>;
  setBikeReconnectState: (state: ReconnectState) => void;
  setHrReconnectState: (state: ReconnectState) => void;
  setBikeAutoReconnectSuppressed: (suppressed: boolean) => void;
  setHrAutoReconnectSuppressed: (suppressed: boolean) => void;
  persistBike: (device: SavedDevice) => Promise<void>;
  persistHr: (device: SavedDevice) => Promise<void>;
  removeBike: () => Promise<void>;
  removeHr: () => Promise<void>;
}

export const useSavedGearStore = create<SavedGearStore>((set, get) => ({
  savedBike: null,
  savedHrSource: null,
  hydrated: false,
  hasGearReadFailed: false,
  bikeReconnectState: 'idle',
  hrReconnectState: 'idle',
  bikeAutoReconnectSuppressed: false,
  hrAutoReconnectSuppressed: false,

  hydrate: async () => {
    if (get().hydrated) {
      return;
    }
    const gear = await loadSavedGear();
    set({
      savedBike: gear?.savedBike ?? null,
      savedHrSource: gear?.savedHrSource ?? null,
      hydrated: true,
      hasGearReadFailed: gear === null,
    });
  },

  setBikeReconnectState: (state) => set({ bikeReconnectState: state }),
  setHrReconnectState: (state) => set({ hrReconnectState: state }),
  setBikeAutoReconnectSuppressed: (suppressed) => set({ bikeAutoReconnectSuppressed: suppressed }),
  setHrAutoReconnectSuppressed: (suppressed) => set({ hrAutoReconnectSuppressed: suppressed }),

  persistBike: async (device) => {
    await saveBikeDevice(device);
    set({
      savedBike: device,
      hasGearReadFailed: false,
      bikeReconnectState: 'connected',
      bikeAutoReconnectSuppressed: false,
    });
  },

  persistHr: async (device) => {
    await saveHrDevice(device);
    set({ savedHrSource: device, hrReconnectState: 'connected', hrAutoReconnectSuppressed: false });
  },

  removeBike: async () => {
    await removeBikeDevice();
    set({ savedBike: null, hasGearReadFailed: false, bikeReconnectState: 'idle', bikeAutoReconnectSuppressed: false });
  },

  removeHr: async () => {
    await removeHrDevice();
    set({ savedHrSource: null, hrReconnectState: 'idle', hrAutoReconnectSuppressed: false });
  },
}));
