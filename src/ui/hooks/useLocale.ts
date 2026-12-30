import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { createLocale } from '../localization';

export function useLocale() {
  const { i18n } = useTranslation();
  return useMemo(() => createLocale(i18n), [i18n]);
}
