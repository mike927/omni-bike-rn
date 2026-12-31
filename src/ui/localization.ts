import 'intl-pluralrules';
import { createInstance, type i18n } from 'i18next';

import en from '../../locales/en.json';
import pl from '../../locales/pl.json';
import languages from '../../locales/manifest.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
    strictKeyChecks: true;
  }
}

const catalogs = { en, pl } satisfies Record<keyof typeof languages, object>;

export function listCatalogTags(includeDrafts: boolean) {
  const tags = Object.keys(catalogs) as (keyof typeof catalogs)[];
  const isAvailable = (tag: keyof typeof catalogs) => includeDrafts || languages[tag].state === 'released';
  return tags.filter(isAvailable);
}

export function resolveLocale(preferences: readonly string[], includeDrafts: boolean): string {
  const available = listCatalogTags(includeDrafts);
  const primary = preferences[0] ?? 'en';
  const parts = primary.toLowerCase().split('-');
  const isInvalid = (part: string) => !/^[a-z0-9]+$/.test(part);
  if (parts.some(isInvalid)) {
    return 'en';
  }
  // Pass only registered catalogs to Hermes Intl. Try an exact tag before its parent.
  while (parts.length > 0) {
    const candidate = parts.join('-');
    const matchesCandidate = (tag: string) => tag.toLowerCase() === candidate;
    const match = available.find(matchesCandidate);
    if (match) {
      return match;
    }
    parts.pop();
  }
  return 'en';
}

export function createTranslations(locale: string, includeDrafts = __DEV__) {
  const instance = createInstance();
  const entries = listCatalogTags(includeDrafts).map((tag) => [tag, { translation: catalogs[tag] }]);
  const resources = Object.fromEntries(entries);
  void instance.init({
    resources,
    lng: locale,
    fallbackLng: 'en',
    initAsync: false,
    interpolation: { escapeValue: false },
  });
  return instance;
}

export function createLocale(instance: i18n) {
  const language = instance.language;
  const integer = new Intl.NumberFormat(language, { useGrouping: false, maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(language, {
    useGrouping: false,
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return {
    language,
    t: instance.getFixedT(language),
    integer: (value: number) => {
      // Hermes Intl can round half-rpm readings to even.
      const rounded = Math.round(value);
      const reading = rounded === 0 ? 0 : rounded;
      return integer.format(reading);
    },
    decimal: (value: number) => {
      // Preserve toFixed rounding at boundaries such as 18.45 km before localizing the digits.
      const fixed = value.toFixed(1);
      const rounded = Number(fixed);
      return decimal.format(rounded);
    },
  };
}

export type AppLocale = ReturnType<typeof createLocale>;
// Live training and saved summaries stay in the same locale as History until their migration.
export const englishTranslations = createTranslations('en-US');
export const english = createLocale(englishTranslations);
