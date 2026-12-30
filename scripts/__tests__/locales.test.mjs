import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogIssues } from '../locales.mjs';

const en = {
  home: { rides_one: '{{count}} ride', rides_other: '{{count}} rides' },
  preview: { open: 'Preview {{model}}' },
};
const pl = {
  home: {
    rides_one: '{{count}} przejazd',
    rides_few: '{{count}} przejazdy',
    rides_many: '{{count}} przejazdów',
    rides_other: '{{count}} przejazdu',
  },
  preview: { open: 'Wypróbuj {{model}}' },
};

test('checks the target language plural categories before English fallback', () => {
  assert.deepEqual(catalogIssues(en, pl, 'pl'), []);
  const broken = structuredClone(pl);
  delete broken.home.rides_few;
  broken.preview.open = 'Wypróbuj {{name}}';
  broken.home.rides_many = ' ';
  broken.preview.extra = 'stale';
  assert.deepEqual(catalogIssues(en, broken, 'pl').sort(), [
    'home.rides_few',
    'home.rides_many',
    'preview.extra',
    'preview.open',
  ]);
});
