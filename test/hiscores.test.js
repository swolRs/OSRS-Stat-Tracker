import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slug, parseHiscores, detectType } from '../lib/hiscores.js';

const sample = (xp) => ({
  skills: [
    { id: 0, name: 'Overall', rank: 1000, level: 2000, xp },
    { id: 1, name: 'Attack', rank: 500, level: 99, xp: 13034431 },
  ],
  activities: [
    { id: 0, name: 'Clue Scrolls (all)', rank: 20, score: 300 },
    { id: 1, name: "Vet'ion", rank: -1, score: -1 },
  ],
});

test('slug matches Wise Old Man style keys', () => {
  assert.equal(slug('Clue Scrolls (all)'), 'clue_scrolls_all');
  assert.equal(slug("Vet'ion"), 'vetion');
  assert.equal(slug("Phosani's Nightmare"), 'phosanis_nightmare');
  assert.equal(slug('TzKal-Zuk'), 'tzkal_zuk');
  assert.equal(slug('Chambers of Xeric: Challenge Mode'), 'chambers_of_xeric_challenge_mode');
});

test('parseHiscores maps -1 to null', () => {
  const p = parseHiscores(sample(100));
  assert.deepEqual(p.s.attack, [500, 99, 13034431]);
  assert.deepEqual(p.a.clue_scrolls_all, [20, 300]);
  assert.deepEqual(p.a.vetion, [null, null]);
  assert.equal(p.names.clue_scrolls_all, 'Clue Scrolls (all)');
});

test('detectType', () => {
  const reg = parseHiscores(sample(1000));
  const same = parseHiscores(sample(1000));
  const stale = parseHiscores(sample(900));
  assert.equal(detectType({ regular: reg }).type, 'regular');
  assert.equal(detectType({ regular: reg, ironman: same }).type, 'ironman');
  assert.equal(detectType({ regular: reg, ironman: same, hardcore: same }).type, 'hardcore');
  assert.equal(detectType({ regular: reg, ironman: same, hardcore: stale }).type, 'ironman_ex_hardcore');
  assert.equal(detectType({ regular: reg, ironman: same, ultimate: same }).type, 'ultimate');
  assert.equal(detectType({ regular: reg, ironman: stale }).type, 'deironed');
  assert.equal(detectType({ regular: null }).type, 'unknown');
});
