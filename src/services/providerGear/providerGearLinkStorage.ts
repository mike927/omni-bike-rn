import Storage from 'expo-sqlite/kv-store';

import type { GearType } from '../../types/gear';
import type { LinkedProviderGear } from '../../types/providerGear';

const STORAGE_KEY = 'omni:providerGearLinks';

export async function loadProviderGearLinks(): Promise<LinkedProviderGear[]> {
  try {
    return parseProviderGearLinks(await Storage.getItem(STORAGE_KEY));
  } catch (error: unknown) {
    console.error('[providerGearLinkStorage] Failed to load provider gear links:', error);
    return [];
  }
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

// Unlike `loadProviderGearLinks`, a failed read throws: an empty list written back here would erase every other link.
async function updateProviderGearLinks(update: (links: LinkedProviderGear[]) => LinkedProviderGear[]): Promise<void> {
  const current = parseProviderGearLinks(await Storage.getItem(STORAGE_KEY));
  const next = update(current);
  await Storage.setItem(STORAGE_KEY, JSON.stringify(next));
}

function isSameLink(
  link: LinkedProviderGear,
  providerId: string,
  localGearId: string,
  localGearType: GearType,
): boolean {
  return link.providerId === providerId && link.localGearId === localGearId && link.localGearType === localGearType;
}

export async function saveProviderGearLink(link: LinkedProviderGear): Promise<void> {
  await updateProviderGearLinks((links) => {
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
): Promise<void> {
  await updateProviderGearLinks((links) =>
    links.filter((storedLink) => !isSameLink(storedLink, providerId, localGearId, localGearType)),
  );
}

export async function markProviderGearLinkStale(
  providerId: string,
  localGearId: string,
  localGearType: GearType,
): Promise<void> {
  await updateProviderGearLinks((links) =>
    links.map((storedLink) =>
      isSameLink(storedLink, providerId, localGearId, localGearType) ? { ...storedLink, stale: true } : storedLink,
    ),
  );
}

export async function removeProviderGearLinksForProvider(providerId: string): Promise<void> {
  await updateProviderGearLinks((links) => links.filter((storedLink) => storedLink.providerId !== providerId));
}

export async function loadProviderGearLink(
  providerId: string,
  localGearId: string,
  localGearType: GearType,
): Promise<LinkedProviderGear | null> {
  const current = await loadProviderGearLinks();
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
