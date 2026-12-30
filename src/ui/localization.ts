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

function listCatalogTags(includeDrafts: boolean) {
  const tags = Object.keys(catalogs) as (keyof typeof catalogs)[];
  const isAvailable = (tag: keyof typeof catalogs) => includeDrafts || languages[tag] === 'released';
  return tags.filter(isAvailable);
}

export function resolveLocale(preferences: readonly string[], includeDrafts: boolean): string {
  const available = listCatalogTags(includeDrafts).map((tag) => tag.toLowerCase());
  for (const preference of preferences) {
    // Match language, script and region. Hermes can crash on malformed tags before it throws a RangeError.
    const tag = preference.replace(/-u-.*/i, '');
    if (!/^[a-z]{2,3}(?:-[a-z]{4})?(?:-(?:[a-z]{2}|\d{3}))?$/i.test(tag)) {
      continue;
    }
    const normalized = tag.toLowerCase();
    const matchesLanguage = (language: string) => normalized === language || normalized.startsWith(language + '-');
    if (available.some(matchesLanguage)) {
      try {
        const [supported] = Intl.NumberFormat.supportedLocalesOf(tag);
        if (supported) {
          return supported;
        }
      } catch (error) {
        if (!(error instanceof RangeError)) {
          throw error;
        }
      }
    }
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
      return integer.format(rounded);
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
