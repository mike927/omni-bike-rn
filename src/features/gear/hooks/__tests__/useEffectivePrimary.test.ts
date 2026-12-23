import { renderHook } from '@testing-library/react-native';

import { isAppleWatchAvailable } from '../../../../services/watch/isAppleWatchAvailable';
import { useHrSourceStore } from '../../../../store/hrSourceStore';
import { useSavedGearStore } from '../../../../store/savedGearStore';
import type { SavedDevice } from '../../../../types/gear';
import { useEffectivePrimary } from '../useEffectivePrimary';

jest.mock('../../../../services/watch/isAppleWatchAvailable', () => ({
  isAppleWatchAvailable: jest.fn(),
}));

const mockIsAppleWatchAvailable = isAppleWatchAvailable as jest.Mock;
const STRAP: SavedDevice = { id: 'hr-1', name: 'Polar H10', type: 'hr' };

async function renderPrimary() {
  const { result } = await renderHook(() => useEffectivePrimary());
  return result.current;
}

beforeEach(() => {
  mockIsAppleWatchAvailable.mockReturnValue(true);
  useHrSourceStore.setState({ primary: null });
  useSavedGearStore.setState({ savedHrSource: null });
});

describe('useEffectivePrimary', () => {
  test('returns the chosen source when its strap is saved', async () => {
    useHrSourceStore.setState({ primary: 'bluetooth' });
    useSavedGearStore.setState({ savedHrSource: STRAP });

    expect(await renderPrimary()).toBe('bluetooth');
  });

  // Candidacy is platform-based: null here would show "nothing selected" and never start the Watch.
  test('defaults to the Watch when the platform supports it and the companion is unavailable', async () => {
    expect(await renderPrimary()).toBe('watch');
  });

  test('returns null when there is no Watch platform and no saved strap', async () => {
    mockIsAppleWatchAvailable.mockReturnValue(false);

    expect(await renderPrimary()).toBeNull();
  });

  test('falls back to the strap when there is no Watch platform', async () => {
    mockIsAppleWatchAvailable.mockReturnValue(false);
    useSavedGearStore.setState({ savedHrSource: STRAP });

    expect(await renderPrimary()).toBe('bluetooth');
  });
});
