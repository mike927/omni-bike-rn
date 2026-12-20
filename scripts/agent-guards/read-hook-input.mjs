import { readFileSync } from 'node:fs';

export function readHookInput() {
  const rawInput = readFileSync(0, 'utf8');

  return rawInput.trim() ? JSON.parse(rawInput) : {};
}

export function printHookOutput(hookSpecificOutput) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...hookSpecificOutput } }));
}
