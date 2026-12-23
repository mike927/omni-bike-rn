import { deriveProfileSummary } from '../settingsViewModel';

const EMPTY_PROFILE = { sex: null, dateOfBirth: null, weightKg: null, heightCm: null, sources: {} };

describe('deriveProfileSummary', () => {
  test('reads "Not set" when every field is empty', () => {
    expect(deriveProfileSummary(EMPTY_PROFILE)).toBe('Not set');
  });

  test('lists only the known fields when the profile is partial', () => {
    expect(deriveProfileSummary({ ...EMPTY_PROFILE, sex: 'female', weightKg: 61.6 })).toBe('Female · 62 kg');
  });
});
