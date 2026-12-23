import { create } from 'zustand';

import {
  loadProviderGearLinks,
  markProviderGearLinkStale,
  removeProviderGearLink,
  removeProviderGearLinksForProvider,
  saveProviderGearLink,
} from '../services/providerGear/providerGearLinkStorage';
import type { GearType } from '../types/gear';
import type { LinkedProviderGear } from '../types/providerGear';

interface ProviderGearLinkStore {
  links: LinkedProviderGear[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  persistLink: (link: LinkedProviderGear) => Promise<void>;
  removeLink: (providerId: string, localGearId: string, localGearType: GearType) => Promise<void>;
  markLinkStale: (
    providerId: string,
    localGearId: string,
    localGearType: GearType,
    providerGearId?: string,
  ) => Promise<void>;
  /** Clears all stored gear links for a provider. Call on provider disconnect to prevent stale links being reused after account switch. */
  removeLinksForProvider: (providerId: string) => Promise<void>;
}

// Storage owns all list + identity logic. This store is a thin reactive cache:
// every mutation delegates to storage and shows the list storage wrote. Reading it
// back would go through the display loader, where a failed read is an empty list.
export const useProviderGearLinkStore = create<ProviderGearLinkStore>((set, get) => ({
  links: [],
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) {
      return;
    }
    set({ links: await loadProviderGearLinks(), hydrated: true });
  },

  persistLink: async (link) => {
    set({ links: await saveProviderGearLink(link) });
  },

  removeLink: async (providerId, localGearId, localGearType) => {
    set({ links: await removeProviderGearLink(providerId, localGearId, localGearType) });
  },

  markLinkStale: async (providerId, localGearId, localGearType, providerGearId) => {
    set({ links: await markProviderGearLinkStale(providerId, localGearId, localGearType, providerGearId) });
  },

  removeLinksForProvider: async (providerId) => {
    set({ links: await removeProviderGearLinksForProvider(providerId) });
  },
}));
