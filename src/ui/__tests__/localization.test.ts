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
  ] as const)('matches %j with drafts enabled %s', (languages, drafts, expected) => {
    expect(resolveLocale(languages, drafts)).toBe(expected);
  });
});

describe('createTranslations', () => {
  test('provides the right Polish plural forms before first paint', () => {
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
