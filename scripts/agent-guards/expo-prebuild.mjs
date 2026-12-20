import { printHookOutput, readHookInput } from './read-hook-input.mjs';

const substitution = '\u0001';
const separators = new Set([';', '&', '|', '(', ')', '\n', '`', substitution]);
const shells = new Set(['sh', 'bash', 'zsh']);
const launchers = new Set(['npx', 'bunx', 'yarn', 'pnpm']);
const launcherSubcommands = new Set(['exec', 'dlx', 'run']);
const assignment = /^[A-Za-z_]\w*=/;
const expoBinary = /^expo(@\S+)?$/;
const refusal =
  "expo prebuild replaces ios/, Watch target included. Copy the config plugin's iOS output into the tracked project by hand; npm run check:native-config lists what is missing.";

export function splitCommands(script) {
  const commands = [[]];
  let token = '';
  let quote = null;
  let inComment = false;

  const endToken = () => {
    if (token) {
      commands.at(-1).push(token);
      token = '';
    }
  };

  const source = script.replaceAll('\\\n', ' ').replaceAll('$(', substitution);

  for (const character of source) {
    if (inComment) {
      inComment = character !== '\n';

      if (!inComment) {
        commands.push([]);
      }
    } else if (quote) {
      if (character === quote) {
        quote = null;
      } else {
        token += character;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '#' && !token) {
      inComment = true;
    } else if (separators.has(character)) {
      endToken();
      commands.push([]);
    } else if (/\s/.test(character)) {
      endToken();
    } else {
      token += character;
    }
  }

  endToken();

  return commands.filter((words) => words.length > 0);
}

function skipLauncher(words) {
  let position = 0;

  while (assignment.test(words[position] ?? '') || words[position] === 'env') {
    position++;
  }

  if (words[position] === 'npm' && words[position + 1] === 'exec') {
    position += 2;
  } else if (launchers.has(words[position])) {
    position++;

    if (launcherSubcommands.has(words[position])) {
      position++;
    }
  }

  while (words[position]?.startsWith('-')) {
    position++;
  }

  return words.slice(position);
}

function targetsOnlyAndroid(prebuildArgs) {
  const platforms = prebuildArgs.flatMap((word, index) => {
    if (word.startsWith('--platform=')) {
      return [word.slice('--platform='.length)];
    }

    return word === '--platform' || word === '-p' ? [prebuildArgs[index + 1]] : [];
  });

  return platforms.length > 0 && platforms.at(-1) === 'android';
}

function substitutionInQuotes(word) {
  const substitutionStart = Math.max(word.indexOf(substitution), word.indexOf('`'));

  return substitutionStart === -1 ? null : word.slice(substitutionStart + 1);
}

function isIosPrebuildCommand(words) {
  const [binary, ...binaryArgs] = skipLauncher(words);
  const quotedSubstitutions = words.map(substitutionInQuotes).filter((quotedScript) => quotedScript !== null);

  if (quotedSubstitutions.some(isIosPrebuild)) {
    return true;
  }

  if (shells.has(binary) && binaryArgs[0] === '-c') {
    return isIosPrebuild(binaryArgs[1] ?? '');
  }

  if (binary === 'eval') {
    return isIosPrebuild(binaryArgs.join(' '));
  }

  return expoBinary.test(binary ?? '') && binaryArgs[0] === 'prebuild' && !targetsOnlyAndroid(binaryArgs.slice(1));
}

export function isIosPrebuild(script) {
  return splitCommands(script).some(isIosPrebuildCommand);
}

function readCommand() {
  try {
    return readHookInput().tool_input?.command ?? '';
  } catch {
    return null;
  }
}

function main() {
  const command = readCommand();

  if (command === null) {
    printHookOutput({ permissionDecision: 'deny', permissionDecisionReason: 'Unreadable hook input.' });
  } else if (isIosPrebuild(command)) {
    printHookOutput({ permissionDecision: 'deny', permissionDecisionReason: refusal });
  }
}

if (process.argv[1]?.endsWith('expo-prebuild.mjs')) main();
