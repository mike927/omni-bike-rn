import { basename } from 'node:path';

import { printHookOutput, readHookInput } from './read-hook-input.mjs';

const instructionFiles = new Set(['AGENTS.md', 'CLAUDE.md', 'CODEX.md', 'GEMINI.md']);
const reminder =
  'You are editing a harness instruction file. Follow the writing-agent-instructions skill: terse imperative directives, one rule per line, no inline rationale, match the existing voice, cut any line that does not change agent behaviour.';

const filePath = readHookInput().tool_input?.file_path ?? '';

if (instructionFiles.has(basename(filePath))) {
  printHookOutput({ additionalContext: reminder });
}
