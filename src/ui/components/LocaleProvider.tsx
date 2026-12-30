import { useLocales } from 'expo-localization';
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';

import { createTranslations, resolveLocale } from '../localization';

interface LocaleProviderProps {
  readonly children: ReactNode;
  readonly preferences?: readonly string[];
}

export function LocaleProvider({ children, preferences }: LocaleProviderProps) {
  const locales = useLocales();
  const demo = __DEV__ && process.env.EXPO_PUBLIC_DEMO_LANGUAGE;
  const preferred = preferences ?? (demo ? [demo] : locales.map(({ languageTag }) => languageTag));
  const locale = resolveLocale(preferred, __DEV__);
  const [instance] = useState(() => createTranslations(locale));

  useLayoutEffect(() => {
    if (instance.language !== locale) {
      void instance.changeLanguage(locale);
    }
  }, [instance, locale]);

  return <I18nextProvider i18n={instance}>{children}</I18nextProvider>;
}
