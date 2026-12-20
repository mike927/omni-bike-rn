import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

import { isIosPrebuild } from '../agent-guards/expo-prebuild.mjs';

const mustDeny = [
  'npx expo prebuild',
  'npx expo prebuild --clean',
  'expo prebuild -p ios',
  'npm test && expo prebuild',
  'npm test & npx expo prebuild',
  'echo start\nnpx expo prebuild',
  'echo $(npx expo prebuild)',
  'echo "$(npx expo prebuild)"',
  'echo "$(npx expo prebuild) `date`"',
  'echo "`date` $(npx expo prebuild)"',
  'env CI=1 npx --yes expo@58 prebuild',
  'pnpm exec expo prebuild',
  'npm exec expo prebuild',
  'npm exec -- expo prebuild',
  'npx -p expo expo prebuild',
  'npx @expo/cli prebuild',
  'time npx expo prebuild',
  'nohup npx expo prebuild',
  'echo ios | xargs npx expo prebuild -p',
  'node_modules/.bin/expo prebuild',
  '"$PWD/node_modules/.bin/expo" prebuild --clean',
  '"expo" prebuild',
  'ex"po" prebuild',
  'npx "expo" prebuild',
  'npx expo "prebuild"',
  'npx expo pre\\build',
  'npx expo \\\n prebuild',
  'sh -c "npx expo prebuild"',
  'bash -lc "npx expo prebuild"',
  'zsh -ec "expo prebuild --clean"',
  '"bash" -c -- "npx expo prebuild"',
  'eval "npx expo prebuild"',
  '"eval" "npx expo prebuild"',
  'sh <<EOF\nnpx expo prebuild\nEOF',
  'cat <<EOF\n$(npx expo prebuild)\nEOF',
  'npx expo prebuild -p android -p ios',
  'npx expo prebuild . -- -p android',
  'npx expo prebuild --clean # -p android',
];

const mustAllow = [
  'npx expo prebuild --platform android',
  'npx expo prebuild --platform=android',
  'npx expo prebuild -p android --clean',
  'npx expo start',
  'npx expo config --type prebuild --json',
  'git log --grep expo --grep prebuild',
  'grep -rn "expo prebuild" docs',
  'git commit -m "Deny expo prebuild wherever it appears"',
  'git commit -m "Match expo and prebuild as unquoted tokens in the guard"',
  'git commit -m "Guard (Claude) against expo prebuild"',
  'git commit -m "$(cat <<\'EOF\'\nDeny expo prebuild wherever it appears\nEOF\n)"',
  'gh pr create --body "$(cat <<\'EOF\'\nNever run `npx expo prebuild` for iOS.\nEOF\n)"',
  "gh pr comment 12 --body 'Never run `expo prebuild` for iOS'",
  'gh pr create --body "The \\"npx expo prebuild --clean\\" command is denied"',
  "cat > notes.md <<'EOF'\nnpx expo prebuild is denied\nEOF",
  'git commit -F .scratch/harness-core/commit-message.txt',
];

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

test('unreadable hook input is denied', () => {
  const guardRun = spawnSync(process.execPath, ['scripts/agent-guards/expo-prebuild.mjs'], {
    input: 'not json',
    encoding: 'utf8',
  });

  assert.equal(JSON.parse(guardRun.stdout).hookSpecificOutput.permissionDecision, 'deny');
});

test('every ordinary way of running an iOS prebuild is denied', () => {
  for (const command of mustDeny) {
    assert.equal(isIosPrebuild(command), true, command);
  }
});

test('an Android-only prebuild and commands that only mention prebuild pass', () => {
  for (const command of mustAllow) {
    assert.equal(isIosPrebuild(command), false, command);
  }
});

test('the hook passes an allowed command without output', () => {
  assert.equal(runGuard('expo-prebuild', { command: 'npx expo start' }), null);
});

test('an edit to an instruction file gets the writing reminder', () => {
  const guardOutput = runGuard('instruction-file-edit', { file_path: '/repo/docs/../AGENTS.md' });

  assert.match(guardOutput?.additionalContext ?? '', /writing-agent-instructions/);
});

test('an edit to any other file gets no reminder', () => {
  assert.equal(runGuard('instruction-file-edit', { file_path: '/repo/src/App.tsx' }), null);
});
