import Storage from 'expo-sqlite/kv-store';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import type React from 'react';
import { AppState, Linking, type AppStateStatus } from 'react-native';

import { useProviderBikeLinking } from '../useProviderBikeLinking';
import { getExportProvider } from '../../../../services/export/exportProviderRegistry';
import { useProviderGearLinkStore } from '../../../../store/providerGearLinkStore';
import type { SavedDevice } from '../../../../types/gear';
import type { LinkedProviderGear, ProviderGearSummary } from '../../../../types/providerGear';

jest.mock('../../../../services/export/exportProviderRegistry');

// Models expo-router focus: the effect runs while focused, again when its identity changes, and cleans up on blur.
let mockIsFocused = true;
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof React>('react');
  return {
    useFocusEffect: (effect: () => undefined | void | (() => void)) => {
      const isFocused = mockIsFocused;
      useEffect(() => (isFocused ? effect() : undefined), [effect, isFocused]);
    },
  };
});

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
const LOAD_ERROR_COPY = 'Could not load your latest bikes. Open this screen again to retry.';

function storeWrittenLinks(links: LinkedProviderGear[]) {
  let stored = JSON.stringify(links);
  mockGetItem.mockImplementation(() => Promise.resolve(stored));
  mockSetItem.mockImplementation((_key: string, value: string) => {
    stored = value;
    return Promise.resolve();
  });
  useProviderGearLinkStore.setState({ links, hydrated: true });
}

const appStateListeners = new Set<(state: AppStateStatus) => void>();

async function returnToForeground() {
  await act(async () => {
    for (const listener of [...appStateListeners]) {
      listener('background');
      listener('active');
    }
  });
}

async function setFocus(isFocused: boolean, rerender: (props: undefined) => Promise<void>) {
  mockIsFocused = isFocused;
  await rerender(undefined);
}

async function renderLinking(links: LinkedProviderGear[]) {
  mockGetItem.mockResolvedValue(JSON.stringify(links));
  useProviderGearLinkStore.setState({ links, hydrated: true });
  const view = await renderHook(() => useProviderBikeLinking('strava', BIKE));
  await waitFor(() => expect(view.result.current.availableGear).toEqual([PROVIDER_BIKE]));
  return view;
}

beforeEach(() => {
  mockIsFocused = true;
  appStateListeners.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const stateListener = listener as (state: AppStateStatus) => void;
    appStateListeners.add(stateListener);
    return { remove: () => appStateListeners.delete(stateListener) } as unknown as ReturnType<
      typeof AppState.addEventListener
    >;
  });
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
    await waitFor(() => expect(result.current.errorMessage).toBe(LOAD_ERROR_COPY));
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));

    await act(() => result.current.clearLink());

    expect(result.current.errorMessage).toBe(LOAD_ERROR_COPY);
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

    await waitFor(() => expect(result.current.errorMessage).toBe(LOAD_ERROR_COPY));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.status).toBe('not_linked');
  });

  test('keeps reporting no provider bikes when the provider lists none and its site cannot be opened', async () => {
    mockGetExportProvider.mockReturnValue({ listAvailableGear: () => Promise.resolve([]) });
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No browser'));
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.status).toBe('no_provider_gear'));

    const isOpened = await act(() => result.current.openProviderGearManagement());

    expect(isOpened).toBe(false);
    expect(result.current.errorMessage).toBeNull();
    expect(result.current.status).toBe('no_provider_gear');
  });

  test('hides the service error behind plain copy when the list cannot be loaded', async () => {
    const serviceError = new Error('[stravaGearService] Failed to load athlete gear (500): {"message":"error"}');
    mockGetExportProvider.mockReturnValue({ listAvailableGear: () => Promise.reject(serviceError) });
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));

    await waitFor(() => expect(result.current.errorMessage).toBe(LOAD_ERROR_COPY));

    expect(result.current.needsReconnect).toBe(false);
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

  test('replaces the load error with the list when the screen gets focus again', async () => {
    const listAvailableGear = jest
      .fn()
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValue([PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([]);
    const { result, rerender } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.errorMessage).toBe(LOAD_ERROR_COPY));

    await setFocus(false, rerender);
    await setFocus(true, rerender);

    await waitFor(() => expect(result.current.availableGear).toEqual([PROVIDER_BIKE]));
    expect(result.current.errorMessage).toBeNull();
  });

  test('lists a bike created in Strava when the rider returns to the app', async () => {
    const listAvailableGear = jest.fn().mockResolvedValueOnce([]).mockResolvedValue([PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.status).toBe('no_provider_gear'));

    await returnToForeground();

    await waitFor(() => expect(result.current.availableGear).toEqual([PROVIDER_BIKE]));
    expect(result.current.status).toBe('not_linked');
  });

  test('keeps the picked bike and stays ready while the list is refreshed', async () => {
    let resolveRefresh!: (gear: ProviderGearSummary[]) => void;
    const refreshedList = new Promise<ProviderGearSummary[]>((resolve) => {
      resolveRefresh = resolve;
    });
    const bikes = [PROVIDER_BIKE, OTHER_PROVIDER_BIKE];
    const listAvailableGear = jest.fn().mockResolvedValueOnce(bikes).mockReturnValue(refreshedList);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([LINK]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.selectedGearId).toBe(PROVIDER_BIKE.id));
    await act(() => result.current.selectGear(OTHER_PROVIDER_BIKE.id));

    await returnToForeground();
    const isLoadingDuringRefresh = result.current.isLoading;
    await act(async () => resolveRefresh(bikes));

    expect(isLoadingDuringRefresh).toBe(false);
    expect(result.current.selectedGearId).toBe(OTHER_PROVIDER_BIKE.id);
  });

  test('selects the linked bike again when the picked bike is gone after a refresh', async () => {
    const listAvailableGear = jest
      .fn()
      .mockResolvedValueOnce([PROVIDER_BIKE, OTHER_PROVIDER_BIKE])
      .mockResolvedValue([PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([LINK]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.selectedGearId).toBe(PROVIDER_BIKE.id));
    await act(() => result.current.selectGear(OTHER_PROVIDER_BIKE.id));

    await returnToForeground();

    expect(result.current.availableGear).toEqual([PROVIDER_BIKE]);
    expect(result.current.selectedGearId).toBe(PROVIDER_BIKE.id);
  });

  test('keeps the listed bikes next to the error when a refresh fails', async () => {
    const listAvailableGear = jest
      .fn()
      .mockResolvedValueOnce([PROVIDER_BIKE])
      .mockRejectedValue(new Error('Network request failed'));
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.availableGear).toEqual([PROVIDER_BIKE]));

    await returnToForeground();

    expect(result.current.errorMessage).toBe(LOAD_ERROR_COPY);
    expect(result.current.availableGear).toEqual([PROVIDER_BIKE]);
  });

  test('stops reporting no provider bikes when the refresh of an empty list fails', async () => {
    const listAvailableGear = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockRejectedValue(new Error('Network request failed'));
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.status).toBe('no_provider_gear'));

    await returnToForeground();

    expect(result.current.errorMessage).toBe(LOAD_ERROR_COPY);
    expect(result.current.status).toBe('not_linked');
  });

  test('keeps the refreshed list when the first request answers last', async () => {
    let resolveFirstList!: (gear: ProviderGearSummary[]) => void;
    const firstList = new Promise<ProviderGearSummary[]>((resolve) => {
      resolveFirstList = resolve;
    });
    const listAvailableGear = jest.fn().mockReturnValueOnce(firstList).mockResolvedValue([PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));

    await returnToForeground();
    await act(async () => resolveFirstList([]));

    expect(result.current.availableGear).toEqual([PROVIDER_BIKE]);
  });

  test('asks the provider once per return and marks the link once when the linked bike is gone', async () => {
    const listAvailableGear = jest.fn().mockResolvedValue([OTHER_PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([LINK]);
    const { result, rerender } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.status).toBe('stale'));

    await returnToForeground();
    await setFocus(false, rerender);
    await setFocus(true, rerender);
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));

    expect(result.current.currentLink).toEqual(STALE_LINK);
    expect(listAvailableGear).toHaveBeenCalledTimes(3);
    expect(mockSetItem).toHaveBeenCalledTimes(1);
  });

  test('keeps the new link when a refresh finds the old bike gone during the save', async () => {
    let resolveRefresh!: (gear: ProviderGearSummary[]) => void;
    const refreshedList = new Promise<ProviderGearSummary[]>((resolve) => {
      resolveRefresh = resolve;
    });
    const listAvailableGear = jest
      .fn()
      .mockResolvedValueOnce([PROVIDER_BIKE, OTHER_PROVIDER_BIKE])
      .mockReturnValueOnce(refreshedList)
      .mockResolvedValue([OTHER_PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([LINK]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.selectedGearId).toBe(PROVIDER_BIKE.id));
    await act(() => result.current.selectGear(OTHER_PROVIDER_BIKE.id));
    await returnToForeground();

    await act(async () => {
      const confirmation = result.current.confirmSelection();
      resolveRefresh([OTHER_PROVIDER_BIKE]);
      await confirmation;
    });

    expect(result.current.currentLink?.providerGearId).toBe(OTHER_PROVIDER_BIKE.id);
    expect(result.current.status).toBe('linked');
  });

  test('keeps the bike unlinked when a refresh finds it gone during the unlink', async () => {
    let resolveRefresh!: (gear: ProviderGearSummary[]) => void;
    const refreshedList = new Promise<ProviderGearSummary[]>((resolve) => {
      resolveRefresh = resolve;
    });
    const listAvailableGear = jest
      .fn()
      .mockResolvedValueOnce([PROVIDER_BIKE])
      .mockReturnValueOnce(refreshedList)
      .mockResolvedValue([OTHER_PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([LINK]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.selectedGearId).toBe(PROVIDER_BIKE.id));
    await returnToForeground();

    await act(async () => {
      const removal = result.current.clearLink();
      resolveRefresh([OTHER_PROVIDER_BIKE]);
      await removal;
    });

    expect(result.current.currentLink).toBeNull();
  });

  test('keeps asking for a reconnect when the next refresh fails for another reason', async () => {
    const listAvailableGear = jest
      .fn()
      .mockResolvedValueOnce([PROVIDER_BIKE])
      .mockRejectedValueOnce(new Error('Reconnect Strava to refresh bike-linking permissions.'))
      .mockRejectedValue(new Error('Network request failed'));
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.availableGear).toEqual([PROVIDER_BIKE]));

    await returnToForeground();
    await returnToForeground();

    expect(listAvailableGear).toHaveBeenCalledTimes(3);
    expect(result.current.needsReconnect).toBe(true);
  });

  test('asks the provider nothing when the app returns to the foreground on another screen', async () => {
    const listAvailableGear = jest.fn().mockResolvedValue([PROVIDER_BIKE]);
    mockGetExportProvider.mockReturnValue({ listAvailableGear });
    storeWrittenLinks([]);
    const { result, rerender } = await renderHook(() => useProviderBikeLinking('strava', BIKE));
    await waitFor(() => expect(result.current.availableGear).toEqual([PROVIDER_BIKE]));

    await setFocus(false, rerender);
    await returnToForeground();

    expect(listAvailableGear).toHaveBeenCalledTimes(1);
  });

  test('stops loading when the provider does not support bike linking', async () => {
    mockGetExportProvider.mockReturnValue({});
    storeWrittenLinks([]);
    const { result } = await renderHook(() => useProviderBikeLinking('apple_health', BIKE));

    await waitFor(() => expect(result.current.errorMessage).toBe('This provider does not support bike linking.'));

    expect(result.current.isLoading).toBe(false);
    expect(result.current.status).toBe('not_linked');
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
