import { printHookOutput, readHookInput } from './read-hook-input.mjs';

const prebuildCommand = /(^|[;&|(])\s*((npx|bunx|yarn|pnpm)\s+)?expo\s+prebuild/;
const androidOnly = /(--platform|-p)\s+android/;
const refusal =
  "expo prebuild replaces ios/, Watch target included. Copy the config plugin's iOS output into the tracked project by hand; npm run check:native-config lists what is missing.";

export function isIosPrebuild(command) {
  return prebuildCommand.test(command) && !androidOnly.test(command);
}

const command = readHookInput().tool_input?.command ?? '';

if (isIosPrebuild(command)) {
  printHookOutput({ permissionDecision: 'deny', permissionDecisionReason: refusal });
}
