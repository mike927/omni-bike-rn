import Storage from 'expo-sqlite/kv-store';
import { renderHook, act, waitFor } from '@testing-library/react-native';

import { useProviderBikeLinking } from '../useProviderBikeLinking';
import { getExportProvider } from '../../../../services/export/exportProviderRegistry';
import { useProviderGearLinkStore } from '../../../../store/providerGearLinkStore';
import type { SavedDevice } from '../../../../types/gear';
import type { LinkedProviderGear, ProviderGearSummary } from '../../../../types/providerGear';

jest.mock('../../../../services/export/exportProviderRegistry');

const mockGetItem = Storage.getItem as jest.Mock;
const mockSetItem = Storage.setItem as jest.Mock;
const mockGetExportProvider = getExportProvider as jest.Mock;

const BIKE: SavedDevice = { id: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E', name: 'Zipro Rave', type: 'bike' };
const PROVIDER_BIKE: ProviderGearSummary = {
  providerId: 'strava',
  gearType: 'bike',
  id: 'b12345678',
  name: 'Rave',
  isPrimary: true,
};
const LINK: LinkedProviderGear = {
  providerId: 'strava',
  localGearId: BIKE.id,
  localGearType: 'bike',
  providerGearId: PROVIDER_BIKE.id,
  providerGearName: PROVIDER_BIKE.name,
  providerGearType: 'bike',
  stale: false,
  lastSyncedAtMs: 1766480000000,
};

async function renderLinking(links: LinkedProviderGear[]) {
  mockGetItem.mockResolvedValue(JSON.stringify(links));
  useProviderGearLinkStore.setState({ links, hydrated: true });
  const view = await renderHook(() => useProviderBikeLinking('strava', BIKE));
  await waitFor(() => expect(view.result.current.availableGear).toEqual([PROVIDER_BIKE]));
  return view;
}

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockSetItem.mockResolvedValue(undefined);
  mockGetExportProvider.mockReturnValue({ listAvailableGear: () => Promise.resolve([PROVIDER_BIKE]) });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useProviderBikeLinking', () => {
  test('reports an unsaved link without a load error when the stored links cannot be read', async () => {
    const { result } = await renderLinking([]);
    await act(() => result.current.selectGear(PROVIDER_BIKE.id));
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));

    const isSaved = await act(() => result.current.confirmSelection());

    expect(isSaved).toBe(false);
    expect(result.current.currentLink).toBeNull();
    expect(result.current.errorMessage).toBeNull();
    expect(result.current.isSaving).toBe(false);
  });

  test('keeps the load error when unlinking also fails', async () => {
    mockGetExportProvider.mockReturnValue({ listAvailableGear: () => Promise.reject(new Error('Strava is down')) });
    mockGetItem.mockResolvedValue(JSON.stringify([LINK]));
    useProviderGearLinkStore.setState({ links: [LINK], hydrated: true });
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.errorMessage).toBe('Strava is down'));
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));

    await act(() => result.current.clearLink());

    expect(result.current.errorMessage).toBe('Strava is down');
  });

  test('keeps the link without a load error when unlinking cannot read the stored links', async () => {
    const { result } = await renderLinking([LINK]);
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));

    const isRemoved = await act(() => result.current.clearLink());

    expect(isRemoved).toBe(false);
    expect(result.current.currentLink).toEqual(LINK);
    expect(result.current.errorMessage).toBeNull();
    expect(result.current.isSaving).toBe(false);
  });
});
