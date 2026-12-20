import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

function runGuard(guardName, toolInput) {
  const guardRun = spawnSync(process.execPath, [`scripts/agent-guards/${guardName}.mjs`], {
    input: JSON.stringify({ tool_input: toolInput }),
    encoding: 'utf8',
  });

  assert.equal(guardRun.status, 0, guardRun.stderr);

  return guardRun.stdout ? JSON.parse(guardRun.stdout).hookSpecificOutput : null;
}

test('an iOS prebuild is denied with the way to apply plugin output by hand', () => {
  const iosPrebuilds = [
    'npx expo prebuild',
    'npx expo prebuild --clean',
    'npm test && expo prebuild -p ios',
    'echo start\nnpx expo prebuild',
    'echo $(npx expo prebuild)',
    'npx expo prebuild --clean; echo --platform android',
    'npm test & npx expo prebuild',
    'env CI=1 npx expo@58 prebuild',
    'sh -c "npx expo prebuild"',
  ];

  for (const command of iosPrebuilds) {
    const guardOutput = runGuard('expo-prebuild', { command });

    assert.equal(guardOutput?.permissionDecision, 'deny', command);
    assert.match(guardOutput.permissionDecisionReason, /check:native-config/);
  }
});

test('an Android-only prebuild and unrelated commands pass', () => {
  for (const command of ['npx expo prebuild --platform android', 'npx expo start', 'npm run lint']) {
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
