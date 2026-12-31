import { useAppPreferencesStore } from '../../../store/appPreferencesStore';
import { useLocales } from 'expo-localization';
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';

import { loadLanguage } from '../../../services/preferences/languageStorage';
import { createTranslations, listCatalogTags, resolveLocale } from '../../../ui/localization';

interface LocaleProviderProps {
  readonly children: ReactNode;
  readonly preferences?: readonly string[];
}

export function LocaleProvider({ children, preferences }: LocaleProviderProps) {
  const locales = useLocales();
  const sessionLanguage = useAppPreferencesStore((state) => state.sessionLanguage);
  const [savedLanguage] = useState(loadLanguage);
  const language = sessionLanguage ?? savedLanguage;
  const preferred = preferences ?? locales.map(({ languageTag }) => languageTag);
  const available = listCatalogTags(__DEV__);
  const choice = available.find((tag) => tag === language);
  const locale = choice ?? resolveLocale(preferred, __DEV__);
  const [instance] = useState(() => createTranslations(locale));

  useLayoutEffect(() => {
    if (instance.language !== locale) {
      void instance.changeLanguage(locale);
    }
  }, [instance, locale]);

  return <I18nextProvider i18n={instance}>{children}</I18nextProvider>;
}
