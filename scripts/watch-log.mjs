export const WATCH_BUNDLE_IDS = { phone: 'app.omnibike', watch: 'app.omnibike.watchkitapp' };

export function parseWatchLog(contents, target) {
  const label = target === 'phone' ? 'iPhone' : 'Watch';
  const header = contents.match(new RegExp(`^=== ${label} WC log started (.+) ===$`, 'm'));
  const startedAt = header ? Date.parse(header[1]) : Number.NaN;
  const activationPattern =
    target === 'phone'
      ? /\[WC-iPhone\] resolveActivation: error=(\S+) state=(\d+)/g
      : /\[WC-Watch\] activationDidCompleteWith state=(\d+) error=(\S+)/g;
  const activation = [...contents.matchAll(activationPattern)].at(-1);
  const activated =
    target === 'phone'
      ? activation?.[1] === 'nil' && activation?.[2] === '2'
      : activation?.[1] === '2' && activation?.[2] === 'nil';
  const startupMarker =
    target === 'phone'
      ? '[WC-iPhone] OnCreate: registering workoutSessionMirroringStartHandler'
      : '[WC-Watch] applicationDidFinishLaunching';
  const companionLine = contents.split('\n').findLast((line) => line.includes('[WC-iPhone] emitCompanionState '));
  const companionMatch = companionLine?.match(
    /available=(true|false) paired=(true|false) installed=(true|false) activationState=(\d+) reachable=(true|false)/,
  );
  const reachabilityLine = contents
    .split('\n')
    .findLast((line) =>
      /\[WC-iPhone\] (sessionReachabilityDidChange|emitCompanionState|resolveActivation:|activate:).*reachable=(true|false)/.test(
        line,
      ),
    );
  const reachability = reachabilityLine?.match(/reachable=(true|false)/);

  return {
    startedAt: Number.isFinite(startedAt) ? new Date(startedAt).toISOString() : null,
    startupVerified: Number.isFinite(startedAt) && contents.includes(startupMarker) && activated,
    companion: companionMatch
      ? {
          available: companionMatch[1] === 'true',
          paired: companionMatch[2] === 'true',
          installed: companionMatch[3] === 'true',
          activationState: Number(companionMatch[4]),
          reachable: companionMatch[5] === 'true',
          line: companionLine,
        }
      : null,
    reachable: reachability ? reachability[1] === 'true' : companionMatch ? companionMatch[5] === 'true' : null,
  };
}

// Documents/health.log on the iPhone (AppleHealthWorkoutModule): appended across launches, so
// earlier launches stay in the file; the summary keeps only the latest access snapshot. A line's
// timestamp is when the state was observed, and a HealthKit callback can append an older
// observation after a newer one, so the latest is picked by timestamp, not by position.
export function parseHealthLog(contents) {
  const lines = contents.split('\n');
  const accessLine = lines
    .filter((line) => line.includes('[HK-iPhone] access '))
    .reduce((latest, line) => (latest && latest.slice(0, 26) > line.slice(0, 26) ? latest : line), undefined);
  const fields = accessLine
    ? Object.fromEntries(
        accessLine
          .split(' ')
          .filter((token) => token.includes('='))
          .map((token) => token.split('=', 2)),
      )
    : null;
  const lastAccess = fields
    ? (({ reason, request, ...statuses }) => ({ reason, request, statuses, line: accessLine }))(fields)
    : null;
  return {
    launches: lines.filter((line) => line.includes('[HK-iPhone] launch')).length,
    lastAccess,
  };
}
