import {
  countReady,
  deriveOnboardingRow,
  deriveOnboardingRows,
  type OnboardingRowInputs,
} from '../onboardingViewModel';

const baseInputs: OnboardingRowInputs = {
  savedBikeName: null,
  bikeStatus: 'notSetUp',
  effectiveHrSource: null,
  watchStatus: 'unavailable',
  savedStrapName: null,
  strapStatus: 'notSetUp',
  appleHealth: { status: 'notConnected', hint: null },
  profileAccuracy: { label: 'Set up', tone: 'inactive', caption: 'Add sex, birth date & weight for HR calories' },
};

describe('onboardingViewModel', () => {
  it('ios rows: bike, hr / health, profile', () => {
    expect(deriveOnboardingRows({ watchSupported: true, appleHealthSupported: true })).toEqual([
      { title: 'Ride', rows: ['bike', 'hr'] },
      { title: 'Calories & history', rows: ['health', 'profile'] },
    ]);
  });

  it('android rows: bike, hr / profile', () => {
    expect(deriveOnboardingRows({ watchSupported: false, appleHealthSupported: false })).toEqual([
      { title: 'Ride', rows: ['bike', 'hr'] },
      { title: 'Calories & history', rows: ['profile'] },
    ]);
  });

  it('bike not set up', () => {
    expect(deriveOnboardingRow('bike', baseInputs)).toEqual({
      id: 'bike',
      icon: 'bike',
      name: 'Smart Bike',
      kind: 'Live power, speed and cadence',
      pill: { kind: 'device', status: 'notSetUp' },
      ready: false,
    });
  });

  it('saved bike shows its name and live status, ready even when unavailable', () => {
    const row = deriveOnboardingRow('bike', {
      ...baseInputs,
      savedBikeName: 'KICKR CORE 5A1F',
      bikeStatus: 'unavailable',
    });
    expect(row).toMatchObject({
      name: 'KICKR CORE 5A1F',
      kind: 'Smart Bike',
      pill: { kind: 'device', status: 'unavailable' },
      ready: true,
    });
  });

  it('ios watch unavailable reads as not set up', () => {
    const row = deriveOnboardingRow('hr', { ...baseInputs, effectiveHrSource: 'watch', watchStatus: 'unavailable' });
    expect(row).toMatchObject({
      icon: 'heart',
      name: 'Heart rate',
      kind: 'Apple Watch or Bluetooth sensor',
      pill: { kind: 'device', status: 'notSetUp' },
      ready: false,
    });
  });

  it('watch with readiness shows the watch', () => {
    for (const status of ['watchAvailable', 'openWatch', 'watchSetup'] as const) {
      expect(
        deriveOnboardingRow('hr', { ...baseInputs, effectiveHrSource: 'watch', watchStatus: status }),
      ).toMatchObject({
        icon: 'watch',
        name: 'Apple Watch',
        kind: 'Heart rate · Selected',
        pill: { kind: 'device', status },
        ready: true,
      });
    }
  });

  it('strap as effective source counts even when disconnected', () => {
    expect(
      deriveOnboardingRow('hr', {
        ...baseInputs,
        effectiveHrSource: 'bluetooth',
        savedStrapName: 'Polar H10 8C2D1E',
        strapStatus: 'unavailable',
      }),
    ).toMatchObject({
      icon: 'heart',
      name: 'Polar H10 8C2D1E',
      kind: 'Heart rate · Selected',
      pill: { kind: 'device', status: 'unavailable' },
      ready: true,
    });
  });

  it('android with no source', () => {
    expect(deriveOnboardingRow('hr', baseInputs)).toMatchObject({
      name: 'Heart rate',
      kind: 'Bluetooth sensor',
      pill: { kind: 'device', status: 'notSetUp' },
      ready: false,
    });
  });

  it('apple health', () => {
    expect(deriveOnboardingRow('health', baseInputs)).toMatchObject({
      icon: 'fitness',
      name: 'Apple Health',
      kind: 'Save rides as workouts',
      pill: { kind: 'tone', tone: 'inactive', label: 'Not connected' },
      ready: false,
    });
    expect(
      deriveOnboardingRow('health', { ...baseInputs, appleHealth: { status: 'connected', hint: null } }),
    ).toMatchObject({
      kind: 'Rides are saved as workouts',
      pill: { kind: 'tone', tone: 'good', label: 'Connected' },
      ready: true,
    });
  });

  it('apple health with missing write access asks for a step and is not ready', () => {
    const appleHealth = { status: 'accessNeeded', hint: 'Turn on Heart Rate in Health' } as const;
    expect(deriveOnboardingRow('health', { ...baseInputs, appleHealth })).toMatchObject({
      kind: 'Turn on Heart Rate in Health',
      pill: { kind: 'tone', tone: 'action', label: 'Access needed' },
      ready: false,
    });
  });

  it('profile uses the accuracy label, caption and tone; Good counts', () => {
    const good = { label: 'Good', tone: 'working', caption: 'Add height for resting-calorie accuracy' } as const;
    expect(deriveOnboardingRow('profile', { ...baseInputs, profileAccuracy: good })).toEqual({
      id: 'profile',
      icon: 'person',
      name: 'Body profile',
      kind: good.caption,
      pill: { kind: 'tone', tone: 'working', label: 'Good' },
      ready: true,
    });
    expect(deriveOnboardingRow('profile', baseInputs).ready).toBe(false);
  });

  it('countReady', () => {
    const rows = (['bike', 'hr', 'health', 'profile'] as const).map((id) =>
      deriveOnboardingRow(id, { ...baseInputs, savedBikeName: 'K', bikeStatus: 'ready' }),
    );
    expect(countReady(rows)).toEqual({ ready: 1, total: 4 });
  });
});
