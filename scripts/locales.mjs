import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const directory = new URL('../locales/', import.meta.url);
const suffix = /_(one|two|few|many|zero|other)$/;

function variables(message) {
  const names = Array.from(message.matchAll(/{{\s*(\w+)\s*}}/g), (match) => match[1]);
  return names.sort().join(',');
}

export function catalogIssues(source, target, tag) {
  const categories = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  const expected = new Map();
  for (const [section, messages] of Object.entries(source)) {
    for (const [key, text] of Object.entries(messages)) {
      const keys = suffix.test(key) ? categories.map((category) => key.replace(suffix, '_' + category)) : [key];
      for (const name of keys) {
        expected.set(section + '.' + name, variables(text));
      }
    }
  }
  const issues = [];
  for (const [section, messages] of Object.entries(target)) {
    for (const [key, text] of Object.entries(messages)) {
      const path = section + '.' + key;
      if (typeof text !== 'string' || !text.trim() || variables(text) !== expected.get(path)) {
        issues.push(path);
      }
      expected.delete(path);
    }
  }
  return [...issues, ...expected.keys()];
}

function read(name) {
  const file = new URL(name + '.json', directory);
  return JSON.parse(readFileSync(file, 'utf8'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const languages = read('manifest');
  const source = read('en');
  const expectedFiles = ['manifest', ...Object.keys(languages)].map((tag) => tag + '.json').sort();
  const actualFiles = readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .sort();
  if (languages.en !== 'released' || JSON.stringify(expectedFiles) !== JSON.stringify(actualFiles)) {
    throw new Error('Declare every catalog in locales/manifest.json and keep English released.');
  }
  for (const [tag, state] of Object.entries(languages)) {
    if (!['draft', 'released'].includes(state) || !Intl.PluralRules.supportedLocalesOf(tag).length) {
      throw new Error('Invalid locale entry ' + tag);
    }
    const issues = catalogIssues(source, read(tag), tag);
    if (issues.length) {
      throw new Error('Check messages and placeholders in ' + tag + ': ' + issues.join(', '));
    }
  }
}
