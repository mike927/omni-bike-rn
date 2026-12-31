import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findCatalogIssues } from '../locales.mjs';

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

describe('findCatalogIssues', () => {
  test('rejects incomplete translations when plural categories differ between languages', () => {
    assert.deepEqual(findCatalogIssues(en, pl, 'pl'), []);
    const broken = structuredClone(pl);
    delete broken.home.rides_few;
    broken.preview.open = 'Wypróbuj {{name}}';
    broken.home.rides_many = ' ';
    broken.preview.extra = 'stale';
    assert.deepEqual(findCatalogIssues(en, broken, 'pl').sort(), [
      'home.rides_few',
      'home.rides_many',
      'preview.extra',
      'preview.open',
    ]);
  });

  test('reports the message when an unsupported interpolation appears next to a valid one', () => {
    const broken = structuredClone(pl);
    broken.preview.open += ' {{bike.name}}';
    assert.deepEqual(findCatalogIssues(en, broken, 'pl'), ['preview.open']);
  });
});
