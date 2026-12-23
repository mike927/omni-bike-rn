import Storage from 'expo-sqlite/kv-store';

const STORAGE_KEY = 'omni:appleHealthConnected';

export async function loadAppleHealthConnected(): Promise<boolean> {
  try {
    const raw = await Storage.getItem(STORAGE_KEY);
    return raw === 'true';
  } catch (error: unknown) {
    console.error('[appleHealthConnectionStorage] Failed to load connection flag:', error);
    return false;
  }
}

export async function saveAppleHealthConnected(connected: boolean): Promise<void> {
  await Storage.setItem(STORAGE_KEY, connected ? 'true' : 'false');
}
