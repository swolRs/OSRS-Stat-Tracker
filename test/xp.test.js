import { test } from 'node:test';
import assert from 'node:assert/strict';
import { XP_TABLE, levelForXp, xpToNext } from '../lib/xp.js';

test('XP table matches known values', () => {
  assert.equal(XP_TABLE[2], 83);
  assert.equal(XP_TABLE[92], 6517253);
  assert.equal(XP_TABLE[99], 13034431);
  assert.equal(XP_TABLE[126], 188884740);
});

test('levels cap at 99 unless virtual', () => {
  assert.equal(levelForXp(13034431), 99);
  assert.equal(levelForXp(200_000_000), 99);
  assert.equal(levelForXp(200_000_000, { virtual: true }), 126);
  assert.equal(levelForXp(14_391_160, { virtual: true }), 100);
  assert.equal(xpToNext(13034431), null);
  assert.equal(xpToNext(0), 83);
});
