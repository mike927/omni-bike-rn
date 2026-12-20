import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

import { isIosPrebuild } from '../agent-guards/expo-prebuild.mjs';

function runGuard(guardName, toolInput) {
  const guardRun = spawnSync(process.execPath, [`scripts/agent-guards/${guardName}.mjs`], {
    input: JSON.stringify({ tool_input: toolInput }),
    encoding: 'utf8',
  });

  assert.equal(guardRun.status, 0, guardRun.stderr);

  return guardRun.stdout ? JSON.parse(guardRun.stdout).hookSpecificOutput : null;
}

test('an iOS prebuild is denied with the way to apply plugin output by hand', () => {
  const guardOutput = runGuard('expo-prebuild', { command: 'npx expo prebuild --clean' });

  assert.equal(guardOutput?.permissionDecision, 'deny');
  assert.match(guardOutput.permissionDecisionReason, /check:native-config/);
});

test('every way of launching an iOS prebuild is recognised', () => {
  const iosPrebuilds = [
    'npx expo prebuild',
    'expo prebuild -p ios',
    'npm test && expo prebuild',
    'npm test & npx expo prebuild',
    'echo start\nnpx expo prebuild',
    'echo "$(npx expo prebuild)"',
    'echo $(npx expo prebuild)',
    'env CI=1 npx --yes expo@58 prebuild',
    'pnpm exec expo prebuild',
    'npm exec expo prebuild',
    'sh -c "npx expo prebuild"',
    'npx expo \\\n prebuild',
    'npx expo prebuild -p android -p ios',
    'npx expo prebuild --clean # -p android',
    'time npx expo prebuild',
    'nohup npx expo prebuild',
    'echo ios | xargs npx expo prebuild -p',
    'node_modules/.bin/expo prebuild',
    'npx -p expo expo prebuild',
    'bash -lc "npx expo prebuild"',
    'zsh -ec "expo prebuild --clean"',
  ];

  for (const command of iosPrebuilds) {
    assert.equal(isIosPrebuild(command), true, command);
  }
});

test('an Android-only prebuild and commands that only mention prebuild pass', () => {
  const allowedCommands = [
    'npx expo prebuild --platform android',
    'npx expo prebuild --platform=android',
    'npx expo start',
    'git commit -m "Deny expo prebuild wherever it appears"',
    'git commit -m "Guard (Claude) against expo prebuild"',
    'grep -rn "expo prebuild" docs',
    'gh pr create --body "Never run expo prebuild"',
  ];

  for (const command of allowedCommands) {
    assert.equal(isIosPrebuild(command), false, command);
    assert.equal(runGuard('expo-prebuild', { command }), null, command);
  }
});

test('an edit to an instruction file gets the writing reminder', () => {
  const guardOutput = runGuard('instruction-file-edit', { file_path: '/repo/docs/../AGENTS.md' });

  assert.match(guardOutput?.additionalContext ?? '', /writing-agent-instructions/);
});

test('an edit to any other file gets no reminder', () => {
  assert.equal(runGuard('instruction-file-edit', { file_path: '/repo/src/App.tsx' }), null);
});
