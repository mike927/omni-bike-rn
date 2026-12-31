import Storage from 'expo-sqlite/kv-store';

// Read before first paint, independently of the asynchronous app preferences and ride database.
const LANGUAGE_KEY = 'omni:language';

export function loadLanguage(): string | null {
  try {
    return Storage.getItemSync(LANGUAGE_KEY);
  } catch (error: unknown) {
    console.error('[languageStorage] Failed to read language:', error);
    return null;
  }
}

export function saveLanguage(language: string): void {
  Storage.setItemSync(LANGUAGE_KEY, language);
}
