import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildReviewCommand, topicSlug } from '../review.mjs';

test('Astra runs the pinned local Codex against origin/main on gpt-6.3-astra at high effort', () => {
  const { command, commandArgs } = buildReviewCommand('astra', 'chore/topic');

  assert.equal(command, 'npx');
  assert.deepEqual(commandArgs.slice(0, 6), ['--no-install', 'codex', 'exec', 'review', '--base', 'origin/main']);
  assert.ok(commandArgs.includes('gpt-6.3-astra'));
  assert.ok(commandArgs.includes('model_reasoning_effort="high"'));
  assert.ok(commandArgs.includes('sandbox_mode="read-only"'));
});

test('Fable gets the code-review prompt first and runs read-only', () => {
  const { command, commandArgs } = buildReviewCommand('fable', 'chore/topic');

  assert.equal(command, 'claude');
  assert.equal(commandArgs[0], '-p');
  assert.equal(commandArgs[1], '/code-review high chore/topic');
  assert.equal(commandArgs[2], '--append-system-prompt');
  assert.deepEqual(commandArgs.slice(4, 10), [
    '--model',
    'claude-fable-5-2',
    '--effort',
    'high',
    '--permission-mode',
    'dontAsk',
  ]);
  assert.equal(commandArgs[commandArgs.indexOf('--tools') + 1], 'Read,Grep,Glob,Agent,Bash');
});

test('an unknown reviewer has no command', () => {
  assert.equal(buildReviewCommand('gemini', 'chore/topic'), null);
});

test('reports go to the topic folder named after the branch', () => {
  assert.equal(topicSlug('chore/harness-core'), 'harness-core');
});
