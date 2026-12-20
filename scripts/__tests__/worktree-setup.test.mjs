import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listMissingSkills, planSharedLinks } from '../worktree-setup.mjs';

const mainCheckout = '/repo';
const worktree = '/repo/.claude/worktrees/topic';

test('a fresh worktree links .scratch and the .env the main checkout has', () => {
  const presentPaths = new Set(['/repo/.env']);

  assert.deepEqual(
    planSharedLinks(mainCheckout, worktree, (path) => presentPaths.has(path)),
    [
      { target: '/repo/.env', link: '/repo/.claude/worktrees/topic/.env' },
      { target: '/repo/.scratch', link: '/repo/.claude/worktrees/topic/.scratch' },
    ],
  );
});

test('a missing .env and paths already in the worktree are skipped', () => {
  const presentPaths = new Set(['/repo/.claude/worktrees/topic/.scratch']);

  assert.deepEqual(
    planSharedLinks(mainCheckout, worktree, (path) => presentPaths.has(path)),
    [],
  );
});

test('the main checkout links nothing', () => {
  assert.deepEqual(
    planSharedLinks(mainCheckout, mainCheckout, () => false),
    [],
  );
});

test('a skill missing from any discovery folder is listed', () => {
  const presentPaths = new Set(['.agents/skills/tdd', '.claude/skills/tdd', '.agents/skills/pr']);

  assert.deepEqual(
    listMissingSkills(['tdd', 'pr'], (path) => presentPaths.has(path)),
    ['.claude/skills/pr'],
  );
});
