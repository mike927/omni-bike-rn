import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildReviewCommand } from '../review.mjs';

test('Astra reviews against origin/main on gpt-6.3-astra at high effort', () => {
  const { command, commandArgs } = buildReviewCommand('astra', 'chore/topic');

  assert.equal(command, 'npx');
  assert.deepEqual(commandArgs.slice(0, 6), [
    '--yes',
    '@openai/codex@latest',
    'exec',
    'review',
    '--base',
    'origin/main',
  ]);
  assert.ok(commandArgs.includes('gpt-6.3-astra'));
  assert.ok(commandArgs.includes('model_reasoning_effort="high"'));
});

test('Fable gets the code-review prompt before any variadic flag', () => {
  const { command, commandArgs } = buildReviewCommand('fable', 'chore/topic');

  assert.equal(command, 'claude');
  assert.equal(commandArgs[0], '-p');
  assert.match(commandArgs[1], /^\/code-review high chore\/topic/);
  assert.deepEqual(commandArgs.slice(2, 6), ['--model', 'claude-fable-5-2', '--effort', 'high']);
});

test('an unknown reviewer has no command', () => {
  assert.equal(buildReviewCommand('gemini', 'chore/topic'), null);
});
