import { createTranslations, resolveLocale } from '../localization';

describe('resolveLocale', () => {
  test.each([
    [['fr-CA', 'pl-PL', 'en'], true, 'pl-PL'],
    [['en-GB', 'pl-PL'], true, 'en-GB'],
    [['pl-PL', 'en-GB'], false, 'en-GB'],
    [['pl'], false, 'en'],
    [['ja-JP'], true, 'en'],
    [['pl-invalid!', 'en-GB'], true, 'en-GB'],
    [[], true, 'en'],
  ] as const)(
    'resolves the first available locale when preferences are %j and drafts enabled is %s',
    (languages, drafts, expected) => {
      expect(resolveLocale(languages, drafts)).toBe(expected);
    },
  );
});

describe('createTranslations', () => {
  test('falls back to English when a draft catalog is requested in a release build', () => {
    const translations = createTranslations('pl-PL', false);
    expect(translations.t('preview.open')).toBe('Try the demo');
  });

  test('provides Polish plural forms synchronously when the locale is pl-PL', () => {
    const { t } = createTranslations('pl-PL');
    const counts = [0, 1, 2, 5, 12, 22];
    const labels = counts.map((count) => t('home.rides', { count }));
    expect(labels).toEqual([
      '0 przejazdów',
      '1 przejazd',
      '2 przejazdy',
      '5 przejazdów',
      '12 przejazdów',
      '22 przejazdy',
    ]);
  });
});
