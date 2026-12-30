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

export function resolveLocale(preferences: readonly string[], includeDrafts: boolean): string {
  const available = Object.entries(languages)
    .filter(([, state]) => includeDrafts || state === 'released')
    .map(([tag]) => tag.toLowerCase());
  for (const tag of preferences) {
    const normalized = tag.toLowerCase();
    if (available.some((language) => normalized === language || normalized.startsWith(language + '-'))) {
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

export function createTranslations(locale: string) {
  const instance = createInstance();
  const resources = Object.fromEntries(Object.entries(catalogs).map(([tag, translation]) => [tag, { translation }]));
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
    decimal: (value: number) => decimal.format(value),
  };
}

export type AppLocale = ReturnType<typeof createLocale>;
export const english = createLocale(createTranslations('en'));
