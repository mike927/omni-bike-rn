import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { decodeProjectRoot, describeMetros } from '../metro.mjs';

const checkout = mkdtempSync(join(tmpdir(), 'this-'));
const otherCheckout = mkdtempSync(join(tmpdir(), 'other-'));

test('the Metro serving this checkout is found on any port', () => {
  const metros = describeMetros({ 8081: otherCheckout, 8082: checkout }, checkout);

  assert.equal(metros.ownPort, '8082');
  assert.match(metros.summary, /RCT_METRO_PORT=8082/);
});

test('Metros of other checkouts are listed and left running', () => {
  const metros = describeMetros({ 8081: otherCheckout }, checkout);

  assert.equal(metros.ownPort, null);
  assert.match(metros.summary, new RegExp(`:8081 serves ${otherCheckout}; leave them running`));
});

test('a Metro whose project folder was deleted is another checkout, not a crash', () => {
  assert.equal(describeMetros({ 8081: '/gone/worktree' }, checkout).ownPort, null);
});

test('no Metro at all asks to start one', () => {
  assert.match(describeMetros({}, checkout).summary, /^No Metro serves this checkout\. Start one/);
});

test('a project root with spaces is decoded from the Metro header', () => {
  assert.equal(decodeProjectRoot('/Users/x/My%20Drive/omni-bike-rn'), '/Users/x/My Drive/omni-bike-rn');
  assert.equal(decodeProjectRoot(null), null);
});
