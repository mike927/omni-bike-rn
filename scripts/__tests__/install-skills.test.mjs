import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

test('postinstall uses a pinned frozen skill restore and preserves the lockfile', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'omni-skills-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'scripts'));
  for (const script of ['install-skills.mjs', 'postinstall.mjs']) {
    copyFileSync(new URL(`../${script}`, import.meta.url), path.join(root, 'scripts', script));
  }
  const lockfile = path.join(root, 'skills-lock.json');
  const initialLock = readFileSync(new URL('../../skills-lock.json', import.meta.url), 'utf8');
  const { version, skills } = JSON.parse(initialLock);
  assert.equal(version, 2);
  for (const skill of Object.values(skills)) {
    if (skill.sourceType === 'github') {
      assert.match(skill.commit, /^[a-f0-9]{40}$/);
    }
  }
  writeFileSync(lockfile, initialLock);
  const fakeNpm = path.join(root, 'fake-npm.mjs');
  writeFileSync(
    fakeNpm,
    `import { writeFileSync } from 'node:fs';
writeFileSync('restore-args.json', JSON.stringify(process.argv.slice(2)));
`,
  );
  const result = spawnSync(process.execPath, ['scripts/postinstall.mjs'], {
    cwd: root,
    env: { ...process.env, CI: '', SKIP_LIFECYCLE_SCRIPTS: '', npm_execpath: fakeNpm },
    encoding: 'utf8',
  });

  assert.equal(result.status, 0, result.stderr);
  // postinstall warns and returns success even if the restore failed.
  assert.doesNotMatch(result.stderr, /agent-skills restore skipped/);
  assert.equal(readFileSync(lockfile, 'utf8'), initialLock);
  const args = JSON.parse(readFileSync(path.join(root, 'restore-args.json'), 'utf8'));
  assert.deepEqual(args, ['exec', '--yes', '--package=skills@1.9.1', '--', 'skills', 'install', '--frozen-lockfile']);
});
