// Denies `expo prebuild` for iOS. Reads the command as the shell does: quotes, escapes, substitutions and
// heredocs. Text in quotes and quoted heredocs is data, so a commit message or PR body may name the command.
import { basename } from 'node:path';

import { printHookOutput, readHookInput } from './read-hook-input.mjs';

const commandSeparators = new Set([';', '&', '|', '(', ')']);
const wordBreak = /[\s<>]/;
const heredocDelimiterEnd = /[\s;&|()<>]/;
const doubleQuoteEscapes = new Set(['"', '\\', '$', '`', '\n']);
const shells = new Set(['sh', 'bash', 'zsh']);
const shortFlags = /^-[A-Za-z]+$/;
const expoBinary = /^expo(@\S+)?$/;
const expoCliPackage = /^@expo\/cli(@\S+)?$/;
const refusal =
  "expo prebuild replaces ios/, Watch target included. Copy the config plugin's iOS output into the tracked project by hand; npm run check:native-config lists what is missing.";

function extractParenthesised(source, start) {
  let depth = 1;

  for (let index = start; index < source.length; index++) {
    depth += { '(': 1, ')': -1 }[source[index]] ?? 0;

    if (depth === 0) {
      return { inner: source.slice(start, index), end: index + 1 };
    }
  }

  return { inner: source.slice(start), end: source.length };
}

function extractBackticked(source, start) {
  const closing = source.indexOf('`', start);
  const end = closing === -1 ? source.length : closing;

  return { inner: source.slice(start, end), end: end + 1 };
}

function extractSubstitution(source, index) {
  return source[index] === '`' ? extractBackticked(source, index + 1) : extractParenthesised(source, index + 2);
}

function startsSubstitution(source, index) {
  return source[index] === '`' || source.startsWith('$(', index);
}

// Reads text where the shell expands substitutions: inside double quotes, up to the closing quote, or a whole
// unquoted heredoc body.
function scanExpandable(source, start, terminator) {
  const substitutions = [];
  let text = '';
  let index = start;

  while (index < source.length && source[index] !== terminator) {
    if (source[index] === '\\' && doubleQuoteEscapes.has(source[index + 1])) {
      text += source[index + 1] === '\n' ? '' : source[index + 1];
      index += 2;
    } else if (startsSubstitution(source, index)) {
      const substitution = extractSubstitution(source, index);

      substitutions.push(substitution.inner);
      index = substitution.end;
    } else {
      text += source[index];
      index++;
    }
  }

  return { text, substitutions, end: index + 1 };
}

class ShellLexer {
  constructor(source) {
    this.source = source;
    this.index = 0;
    this.commands = [];
    this.substitutions = [];
    this.pendingHeredocs = [];
    this.command = { words: [], heredocs: [] };
    this.word = '';
    this.hasWord = false;
  }

  parse() {
    while (this.index < this.source.length) {
      this.step();
    }

    this.endCommand();

    return { commands: this.commands, substitutions: this.substitutions };
  }

  step() {
    const { source, index } = this;
    const character = source[index];

    if (character === '\\') {
      this.readEscape();
    } else if (character === "'") {
      this.readSingleQuoted();
    } else if (character === '"') {
      this.readDoubleQuoted();
    } else if (startsSubstitution(source, index)) {
      this.readSubstitution();
    } else if (character === '#' && !this.hasWord) {
      this.skipComment();
    } else if (source.startsWith('<<<', index)) {
      this.breakWord(3);
    } else if (source.startsWith('<<', index)) {
      this.readHeredocStart();
    } else if (character === '\n') {
      this.readNewline();
    } else if (commandSeparators.has(character)) {
      this.endCommand();
      this.index++;
    } else if (wordBreak.test(character)) {
      this.breakWord(1);
    } else {
      this.append(character, 1);
    }
  }

  append(text, length) {
    this.word += text;
    this.hasWord = true;
    this.index += length;
  }

  endWord() {
    if (this.hasWord) {
      this.command.words.push(this.word);
      this.word = '';
      this.hasWord = false;
    }
  }

  breakWord(length) {
    this.endWord();
    this.index += length;
  }

  endCommand() {
    this.endWord();

    if (this.command.words.length > 0) {
      this.commands.push(this.command);
    }

    this.command = { words: [], heredocs: [] };
  }

  readEscape() {
    const escaped = this.source[this.index + 1] ?? '';

    if (escaped === '\n') {
      this.index += 2;
    } else {
      this.append(escaped, 2);
    }
  }

  readSingleQuoted() {
    const closing = this.source.indexOf("'", this.index + 1);
    const end = closing === -1 ? this.source.length : closing;

    this.append(this.source.slice(this.index + 1, end), end + 1 - this.index);
  }

  readDoubleQuoted() {
    const { text, substitutions, end } = scanExpandable(this.source, this.index + 1, '"');

    this.substitutions.push(...substitutions);
    this.append(text, end - this.index);
  }

  readSubstitution() {
    const substitution = extractSubstitution(this.source, this.index);

    this.substitutions.push(substitution.inner);
    this.hasWord = true;
    this.index = substitution.end;
  }

  skipComment() {
    const lineEnd = this.source.indexOf('\n', this.index);

    this.index = lineEnd === -1 ? this.source.length : lineEnd;
  }

  readHeredocStart() {
    this.endWord();
    this.index += 2;

    const stripsTabs = this.source[this.index] === '-';
    let delimiter = '';
    let isQuoted = false;

    this.index += stripsTabs ? 1 : 0;

    while (this.source[this.index] === ' ' || this.source[this.index] === '\t') {
      this.index++;
    }

    while (this.index < this.source.length && !heredocDelimiterEnd.test(this.source[this.index])) {
      const character = this.source[this.index];

      if (character === "'" || character === '"') {
        isQuoted = true;
      } else {
        delimiter += character;
      }

      this.index++;
    }

    this.pendingHeredocs.push({ delimiter, stripsTabs, isQuoted, command: this.command });
  }

  readNewline() {
    const heredocs = this.pendingHeredocs;

    this.endCommand();
    this.index++;
    this.pendingHeredocs = [];

    for (const heredoc of heredocs) {
      this.readHeredocBody(heredoc);
    }
  }

  readHeredocBody({ delimiter, stripsTabs, isQuoted, command }) {
    const bodyLines = [];

    while (this.index < this.source.length) {
      const lineEnd = this.source.indexOf('\n', this.index);
      const line = this.source.slice(this.index, lineEnd === -1 ? this.source.length : lineEnd);

      this.index = lineEnd === -1 ? this.source.length : lineEnd + 1;

      if ((stripsTabs ? line.replace(/^\t+/, '') : line) === delimiter) {
        break;
      }

      bodyLines.push(line);
    }

    const body = bodyLines.join('\n');

    command.heredocs.push(body);

    if (!isQuoted) {
      this.substitutions.push(...scanExpandable(body, 0, null).substitutions);
    }
  }
}

// A word with whitespace is text (a message, a pattern), never a command name.
function isCommandWord(word) {
  return !/\s/.test(word);
}

function isExpoWord(word) {
  return isCommandWord(word) && (expoBinary.test(basename(word)) || expoCliPackage.test(word));
}

function targetsOnlyAndroid(prebuildArgs) {
  const terminator = prebuildArgs.indexOf('--');
  const options = terminator === -1 ? prebuildArgs : prebuildArgs.slice(0, terminator);
  const platforms = options.flatMap((word, index) => {
    if (word.startsWith('--platform=')) {
      return [word.slice('--platform='.length)];
    }

    return word === '--platform' || word === '-p' ? [options[index + 1]] : [];
  });

  return platforms.length > 0 && platforms.at(-1) === 'android';
}

function runsExpoPrebuild({ words }) {
  return words.some(
    (word, index) => isExpoWord(word) && words[index + 1] === 'prebuild' && !targetsOnlyAndroid(words.slice(index + 2)),
  );
}

function feedsShell({ words, heredocs }) {
  const shellIndex = words.findIndex((word) => isCommandWord(word) && shells.has(basename(word)));

  if (shellIndex === -1) {
    return false;
  }

  const flagIndex = words.findIndex((word, index) => index > shellIndex && shortFlags.test(word) && word.includes('c'));

  if (flagIndex === -1) {
    return heredocs.some(isIosPrebuild);
  }

  return isIosPrebuild(words.slice(flagIndex + 1).find((word) => word !== '--') ?? '');
}

function runsEval({ words }) {
  const evalIndex = words.indexOf('eval');

  return evalIndex !== -1 && isIosPrebuild(words.slice(evalIndex + 1).join(' '));
}

export function isIosPrebuild(script) {
  const { commands, substitutions } = new ShellLexer(script).parse();

  return (
    substitutions.some(isIosPrebuild) ||
    commands.some((command) => runsExpoPrebuild(command) || feedsShell(command) || runsEval(command))
  );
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
