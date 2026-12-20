import { basename } from 'node:path';

import { printHookOutput, readHookInput } from './read-hook-input.mjs';

const substitution = '\u0001';
const separators = new Set([';', '&', '|', '(', ')', '\n', '`', substitution]);
const shells = new Set(['sh', 'bash', 'zsh']);
const shortFlags = /^-[a-z]+$/;
const expoBinary = /^expo(@\S+)?$/;
const refusal =
  "expo prebuild replaces ios/, Watch target included. Copy the config plugin's iOS output into the tracked project by hand; npm run check:native-config lists what is missing.";

export function splitCommands(script) {
  const commands = [[]];
  let token = '';
  let isQuotedToken = false;
  let quote = null;
  let inComment = false;

  const endToken = () => {
    if (token || isQuotedToken) {
      commands.at(-1).push({ text: token, isQuoted: isQuotedToken });
      token = '';
      isQuotedToken = false;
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
      isQuotedToken = true;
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
  const substitutionStart = Math.max(word.text.indexOf(substitution), word.text.indexOf('`'));

  return word.isQuoted && substitutionStart !== -1 ? word.text.slice(substitutionStart + 1) : null;
}

function isShellCommandFlag(word) {
  return shortFlags.test(word.text) && word.text.includes('c');
}

function runsShellScript(words) {
  const shellIndex = words.findIndex((word) => !word.isQuoted && shells.has(basename(word.text)));
  const flagIndex = words.findIndex((word, index) => index > shellIndex && isShellCommandFlag(word));

  return shellIndex !== -1 && flagIndex !== -1 && isIosPrebuild(words[flagIndex + 1]?.text ?? '');
}

function runsEval(words) {
  const evalIndex = words.findIndex((word) => !word.isQuoted && word.text === 'eval');

  return (
    evalIndex !== -1 &&
    isIosPrebuild(
      words
        .slice(evalIndex + 1)
        .map((word) => word.text)
        .join(' '),
    )
  );
}

function runsExpoPrebuild(words) {
  const expoIndex = words.findIndex((word) => !word.isQuoted && expoBinary.test(basename(word.text)));
  const prebuildIndex = words.findIndex(
    (word, index) => expoIndex !== -1 && index > expoIndex && !word.isQuoted && word.text === 'prebuild',
  );

  return prebuildIndex !== -1 && !targetsOnlyAndroid(words.slice(prebuildIndex + 1).map((word) => word.text));
}

function isIosPrebuildCommand(words) {
  const quotedSubstitutions = words.map(substitutionInQuotes).filter((quotedScript) => quotedScript !== null);

  return (
    quotedSubstitutions.some(isIosPrebuild) || runsShellScript(words) || runsEval(words) || runsExpoPrebuild(words)
  );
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
