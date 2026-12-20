import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { describeOwner, parseCwd } from '../metro.mjs';

test('the cwd is read from lsof field output', () => {
  assert.equal(parseCwd('p4242\nfcwd\nn/Users/dev/omni-bike-rn'), '/Users/dev/omni-bike-rn');
  assert.equal(parseCwd(''), null);
});

test('a Metro started in this checkout serves it', () => {
  const checkout = mkdtempSync(join(tmpdir(), 'metro-'));

  assert.equal(describeOwner(checkout, checkout).servesThisCheckout, true);
});

test('a Metro from another checkout is reported with the way to start an own one', () => {
  const owner = describeOwner(mkdtempSync(join(tmpdir(), 'other-')), mkdtempSync(join(tmpdir(), 'this-')));

  assert.equal(owner.servesThisCheckout, false);
  assert.match(owner.summary, /Leave it running/);
});

test('no Metro is not this checkout', () => {
  assert.equal(describeOwner(null, '/repo').servesThisCheckout, false);
});
