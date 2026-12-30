import { useLocales } from 'expo-localization';
import { createContext, type ReactNode, useLayoutEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';

import { loadLanguage, saveLanguage } from '../../../services/preferences/languageStorage';
import { createTranslations, listCatalogTags, resolveLocale } from '../../../ui/localization';

export const LanguageChoiceContext = createContext<((tag: string) => void) | null>(null);

interface LocaleProviderProps {
  readonly children: ReactNode;
  readonly preferences?: readonly string[];
}

export function LocaleProvider({ children, preferences }: LocaleProviderProps) {
  const locales = useLocales();
  const [language, setLanguage] = useState(loadLanguage);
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

  function selectLanguage(tag: string) {
    setLanguage(tag);
    try {
      saveLanguage(tag);
    } catch (error: unknown) {
      console.error('[LocaleProvider] Failed to save language:', error);
    }
  }

  return (
    <LanguageChoiceContext.Provider value={selectLanguage}>
      <I18nextProvider i18n={instance}>{children}</I18nextProvider>
    </LanguageChoiceContext.Provider>
  );
}
