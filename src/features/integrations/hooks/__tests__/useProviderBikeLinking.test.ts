import Storage from 'expo-sqlite/kv-store';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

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
const OTHER_PROVIDER_BIKE: ProviderGearSummary = {
  ...PROVIDER_BIKE,
  id: 'b87654321',
  name: 'Gravel',
  isPrimary: false,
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
const STALE_LINK: LinkedProviderGear = { ...LINK, stale: true };
const NEW_LINK: LinkedProviderGear = {
  ...LINK,
  providerGearId: OTHER_PROVIDER_BIKE.id,
  providerGearName: OTHER_PROVIDER_BIKE.name,
};

function storeWrittenLinks(links: LinkedProviderGear[]) {
  let stored = JSON.stringify(links);
  mockGetItem.mockImplementation(() => Promise.resolve(stored));
  mockSetItem.mockImplementation((_key: string, value: string) => {
    stored = value;
    return Promise.resolve();
  });
  useProviderGearLinkStore.setState({ links, hydrated: true });
}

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

  test('does not report a missing provider bike when the list cannot be loaded', async () => {
    mockGetExportProvider.mockReturnValue({ listAvailableGear: () => Promise.reject(new Error('Strava is down')) });
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));

    await waitFor(() => expect(result.current.errorMessage).toBe('Strava is down'));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.status).toBe('not_linked');
  });

  test('keeps reporting no provider bikes when the provider lists none and its site cannot be opened', async () => {
    mockGetExportProvider.mockReturnValue({ listAvailableGear: () => Promise.resolve([]) });
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No browser'));
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.status).toBe('no_provider_gear'));

    await act(() => result.current.openProviderGearManagement());

    expect(result.current.errorMessage).toBe('No browser');
    expect(result.current.status).toBe('no_provider_gear');
  });

  test('keeps the link unmarked and asks for a reconnect when the provider refuses the bike list', async () => {
    const reconnectError = new Error('Reconnect Strava to refresh bike-linking permissions.');
    mockGetExportProvider.mockReturnValue({ listAvailableGear: () => Promise.reject(reconnectError) });
    storeWrittenLinks([LINK]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));

    await waitFor(() => expect(result.current.needsReconnect).toBe(true));

    expect(result.current.currentLink).toEqual(LINK);
    expect(result.current.status).toBe('linked');
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  test('preselects the linked bike when the provider still lists it', async () => {
    const { result } = await renderLinking([LINK]);

    expect(result.current.selectedGearId).toBe(PROVIDER_BIKE.id);
    expect(result.current.status).toBe('linked');
  });

  test('marks the link stale and asks the provider once when the linked bike is gone', async () => {
    const listAvailableGear = jest.fn(
      () => new Promise<ProviderGearSummary[]>((resolve) => setTimeout(() => resolve([OTHER_PROVIDER_BIKE]), 10)),
    );
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([LINK]);
    const { result, unmount } = await renderHook(() => useProviderBikeLinking('strava', BIKE));

    await waitFor(() => expect(result.current.status).toBe('stale'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    const { availableGear, currentLink, selectedGearId } = result.current;
    await unmount();

    expect(currentLink).toEqual(STALE_LINK);
    expect(availableGear).toEqual([OTHER_PROVIDER_BIKE]);
    expect(selectedGearId).toBeNull();
    expect(listAvailableGear).toHaveBeenCalledTimes(1);
  });

  test('leaves the stored links alone when the missing bike is already marked stale', async () => {
    mockGetExportProvider.mockReturnValue({ listAvailableGear: () => Promise.resolve([OTHER_PROVIDER_BIKE]) });
    storeWrittenLinks([STALE_LINK]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));

    await waitFor(() => expect(result.current.availableGear).toEqual([OTHER_PROVIDER_BIKE]));

    expect(result.current.currentLink).toEqual(STALE_LINK);
    expect(result.current.selectedGearId).toBeNull();
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  test('keeps a new link and its list when the request for the old link answers last', async () => {
    let resolveFirstList!: (gear: ProviderGearSummary[]) => void;
    const firstList = new Promise<ProviderGearSummary[]>((resolve) => {
      resolveFirstList = resolve;
    });
    const listAvailableGear = jest.fn().mockReturnValueOnce(firstList).mockResolvedValue([OTHER_PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([LINK]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));

    await act(() => useProviderGearLinkStore.getState().persistLink(NEW_LINK));
    await act(async () => resolveFirstList([]));

    expect(result.current.currentLink).toEqual(NEW_LINK);
    expect(result.current.availableGear).toEqual([OTHER_PROVIDER_BIKE]);
    expect(result.current.selectedGearId).toBe(OTHER_PROVIDER_BIKE.id);
  });

  test('keeps a new link unmarked when the old request answers before the hook renders that link', async () => {
    let resolveList!: (gear: ProviderGearSummary[]) => void;
    const list = new Promise<ProviderGearSummary[]>((resolve) => {
      resolveList = resolve;
    });
    mockGetExportProvider.mockReturnValue({ listAvailableGear: () => list });
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));

    await act(async () => {
      resolveList([OTHER_PROVIDER_BIKE]);
      storeWrittenLinks([NEW_LINK]);
    });

    expect(result.current.currentLink).toEqual(NEW_LINK);
  });
});
