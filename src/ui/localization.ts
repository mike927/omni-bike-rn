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
  for (const tag of preferences) {
    const normalized = tag.toLowerCase();
    const matchesLanguage = (language: string) => normalized === language || normalized.startsWith(language + '-');
    if (available.some(matchesLanguage)) {
      try {
        // An invalid development override must not break the root error screen.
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
    integer: (value: number) => integer.format(value),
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
