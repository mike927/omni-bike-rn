import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

type Invocation = {
  command: string;
  args: string[];
};

const projectRoot = path.resolve(__dirname, '../../..');

function runReleaseScript(
  mode: string,
  options: {
    xcodebuildFailures?: number;
    xcodebuildFailureStatus?: number;
    xcrunError?: string;
    xcrunFailures?: number;
    useDefaultWatchDestination?: boolean;
    stalePods?: boolean;
    missingSqliteSources?: boolean;
    missingEmbeddedWatch?: boolean;
    lockWatchAfterBuild?: boolean;
    buildLockHeld?: boolean;
    rebuildAfterPods?: boolean;
    availableSchemes?: string[];
    signingIdentities?: number;
    deviceProblem?: 'locked' | 'unpaired' | 'developer-mode' | 'offline' | 'simulator';
    checkOnly?: boolean;
    buildOnly?: boolean;
    installAfterBuild?: 'current' | 'stale' | 'tampered' | 'partial';
    readinessFailures?: number;
    profileExpires?: string;
    profileDevices?: string[];
    missingUdid?: boolean;
  } = {},
): {
  derivedDataPath: string;
  invocations: Invocation[];
  stderr: string;
  receipt: {
    result: string;
    source: { digest: string };
    launches: Record<string, string>;
  };
  status: number | null;
  staleModuleCachePresent: boolean;
} {
  const testRoot = mkdtempSync(path.join(tmpdir(), 'omni-ios-release-'));
  const fixtureRoot = path.join(testRoot, 'project');
  const fakeBin = path.join(testRoot, 'bin');
  const derivedDataPath = path.join(testRoot, 'derived-data');
  if (options.buildLockHeld) {
    mkdirSync(path.join(derivedDataPath, '.omni-release-build.lock'), { recursive: true });
  }
  const invocationLog = path.join(testRoot, 'invocations.jsonl');
  const xcodebuildAttemptLog = path.join(testRoot, 'xcodebuild-attempts.txt');
  const receiptDirectory = path.join(fixtureRoot, 'logs', 'releases');
  const beforeReceipts = existsSync(receiptDirectory) ? new Set(readdirSync(receiptDirectory)) : new Set<string>();
  const xcrunAttemptLog = path.join(testRoot, 'xcrun-attempts.txt');
  const readinessAttemptLog = path.join(testRoot, 'readiness-attempts.txt');
  mkdirSync(path.join(fixtureRoot, 'scripts'), { recursive: true });
  mkdirSync(path.join(fixtureRoot, 'ios', 'omnibikern.xcworkspace'), { recursive: true });
  mkdirSync(path.join(fixtureRoot, 'ios', 'Pods'), { recursive: true });
  // eslint-disable-next-line sonarjs/no-os-command-from-path -- The integration fixture uses the active Git installation.
  execFileSync('git', ['init', '-q', fixtureRoot]);
  writeFileSync(path.join(fixtureRoot, '.gitignore'), 'logs/\nnode_modules/\nios/Pods/\n');
  writeFileSync(path.join(fixtureRoot, 'scripts/check-dependencies.mjs'), '');
  writeFileSync(path.join(fixtureRoot, 'ios/Podfile.lock'), 'PODS: current\n');
  writeFileSync(
    path.join(fixtureRoot, 'ios/Pods/Manifest.lock'),
    options.stalePods ? 'PODS: old\n' : 'PODS: current\n',
  );
  if (!options.missingSqliteSources) {
    for (const file of [
      'node_modules/expo-sqlite/ios/sqlite3.c',
      'node_modules/expo-sqlite/ios/sqlite3.h',
      'ios/Pods/Headers/Public/ExpoSQLite/sqlite3.h',
    ]) {
      const sqliteFile = path.join(fixtureRoot, file);
      mkdirSync(path.dirname(sqliteFile), { recursive: true });
      writeFileSync(sqliteFile, '/* SQLite fixture */');
    }
  }
  for (const script of [
    'ios-release.mjs',
    'verification.mjs',
    'watch-log.mjs',
    'watch-build.mjs',
    'apple-device.mjs',
    'provisioning.mjs',
  ]) {
    copyFileSync(path.join(projectRoot, 'scripts', script), path.join(fixtureRoot, 'scripts', script));
  }
  mkdirSync(fakeBin);
  const fakeTool = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const command = path.basename(process.argv[1]);
const args = process.argv.slice(2);
if (command === 'security' && args[0] === 'cms') {
  const devices = process.env.OMNI_RELEASE_TEST_PROFILE_DEVICES.split(',')
    .map((udid) => '<string>' + udid + '</string>').join('');
  process.stdout.write('<plist><dict><key>ExpirationDate</key><date>' + process.env.OMNI_RELEASE_TEST_PROFILE_EXPIRES +
    '</date><key>Name</key><string>Test Profile</string><key>ProvisionedDevices</key><array>' + devices +
    '</array></dict></plist>');
  process.exit(0);
}
if (command === 'security') {
  process.stdout.write(process.env.OMNI_RELEASE_TEST_IDENTITIES + ' valid identities found');
  process.exit(0);
}
if (command === 'xcodebuild' && args[0] === '-version') { process.stdout.write('Xcode TEST'); process.exit(0); }
if (command === 'xcodebuild' && args.includes('-list')) {
  process.stdout.write(JSON.stringify({workspace: {schemes: JSON.parse(process.env.OMNI_RELEASE_TEST_SCHEMES)}}));
  process.exit(0);
}
if (command === 'xcodebuild' && args.includes('clean')) process.exit(0);
if (command === 'xcrun' && args[1] === 'list') { process.stdout.write('TEST-IPHONE TEST-WATCH'); process.exit(0); }
if (command === 'xcrun' && args.includes('info')) {
  const readinessLog = process.env.OMNI_RELEASE_TEST_READINESS_LOG;
  const readinessAttempt = fs.existsSync(readinessLog) ? Number(fs.readFileSync(readinessLog, 'utf8')) + 1 : 1;
  fs.writeFileSync(readinessLog, String(readinessAttempt));
  if (readinessAttempt <= Number(process.env.OMNI_RELEASE_TEST_READINESS_FAILURES)) {
    process.stderr.write('ERROR: Command timeout of 15.0 seconds exceeded. Assuming command got stuck and aborting.');
    process.exit(2);
  }
  const device = args[args.indexOf('--device') + 1];
  const watchLockedDuringBuild = process.env.OMNI_RELEASE_TEST_LOCK_WATCH_AFTER_BUILD === '1' &&
    fs.existsSync(process.env.OMNI_RELEASE_TEST_XCODEBUILD_ATTEMPT_LOG);
  const problem = device === 'TEST-WATCH'
    ? (watchLockedDuringBuild ? 'locked' : process.env.OMNI_RELEASE_TEST_DEVICE_PROBLEM)
    : '';
  if (problem === 'offline') { process.stderr.write('Connection could not be established'); process.exit(1); }
  const deviceInfo = args.includes('lockState')
    ? {passcodeRequired: problem === 'locked', unlockedSinceBoot: true}
    : {properties: {
        hardware: {
          reality: problem === 'simulator' ? 'simulated' : 'physical',
          udid: process.env.OMNI_RELEASE_TEST_NO_UDID === '1'
            ? undefined
            : device === 'TEST-WATCH' ? 'TEST-WATCH-UDID' : 'TEST-IPHONE-UDID',
        },
        state: {developerModeStatus: problem === 'developer-mode' ? {disabled: {}} : {enabled: {mode: 1}}},
        connection: {pairingState: problem === 'unpaired' ? 'unpaired' : 'paired'},
      }};
  process.stdout.write(JSON.stringify({result: deviceInfo}));
  process.exit(0);
}
fs.appendFileSync(process.env.OMNI_RELEASE_TEST_LOG, JSON.stringify({ command, args }) + '\\n');
if (command === 'xcodebuild') {
  const attemptLog = process.env.OMNI_RELEASE_TEST_XCODEBUILD_ATTEMPT_LOG;
  const attempt = fs.existsSync(attemptLog) ? Number(fs.readFileSync(attemptLog, 'utf8')) + 1 : 1;
  fs.writeFileSync(attemptLog, String(attempt));
  if (attempt <= Number(process.env.OMNI_RELEASE_TEST_XCODEBUILD_FAILURES ?? 0)) {
    process.exit(Number(process.env.OMNI_RELEASE_TEST_XCODEBUILD_FAILURE_STATUS));
  }
  const derivedDataIndex = args.indexOf('-derivedDataPath');
  const derivedDataPath = args[derivedDataIndex + 1];
  const scheme = args[args.indexOf('-scheme') + 1];
  const product = scheme === 'omnibikern'
    ? ['Release-iphoneos', 'omnibikern.app']
    : ['Release-watchos', 'OmniBikeWatch Watch App.app'];
  const app = path.join(derivedDataPath, 'Build', 'Products', ...product);
  fs.mkdirSync(app, { recursive: true });
  if (scheme === 'omnibikern' && process.env.OMNI_RELEASE_TEST_MISSING_EMBEDDED_WATCH !== '1') {
    fs.mkdirSync(path.join(app, 'Watch', 'OmniBikeWatch Watch App.app'), { recursive: true });
  }
}
if (command === 'xcrun' &&
    (process.env.OMNI_RELEASE_TEST_FAIL_WATCH_ONLY !== '1' || args.includes('TEST-WATCH'))) {
  const attemptLog = process.env.OMNI_RELEASE_TEST_XCRUN_ATTEMPT_LOG;
  const attempt = fs.existsSync(attemptLog) ? Number(fs.readFileSync(attemptLog, 'utf8')) + 1 : 1;
  fs.writeFileSync(attemptLog, String(attempt));
  if (attempt <= Number(process.env.OMNI_RELEASE_TEST_XCRUN_FAILURES ?? 0)) {
    process.stderr.write(process.env.OMNI_RELEASE_TEST_XCRUN_ERROR);
    process.exit(1);
  }
}
`;

  for (const command of ['xcodebuild', 'xcrun', 'security']) {
    const commandPath = path.join(fakeBin, command);
    writeFileSync(commandPath, fakeTool);
    chmodSync(commandPath, 0o755);
  }

  try {
    const scriptArgs = [path.join(fixtureRoot, 'scripts/ios-release.mjs'), mode];
    if (options.checkOnly) {
      scriptArgs.push('--check');
    }
    if (options.buildOnly) {
      scriptArgs.push('--build-only');
    }
    const run = (args: string[]) =>
      spawnSync(process.execPath, args, {
        cwd: fixtureRoot,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${fakeBin}:${process.env.PATH}`,
          OMNI_IOS_DERIVED_DATA_PATH: derivedDataPath,
          OMNI_IOS_DEVICE: 'TEST-IPHONE',
          OMNI_IOS_DEVICE_RETRY_DELAY_MS: '0',
          OMNI_IOS_XCODE_DESTINATION: 'platform=iOS,id=IPHONE-UDID',
          OMNI_RELEASE_TEST_LOG: invocationLog,
          OMNI_RELEASE_TEST_LOCK_WATCH_AFTER_BUILD: options.lockWatchAfterBuild ? '1' : '0',
          OMNI_RELEASE_TEST_MISSING_EMBEDDED_WATCH: options.missingEmbeddedWatch ? '1' : '0',
          OMNI_RELEASE_TEST_SCHEMES: JSON.stringify(
            options.availableSchemes ?? ['omnibikern', 'OmniBikeWatch Watch App'],
          ),
          OMNI_RELEASE_TEST_IDENTITIES: String(options.signingIdentities ?? 1),
          OMNI_RELEASE_TEST_NO_UDID: options.missingUdid ? '1' : '0',
          OMNI_RELEASE_TEST_PROFILE_EXPIRES: options.profileExpires ?? '2099-01-01T00:00:00Z',
          OMNI_RELEASE_TEST_PROFILE_DEVICES: (options.profileDevices ?? ['TEST-IPHONE-UDID', 'TEST-WATCH-UDID']).join(
            ',',
          ),
          OMNI_RELEASE_TEST_DEVICE_PROBLEM: options.deviceProblem ?? '',
          OMNI_RELEASE_TEST_READINESS_LOG: readinessAttemptLog,
          OMNI_RELEASE_TEST_READINESS_FAILURES: String(options.readinessFailures ?? 0),
          OMNI_RELEASE_TEST_XCODEBUILD_ATTEMPT_LOG: xcodebuildAttemptLog,
          OMNI_RELEASE_TEST_XCODEBUILD_FAILURES: String(options.xcodebuildFailures ?? 0),
          OMNI_RELEASE_TEST_XCODEBUILD_FAILURE_STATUS: String(options.xcodebuildFailureStatus ?? 1),
          OMNI_RELEASE_TEST_XCRUN_ATTEMPT_LOG: xcrunAttemptLog,
          OMNI_RELEASE_TEST_XCRUN_ERROR: options.xcrunError ?? '',
          OMNI_RELEASE_TEST_XCRUN_FAILURES: String(options.xcrunFailures ?? 0),
          OMNI_RELEASE_TEST_FAIL_WATCH_ONLY: options.installAfterBuild === 'partial' ? '1' : '0',
          OMNI_WATCH_DEVICE: 'TEST-WATCH',
          OMNI_WATCH_XCODE_DESTINATION: options.useDefaultWatchDestination
            ? undefined
            : 'platform=watchOS,id=WATCH-UDID',
        },
      });

    const rememberReceipt = () => {
      const name = readdirSync(receiptDirectory).find((file) => file.endsWith('.json'));
      if (!name) {
        throw new Error('No build receipt');
      }
      beforeReceipts.add(name);
      return path.join(receiptDirectory, name);
    };
    const prepareResume = (buildReceipt: string) => {
      if (options.installAfterBuild === 'stale') {
        writeFileSync(path.join(fixtureRoot, 'source-changed.ts'), 'export {};');
      }
      if (options.installAfterBuild === 'tampered') {
        const { artifacts } = JSON.parse(readFileSync(buildReceipt, 'utf8'));
        writeFileSync(path.join(artifacts.phone, 'unexpected'), 'modified');
      }
    };
    let result = run(scriptArgs);
    if (options.installAfterBuild) {
      const buildReceipt = rememberReceipt();
      rmSync(invocationLog, { force: true });
      prepareResume(buildReceipt);
      result = run([path.join(fixtureRoot, 'scripts/ios-release.mjs'), mode, '--install-from', buildReceipt]);
    }

    const staleModuleCache = path.join(derivedDataPath, 'ModuleCache.noindex', 'stale.pcm');
    if (options.rebuildAfterPods) {
      rememberReceipt();
      const refreshedAt = new Date(Date.now() + 2000);
      utimesSync(path.join(fixtureRoot, 'node_modules/expo-sqlite/ios/sqlite3.h'), refreshedAt, refreshedAt);
      mkdirSync(path.dirname(staleModuleCache), { recursive: true });
      writeFileSync(staleModuleCache, 'stale');
      result = run(scriptArgs);
    }

    const invocations = existsSync(invocationLog)
      ? readFileSync(invocationLog, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line) as Invocation)
      : [];

    const receiptName = existsSync(receiptDirectory)
      ? readdirSync(receiptDirectory).find((name) => name.endsWith('.json') && !beforeReceipts.has(name))
      : undefined;
    const receipt = receiptName ? JSON.parse(readFileSync(path.join(receiptDirectory, receiptName), 'utf8')) : null;
    if (receiptName) {
      rmSync(path.join(receiptDirectory, receiptName));
    }
    return {
      derivedDataPath,
      invocations,
      stderr: result.stderr,
      staleModuleCachePresent: existsSync(staleModuleCache),
      status: result.status,
      receipt,
    };
  } finally {
    rmSync(testRoot, { force: true, recursive: true });
  }
}

function buildInvocation(scheme: string, destination: string, derivedDataPath: string): Invocation {
  return {
    command: 'xcodebuild',
    args: expect.arrayContaining([
      '-scheme',
      scheme,
      '-configuration',
      'Release',
      '-destination',
      destination,
      '-derivedDataPath',
      derivedDataPath,
      '-allowProvisioningUpdates',
      'build',
    ]),
  };
}

function installInvocation(device: string, appPathSuffix: string): Invocation {
  return {
    command: 'xcrun',
    args: ['devicectl', 'device', 'install', 'app', '--device', device, expect.stringMatching(appPathSuffix)],
  };
}

describe('iOS standalone release scripts', () => {
  test('recovers from one transient readiness timeout before building', () => {
    const execution = runReleaseScript('both', { checkOnly: true, readinessFailures: 1 });
    expect(execution.status).toBe(0);
    expect(execution.receipt.result).toBe('preflight-passed');
  });

  test('stops after two readiness timeouts without compiling or installing', () => {
    const execution = runReleaseScript('both', { readinessFailures: 2 });
    expect(execution.status).not.toBe(0);
    expect(execution.invocations).toEqual([]);
    expect(execution.stderr).toContain('retrying details (2/2)');
  });
  test.each([
    ['unpaired', 'not paired with this Mac'],
    ['developer-mode', 'Enable Developer Mode'],
    ['offline', 'not reachable'],
    ['simulator', 'must be a physical device'],
  ] as const)('rejects a Watch that is %s before compiling', (deviceProblem, message) => {
    const result = runReleaseScript('both', { deviceProblem });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(message);
    expect(result.invocations).toEqual([]);
  });

  test('phone-only mode does not require a ready Watch or its shared scheme', () => {
    const result = runReleaseScript('phone', {
      checkOnly: true,
      deviceProblem: 'locked',
      availableSchemes: ['omnibikern'],
    });

    expect(result.status).toBe(0);
    expect(result.receipt.result).toBe('preflight-passed');
    expect(result.invocations).toEqual([]);
  });

  test('check-only mode verifies readiness without building or installing', () => {
    const result = runReleaseScript('both', { checkOnly: true });

    expect(result.status).toBe(0);
    expect(result.receipt.result).toBe('preflight-passed');
    expect(result.invocations).toEqual([]);
  });

  test('build-only saves both artifacts while devices are locked', () => {
    const result = runReleaseScript('both', {
      buildOnly: true,
      deviceProblem: 'locked',
    });

    expect(result.status).toBe(0);
    expect(result.receipt).toMatchObject({
      result: 'built',
      artifacts: {
        phone: expect.stringMatching(/omnibikern\.app$/),
        watch: expect.stringMatching(/OmniBikeWatch Watch App\.app$/),
      },
      launches: {},
    });
    expect(result.invocations).toEqual([buildInvocation('omnibikern', 'generic/platform=iOS', result.derivedDataPath)]);
  });

  test('installs a saved phone and Watch pair without recompiling', () => {
    const result = runReleaseScript('both', { buildOnly: true, installAfterBuild: 'current' });

    expect(result.status).toBe(0);
    expect(result.receipt).toMatchObject({
      result: 'installed',
      builtAt: expect.any(String),
      launches: { phone: 'not-tested', watch: 'not-tested' },
    });
    expect(result.invocations).toEqual([
      installInvocation('TEST-IPHONE', '/Release-iphoneos/omnibikern\\.app$'),
      installInvocation('TEST-WATCH', '/Release-iphoneos/omnibikern\\.app/Watch/OmniBikeWatch Watch App\\.app$'),
    ]);
  });

  test('installs nothing when a saved profile has expired, and names the renewal', () => {
    const result = runReleaseScript('both', {
      buildOnly: true,
      installAfterBuild: 'current',
      profileExpires: '2020-01-01T00:00:00Z',
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('expired at 2020-01-01');
    expect(result.stderr).toContain('Rebuild the Release');
    expect(result.invocations).toEqual([]);
  });

  test('installs nothing when a device reports no UDID to check against its profile', () => {
    const result = runReleaseScript('both', { buildOnly: true, installAfterBuild: 'current', missingUdid: true });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('devicectl reported no UDID');
    expect(result.invocations).toEqual([]);
  });

  test('repeats a near-expiry warning after the closing receipt line', () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString().replace(/\.\d+Z$/, 'Z');
    const result = runReleaseScript('both', { buildOnly: true, profileExpires: soon });

    expect(result.status).toBe(0);
    const closing = result.stderr.slice(result.stderr.lastIndexOf('Release evidence:'));
    expect(closing).toContain(`The phone provisioning profile expires at ${soon.replace('Z', '.000Z')}`);
  });

  test('installs neither device when the Watch is missing from its profile', () => {
    const result = runReleaseScript('both', {
      buildOnly: true,
      installAfterBuild: 'current',
      profileDevices: ['TEST-IPHONE-UDID'],
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('The Watch (TEST-WATCH-UDID) is not in the provisioning profile');
    expect(result.stderr).toContain('platform=watchOS,id=TEST-WATCH-UDID');
    expect(result.invocations).toEqual([]);
    expect(result.receipt.launches).toEqual({});
  });

  test('rejects a saved build after the source changes', () => {
    const result = runReleaseScript('phone', { buildOnly: true, installAfterBuild: 'stale' });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Source changed');
    expect(result.invocations).toEqual([]);
  });

  test('rejects a modified saved artifact even when the source matches', () => {
    const result = runReleaseScript('phone', { buildOnly: true, installAfterBuild: 'tampered' });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('saved Release artifact has changed');
    expect(result.invocations).toEqual([]);
  });

  test('resumes a failed paired install without reinstalling the successful iPhone update', () => {
    const result = runReleaseScript('both', {
      installAfterBuild: 'partial',
      xcrunFailures: 1,
      xcrunError: 'Watch transport unavailable',
    });

    expect(result.status).toBe(0);
    expect(result.receipt).toMatchObject({
      result: 'installed',
      launches: { phone: 'not-tested', watch: 'not-tested' },
    });
    expect(result.invocations).toEqual([
      installInvocation('TEST-WATCH', '/Release-iphoneos/omnibikern\\.app/Watch/OmniBikeWatch Watch App\\.app$'),
    ]);
  });

  test('a locked Watch stops the combined release before either app is built', () => {
    const result = runReleaseScript('both', { deviceProblem: 'locked' });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Unlock the Watch');
    expect(result.invocations).toEqual([]);
  });

  test('keeps the existing iPhone app when the Watch locks during compilation', () => {
    const result = runReleaseScript('both', { lockWatchAfterBuild: true });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Unlock the Watch');
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toEqual([]);
  });

  test('refuses to modify DerivedData while another Release build owns it', () => {
    const result = runReleaseScript('phone', { buildOnly: true, buildLockHeld: true });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('another Release build');
    expect(result.invocations).toEqual([]);
  });

  test('missing signing credentials stop before building', () => {
    const result = runReleaseScript('both', { signingIdentities: 0 });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Xcode → Settings → Accounts');
    expect(result.invocations).toEqual([]);
  });

  test('a missing shared Watch scheme stops before building', () => {
    const result = runReleaseScript('watch', { availableSchemes: ['omnibikern'] });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Missing shared Xcode scheme: OmniBikeWatch Watch App');
    expect(result.invocations).toEqual([]);
  });

  test('stale Pods stop the release before any build or installation', () => {
    const result = runReleaseScript('both', { stalePods: true });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('pod install --no-repo-update');
    expect(result.invocations).toEqual([]);
    expect(result.receipt.result).toBe('failed');
  });

  test('detects missing SQLite sources even when the Pods lockfile matches', () => {
    const result = runReleaseScript('phone', { buildOnly: true, missingSqliteSources: true });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Expo SQLite');
    expect(result.stderr).toContain('pod install --no-repo-update');
    expect(result.invocations).toEqual([]);
  });

  test('invalidates the module cache when Pods regenerate SQLite inputs', () => {
    const result = runReleaseScript('phone', { buildOnly: true, rebuildAfterPods: true });

    expect(result.status).toBe(0);
    expect(result.staleModuleCachePresent).toBe(false);
  });

  test('package exposes phone, Watch, combined, and legacy combined commands', () => {
    const packageJson = JSON.parse(readFileSync(path.join(projectRoot, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };

    expect(packageJson.scripts).toMatchObject({
      'ios:release': 'npm run ios:release:both --',
      'ios:release:check': 'node scripts/ios-release.mjs both --check',
      'ios:release:both': 'node scripts/ios-release.mjs both',
      'ios:release:phone': 'node scripts/ios-release.mjs phone',
      'ios:release:watch': 'node scripts/ios-release.mjs watch',
    });
  });

  test('phone mode builds for the iPhone and installs only the phone app', () => {
    const result = runReleaseScript('phone');

    expect(result).toMatchObject({ status: 0 });
    expect(result.receipt).toMatchObject({
      result: 'installed',
      source: { digest: expect.any(String) },
    });
    expect(Object.values(result.receipt.launches)).toEqual(expect.arrayContaining(['not-tested']));
    expect(result.invocations).toEqual([
      buildInvocation('omnibikern', 'platform=iOS,id=IPHONE-UDID', result.derivedDataPath),
      installInvocation('TEST-IPHONE', '/Release-iphoneos/omnibikern\\.app$'),
    ]);
  });

  test('watch mode builds for the physical Watch and installs only the Watch app', () => {
    const result = runReleaseScript('watch');

    expect(result).toMatchObject({ status: 0 });
    expect(result.receipt).toMatchObject({
      result: 'installed',
      source: { digest: expect.any(String) },
    });
    expect(Object.values(result.receipt.launches)).toEqual(expect.arrayContaining(['not-tested']));
    expect(result.invocations).toEqual([
      buildInvocation('OmniBikeWatch Watch App', 'platform=watchOS,id=WATCH-UDID', result.derivedDataPath),
      installInvocation('TEST-WATCH', '/Release-watchos/OmniBikeWatch Watch App\\.app$'),
    ]);
  });

  test('default Watch build compiles for hardware without waiting for a device tunnel', () => {
    const result = runReleaseScript('watch', {
      useDefaultWatchDestination: true,
    });

    expect(result.status).toBe(0);
    expect(result.invocations).toEqual([
      buildInvocation('OmniBikeWatch Watch App', 'generic/platform=watchOS', result.derivedDataPath),
      installInvocation('TEST-WATCH', '/Release-watchos/OmniBikeWatch Watch App\\.app$'),
    ]);
  });

  test('both mode installs the Watch app embedded in the exact iPhone build', () => {
    const result = runReleaseScript('both');

    expect(result).toMatchObject({ status: 0 });
    expect(result.receipt).toMatchObject({
      result: 'installed',
      source: { digest: expect.any(String) },
    });
    expect(Object.values(result.receipt.launches)).toEqual(expect.arrayContaining(['not-tested']));
    expect(result.invocations).toEqual([
      buildInvocation('omnibikern', 'platform=iOS,id=IPHONE-UDID', result.derivedDataPath),
      installInvocation('TEST-IPHONE', '/Release-iphoneos/omnibikern\\.app$'),
      installInvocation('TEST-WATCH', '/Release-iphoneos/omnibikern\\.app/Watch/OmniBikeWatch Watch App\\.app$'),
    ]);
  });

  test('blocks a paired release with no embedded Watch app before installing either app', () => {
    const result = runReleaseScript('both', { missingEmbeddedWatch: true });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Embedded Watch app');
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toEqual([]);
  });

  test('retries a transient CoreDevice Watch installation failure', () => {
    const result = runReleaseScript('watch', {
      xcrunError:
        'ERROR: Failed to install the app on the device. (com.apple.dt.CoreDeviceError error 3002)\n' +
        'Could not get service com.apple.remote.installcoordination_proxy (IXRemoteErrorDomain error 5)',
      xcrunFailures: 1,
    });

    expect(result.status).toBe(0);
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toHaveLength(2);
  });

  test('retries a transient CoreDevice tunnel failure', () => {
    const result = runReleaseScript('watch', {
      xcrunError:
        'ERROR: A connection to this device could not be established. (com.apple.dt.CoreDeviceError error 4000)\n' +
        'Timed out while attempting to establish tunnel (com.apple.dt.RemotePairingError error 1001)',
      xcrunFailures: 1,
    });

    expect(result.status).toBe(0);
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toHaveLength(2);
  });

  test('does not retry a non-transport installation failure', () => {
    const result = runReleaseScript('watch', {
      xcrunError:
        'ERROR: Failed to install the app on the device. (com.apple.dt.CoreDeviceError error 3002)\n' +
        'Failed to verify code signature: A valid provisioning profile for this executable was not found. (MIInstallerErrorDomain error 13)',
      xcrunFailures: 1,
    });

    expect(result.status).not.toBe(0);
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toHaveLength(1);
  });

  test('retries the interrupted installer connection observed on the physical Watch', () => {
    const result = runReleaseScript('watch', {
      xcrunError:
        'ERROR: Failed to install the app on the device. (com.apple.dt.CoreDeviceError error 3002)\n' +
        'Connection with the remote side was unexpectedly closed (IXRemoteErrorDomain error 6)',
      xcrunFailures: 1,
    });

    expect(result.status).toBe(0);
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toHaveLength(2);
  });

  test('stops after three transient installation failures', () => {
    const result = runReleaseScript('watch', {
      xcrunError: 'ERROR: A connection could not be established. (com.apple.dt.CoreDeviceError error 4000)',
      xcrunFailures: 3,
    });

    expect(result.status).not.toBe(0);
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toHaveLength(3);
  });

  test('retries once when Xcode times out waiting for the Watch destination', () => {
    const result = runReleaseScript('watch', {
      xcodebuildFailures: 1,
      xcodebuildFailureStatus: 70,
    });

    expect(result.status).toBe(0);
    expect(result.invocations.filter(({ command }) => command === 'xcodebuild')).toHaveLength(2);
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toHaveLength(1);
  });

  test('does not retry another Xcode build failure', () => {
    const result = runReleaseScript('watch', {
      xcodebuildFailures: 1,
      xcodebuildFailureStatus: 65,
    });

    expect(result.status).not.toBe(0);
    expect(result.invocations.filter(({ command }) => command === 'xcodebuild')).toHaveLength(1);
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toHaveLength(0);
  });

  test('stops after two Xcode destination timeouts', () => {
    const result = runReleaseScript('watch', {
      xcodebuildFailures: 2,
      xcodebuildFailureStatus: 70,
    });

    expect(result.status).not.toBe(0);
    expect(result.invocations.filter(({ command }) => command === 'xcodebuild')).toHaveLength(2);
    expect(result.invocations.filter(({ command }) => command === 'xcrun')).toHaveLength(0);
  });

  test('unsupported mode fails without building or installing anything', () => {
    const result = runReleaseScript('invalid');

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Expected phone, watch, or both');
    expect(result.invocations).toEqual([]);
  });
});
