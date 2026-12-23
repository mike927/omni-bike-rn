import { execFileSync } from 'node:child_process';

export function readGit(...gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8' }).trim();
}
