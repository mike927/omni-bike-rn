import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const harnessFilePattern =
  /^(AGENTS|CLAUDE|CODEX|GEMINI|REVIEW|DESIGN)\.md$|^docs\/(agents\/.+|domain-model)\.md$|^ai\/skills\/.+\.md$/;
const markdownLink = /\]\(([^)\s]+)\)/g;
const importLine = /^@(\S+)$/gm;

function listHarnessFiles() {
  const trackedFiles = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
  }).split('\n');

  return trackedFiles.filter((trackedFile) => harnessFilePattern.test(trackedFile) && existsSync(trackedFile));
}

function isLocalTarget(target) {
  return !/^[a-z]+:/.test(target) && !target.startsWith('#');
}

export function findBrokenLinks(filePath, content) {
  const linkTargets = [...content.matchAll(markdownLink)].map((linkMatch) => linkMatch[1]);
  const importTargets = [...content.matchAll(importLine)].map((importMatch) => importMatch[1]);
  const localTargets = [...linkTargets, ...importTargets].filter(isLocalTarget);

  return localTargets
    .map((target) => target.split('#')[0])
    .filter((targetPath) => !existsSync(join(dirname(filePath), decodeURIComponent(targetPath))));
}

test('every relative link and import in a harness file or skill resolves', () => {
  const brokenLinks = listHarnessFiles().flatMap((harnessFile) =>
    findBrokenLinks(harnessFile, readFileSync(harnessFile, 'utf8')).map((target) => `${harnessFile} -> ${target}`),
  );

  assert.deepEqual(brokenLinks, []);
});

test('a link to a missing file is reported', () => {
  assert.deepEqual(findBrokenLinks('AGENTS.md', 'See [gone](docs/gone.md) and [web](https://x.dev).'), [
    'docs/gone.md',
  ]);
});
