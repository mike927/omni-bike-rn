import {
  deriveProfileView,
  deriveSyncFeedback,
  deriveSyncSetupHelp,
  parseBirthDate,
  parsePositiveNumber,
} from '../userProfileViewModel';
import { EMPTY_USER_PROFILE, type UserProfile } from '../../../../types/userProfile';

const NOW = Date.parse('2026-06-05T00:00:00Z');
const full: UserProfile = { sex: 'male', dateOfBirth: '1990-04-12', weightKg: 75, heightCm: 178, sources: {} };

describe('deriveProfileView', () => {
  it('renders all-dash stats and "Set up" accuracy for an empty profile', () => {
    const vm = deriveProfileView(EMPTY_USER_PROFILE, NOW);
    expect(vm.stats.map((s) => s.value)).toEqual(['—', '—', '—', '—']);
    expect(vm.accuracy.label).toBe('Set up');
    expect(vm.accuracy.tone).toBe('inactive');
  });

  it('computes floored age and "Best" accuracy when all four fields are present', () => {
    const vm = deriveProfileView(full, NOW);
    expect(vm.stats.find((s) => s.key === 'sex')?.value).toBe('Male');
    expect(vm.stats.find((s) => s.key === 'age')?.value).toBe('36');
    expect(vm.stats.find((s) => s.key === 'weight')?.value).toBe('75');
    expect(vm.stats.find((s) => s.key === 'height')?.value).toBe('178');
    expect(vm.accuracy.label).toBe('Best');
    expect(vm.accuracy.tone).toBe('good');
  });

  it('returns "Good"/working when Keytel inputs are present but height is missing', () => {
    const vm = deriveProfileView({ ...full, heightCm: null }, NOW);
    expect(vm.accuracy.label).toBe('Good');
    expect(vm.accuracy.tone).toBe('working');
  });
});

describe('parsePositiveNumber', () => {
  test('returns the number when the draft holds one with spaces around it', () => {
    expect(parsePositiveNumber(' 75.5 ')).toBe(75.5);
  });

  test('returns the number when the decimal separator is a comma', () => {
    expect(parsePositiveNumber('75,5')).toBe(75.5);
  });

  test.each(['', '  ', '0', '-3', 'abc', '1,234,5'])('returns null when the draft is "%s"', (draft) => {
    expect(parsePositiveNumber(draft)).toBeNull();
  });
});

describe('parseBirthDate', () => {
  test('returns the trimmed date when the draft is a yyyy-mm-dd date', () => {
    expect(parseBirthDate(' 1990-05-12 ', NOW)).toBe('1990-05-12');
  });

  test('returns null when the date is in the future', () => {
    expect(parseBirthDate('2026-06-06', NOW)).toBeNull();
  });

  test.each(['', '1990', '12-05-1990', '1990-13-40'])('returns null when the draft is "%s"', (draft) => {
    expect(parseBirthDate(draft, NOW)).toBeNull();
  });
});

describe('deriveSyncSetupHelp', () => {
  test('names every source the rider can connect when there is more than one', () => {
    expect(deriveSyncSetupHelp(['apple-health', 'strava'])).toContain('Connect Apple Health or Strava in Settings');
  });

  test('asks for manual entry when no source is available', () => {
    expect(deriveSyncSetupHelp([])).toBe('Fill in the fields below manually.');
  });
});

describe('deriveSyncFeedback', () => {
  test('returns nothing when no sync has run', () => {
    expect(deriveSyncFeedback({ kind: 'idle' })).toBeNull();
  });

  test.each([
    [0, 'Strava returned no profile data.'],
    [1, 'Updated 1 field from Strava.'],
    [2, 'Updated 2 fields from Strava.'],
  ])('counts the fields when a sync returned %i', (fieldCount, message) => {
    expect(deriveSyncFeedback({ kind: 'success', source: 'strava', fieldCount })).toEqual({ tone: 'success', message });
  });
});
