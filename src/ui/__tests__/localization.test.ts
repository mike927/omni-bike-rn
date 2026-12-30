import { createLocale, createTranslations, resolveLocale } from '../localization';

describe('resolveLocale', () => {
  test('skips native locale matching when the tag is malformed', () => {
    const supported = jest.spyOn(Intl.NumberFormat, 'supportedLocalesOf');
    try {
      expect(resolveLocale(['pl-invalid!'], true)).toBe('en');
      expect(supported).not.toHaveBeenCalled();
    } finally {
      supported.mockRestore();
    }
  });

  test.each([
    [['fr-CA', 'pl-PL', 'en'], true, 'en'],
    [['en-GB', 'pl-PL'], true, 'en-GB'],
    [['pl-PL', 'en-GB'], false, 'en'],
    [['pl'], false, 'en'],
    [['ja-JP'], true, 'en'],
    [['pl-invalid!', 'en-GB'], true, 'en'],
    [['pl--PL', 'en-GB'], true, 'en'],
    [['pl-PL', 'en-US'], true, 'pl-PL'],
    [['pl-PL-u-hc-h23'], true, 'pl-PL'],
    [[], true, 'en'],
  ] as const)(
    'uses the primary language or English when preferences are %j and drafts enabled is %s',
    (languages, drafts, expected) => {
      expect(resolveLocale(languages, drafts)).toBe(expected);
    },
  );
});

describe('createLocale', () => {
  test.each(['pl-PL', 'en-US'])('rounds cadence up when the reading ends in half an rpm in %s', (tag) => {
    const translations = createTranslations(tag);
    const locale = createLocale(translations);
    expect(locale.integer(80.5)).toBe('81');
  });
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
