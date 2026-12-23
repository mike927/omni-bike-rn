import Storage from 'expo-sqlite/kv-store';

import { useProviderGearLinkStore } from '../providerGearLinkStore';
import type { LinkedProviderGear } from '../../types/providerGear';

// The real storage over a mocked kv-store: what the store shows after a write depends on how the storage reads.
const mockGetItem = Storage.getItem as jest.Mock;
const mockSetItem = Storage.setItem as jest.Mock;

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
const RELINKED: LinkedProviderGear = { ...LINK, providerGearId: 'b87654321', providerGearName: 'Rave 2' };
const OTHER_PROVIDER_LINK: LinkedProviderGear = { ...LINK, providerId: 'garmin', providerGearId: 'g-2' };

let storedLinks: string;

beforeEach(() => {
  storedLinks = JSON.stringify([LINK, OTHER_PROVIDER_LINK]);
  mockGetItem.mockImplementation(() => Promise.resolve(storedLinks));
  mockSetItem.mockImplementation((_key: string, value: string) => {
    storedLinks = value;
    return Promise.resolve();
  });
  useProviderGearLinkStore.setState({ links: [], hydrated: false });
});

describe('useProviderGearLinkStore', () => {
  test('hydrates links from storage once', async () => {
    await useProviderGearLinkStore.getState().hydrate();
    await useProviderGearLinkStore.getState().hydrate();

    expect(useProviderGearLinkStore.getState().links).toEqual([LINK, OTHER_PROVIDER_LINK]);
    expect(useProviderGearLinkStore.getState().hydrated).toBe(true);
    expect(mockGetItem).toHaveBeenCalledTimes(1);
  });

  test.each([
    {
      action: 'persistLink',
      write: () => useProviderGearLinkStore.getState().persistLink(RELINKED),
      written: [OTHER_PROVIDER_LINK, RELINKED],
    },
    {
      action: 'removeLink',
      write: () => useProviderGearLinkStore.getState().removeLink('strava', LINK.localGearId, 'bike'),
      written: [OTHER_PROVIDER_LINK],
    },
    {
      action: 'markLinkStale',
      write: () =>
        useProviderGearLinkStore.getState().markLinkStale('strava', LINK.localGearId, 'bike', LINK.providerGearId),
      written: [{ ...LINK, stale: true }, OTHER_PROVIDER_LINK],
    },
    {
      action: 'removeLinksForProvider',
      write: () => useProviderGearLinkStore.getState().removeLinksForProvider('strava'),
      written: [OTHER_PROVIDER_LINK],
    },
  ])('shows the links it wrote when the next read fails after $action', async ({ write, written }) => {
    mockGetItem.mockResolvedValueOnce(storedLinks).mockRejectedValue(new Error('storage failure'));

    await write();

    expect(useProviderGearLinkStore.getState().links).toEqual(written);
    expect(JSON.parse(storedLinks)).toEqual(written);
  });

  test('shows the last stored links when two writes overlap', async () => {
    const { markLinkStale, removeLinksForProvider } = useProviderGearLinkStore.getState();

    await Promise.all([
      removeLinksForProvider('garmin'),
      markLinkStale('strava', LINK.localGearId, 'bike', LINK.providerGearId),
    ]);

    const staleLink = { ...LINK, stale: true };
    expect(useProviderGearLinkStore.getState().links).toEqual([staleLink]);
    expect(JSON.parse(storedLinks)).toEqual([staleLink]);
  });

  test('keeps the links it shows when a write is rejected', async () => {
    useProviderGearLinkStore.setState({ links: [LINK, OTHER_PROVIDER_LINK], hydrated: true });
    mockSetItem.mockRejectedValue(new Error('storage failure'));

    await expect(useProviderGearLinkStore.getState().persistLink(RELINKED)).rejects.toThrow('storage failure');

    expect(useProviderGearLinkStore.getState().links).toEqual([LINK, OTHER_PROVIDER_LINK]);
  });
});
