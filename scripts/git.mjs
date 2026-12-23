import { execFileSync } from 'node:child_process';

/** The trimmed output of a git command run in the current directory. */
export function readGit(...gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8' }).trim();
}
