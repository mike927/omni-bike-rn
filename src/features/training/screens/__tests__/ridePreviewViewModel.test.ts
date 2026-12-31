import { createLocale, createTranslations, english } from '../../../../ui/localization';
import { deriveRidePreview, derivePreviewSummary } from '../ridePreviewViewModel';

describe('deriveRidePreview', () => {
  test('preserves sample values when displaying speed and recap in Polish', () => {
    const pl = createLocale(createTranslations('pl-PL'));
    const { view, trend } = deriveRidePreview(pl, 0, 'speed', false);
    expect(view.featured).toMatchObject({ label: 'Prędkość', value: '29,7' });
    expect(trend.at(-1)).toBeCloseTo(29.74);
    const recap = derivePreviewSummary(pl);
    expect(recap.distance).toBe('0,9');
    expect(recap.movingLabel).toBe('2 min');
    expect(recap.analysis.effort[0]).toMatchObject({ label: 'Średnia moc', peakLabel: '272 W' });
  });
  test('preserves the displayed speed when localizing a decimal rounding boundary', () => {
    const translations = createTranslations('pl-PL');
    const polish = createLocale(translations);
    expect(deriveRidePreview(english, 8, 'speed', false).view.featured.value).toBe('35.0');
    expect(deriveRidePreview(polish, 8, 'speed', false).view.featured.value).toBe('35,0');
  });
  test('opens on a full minute of power when the last 30 seconds start', () => {
    const { view, trend } = deriveRidePreview(english, 0, 'power', false);
    expect(view.timerText).toBe('00:01:30');
    expect(view.featured.value).toBe('186');
    expect(trend).toHaveLength(60);
    expect(trend.at(-1)).toBe(186);
  });
});

describe('derivePreviewSummary', () => {
  test('recaps all two minutes including the sprint when playback ends', () => {
    const summary = derivePreviewSummary(english);
    expect(summary.elapsed).toBe('00:02:00');
    expect(summary.distance).toBe('0.9');
    expect(summary.analysis.effort[0]?.peakLabel).toBe('272 W');
    expect(summary.analysis.powerTrend).toHaveLength(60);
  });
});
