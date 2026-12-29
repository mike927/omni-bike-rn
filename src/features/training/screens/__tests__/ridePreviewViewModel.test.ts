import { deriveRidePreview, derivePreviewSummary } from '../ridePreviewViewModel';

describe('deriveRidePreview', () => {
  test('opens on a full minute of power when the last 30 seconds start', () => {
    const { view, trend } = deriveRidePreview(0, 'power', false);
    expect(view.timerText).toBe('00:01:30');
    expect(view.featured.value).toBe('186');
    expect(trend).toHaveLength(60);
    expect(trend.at(-1)).toBe(186);
  });
});

describe('derivePreviewSummary', () => {
  test('recaps all two minutes including the sprint when playback ends', () => {
    const summary = derivePreviewSummary();
    expect(summary.elapsed).toBe('00:02:00');
    expect(summary.distance).toBe('0.9');
    expect(summary.analysis.effort[0]?.peakLabel).toBe('272 W');
    expect(summary.analysis.powerTrend).toHaveLength(60);
  });
});
