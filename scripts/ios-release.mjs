/* eslint sonarjs/no-os-command-from-path: off -- These developer commands intentionally use the active toolchain on PATH. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
  openSync,
  closeSync,
  cpSync,
  realpathSync,
  statSync,
  rmSync,
  lstatSync,
  readdirSync,
  readlinkSync,
} from 'node:fs';
import { captureSource } from './verification.mjs';
import { embeddedWatchPath } from './watch-build.mjs';
import { readDeviceInfo, isTransientDeviceTransportError } from './apple-device.mjs';
import { expiresSoon, provisioningProblem, readEmbeddedProfile } from './provisioning.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const derivedDataPath =
  process.env.OMNI_IOS_DERIVED_DATA_PATH ?? path.join(projectRoot, 'ios', 'build', 'release-derived-data');
const iphoneAppPath = path.join(derivedDataPath, 'Build', 'Products', 'Release-iphoneos', 'omnibikern.app');
const watchAppPath = path.join(derivedDataPath, 'Build', 'Products', 'Release-watchos', 'OmniBikeWatch Watch App.app');

const { values: options } = parseArgs({
  args: process.argv.slice(3),
  options: { check: { type: 'boolean' }, 'build-only': { type: 'boolean' }, 'install-from': { type: 'string' } },
});
const buildOnly = options['build-only'] ?? false;
const installFrom = options['install-from'];
const preflightOnly = options.check ?? false;
if (Number(buildOnly) + Number(installFrom !== undefined) + Number(preflightOnly) > 1) {
  throw new Error('Choose one of --check, --build-only, or --install-from.');
}
const xcodeDestination = buildOnly
  ? 'generic/platform=iOS'
  : (process.env.OMNI_IOS_XCODE_DESTINATION ?? 'platform=iOS,name=iPhone 16 PRO (Michal)');
const watchXcodeDestination = buildOnly
  ? 'generic/platform=watchOS'
  : (process.env.OMNI_WATCH_XCODE_DESTINATION ?? 'generic/platform=watchOS');
const iphoneInstallDevice = process.env.OMNI_IOS_DEVICE ?? 'iPhone 16 PRO (Michal)';
const watchInstallDevice = process.env.OMNI_WATCH_DEVICE ?? '31EEC0B4-4AEC-5124-898A-BDD1E34DB07E';
const deviceRetryDelayMs = Number(process.env.OMNI_IOS_DEVICE_RETRY_DELAY_MS ?? 3000);
const mode = process.argv[2] ?? 'both';
let commandCount = 0;
const targets = mode === 'both' ? ['phone', 'watch'] : [mode];
const buildTarget = mode === 'watch' ? 'watch' : 'phone';
const buildScheme = buildTarget === 'phone' ? 'omnibikern' : 'OmniBikeWatch Watch App';

if (!['phone', 'watch', 'both'].includes(mode)) {
  throw new Error(`Unknown iOS release mode: ${mode}. Expected phone, watch, or both.`);
}

function loadDotEnv() {
  const envPath = path.join(projectRoot, '.env');
  if (!existsSync(envPath)) {
    return;
  }

  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separator = trimmed.indexOf('=');
    if (separator === -1) {
      continue;
    }

    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    process.env[key] ??= value;
  }
}

function run(command, args) {
  commandCount += 1;
  const logPath = receiptPath.replace(/\.json$/, `-${commandCount}.log`);
  const descriptor = openSync(logPath, 'w');
  const step = receipt.steps.at(-1);
  step.logs ??= [];
  step.logs.push(logPath);
  process.stdout.write(`Running ${path.basename(command)}; detailed output: ${logPath}\n`);
  try {
    execFileSync(command, args, { cwd: projectRoot, env: process.env, stdio: ['ignore', descriptor, descriptor] });
  } catch (error) {
    const lines = readFileSync(logPath, 'utf8').split('\n');
    const errors = lines.filter((line) => line.includes('error:') || line.includes('FAILED')).slice(-8);
    const excerpt = [...new Set([...errors, ...lines.slice(-8)])].map((line) => line.slice(0, 300));
    process.stderr.write(excerpt.join('\n') + '\n');
    throw error;
  } finally {
    closeSync(descriptor);
  }
}

function runCaptured(command, args) {
  process.stdout.write(`\n$ ${[command, ...args].join(' ')}\n`);

  try {
    const stdout = execFileSync(command, args, {
      cwd: projectRoot,
      encoding: 'utf8',
      env: process.env,
      stdio: ['inherit', 'pipe', 'pipe'],
    });
    process.stdout.write(stdout);
  } catch (error) {
    process.stdout.write(error.stdout?.toString() ?? '');
    process.stderr.write(error.stderr?.toString() ?? '');
    throw error;
  }
}

function waitBeforeDeviceRetry() {
  if (deviceRetryDelayMs > 0) {
    execFileSync('/bin/sleep', [String(deviceRetryDelayMs / 1000)]);
  }
}

function install(device, appPath) {
  const args = ['devicectl', 'device', 'install', 'app', '--device', device, appPath];
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      runCaptured('xcrun', args);
      return;
    } catch (error) {
      if (!isTransientDeviceTransportError(error) || attempt === maxAttempts) {
        throw error;
      }

      process.stderr.write(
        `Transient Apple device transport failure; retrying installation (${attempt + 1}/${maxAttempts}) in ${deviceRetryDelayMs} ms. Keep the device unlocked.\n`,
      );
      waitBeforeDeviceRetry();
    }
  }
}

function assertAppBundle(label, appPath) {
  if (!existsSync(appPath)) {
    throw new Error(`${label} app bundle was not produced at ${appPath}`);
  }
}

function checkPods() {
  const lockPath = path.join(projectRoot, 'ios', 'Podfile.lock');
  const manifestPath = path.join(projectRoot, 'ios', 'Pods', 'Manifest.lock');
  if (
    !existsSync(lockPath) ||
    !existsSync(manifestPath) ||
    !readFileSync(lockPath).equals(readFileSync(manifestPath))
  ) {
    throw new Error('Pods are missing or out of date. Run: cd ios && pod install --no-repo-update');
  }

  const sqliteFiles = [
    'node_modules/expo-sqlite/ios/sqlite3.c',
    'node_modules/expo-sqlite/ios/sqlite3.h',
    'ios/Pods/Headers/Public/ExpoSQLite/sqlite3.h',
  ];
  const stats = sqliteFiles.map((file) => statSync(path.join(projectRoot, file), { throwIfNoEntry: false }));
  const missing = sqliteFiles.filter((_, index) => !stats[index]?.isFile() || stats[index].size === 0);
  if (missing.length) {
    throw new Error(
      `Expo SQLite build inputs are missing (${missing.join(', ')}). Run: cd ios && pod install --no-repo-update`,
    );
  }
  return stats.map(({ ino, mtimeMs, size }) => [ino, mtimeMs, size]);
}

function readCommand(command, args) {
  return execFileSync(command, args, {
    cwd: projectRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
  }).trim();
}

function assertSharedSchemes() {
  if (!existsSync(path.join(projectRoot, 'ios', 'omnibikern.xcworkspace'))) {
    throw new Error(
      'Restore the checked-in iOS workspace. Do not run expo prebuild --clean; it removes the Watch target.',
    );
  }
  const listing = JSON.parse(readCommand('xcodebuild', ['-list', '-json', '-workspace', 'ios/omnibikern.xcworkspace']));
  if (!listing.workspace.schemes.includes(buildScheme)) {
    throw new Error(
      `Missing shared Xcode scheme: ${buildScheme}. Restore it under ios/omnibikern.xcodeproj/xcshareddata/xcschemes.`,
    );
  }
}

function assertSigningIdentity() {
  const identities = readCommand('security', ['find-identity', '-v', '-p', 'codesigning']);
  const summary = identities.split('\n').at(-1);
  const validCount = Number.parseInt(summary, 10);
  if (!Number.isFinite(validCount) || validCount === 0) {
    throw new Error(
      'No valid code-signing identity. Open Xcode → Settings → Accounts and configure an Apple Development certificate for the project team.',
    );
  }
}

function assertDeviceReady(target, device) {
  const label = target === 'phone' ? 'iPhone' : 'Watch';
  const reconnectHelp = `Keep the ${label} awake and nearby, connect the iPhone by USB, and check pairing in Device Hub. Watch pairing is under Settings → Privacy & Security → Developer Mode → this Mac → Pair.`;
  let details;
  try {
    details = readDeviceInfo(device, 'details');
  } catch {
    throw new Error(`${label} is not reachable (${device}). ${reconnectHelp}`);
  }
  if (details.properties.hardware.reality !== 'physical') {
    throw new Error(`${label} must be a physical device; simulator destinations are not supported by this command.`);
  }
  if (details.properties.connection.pairingState !== 'paired') {
    throw new Error(`${label} is not paired with this Mac. ${reconnectHelp}`);
  }
  if (!details.properties.state.developerModeStatus.enabled) {
    throw new Error(`Enable Developer Mode on the ${label}, restart it, and confirm Turn On after reboot.`);
  }
  let lockState;
  try {
    lockState = readDeviceInfo(device, 'lockState');
  } catch {
    throw new Error(`${label} did not respond to a live readiness query. ${reconnectHelp}`);
  }
  if (lockState.passcodeRequired !== false || lockState.unlockedSinceBoot !== true) {
    throw new Error(`Unlock the ${label} with its passcode and keep it awake until installation finishes.`);
  }
  return details.properties.hardware.udid;
}

function build(scheme, destination) {
  const args = [
    '-workspace',
    'ios/omnibikern.xcworkspace',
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
  ];
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      run('xcodebuild', args);
      return;
    } catch (error) {
      if (error.status !== 70 || attempt === maxAttempts) {
        throw error;
      }

      process.stderr.write(
        `Xcode could not acquire the device destination; retrying build (${attempt + 1}/${maxAttempts}) in ${deviceRetryDelayMs} ms. Keep the device unlocked.\n`,
      );
      waitBeforeDeviceRetry();
    }
  }
}

const receiptDirectory = path.join(projectRoot, 'logs', 'releases');
mkdirSync(receiptDirectory, { recursive: true });
const receiptPath = path.join(receiptDirectory, `${Date.now()}-${process.pid}.json`);
const receipt = {
  source: captureSource(projectRoot),
  configuration: 'Release',
  mode,
  preflightOnly,
  buildOnly,
  node: process.version,
  derivedDataPath,
  destinations: { phone: xcodeDestination, watch: watchXcodeDestination },
  devices: { phone: iphoneInstallDevice, watch: watchInstallDevice },
  steps: [],
  launches: {},
  artifacts: {},
  result: 'started',
  startedAt: new Date().toISOString(),
};
const saveReceipt = () => writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
function recordStep(stage, action) {
  const step = { stage, status: 'running' };
  receipt.steps.push(step);
  saveReceipt();
  process.stderr.write(`[release] ${stage}: running\n`);
  try {
    const result = action();
    step.status = 'passed';
    return result;
  } catch (error) {
    step.status = 'failed';
    throw error;
  } finally {
    saveReceipt();
    process.stderr.write(`[release] ${stage}: ${step.status}\n`);
  }
}

function artifactPath(target, fromReceipt) {
  if (mode === 'both' && target === 'watch') return embeddedWatchPath(artifactPath('phone', fromReceipt));
  const product = target === 'phone' ? iphoneAppPath : watchAppPath;
  return path.join(fromReceipt.slice(0, -'.json'.length), path.basename(path.dirname(product)), path.basename(product));
}

function digestArtifact(appPath) {
  const digest = createHash('sha256');
  for (const relativePath of readdirSync(appPath, { recursive: true }).sort()) {
    const file = path.join(appPath, relativePath);
    const stat = lstatSync(file);
    const content = stat.isSymbolicLink() ? readlinkSync(file) : stat.isFile() ? readFileSync(file) : null;
    const digestOfEntry = content === null ? null : createHash('sha256').update(content).digest('hex');
    digest.update(JSON.stringify([relativePath, stat.mode, digestOfEntry]));
  }
  return digest.digest('hex');
}

function saveBuiltArtifacts() {
  const product = buildTarget === 'phone' ? iphoneAppPath : watchAppPath;
  assertAppBundle(buildTarget, product);
  if (mode === 'both') assertAppBundle('Embedded Watch app', embeddedWatchPath(product));

  const snapshot = artifactPath(buildTarget, receiptPath);
  cpSync(product, snapshot, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
  for (const target of targets) {
    receipt.artifacts[target] = artifactPath(target, receiptPath);
    console.warn(`Built ${target}: ${receipt.artifacts[target]}`);
  }
  receipt.artifactDigest = digestArtifact(snapshot);
  receipt.builtAt = new Date().toISOString();
}

function loadSavedBuild(filename) {
  const fromReceipt = realpathSync(filename);
  if (path.dirname(fromReceipt) !== receiptDirectory || path.extname(fromReceipt) !== '.json') {
    throw new Error('Choose a build receipt from logs/releases in this checkout.');
  }
  const saved = JSON.parse(readFileSync(fromReceipt, 'utf8'));
  if (!saved.builtAt || saved.mode !== mode || saved.configuration !== 'Release') {
    throw new Error(`The receipt must describe a completed Release build for ${mode}.`);
  }
  if (saved.source.digest !== receipt.source.digest) {
    throw new Error('Source changed since the saved Release build. Rebuild before installing.');
  }
  const buildReceipt = saved.buildReceipt ? realpathSync(saved.buildReceipt) : fromReceipt;
  if (path.dirname(buildReceipt) !== receiptDirectory || path.extname(buildReceipt) !== '.json') {
    throw new Error('The saved build receipt must be in logs/releases in this checkout.');
  }
  for (const target of targets) {
    const artifact = artifactPath(target, buildReceipt);
    if (saved.artifacts?.[target] !== artifact) {
      throw new Error(`The receipt has no saved ${target} app at ${artifact}.`);
    }
    assertAppBundle(target, artifact);
  }
  if (saved.artifactDigest !== digestArtifact(saved.artifacts[buildTarget])) {
    throw new Error('The saved Release artifact has changed. Rebuild before installing.');
  }
  receipt.buildReceipt = buildReceipt;
  receipt.artifactDigest = saved.artifactDigest;
  receipt.builtAt = saved.builtAt;
  receipt.source = saved.source;
  receipt.artifacts = saved.artifacts;
  receipt.xcode = saved.xcode;
  receipt.destinations = saved.destinations;
  receipt.derivedDataPath = saved.derivedDataPath;
  if (saved.result === 'failed') {
    for (const target of targets) {
      if (saved.devices[target] === receipt.devices[target] && saved.launches[target] === 'not-tested') {
        receipt.launches[target] = 'not-tested';
      }
    }
  }
}

function checkDevices(devicesToCheck = targets) {
  const udids = {};
  for (const target of devicesToCheck) {
    udids[target] = recordStep(`device:${target}`, () => assertDeviceReady(target, receipt.devices[target]));
  }
  return udids;
}

// Each saved app must carry an unexpired profile that lists its device; checked for
// every pending device before the first install, so a failure never leaves half a pair.
// A build passes no UDIDs and checks expiry only.
function checkProvisioning(targetsToCheck, udids = null) {
  receipt.provisioning ??= {};
  for (const target of targetsToCheck) {
    recordStep(`provisioning:${target}`, () => {
      const udid = udids?.[target];
      if (udids !== null && !udid) {
        throw new Error(
          `devicectl reported no UDID for the ${target} (${receipt.devices[target]}); cannot check its profile.`,
        );
      }
      const profile = readEmbeddedProfile(receipt.artifacts[target]);
      const now = new Date();
      receipt.provisioning[target] = { profile: profile.name, expiresAt: profile.expiresAt.toISOString() };
      const problem = provisioningProblem({ target, profile, now, udid });
      if (problem) throw new Error(problem);
      if (expiresSoon(profile, now)) {
        receipt.provisioning[target].warning =
          `The ${target} provisioning profile expires at ${profile.expiresAt.toISOString()}; ` +
          'the installed app stops launching then. Rebuild after it expires.';
        console.warn(receipt.provisioning[target].warning);
      }
    });
  }
}

function installArtifacts() {
  if (captureSource(projectRoot).digest !== receipt.source.digest) {
    throw new Error('Source changed before installation. Rebuild before installing.');
  }
  const pending = targets.filter((target) => receipt.launches[target] !== 'not-tested');
  checkProvisioning(pending, checkDevices(pending));
  for (const target of pending) {
    recordStep(`install:${target}`, () => {
      assertDeviceReady(target, receipt.devices[target]);
      install(receipt.devices[target], receipt.artifacts[target]);
      receipt.launches[target] = 'not-tested';
    });
  }
  receipt.result = 'installed';
}

function prepareBuild() {
  console.warn(
    'Before running: use Node 24, install packages with npm ci, and sync Pods with cd ios && pod install --no-repo-update.',
  );
  console.warn('Xcode must be signed in to the project team. Metro is not required.');
  recordStep('xcode', () => {
    try {
      receipt.xcode = readCommand('xcodebuild', ['-version']);
    } catch {
      throw new Error(
        'Full Xcode is required. Select it with xcode-select, open it once to finish setup and accept its license, then retry.',
      );
    }
  });
  console.warn(
    JSON.stringify({
      node: receipt.node,
      xcode: receipt.xcode,
      mode,
      derivedDataPath,
      destinations: receipt.destinations,
    }),
  );
  recordStep('dependencies', () => run(process.execPath, ['scripts/check-dependencies.mjs']));
  const sqliteInputs = recordStep('pods', checkPods);
  recordStep('shared-schemes', assertSharedSchemes);
  recordStep('signing-identity', assertSigningIdentity);
  if (!buildOnly) checkDevices();
  console.warn('Build preflight passed.');
  return sqliteInputs;
}

function buildArtifacts(sqliteInputs) {
  loadDotEnv();
  mkdirSync(derivedDataPath, { recursive: true });
  const lockPath = path.join(derivedDataPath, '.omni-release-build.lock');
  try {
    mkdirSync(lockPath);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error(`Found another Release build is using ${derivedDataPath}. Lock: ${lockPath}`);
  }
  try {
    const cacheStamp = path.join(derivedDataPath, '.omni-native-inputs');
    const previous = existsSync(cacheStamp) ? readFileSync(cacheStamp, 'utf8') : null;
    const nativeInputs = JSON.stringify([receipt.source.nativeDigest, receipt.xcode, process.version, sqliteInputs]);
    if (previous !== nativeInputs) {
      recordStep('clean-native-cache', () => {
        rmSync(path.join(derivedDataPath, 'ModuleCache.noindex'), { recursive: true, force: true });
        run('xcodebuild', [
          '-workspace',
          'ios/omnibikern.xcworkspace',
          '-scheme',
          buildScheme,
          '-configuration',
          'Release',
          '-derivedDataPath',
          derivedDataPath,
          'clean',
        ]);
      });
    }
    recordStep(`build:${buildScheme}`, () => build(buildScheme, receipt.destinations[buildTarget]));
    if (captureSource(projectRoot).digest !== receipt.source.digest)
      throw new Error('Source changed during build; rebuild before installing.');
    writeFileSync(cacheStamp, nativeInputs);
    recordStep('save-artifacts', saveBuiltArtifacts);
    checkProvisioning(targets);
    receipt.result = 'built';
  } finally {
    rmSync(lockPath, { recursive: true, force: true });
  }
}

saveReceipt();
try {
  if (installFrom === undefined) {
    const sqliteInputs = prepareBuild();
    if (preflightOnly) {
      receipt.result = 'preflight-passed';
    } else {
      buildArtifacts(sqliteInputs);
      if (!buildOnly) installArtifacts();
    }
  } else {
    recordStep('load-artifacts', () => loadSavedBuild(installFrom));
    installArtifacts();
  }
} catch (error) {
  receipt.result = 'failed';
  receipt.error = error.message;
  process.exitCode = 1;
  console.error(error.message);
} finally {
  receipt.finishedAt = new Date().toISOString();
  saveReceipt();
  console.warn(`Release evidence: ${receiptPath}`);
  // Repeated at the end, where a reader of the closing lines sees it.
  for (const { warning } of Object.values(receipt.provisioning ?? {})) {
    if (warning) console.warn(warning);
  }
  if (receipt.builtAt && receipt.result !== 'installed') {
    console.warn(`Install the saved Release with: npm run ios:release:${mode} -- --install-from "${receiptPath}"`);
  }
  if (receipt.result === 'installed') {
    console.warn(`After opening the installed apps, verify: npm run watch:diagnose -- --receipt "${receiptPath}"`);
    if (mode === 'phone') console.warn('Only the iPhone was updated. Use npm run ios:release to update both devices.');
  }
}
