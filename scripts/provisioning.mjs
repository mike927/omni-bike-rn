/* eslint sonarjs/no-os-command-from-path: off -- `security` is the macOS tool that decodes signed profiles. */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

// A Personal Team profile lives 7 days, and a development app stops launching once its
// profile expires, so an install this close to expiry needs a warning.
const EXPIRY_WARNING_MS = 24 * 60 * 60 * 1000;

const SCHEMES = {
  phone: { label: 'iPhone', scheme: 'omnibikern', platform: 'iOS' },
  watch: { label: 'Watch', scheme: 'OmniBikeWatch Watch App', platform: 'watchOS' },
};

function plistValue(xml, key, tag) {
  const match = new RegExp(`<key>${key}</key>\\s*<${tag}>([^<]*)</${tag}>`).exec(xml);
  return match ? match[1] : null;
}

/** The fields of a decoded provisioning profile plist that decide whether an install can work. */
export function parseProfile(xml) {
  const expiry = plistValue(xml, 'ExpirationDate', 'date');
  if (expiry === null) throw new Error('The provisioning profile has no ExpirationDate.');
  const allDevices = /<key>ProvisionsAllDevices<\/key>\s*<true\/>/.test(xml);
  const list = /<key>ProvisionedDevices<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(xml);
  const devices = list ? [...list[1].matchAll(/<string>([^<]+)<\/string>/g)].map((match) => match[1]) : [];
  return {
    name: plistValue(xml, 'Name', 'string') ?? 'unnamed profile',
    expiresAt: new Date(expiry),
    devices: allDevices ? null : devices,
  };
}

/** Decodes the profile embedded in a signed app bundle (macOS only). */
export function readEmbeddedProfile(appPath) {
  const xml = execFileSync('security', ['cms', '-D', '-i', path.join(appPath, 'embedded.mobileprovision')], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return parseProfile(xml);
}

/**
 * Why an app signed with this profile cannot be installed on the device, or null when it can.
 * Without a UDID only the expiry is checked, as for a build made before any device is known.
 */
export function provisioningProblem({ target, profile, now, udid }) {
  const { label, scheme, platform } = SCHEMES[target];
  if (profile.expiresAt <= now) {
    return (
      `The ${label} provisioning profile "${profile.name}" expired at ${profile.expiresAt.toISOString()}. ` +
      'Rebuild the Release; Xcode renews the profile during the build. If the build reports No Accounts, ' +
      'sign in to Xcode (Settings › Apple Accounts) first.'
    );
  }
  if (udid && profile.devices !== null && !profile.devices.includes(udid)) {
    return (
      `The ${label} (${udid}) is not in the provisioning profile "${profile.name}". ` +
      'Register it with one build for that device, then rebuild the Release: ' +
      `xcodebuild -workspace ios/omnibikern.xcworkspace -scheme "${scheme}" -configuration Release ` +
      `-destination "platform=${platform},id=${udid}" -derivedDataPath <scratch directory> -allowProvisioningUpdates build`
    );
  }
  return null;
}

export function expiresSoon(profile, now) {
  return profile.expiresAt.getTime() - now.getTime() < EXPIRY_WARNING_MS;
}
