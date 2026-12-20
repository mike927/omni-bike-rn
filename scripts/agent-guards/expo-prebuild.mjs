// Claude Code hook: denies `expo prebuild`, which replaces ios/ (Watch target included). Quoted text is
// ignored, so a commit message or PR body may name the command. It stops ordinary runs, not a determined one.
import { readFileSync } from 'node:fs';

const quotedText = /'[^']*'|"(?:\\.|[^"\\])*"/g;
const commandSeparator = /[;&|\n]/;
const prebuild = /(^|[\s/])(expo|@expo\/cli)(@\S+)?\s+prebuild\b/;
const refusal =
  "expo prebuild replaces ios/, Watch target included. Copy the config plugin's iOS output into the tracked project by hand; npm run check:native-config lists what is missing.";

export function isPrebuild(command) {
  return command
    .replaceAll(quotedText, '')
    .split(commandSeparator)
    .some((segment) => prebuild.test(segment));
}

function readCommand() {
  try {
    return JSON.parse(readFileSync(0, 'utf8')).tool_input?.command ?? '';
  } catch {
    return null;
  }
}

function deny(reason) {
  const hookSpecificOutput = {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason: reason,
  };

  process.stdout.write(JSON.stringify({ hookSpecificOutput }));
}

if (process.argv[1]?.endsWith('expo-prebuild.mjs')) {
  const command = readCommand();

  if (command === null) {
    deny('Unreadable hook input.');
  } else if (isPrebuild(command)) {
    deny(refusal);
  }
}
