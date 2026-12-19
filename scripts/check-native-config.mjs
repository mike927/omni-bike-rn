/* eslint sonarjs/no-os-command-from-path: off -- These developer commands intentionally use the active toolchain on PATH. */
// The iOS project is tracked and never regenerated (prebuild would replace
// ios/, Watch target included), so whatever a config plugin adds to the native
// project has to be copied in by hand. This check fails when the tracked files
// lag behind the config: it compares them with what `expo config --type
// introspect` says the plugins would write.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';

const IOS_APP = 'ios/omnibikern';
const TRACKED = {
  infoPlist: `${IOS_APP}/Info.plist`,
  entitlements: `${IOS_APP}/omnibikern.entitlements`,
  pbxproj: 'ios/omnibikern.xcodeproj/project.pbxproj',
};

/**
 * Lists every way the tracked native files differ from the generated config.
 * Messages name keys and files only: values can carry app config.
 */
export function compareNativeConfig(generated, tracked) {
  const problems = [];
  for (const file of ['infoPlist', 'entitlements']) {
    // Plain JSON on both sides: the plist parser returns null-prototype objects.
    const want = JSON.parse(JSON.stringify(generated[file] ?? {}));
    const have = JSON.parse(JSON.stringify(tracked[file] ?? {}));
    for (const key of new Set([...Object.keys(want), ...Object.keys(have)])) {
      if (!(key in have)) problems.push(`${TRACKED[file]}: missing ${key}`);
      else if (!(key in want)) problems.push(`${TRACKED[file]}: ${key} is not produced by app.config.ts`);
      else if (!isDeepStrictEqual(want[key], have[key]))
        problems.push(`${TRACKED[file]}: ${key} differs from app.config.ts`);
    }
  }
  // A font listed in UIAppFonts must also be copied into the app bundle.
  for (const font of generated.infoPlist?.UIAppFonts ?? []) {
    if (!tracked.pbxproj.includes(`/* ${font} in Resources */`)) {
      problems.push(`${TRACKED.pbxproj}: ${font} is not in the app target’s Resources build phase`);
    }
  }
  return problems;
}

function main() {
  const require = createRequire(import.meta.url);
  const expoRoot = path.dirname(require.resolve('expo/package.json'));
  const plist = createRequire(require.resolve('@expo/config-plugins/package.json', { paths: [expoRoot] }))(
    '@expo/plist',
  ).default;

  const output = execFileSync(
    process.execPath,
    [path.join(expoRoot, 'bin/cli'), 'config', '--type', 'introspect', '--json'],
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, EXPO_OFFLINE: '1', EXPO_NO_DOTENV: '1' },
    },
  );
  const ios = JSON.parse(output)._internal?.modResults?.ios ?? {};
  const read = (file) => readFileSync(TRACKED[file], 'utf8');

  const problems = compareNativeConfig(
    { infoPlist: ios.infoPlist, entitlements: ios.entitlements },
    {
      infoPlist: plist.parse(read('infoPlist')),
      entitlements: plist.parse(read('entitlements')),
      pbxproj: read('pbxproj'),
    },
  );
  if (problems.length > 0) {
    console.error(
      'The tracked iOS project is behind app.config.ts. Copy the config plugins’ output in by hand (never run expo prebuild):',
    );
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
  console.warn('Tracked iOS project matches app.config.ts.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
