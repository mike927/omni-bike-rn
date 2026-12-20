import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildReviewCommand, topicSlug } from '../review.mjs';

test('each reviewer runs read-only at high effort against origin/main', () => {
  const astra = buildReviewCommand('astra', 'chore/topic').commandArgs.join(' ');
  const fable = buildReviewCommand('fable', 'chore/topic').commandArgs.join(' ');

  assert.match(astra, /exec review --base origin\/main .*model_reasoning_effort="high" .*sandbox_mode="read-only"/);
  assert.match(fable, /^-p \/code-review high chore\/topic --append-system-prompt .*REVIEW\.md/);
  assert.match(fable, /--effort high --permission-mode dontAsk/);
});

test('an unknown reviewer has no command, and reports go to the branch topic folder', () => {
  assert.equal(buildReviewCommand('gemini', 'chore/topic'), null);
  assert.equal(topicSlug('chore/harness-core'), 'harness-core');
});
