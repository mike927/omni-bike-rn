import { act, renderHook } from '@testing-library/react-native';

import { useWatchHrControls } from '../useWatchHrControls';
import { useHrSourceStore } from '../../../../store/hrSourceStore';
import { useSavedGearStore } from '../../../../store/savedGearStore';
import { useDeviceConnectionStore } from '../../../../store/deviceConnectionStore';

jest.mock('../../../../services/preferences/appPreferencesStorage', () => ({
  loadPrimaryHrSource: jest.fn().mockResolvedValue(null),
  savePrimaryHrSource: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../../../services/gear/gearStorage');

jest.mock('../../../../services/watch/isAppleWatchAvailable', () => ({
  isAppleWatchAvailable: jest.fn().mockReturnValue(true),
}));

function getAppPreferencesMock() {
  return jest.requireMock('../../../../services/preferences/appPreferencesStorage') as {
    loadPrimaryHrSource: jest.Mock;
    savePrimaryHrSource: jest.Mock;
  };
}

function getIsAppleWatchAvailableMock() {
  return (
    jest.requireMock('../../../../services/watch/isAppleWatchAvailable') as {
      isAppleWatchAvailable: jest.Mock;
    }
  ).isAppleWatchAvailable;
}

beforeEach(() => {
  jest.clearAllMocks();
  useHrSourceStore.setState({ primary: null, hydrated: false });
  useSavedGearStore.setState({ savedHrSource: null, hydrated: false });
  useDeviceConnectionStore.setState({ watchAvailability: 'unavailable' });
  getAppPreferencesMock().savePrimaryHrSource.mockResolvedValue(undefined);
  getIsAppleWatchAvailableMock().mockReturnValue(true);
});

describe('useWatchHrControls', () => {
  describe('primary HR source', () => {
    it('calls hrSourceStore.setPrimary when setPrimary is called', async () => {
      const { result } = await renderHook(() => useWatchHrControls());

      await act(async () => {
        await result.current.setPrimary('watch');
      });

      expect(getAppPreferencesMock().savePrimaryHrSource).toHaveBeenCalledWith('watch');
      expect(useHrSourceStore.getState().primary).toBe('watch');
    });

    it('returns empty availableSources when watch unavailable and no strap', async () => {
      getIsAppleWatchAvailableMock().mockReturnValue(false);
      useSavedGearStore.setState({ savedHrSource: null, hydrated: true });
      const { result } = await renderHook(() => useWatchHrControls());
      expect(result.current.availableSources).toEqual([]);
    });

    it('returns availableSources with only watch when watch available and no strap', async () => {
      getIsAppleWatchAvailableMock().mockReturnValue(true);
      useSavedGearStore.setState({ savedHrSource: null, hydrated: true });
      const { result } = await renderHook(() => useWatchHrControls());
      expect(result.current.availableSources).toEqual(['watch']);
    });

    it('returns availableSources with watch and bluetooth when both sources available', async () => {
      getIsAppleWatchAvailableMock().mockReturnValue(true);
      useSavedGearStore.setState({
        savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' },
        hydrated: true,
      });
      const { result } = await renderHook(() => useWatchHrControls());
      expect(result.current.availableSources).toEqual(['watch', 'bluetooth']);
    });
  });

  describe('effectivePrimary', () => {
    it('returns the explicit primary when it is still valid', async () => {
      useHrSourceStore.setState({ primary: 'bluetooth', hydrated: true });
      useSavedGearStore.setState({ savedHrSource: { id: 'hr-1', name: 'Polar H10', type: 'hr' }, hydrated: true });
      const { result } = await renderHook(() => useWatchHrControls());
      expect(result.current.effectivePrimary).toBe('bluetooth');
    });

    it('resolves the availability-ranked default when no primary is set (Watch connected)', async () => {
      useHrSourceStore.setState({ primary: null, hydrated: true });
      useDeviceConnectionStore.setState({ watchAvailability: 'connected' });
      const { result } = await renderHook(() => useWatchHrControls());
      expect(result.current.effectivePrimary).toBe('watch');
    });

    it('resolves to null when no primary is set and the Watch is unavailable with no strap', async () => {
      getIsAppleWatchAvailableMock().mockReturnValue(false);
      useHrSourceStore.setState({ primary: null, hydrated: true });
      useSavedGearStore.setState({ savedHrSource: null, hydrated: true });
      useDeviceConnectionStore.setState({ watchAvailability: 'unavailable' });
      const { result } = await renderHook(() => useWatchHrControls());
      expect(result.current.effectivePrimary).toBeNull();
    });

    it('falls through a stale bluetooth primary when no strap is saved', async () => {
      useHrSourceStore.setState({ primary: 'bluetooth', hydrated: true });
      useSavedGearStore.setState({ savedHrSource: null, hydrated: true });
      useDeviceConnectionStore.setState({ watchAvailability: 'connected' });
      const { result } = await renderHook(() => useWatchHrControls());
      expect(result.current.effectivePrimary).toBe('watch');
    });
  });
});
