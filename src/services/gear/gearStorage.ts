import Storage from 'expo-sqlite/kv-store';

import type { SavedDevice, SavedGear } from '../../types/gear';

const STORAGE_KEY = 'omni:savedGear';

const DEFAULT_GEAR: SavedGear = {
  savedBike: null,
  savedHrSource: null,
};

export async function loadSavedGear(): Promise<SavedGear> {
  try {
    return parseSavedGear(await Storage.getItem(STORAGE_KEY));
  } catch (error: unknown) {
    console.error('[gearStorage] Failed to load saved gear:', error);
    return { ...DEFAULT_GEAR };
  }
}

function parseSavedGear(raw: string | null): SavedGear {
  if (!raw) {
    return { ...DEFAULT_GEAR };
  }
  try {
    return { ...DEFAULT_GEAR, ...(JSON.parse(raw) as Partial<SavedGear>) };
  } catch (error: unknown) {
    // A corrupt record reads as defaults everywhere, so there is nothing left to keep.
    console.error('[gearStorage] Stored gear is unparsable:', error);
    return { ...DEFAULT_GEAR };
  }
}

// Unlike `loadSavedGear`, a failed read throws: defaults written back here would erase the other saved device.
async function updateSavedGear(patch: Partial<SavedGear>): Promise<void> {
  const current = parseSavedGear(await Storage.getItem(STORAGE_KEY));
  const next: SavedGear = { ...current, ...patch };
  await Storage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export async function saveBikeDevice(device: SavedDevice): Promise<void> {
  await updateSavedGear({ savedBike: device });
}

export async function saveHrDevice(device: SavedDevice): Promise<void> {
  await updateSavedGear({ savedHrSource: device });
}

export async function removeBikeDevice(): Promise<void> {
  await updateSavedGear({ savedBike: null });
}

export async function removeHrDevice(): Promise<void> {
  await updateSavedGear({ savedHrSource: null });
}
