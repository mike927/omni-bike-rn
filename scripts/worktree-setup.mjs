// Makes a fresh topic worktree usable: shared .scratch and .env, dependencies matching the lockfile, installed
// agent skills, and with --native the CocoaPods install.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sharedPaths = ['.env', '.scratch'];
const skillDiscoveryRoots = ['.agents/skills', '.claude/skills'];
const lockfileMarker = join('node_modules', '.worktree-setup-lockfile-hash');

function readGit(...gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8' }).trim();
}

function isPresent(path) {
  try {
    lstatSync(path);

    return true;
  } catch {
    return false;
  }
}

export function planSharedLinks(mainCheckout, worktree, isPresentAt) {
  if (resolve(mainCheckout) === resolve(worktree)) {
    return [];
  }

  return sharedPaths
    .filter((sharedPath) => sharedPath === '.scratch' || isPresentAt(join(mainCheckout, sharedPath)))
    .filter((sharedPath) => !isPresentAt(join(worktree, sharedPath)))
    .map((sharedPath) => ({ target: join(mainCheckout, sharedPath), link: join(worktree, sharedPath) }));
}

export function listMissingSkills(expectedSkillNames, isPresentAt) {
  return skillDiscoveryRoots.flatMap((discoveryRoot) =>
    expectedSkillNames
      .map((skillName) => join(discoveryRoot, skillName))
      .filter((skillPath) => !isPresentAt(skillPath)),
  );
}

function listExpectedSkills() {
  const lockedSkillNames = Object.keys(JSON.parse(readFileSync('skills-lock.json', 'utf8')).skills);
  const customSkillNames = readdirSync('ai/skills').filter((skillName) =>
    existsSync(join('ai/skills', skillName, 'SKILL.md')),
  );

  return [...lockedSkillNames, ...customSkillNames];
}

function hashLockfile() {
  return createHash('sha256').update(readFileSync('package-lock.json')).digest('hex');
}

function run(command, commandArgs, options = {}) {
  process.stdout.write(`$ ${command} ${commandArgs.join(' ')}\n`);
  const commandRun = spawnSync(command, commandArgs, { stdio: 'inherit', ...options });

  if (commandRun.status !== 0) {
    process.exit(commandRun.status ?? 1);
  }
}

function linkSharedPaths(mainCheckout, worktree) {
  mkdirSync(join(mainCheckout, '.scratch'), { recursive: true });

  for (const { target, link } of planSharedLinks(mainCheckout, worktree, isPresent)) {
    symlinkSync(target, link);
    process.stdout.write(`Linked ${link} -> ${target}\n`);
  }
}

// Worktree removal deletes ignored files, so specs and reviews must live in the main checkout's .scratch.
function verifySharedScratch(mainCheckout, worktree) {
  const scratch = join(worktree, '.scratch');
  const sharedScratch = join(mainCheckout, '.scratch');

  if (resolve(mainCheckout) === resolve(worktree)) {
    return;
  }

  if (!lstatSync(scratch).isSymbolicLink() || realpathSync(scratch) !== realpathSync(sharedScratch)) {
    console.error(`${scratch} is not a link to ${sharedScratch}: move its files there, delete it and rerun.`);
    process.exit(1);
  }
}

function installDependencies() {
  const lockfileHash = hashLockfile();
  const installedHash = existsSync(lockfileMarker) ? readFileSync(lockfileMarker, 'utf8') : null;

  if (installedHash !== lockfileHash) {
    run('npm', ['ci']);
    writeFileSync(lockfileMarker, lockfileHash);
  }
}

function ensureSkills() {
  const expectedSkills = listExpectedSkills();

  if (listMissingSkills(expectedSkills, existsSync).length) {
    run('npm', ['run', 'skills:install']);
  }

  const missingSkills = listMissingSkills(expectedSkills, existsSync);

  if (missingSkills.length) {
    console.error(`Skills are still missing: ${missingSkills.join(', ')}`);
    process.exit(1);
  }
}

function main() {
  const worktree = readGit('rev-parse', '--show-toplevel');
  const mainCheckout = dirname(readGit('rev-parse', '--path-format=absolute', '--git-common-dir'));

  process.chdir(worktree);
  linkSharedPaths(mainCheckout, worktree);
  verifySharedScratch(mainCheckout, worktree);
  installDependencies();
  ensureSkills();

  if (process.argv.includes('--native')) {
    run('pod', ['install', '--no-repo-update'], { cwd: 'ios', env: { ...process.env, LANG: 'en_US.UTF-8' } });
  }

  process.stdout.write('Worktree ready. Reload the agent session so it finds the installed skills.\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
