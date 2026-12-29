import { TrainingPhase } from '../../../../types/training';
import { deriveHeader, deriveHrChip, deriveRideHero, shouldShowRidePreview } from '../homeViewModel';

const base = {
  phase: TrainingPhase.Idle,
  hasSavedBike: true,
  bikeConnected: true,
  reconnecting: false,
  bikeName: 'KICKR Bike',
  startWaitsInTraining: false,
};

describe('deriveRideHero', () => {
  it('resume when a session is active', () => {
    const hero = deriveRideHero({ ...base, phase: TrainingPhase.Active });
    expect(hero).toMatchObject({ variant: 'primary', title: 'Resume Ride', disabled: false, route: '/training' });
  });

  it('resume when a session is paused', () => {
    expect(deriveRideHero({ ...base, phase: TrainingPhase.Paused }).title).toBe('Resume Ride');
  });

  it('setup when no bike is saved', () => {
    const hero = deriveRideHero({ ...base, hasSavedBike: false, bikeConnected: false });
    expect(hero).toMatchObject({
      variant: 'setup',
      title: 'Set up your Smart Bike',
      route: '/gear-setup',
      disabled: false,
    });
  });

  it('start (enabled) when bike connected and idle', () => {
    const hero = deriveRideHero(base);
    expect(hero).toMatchObject({ variant: 'primary', title: 'Start Ride', disabled: false, route: '/training' });
    expect(hero.note).toBeNull();
  });

  it('start (disabled) when bike saved but not connected', () => {
    const hero = deriveRideHero({ ...base, bikeConnected: false, reconnecting: true });
    expect(hero).toMatchObject({ variant: 'primary', title: 'Start Ride', disabled: true, route: null });
    expect(hero.note).toBe('Reconnecting KICKR Bike…');
  });

  it('points to Training when a ride waits there', () => {
    expect(deriveRideHero({ ...base, startWaitsInTraining: true }).note).toBe('Open Training to start the ride.');
  });
});

describe('deriveHeader', () => {
  it('setup tone when no bike saved', () => {
    expect(deriveHeader({ hasSavedBike: false, bikeConnected: false })).toMatchObject({
      greeting: "Let's get set up",
    });
  });

  it('ready tone when gear connected', () => {
    expect(deriveHeader({ hasSavedBike: true, bikeConnected: true }).greeting).toBe('Ready to ride?');
  });
});

describe('deriveHrChip', () => {
  const statuses = { bluetoothStatus: 'ready', watchStatus: 'watchAvailable' } as const;

  it('shows the Apple Watch when it is the source, even with a strap saved', () => {
    expect(deriveHrChip({ ...statuses, effectivePrimary: 'watch', savedHrName: 'Polar H10' })).toEqual({
      source: 'watch',
      icon: 'watch-outline',
      name: 'Apple Watch',
      status: 'watchAvailable',
      muted: false,
    });
  });

  it('shows the saved strap when it is the source', () => {
    expect(deriveHrChip({ ...statuses, effectivePrimary: 'bluetooth', savedHrName: 'Polar H10' })).toEqual({
      source: 'bluetooth',
      icon: 'heart-outline',
      name: 'Polar H10',
      status: 'ready',
      muted: false,
    });
  });

  it('shows a muted placeholder when no source is set up', () => {
    for (const input of [
      { ...statuses, effectivePrimary: null, savedHrName: null },
      { ...statuses, effectivePrimary: 'bluetooth', savedHrName: null },
    ] as const) {
      expect(deriveHrChip(input)).toMatchObject({
        source: 'none',
        name: 'No sensor yet',
        status: 'notSetUp',
        muted: true,
      });
    }
  });
});

describe('shouldShowRidePreview', () => {
  const firstRide = {
    phase: TrainingPhase.Idle,
    isGearLoaded: true,
    hasSavedBike: false,
    hasEmptyHistory: true,
    hasInterruptedRide: false,
    hasPendingStart: false,
  };

  test('shows the demo when a new rider has no bike or rides', () => {
    expect(shouldShowRidePreview(firstRide)).toBe(true);
  });

  test.each([
    ['gear is loading', { isGearLoaded: false }],
    ['a bike is saved', { hasSavedBike: true }],
    ['empty history is unconfirmed', { hasEmptyHistory: false }],
    ['a ride can be recovered', { hasInterruptedRide: true }],
    ['a start is pending', { hasPendingStart: true }],
    ['a ride is active', { phase: TrainingPhase.Active }],
    ['a ride is paused', { phase: TrainingPhase.Paused }],
    ['a ride is finishing', { phase: TrainingPhase.Finished }],
  ] as const)('hides the demo when %s', (_condition, change) => {
    const input = { ...firstRide, ...change };
    expect(shouldShowRidePreview(input)).toBe(false);
  });
});
