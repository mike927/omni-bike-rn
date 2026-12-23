import Storage from 'expo-sqlite/kv-store';

import {
  loadProviderGearLink,
  loadProviderGearLinks,
  markProviderGearLinkStale,
  removeProviderGearLink,
  removeProviderGearLinksForProvider,
  saveProviderGearLink,
} from '../providerGearLinkStorage';
import type { LinkedProviderGear } from '../../../types/providerGear';

const mockGetItem = Storage.getItem as jest.Mock;
const mockSetItem = Storage.setItem as jest.Mock;

const BASE_LINK: LinkedProviderGear = {
  providerId: 'strava',
  localGearId: 'bike-1',
  localGearType: 'bike',
  providerGearId: 'gear-1',
  providerGearName: 'Rave',
  providerGearType: 'bike',
  stale: false,
  lastSyncedAtMs: 123,
};
const OTHER_PROVIDER_LINK: LinkedProviderGear = { ...BASE_LINK, providerId: 'garmin', providerGearId: 'g-2' };

function mockStoredLinks(links: LinkedProviderGear[]): () => LinkedProviderGear[] {
  let stored = JSON.stringify(links);
  mockGetItem.mockImplementation(() => Promise.resolve(stored));
  mockSetItem.mockImplementation((_key: string, value: string) => {
    stored = value;
    return Promise.resolve();
  });
  return () => JSON.parse(stored) as LinkedProviderGear[];
}

beforeEach(() => {
  mockSetItem.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('providerGearLinkStorage', () => {
  it('returns an empty list when nothing is stored', async () => {
    mockGetItem.mockResolvedValue(null);

    await expect(loadProviderGearLinks()).resolves.toEqual([]);
  });

  it('saves a provider gear link', async () => {
    mockGetItem.mockResolvedValue(null);

    await saveProviderGearLink(BASE_LINK);

    expect(mockSetItem).toHaveBeenCalledWith('omni:providerGearLinks', JSON.stringify([BASE_LINK]));
  });

  it('overwrites an existing link for the same provider and local gear', async () => {
    mockGetItem.mockResolvedValue(
      JSON.stringify([
        BASE_LINK,
        {
          ...BASE_LINK,
          providerId: 'other',
          providerGearId: 'gear-2',
        },
      ]),
    );

    await saveProviderGearLink({
      ...BASE_LINK,
      providerGearId: 'gear-9',
      providerGearName: 'Rave 2',
    });

    expect(mockSetItem).toHaveBeenCalledWith(
      'omni:providerGearLinks',
      JSON.stringify([
        {
          ...BASE_LINK,
          providerId: 'other',
          providerGearId: 'gear-2',
        },
        { ...BASE_LINK, providerGearId: 'gear-9', providerGearName: 'Rave 2' },
      ]),
    );
  });

  it('returns a specific link when present', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify([BASE_LINK]));

    await expect(loadProviderGearLink('strava', 'bike-1', 'bike')).resolves.toEqual(BASE_LINK);
  });

  it.each([
    ['nothing is stored', null],
    ['the stored link is stale', JSON.stringify([{ ...BASE_LINK, stale: true }])],
    ['the stored record is unparsable', '[not json'],
  ])('returns no link when %s', async (_condition, stored) => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockGetItem.mockResolvedValue(stored);

    await expect(loadProviderGearLink('strava', 'bike-1', 'bike')).resolves.toBeNull();
  });

  it('rejects instead of reporting no link when the read of a link fails', async () => {
    mockGetItem.mockRejectedValue(new Error('storage failure'));

    await expect(loadProviderGearLink('strava', 'bike-1', 'bike')).rejects.toThrow('storage failure');
  });

  it('marks a stored link as stale', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify([BASE_LINK]));

    await markProviderGearLinkStale('strava', 'bike-1', 'bike');

    expect(mockSetItem).toHaveBeenCalledWith('omni:providerGearLinks', JSON.stringify([{ ...BASE_LINK, stale: true }]));
  });

  it('marks the link stale when it still points at the rejected provider bike', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify([BASE_LINK]));

    await expect(markProviderGearLinkStale('strava', 'bike-1', 'bike', 'gear-1')).resolves.toEqual([
      { ...BASE_LINK, stale: true },
    ]);
  });

  it('leaves a link to another provider bike alone when the previous one was rejected', async () => {
    const relinked = { ...BASE_LINK, providerGearId: 'gear-9', providerGearName: 'Rave 2' };
    mockGetItem.mockResolvedValue(JSON.stringify([relinked]));

    await expect(markProviderGearLinkStale('strava', 'bike-1', 'bike', 'gear-1')).resolves.toEqual([relinked]);
  });

  it('removes a stored link', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify([BASE_LINK]));

    await removeProviderGearLink('strava', 'bike-1', 'bike');

    expect(mockSetItem).toHaveBeenCalledWith('omni:providerGearLinks', JSON.stringify([]));
  });

  it("removes only the given provider's links, persisting the rest", async () => {
    mockGetItem.mockResolvedValue(
      JSON.stringify([BASE_LINK, { ...BASE_LINK, providerId: 'garmin', providerGearId: 'g-2' }]),
    );

    await removeProviderGearLinksForProvider('strava');

    expect(mockSetItem).toHaveBeenCalledWith(
      'omni:providerGearLinks',
      JSON.stringify([{ ...BASE_LINK, providerId: 'garmin', providerGearId: 'g-2' }]),
    );
  });

  it('returns an empty list when storage throws', async () => {
    mockGetItem.mockRejectedValue(new Error('storage failure'));

    await expect(loadProviderGearLinks()).resolves.toEqual([]);
  });

  it.each([
    ['saving a link', () => saveProviderGearLink({ ...BASE_LINK, providerGearId: 'gear-9' })],
    ['removing a link', () => removeProviderGearLink('strava', 'bike-1', 'bike')],
    ['marking a link stale', () => markProviderGearLinkStale('strava', 'bike-1', 'bike')],
    ["removing a provider's links", () => removeProviderGearLinksForProvider('strava')],
  ])('rejects and keeps the stored links when the read fails while %s', async (_action, write) => {
    const links = [BASE_LINK, OTHER_PROVIDER_LINK];
    mockStoredLinks(links);
    mockGetItem.mockRejectedValueOnce(new Error('storage failure'));

    const outcome = await write().then(
      () => 'saved',
      () => 'rejected',
    );

    expect(await loadProviderGearLinks()).toEqual(links);
    expect(outcome).toBe('rejected');
  });

  it('keeps both changes when two writes overlap', async () => {
    const readStoredLinks = mockStoredLinks([BASE_LINK, OTHER_PROVIDER_LINK]);

    const writtenLists = await Promise.all([
      markProviderGearLinkStale('strava', 'bike-1', 'bike'),
      removeProviderGearLinksForProvider('garmin'),
    ]);

    const staleLink = { ...BASE_LINK, stale: true };
    expect(writtenLists).toEqual([[staleLink, OTHER_PROVIDER_LINK], [staleLink]]);
    expect(readStoredLinks()).toEqual([staleLink]);
  });

  it('keeps the newly linked bike when marking the rejected one overlaps the relink', async () => {
    const readStoredLinks = mockStoredLinks([BASE_LINK]);
    const relinked = { ...BASE_LINK, providerGearId: 'gear-9', providerGearName: 'Rave 2' };

    await Promise.all([
      saveProviderGearLink(relinked),
      markProviderGearLinkStale('strava', 'bike-1', 'bike', BASE_LINK.providerGearId),
    ]);

    expect(readStoredLinks()).toEqual([relinked]);
  });

  it.each([
    ['read', () => mockGetItem.mockRejectedValueOnce(new Error('storage failure'))],
    ['store', () => mockSetItem.mockRejectedValueOnce(new Error('storage failure'))],
  ])('stores the next write when the one before it fails to %s the links', async (_step, failOnce) => {
    const readStoredLinks = mockStoredLinks([BASE_LINK, OTHER_PROVIDER_LINK]);
    failOnce();

    const [failedWrite, nextWrite] = await Promise.allSettled([
      markProviderGearLinkStale('strava', 'bike-1', 'bike'),
      removeProviderGearLinksForProvider('garmin'),
    ]);

    expect(failedWrite).toEqual({ status: 'rejected', reason: new Error('storage failure') });
    expect(nextWrite).toEqual({ status: 'fulfilled', value: [BASE_LINK] });
    expect(readStoredLinks()).toEqual([BASE_LINK]);
  });

  it('starts the next write from an empty list when the stored record is unparsable', async () => {
    jest.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    mockGetItem.mockResolvedValue('[not json');

    await saveProviderGearLink(BASE_LINK);

    expect(mockSetItem).toHaveBeenCalledWith('omni:providerGearLinks', JSON.stringify([BASE_LINK]));
  });
});
