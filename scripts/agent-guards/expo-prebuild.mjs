import { printHookOutput, readHookInput } from './read-hook-input.mjs';

const commandSeparator = /\n|;|&&|\|\||\||\(|\)|`|\$\(/;
const prebuildSegment = /^\s*((npx|bunx|yarn|pnpm)\s+)?expo\s+prebuild\b/;
const androidOnly = /(--platform|-p)\s+android\b/;
const refusal =
  "expo prebuild replaces ios/, Watch target included. Copy the config plugin's iOS output into the tracked project by hand; npm run check:native-config lists what is missing.";

export function isIosPrebuild(command) {
  return command.split(commandSeparator).some((segment) => prebuildSegment.test(segment) && !androidOnly.test(segment));
}

function readCommand() {
  try {
    return readHookInput().tool_input?.command ?? '';
  } catch {
    return null;
  }
}

const command = readCommand();

if (command === null || isIosPrebuild(command)) {
  printHookOutput({
    permissionDecision: 'deny',
    permissionDecisionReason: command === null ? 'Unreadable hook input.' : refusal,
  });
}
