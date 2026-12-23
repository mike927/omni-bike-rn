import Storage from 'expo-sqlite/kv-store';

import type { GearType } from '../../types/gear';
import type { LinkedProviderGear } from '../../types/providerGear';

const STORAGE_KEY = 'omni:providerGearLinks';

export async function loadProviderGearLinks(): Promise<LinkedProviderGear[]> {
  try {
    return await readProviderGearLinks();
  } catch (error: unknown) {
    console.error('[providerGearLinkStorage] Failed to load provider gear links:', error);
    return [];
  }
}

async function readProviderGearLinks(): Promise<LinkedProviderGear[]> {
  const raw = await Storage.getItem(STORAGE_KEY);
  return parseProviderGearLinks(raw);
}

function parseProviderGearLinks(raw: string | null): LinkedProviderGear[] {
  if (!raw) {
    return [];
  }
  try {
    return JSON.parse(raw) as LinkedProviderGear[];
  } catch (error: unknown) {
    // A corrupt record reads as an empty list everywhere, so there is nothing left to keep.
    console.error('[providerGearLinkStorage] Stored provider gear links are unparsable:', error);
    return [];
  }
}

// Each update reads the list the previous one stored. This holds only while every write goes through `updateProviderGearLinks`.
let lastUpdate: Promise<unknown> = Promise.resolve();

function updateProviderGearLinks(
  update: (links: LinkedProviderGear[]) => LinkedProviderGear[],
): Promise<LinkedProviderGear[]> {
  const updated = lastUpdate.then(() => applyProviderGearLinksUpdate(update));
  // Its caller gets the failure from `updated`; here it must not block the next update.
  lastUpdate = updated.catch(() => undefined);
  return updated;
}

// Unlike `loadProviderGearLinks`, a failed read throws: an empty list written back here would erase every other link.
// Returns the written list, so no caller has to read it back: that second read can fail after a good write.
async function applyProviderGearLinksUpdate(
  update: (links: LinkedProviderGear[]) => LinkedProviderGear[],
): Promise<LinkedProviderGear[]> {
  const current = await readProviderGearLinks();
  const next = update(current);
  await Storage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

function isSameLink(
  link: LinkedProviderGear,
  providerId: string,
  localGearId: string,
  localGearType: GearType,
): boolean {
  return link.providerId === providerId && link.localGearId === localGearId && link.localGearType === localGearType;
}

export async function saveProviderGearLink(link: LinkedProviderGear): Promise<LinkedProviderGear[]> {
  return updateProviderGearLinks((links) => {
    const otherLinks = links.filter(
      (storedLink) => !isSameLink(storedLink, link.providerId, link.localGearId, link.localGearType),
    );
    return [...otherLinks, link];
  });
}

export async function removeProviderGearLink(
  providerId: string,
  localGearId: string,
  localGearType: GearType,
): Promise<LinkedProviderGear[]> {
  return updateProviderGearLinks((links) =>
    links.filter((storedLink) => !isSameLink(storedLink, providerId, localGearId, localGearType)),
  );
}

// Pass `providerGearId` when a provider rejected that bike: the rider may have linked another one since the request
// was sent, and the newer link must stay valid.
export async function markProviderGearLinkStale(
  providerId: string,
  localGearId: string,
  localGearType: GearType,
  providerGearId?: string,
): Promise<LinkedProviderGear[]> {
  return updateProviderGearLinks((links) =>
    links.map((storedLink) => {
      const isRejectedLink =
        isSameLink(storedLink, providerId, localGearId, localGearType) &&
        (providerGearId === undefined || storedLink.providerGearId === providerGearId);
      return isRejectedLink ? { ...storedLink, stale: true } : storedLink;
    }),
  );
}

export async function removeProviderGearLinksForProvider(providerId: string): Promise<LinkedProviderGear[]> {
  return updateProviderGearLinks((links) => links.filter((storedLink) => storedLink.providerId !== providerId));
}

// Unlike `loadProviderGearLinks`, a failed read throws: `null` makes the upload clear the bike on the activity.
export async function loadProviderGearLink(
  providerId: string,
  localGearId: string,
  localGearType: GearType,
): Promise<LinkedProviderGear | null> {
  const current = await readProviderGearLinks();
  const link = current.find((storedLink) => isSameLink(storedLink, providerId, localGearId, localGearType));
  // Stale links are excluded so the upload orchestrator falls back to the "no linked gear" path
  // rather than retrying an invalid providerGearId on every future upload.
  return link && !link.stale ? link : null;
}

export function findProviderGearLink(
  links: LinkedProviderGear[],
  providerId: string,
  localGearId: string,
  localGearType: GearType,
): LinkedProviderGear | null {
  return links.find((link) => isSameLink(link, providerId, localGearId, localGearType)) ?? null;
}
