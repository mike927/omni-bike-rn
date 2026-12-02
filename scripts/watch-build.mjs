import path from 'node:path';
import { WATCH_BUNDLE_IDS } from './watch-log.mjs';

export function embeddedWatchPath(phoneApp) {
  return path.join(phoneApp, 'Watch', 'OmniBikeWatch Watch App.app');
}

export function compareCompanionBundles(bundles) {
  const { phone, watch, embeddedWatch } = bundles;
  const matched =
    phone && embeddedWatch
      ? phone.bundleId === WATCH_BUNDLE_IDS.phone &&
        Boolean(phone.team) &&
        [embeddedWatch, watch]
          .filter(Boolean)
          .every(
            (companion) =>
              companion.bundleId === WATCH_BUNDLE_IDS.watch &&
              companion.companionBundleId === WATCH_BUNDLE_IDS.phone &&
              companion.team === phone.team,
          )
      : null;
  const identicalWatchProducts =
    bundles.watch?.codeHash && bundles.embeddedWatch?.codeHash
      ? bundles.watch.codeHash === bundles.embeddedWatch.codeHash
      : null;
  return { matched, identicalWatchProducts };
}
