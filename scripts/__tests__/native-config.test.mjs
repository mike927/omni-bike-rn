import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareNativeConfig } from '../check-native-config.mjs';

const plist = { CFBundleName: 'Omni Bike', UIBackgroundModes: ['bluetooth-central'] };
const pbxproj = '/* Manrope_400Regular.ttf in Resources */';

test('a tracked project that matches the config passes', () => {
  assert.deepEqual(
    compareNativeConfig({ infoPlist: plist, entitlements: {} }, { infoPlist: { ...plist }, entitlements: {}, pbxproj }),
    [],
  );
});

test('a key a plugin adds, changes or drops is reported by name', () => {
  const problems = compareNativeConfig(
    { infoPlist: { ...plist, NSCameraUsageDescription: 'scan', UIBackgroundModes: ['audio'] }, entitlements: {} },
    { infoPlist: { ...plist, Stale: true }, entitlements: {}, pbxproj },
  );
  assert.deepEqual(problems, [
    'ios/omnibikern/Info.plist: UIBackgroundModes differs from app.config.ts',
    'ios/omnibikern/Info.plist: missing NSCameraUsageDescription',
    'ios/omnibikern/Info.plist: Stale is not produced by app.config.ts',
  ]);
});

test('a font is reported until it is in Info.plist and the Resources build phase', () => {
  const generated = { infoPlist: { UIAppFonts: ['Manrope_400Regular.ttf', 'Manrope_700Bold.ttf'] }, entitlements: {} };

  assert.deepEqual(compareNativeConfig(generated, { infoPlist: {}, entitlements: {}, pbxproj }), [
    'ios/omnibikern/Info.plist: missing UIAppFonts',
    'ios/omnibikern.xcodeproj/project.pbxproj: Manrope_700Bold.ttf is not in the app target’s Resources build phase',
  ]);
});

test('entitlements are compared too', () => {
  const problems = compareNativeConfig(
    { infoPlist: {}, entitlements: { 'com.apple.developer.healthkit': true } },
    { infoPlist: {}, entitlements: {}, pbxproj },
  );
  assert.deepEqual(problems, ['ios/omnibikern/omnibikern.entitlements: missing com.apple.developer.healthkit']);
});
