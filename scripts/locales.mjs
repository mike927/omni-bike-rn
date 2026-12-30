import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const directory = new URL('../locales/', import.meta.url);
const suffix = /_(one|two|few|many|zero|other)$/;

const states = new Set(['draft', 'released']);

function listPlaceholders(message) {
  const pattern = /{{\s*(\w+)\s*}}/g;
  const literal = message.replaceAll(pattern, '');
  if (/[{}]/.test(literal)) {
    return null;
  }
  const matches = message.matchAll(pattern);
  return Array.from(matches, (match) => match[1])
    .sort()
    .join(',');
}

export function findCatalogIssues(source, target, tag) {
  const categories = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  const expected = new Map();
  for (const [section, messages] of Object.entries(source)) {
    for (const [key, text] of Object.entries(messages)) {
      const keys = suffix.test(key) ? categories.map((category) => key.replace(suffix, '_' + category)) : [key];
      for (const name of keys) {
        const placeholders = listPlaceholders(text);
        expected.set(section + '.' + name, placeholders);
      }
    }
  }
  const issues = [];
  for (const [section, messages] of Object.entries(target)) {
    for (const [key, text] of Object.entries(messages)) {
      const path = section + '.' + key;
      const placeholders = typeof text === 'string' && text.trim() ? listPlaceholders(text) : null;
      if (placeholders === null || placeholders !== expected.get(path)) {
        issues.push(path);
      }
      expected.delete(path);
    }
  }
  return [...issues, ...expected.keys()];
}

function readCatalog(name) {
  const file = new URL(name + '.json', directory);
  return JSON.parse(readFileSync(file, 'utf8'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const languages = readCatalog('manifest');
  const source = readCatalog('en');
  const expectedFiles = ['manifest', ...Object.keys(languages)].map((tag) => tag + '.json').sort();
  const actualFiles = readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .sort();
  if (languages.en?.state !== 'released' || JSON.stringify(expectedFiles) !== JSON.stringify(actualFiles)) {
    throw new Error('Declare every catalog in locales/manifest.json and keep English released.');
  }
  for (const [tag, { name, flag, state }] of Object.entries(languages)) {
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof flag !== 'string' ||
      !flag.trim() ||
      !states.has(state) ||
      !Intl.PluralRules.supportedLocalesOf(tag).length
    ) {
      throw new Error('Invalid locale entry ' + tag);
    }
    const target = readCatalog(tag);
    const issues = findCatalogIssues(source, target, tag);
    if (issues.length) {
      throw new Error('Check messages and placeholders in ' + tag + ': ' + issues.join(', '));
    }
  }
}
