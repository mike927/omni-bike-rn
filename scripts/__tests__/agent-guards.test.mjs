import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

import { isPrebuild } from '../agent-guards/expo-prebuild.mjs';

const denied = [
  'npx expo prebuild --clean',
  'expo prebuild -p android',
  'npm test && npx expo prebuild',
  'echo start\nnpx --yes expo@58 prebuild',
  'CI=1 pnpm exec expo prebuild',
  'node_modules/.bin/expo prebuild',
  'npx @expo/cli prebuild',
];

const allowed = [
  'npx expo start',
  'npx expo config --type prebuild --json',
  'git log --grep expo --grep prebuild',
  'git commit -m "Deny expo prebuild wherever it appears"',
  'git commit -m "$(cat <<\'EOF\'\nNever run expo prebuild (it replaces ios/)\nEOF\n)"',
  "gh pr comment 12 --body 'Never run `expo prebuild` for iOS'",
  'gh pr create --body "The \\"npx expo prebuild\\" command is denied"',
];

function runHook(input) {
  return spawnSync(process.execPath, ['scripts/agent-guards/expo-prebuild.mjs'], { input, encoding: 'utf8' }).stdout;
}

test('an ordinary expo prebuild run is denied', () => {
  for (const command of denied) {
    assert.equal(isPrebuild(command), true, command);
  }
});

test('a command that only names prebuild in text passes', () => {
  for (const command of allowed) {
    assert.equal(isPrebuild(command), false, command);
  }
});

test('the hook denies with the way to apply plugin output by hand, and denies unreadable input', () => {
  const refusal = JSON.parse(runHook(JSON.stringify({ tool_input: { command: 'npx expo prebuild' } })));

  assert.match(refusal.hookSpecificOutput.permissionDecisionReason, /check:native-config/);
  assert.equal(JSON.parse(runHook('not json')).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(runHook(JSON.stringify({ tool_input: { command: 'npx expo start' } })), '');
});
