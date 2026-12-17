/* eslint sonarjs/no-os-command-from-path: off -- Uses the git on PATH, like the git that runs the commit. */
// PreToolUse hook: denies a `git commit` in a checkout whose husky hooks were never generated.
// Without `.husky/_/pre-commit`, git skips lint-staged and typecheck silently (fresh worktrees).
import { execFileSync } from 'node:child_process';
import { accessSync, constants, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const COMMIT = /\bgit\b((?:\s+-[cC]\s+\S+)*)\s+commit\b/;

function readStdin() {
  try {
    return JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return null;
  }
}

function unquote(value) {
  return value.replaceAll(/^['"]|['"]$/g, '');
}

function commitDir(command, cwd) {
  const match = command.match(COMMIT);
  if (!match) return null;
  const dashC = match[1].match(/-C\s+(\S+)/);
  if (dashC) return path.resolve(cwd, unquote(dashC[1]));
  const before = command.slice(0, match.index);
  const cd = [...before.matchAll(/\bcd\s+(\S+)/g)].pop();
  return cd ? path.resolve(cwd, unquote(cd[1])) : cwd;
}

function isExecutable(file) {
  try {
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

const input = readStdin();
const command = input?.tool_input?.command;
if (typeof command !== 'string') process.exit(0);

const dir = commitDir(command, input.cwd ?? process.cwd());
if (!dir) process.exit(0);

let root;
try {
  root = execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
} catch {
  process.exit(0);
}

const usesHusky = existsSync(path.join(root, '.husky', 'pre-commit'));
if (!usesHusky || isExecutable(path.join(root, '.husky', '_', 'pre-commit'))) process.exit(0);

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `Husky hooks are missing in ${root}, so this commit would skip pre-commit. Run \`npm run prepare\` there, then commit again.`,
    },
  }),
);
