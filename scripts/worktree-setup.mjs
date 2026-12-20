import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, symlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sharedPaths = ['.env', '.scratch'];
const wantsNative = process.argv.includes('--native');

function gitPath(...gitArgs) {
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

function run(command, commandArgs, options = {}) {
  process.stdout.write(`$ ${command} ${commandArgs.join(' ')}\n`);
  const commandRun = spawnSync(command, commandArgs, { stdio: 'inherit', ...options });

  if (commandRun.status !== 0) {
    process.exit(commandRun.status ?? 1);
  }
}

function main() {
  const worktree = gitPath('rev-parse', '--show-toplevel');
  const mainCheckout = dirname(gitPath('rev-parse', '--path-format=absolute', '--git-common-dir'));

  mkdirSync(join(mainCheckout, '.scratch'), { recursive: true });

  for (const { target, link } of planSharedLinks(mainCheckout, worktree, isPresent)) {
    symlinkSync(target, link);
    process.stdout.write(`Linked ${link} -> ${target}\n`);
  }

  const dependencyCheck = spawnSync('npm', ['ls', '--depth=0'], { cwd: worktree, stdio: 'ignore' });

  if (!existsSync(join(worktree, 'node_modules')) || dependencyCheck.status !== 0) {
    run('npm', ['ci'], { cwd: worktree });
  }

  if (wantsNative) {
    run('pod', ['install', '--no-repo-update'], {
      cwd: join(worktree, 'ios'),
      env: { ...process.env, LANG: 'en_US.UTF-8' },
    });
  }

  process.stdout.write('Worktree ready. Reload the agent session so it finds the installed skills.\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
