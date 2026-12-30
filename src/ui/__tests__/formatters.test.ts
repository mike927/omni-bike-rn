import {
  formatCompactDuration,
  formatDistanceKm,
  formatDistanceKmShort,
  formatRideLine,
  formatDuration,
  formatShortDate,
} from '../formatters';

describe('formatShortDate', () => {
  it('formats a timestamp as weekday, month, and day', () => {
    // 2021-01-01 was a Friday.
    expect(formatShortDate(new Date(2021, 0, 1).getTime())).toBe('Fri, Jan 1');
  });
});

describe('formatDuration', () => {
  it('pads short durations', () => {
    expect(formatDuration(9)).toBe('00:00:09');
  });

  it('formats durations over an hour', () => {
    expect(formatDuration(3671)).toBe('01:01:11');
  });
});

describe('formatCompactDuration', () => {
  it('shows only minutes under an hour', () => {
    expect(formatCompactDuration(2280)).toBe('38m');
  });

  it('shows hours and minutes over an hour', () => {
    expect(formatCompactDuration(3720)).toBe('1h 2m');
  });

  it('drops a zero minute remainder on whole hours', () => {
    expect(formatCompactDuration(3600)).toBe('1h');
  });

  it('rounds sub-minute durations down to whole minutes', () => {
    expect(formatCompactDuration(59)).toBe('0m');
  });

  it('aggregates multi-hour totals', () => {
    expect(formatCompactDuration(34800)).toBe('9h 40m');
  });
});

describe('formatDistanceKmShort', () => {
  test('keeps the existing History distance when a reading is near a rounding boundary', () => {
    expect(formatDistanceKmShort(18450)).toBe('18.4 km');
  });

  it('formats meters as one-decimal kilometers', () => {
    expect(formatDistanceKmShort(18400)).toBe('18.4 km');
  });

  it('keeps a trailing zero', () => {
    expect(formatDistanceKmShort(1000)).toBe('1.0 km');
  });
});

describe('formatRideLine', () => {
  it('joins distance, duration and energy on one line', () => {
    expect(formatRideLine({ totalDistanceMeters: 18400, elapsedSeconds: 3720, totalCaloriesKcal: 511.6 })).toBe(
      '18.4 km · 1h 2m · 512 kcal',
    );
  });
});

describe('formatDistanceKm', () => {
  it('formats meters as kilometers', () => {
    expect(formatDistanceKm(2450)).toBe('2.45 km');
  });
});
