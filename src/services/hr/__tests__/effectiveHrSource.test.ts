import { getEffectiveHrSource } from '../effectiveHrSource';
import { useDeviceConnectionStore } from '../../../store/deviceConnectionStore';
import { useHrSourceStore } from '../../../store/hrSourceStore';
import { useSavedGearStore } from '../../../store/savedGearStore';
import type { SavedDevice } from '../../../types/gear';

jest.mock('../../watch/isAppleWatchAvailable', () => ({
  isAppleWatchAvailable: jest.fn().mockReturnValue(true),
}));

function getIsAppleWatchAvailableMock() {
  return (
    jest.requireMock('../../watch/isAppleWatchAvailable') as {
      isAppleWatchAvailable: jest.Mock;
    }
  ).isAppleWatchAvailable;
}

function setStores(opts: {
  activeHrSource?: 'watch' | 'bluetooth' | null;
  primary?: 'watch' | 'bluetooth' | null;
  watchAvailability?: 'connected' | 'unavailable';
  savedHrSource?: SavedDevice | null;
}) {
  useDeviceConnectionStore.setState({
    activeHrSource: opts.activeHrSource ?? null,
    watchAvailability: opts.watchAvailability ?? 'unavailable',
  });
  useHrSourceStore.setState({ primary: opts.primary ?? null });
  useSavedGearStore.setState({ savedHrSource: opts.savedHrSource ?? null });
}

beforeEach(() => {
  // Default: watch-capable platform (iPhone). Candidacy is platform-based, not
  // gated on live availability — readiness is a separate axis.
  getIsAppleWatchAvailableMock().mockReturnValue(true);
});

describe('getEffectiveHrSource', () => {
  it('returns the session-locked active source when set', () => {
    setStores({ activeHrSource: 'bluetooth', primary: 'watch', watchAvailability: 'connected' });
    expect(getEffectiveHrSource()).toBe('bluetooth');
  });
  it('falls back to the effective primary when no active lock', () => {
    setStores({ activeHrSource: null, primary: 'watch', watchAvailability: 'connected' });
    expect(getEffectiveHrSource()).toBe('watch');
  });
  it('drops a stale bluetooth primary and falls through to watch on a watch-capable platform', () => {
    setStores({ activeHrSource: null, primary: 'bluetooth', watchAvailability: 'unavailable', savedHrSource: null });
    expect(getEffectiveHrSource()).toBe('watch');
  });
  it('returns null when a stale bluetooth primary has no strap and no watch platform', () => {
    getIsAppleWatchAvailableMock().mockReturnValue(false);
    setStores({ activeHrSource: null, primary: 'bluetooth', watchAvailability: 'unavailable', savedHrSource: null });
    expect(getEffectiveHrSource()).toBeNull();
  });
});
