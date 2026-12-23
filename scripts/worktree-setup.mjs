// Makes a fresh topic worktree usable: links the main checkout's .scratch and .env, then installs dependencies
// (npm ci also restores the agent skills).
import { execFileSync, spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sharedPaths = ['.env', '.scratch'];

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

// Worktree removal deletes ignored files, so specs and reviews must live in the main checkout's .scratch.
function verifySharedScratch(mainCheckout, worktree) {
  const scratch = join(worktree, '.scratch');
  const sharedScratch = join(mainCheckout, '.scratch');

  if (!lstatSync(scratch).isSymbolicLink() || realpathSync(scratch) !== realpathSync(sharedScratch)) {
    console.error(`${scratch} is not a link to ${sharedScratch}: move its files there, delete it and rerun.`);
    process.exit(1);
  }
}

function main() {
  const worktree = readGit('rev-parse', '--show-toplevel');
  const mainCheckout = dirname(readGit('rev-parse', '--path-format=absolute', '--git-common-dir'));

  if (resolve(mainCheckout) === resolve(worktree)) {
    console.error('Run this in a topic worktree, not the main checkout.');
    process.exit(1);
  }

  mkdirSync(join(mainCheckout, '.scratch'), { recursive: true });

  for (const { target, link } of planSharedLinks(mainCheckout, worktree, isPresent)) {
    symlinkSync(target, link);
    process.stdout.write(`Linked ${link} -> ${target}\n`);
  }

  verifySharedScratch(mainCheckout, worktree);

  const install = spawnSync('npm', ['ci'], { cwd: worktree, stdio: 'inherit' });

  if (install.status !== 0) {
    process.exit(install.status ?? 1);
  }

  process.stdout.write('Worktree ready. Reload the agent session so it finds the installed skills.\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
