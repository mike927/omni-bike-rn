import { useContext } from 'react';
import { useTranslation } from 'react-i18next';

import languages from '../../../../locales/manifest.json';
import { listCatalogTags } from '../../../ui/localization';
import { LanguageChoiceContext } from './LocaleProvider';
import { SectionLabel } from './SectionLabel';
import { SegmentedChoice } from './SegmentedChoice';

const options = listCatalogTags(__DEV__);

export function LanguageSelector() {
  const { t, i18n } = useTranslation();
  const selectLanguage = useContext(LanguageChoiceContext);
  if (!selectLanguage || options.length < 2) {
    return null;
  }
  const label = t('settings.language');
  return (
    <>
      <SectionLabel title={label} />
      <SegmentedChoice
        label={label}
        options={options}
        value={i18n.resolvedLanguage ?? null}
        getLabel={(tag) => languages[tag].name}
        onChange={selectLanguage}
      />
    </>
  );
}
