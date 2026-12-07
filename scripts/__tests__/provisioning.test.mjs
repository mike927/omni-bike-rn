import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expiresSoon, parseProfile, provisioningProblem } from '../provisioning.mjs';

const WATCH_UDID = '00008310-0001705C026A601E';
const PHONE_UDID = '00008140-00027D5C01C0801C';

function profileXml({ devices = [PHONE_UDID], allDevices = false, expires = '2026-12-13T18:50:14Z' } = {}) {
  const deviceList = devices.map((udid) => `\t\t<string>${udid}</string>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
\t<key>AppIDName</key>
\t<string>XC app omnibike watchkitapp</string>
\t<key>ExpirationDate</key>
\t<date>${expires}</date>
\t<key>Name</key>
\t<string>iOS Team Provisioning Profile: app.omnibike.watchkitapp</string>
${allDevices ? '\t<key>ProvisionsAllDevices</key>\n\t<true/>' : `\t<key>ProvisionedDevices</key>\n\t<array>\n${deviceList}\n\t</array>`}
\t<key>TimeToLive</key>
\t<integer>7</integer>
</dict>
</plist>`;
}

test('reads the name, expiry and provisioned devices of an embedded profile', () => {
  const profile = parseProfile(profileXml({ devices: [WATCH_UDID, PHONE_UDID] }));
  assert.equal(profile.name, 'iOS Team Provisioning Profile: app.omnibike.watchkitapp');
  assert.equal(profile.expiresAt.toISOString(), '2026-12-13T18:50:14.000Z');
  assert.deepEqual(profile.devices, [WATCH_UDID, PHONE_UDID]);
});

test('a profile that provisions all devices has no device list', () => {
  assert.equal(parseProfile(profileXml({ allDevices: true })).devices, null);
});

test('rejects a profile without an expiry date', () => {
  assert.throws(() => parseProfile('<plist><dict><key>Name</key><string>x</string></dict></plist>'), /ExpirationDate/);
});

test('an expired profile blocks installation and says how to renew it', () => {
  const profile = parseProfile(profileXml({ expires: '2026-12-06T17:57:56Z' }));
  const problem = provisioningProblem({
    target: 'phone',
    profile,
    now: new Date('2026-12-06T18:44:48Z'),
    udid: PHONE_UDID,
  });
  assert.match(problem, /expired at 2026-12-06T17:57:56/);
  assert.match(problem, /Rebuild the Release/);
  assert.match(problem, /No Accounts/);
});

test('a device missing from the profile blocks installation and names the registering build', () => {
  const profile = parseProfile(profileXml({ devices: [PHONE_UDID] }));
  const problem = provisioningProblem({
    target: 'watch',
    profile,
    now: new Date('2026-12-06T18:45:00Z'),
    udid: WATCH_UDID,
  });
  assert.match(problem, new RegExp(WATCH_UDID));
  assert.match(problem, /platform=watchOS,id=00008310-0001705C026A601E/);
  assert.match(problem, /OmniBikeWatch Watch App/);
});

test('a valid profile that lists the device passes, as does one for all devices', () => {
  const now = new Date('2026-12-06T18:45:00Z');
  const listed = parseProfile(profileXml({ devices: [WATCH_UDID, PHONE_UDID] }));
  assert.equal(provisioningProblem({ target: 'watch', profile: listed, now, udid: WATCH_UDID }), null);
  const all = parseProfile(profileXml({ allDevices: true }));
  assert.equal(provisioningProblem({ target: 'watch', profile: all, now, udid: WATCH_UDID }), null);
});

test('a build can be checked before any device is known', () => {
  const profile = parseProfile(profileXml());
  assert.equal(provisioningProblem({ target: 'phone', profile, now: new Date('2026-12-06T18:45:00Z') }), null);
});

test('flags a profile that expires within a day', () => {
  const profile = parseProfile(profileXml({ expires: '2026-12-07T10:00:00Z' }));
  assert.equal(expiresSoon(profile, new Date('2026-12-06T18:45:00Z')), true);
  assert.equal(expiresSoon(profile, new Date('2026-12-05T09:00:00Z')), false);
});
