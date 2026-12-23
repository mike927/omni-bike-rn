import Storage from 'expo-sqlite/kv-store';
import * as SecureStore from 'expo-secure-store';
import { renderHook, act } from '@testing-library/react-native';

import { useStravaConnection } from '../useStravaConnection';
import { useProviderGearLinkStore } from '../../../../store/providerGearLinkStore';
import { useStravaConnectionStore } from '../../../../store/stravaConnectionStore';
import type { LinkedProviderGear } from '../../../../types/providerGear';

// The real stores and storage over a mocked kv-store, so a failed read travels the
// same path it does on a device.
const mockGetItem = Storage.getItem as jest.Mock;
const mockSetItem = Storage.setItem as jest.Mock;
const mockDeleteSecureItem = SecureStore.deleteItemAsync as jest.Mock;

const ATHLETE = { id: 1, firstName: 'Jane', lastName: 'Rider' };
const LINK: LinkedProviderGear = {
  providerId: 'strava',
  localGearId: '6E400001-B5A3-F393-E0A9-E50E24DCCA9E',
  localGearType: 'bike',
  providerGearId: 'b12345678',
  providerGearName: 'Rave',
  providerGearType: 'bike',
  stale: false,
  lastSyncedAtMs: 1766480000000,
};

let storedLinks: string;

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  storedLinks = JSON.stringify([LINK]);
  mockGetItem.mockImplementation(() => Promise.resolve(storedLinks));
  mockSetItem.mockImplementation((_key: string, value: string) => {
    storedLinks = value;
    return Promise.resolve();
  });
  useStravaConnectionStore.setState({ connected: true, athlete: ATHLETE, hydrated: true });
  useProviderGearLinkStore.setState({ links: [LINK], hydrated: true });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useStravaConnection', () => {
  test('keeps the linked bike when the Strava tokens cannot be removed', async () => {
    const { result } = await renderHook(() => useStravaConnection());
    mockDeleteSecureItem.mockRejectedValueOnce(new Error('keychain failure'));

    const outcome = await act(() => result.current.disconnect());

    expect(outcome.success).toBe(false);
    expect(result.current.isConnected).toBe(true);
    expect(JSON.parse(storedLinks)).toEqual([LINK]);
  });

  test('asks the rider to try again and keeps Disconnect when the stored links cannot be read', async () => {
    const { result } = await renderHook(() => useStravaConnection());
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));

    const outcome = await act(() => result.current.disconnect());

    expect(outcome).toEqual({
      success: false,
      errorMessage: 'Could not finish disconnecting Strava. Please try again.',
    });
    expect(result.current.isConnected).toBe(true);
    expect(result.current.isLoading).toBe(false);
    expect(JSON.parse(storedLinks)).toEqual([LINK]);
  });

  test('disconnects and removes the links when the rider tries again', async () => {
    const { result } = await renderHook(() => useStravaConnection());
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));
    await act(() => result.current.disconnect());

    const outcome = await act(() => result.current.disconnect());

    expect(outcome).toEqual({ success: true });
    expect(result.current.isConnected).toBe(false);
    expect(JSON.parse(storedLinks)).toEqual([]);
  });
});
