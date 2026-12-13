import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { computeRecords, dayGains, addDays } from '../lib/records.js';
import { playHeatmap, cellOf } from '../lib/heatmap.js';
import { wikiUrl } from '../lib/wiki.js';

const isBoss = (k) => k === 'zulrah' || k === 'vorkath';
// Times are UTC; Chicago is UTC-6 in December.
const snap = (t, xp, rank, { att = 0, zul = 10, vork = 5 } = {}) => ({
  t, s: { overall: [rank, 2000, xp], attack: [1, 99, 1000 + att] }, a: { zulrah: [1, zul], vorkath: [1, vork], clue_scrolls_all: [1, 3] },
});

const history = [
  snap('2026-12-01T05:00:00Z', 1000, 900), // Nov 30, 11 PM
  snap('2026-12-01T20:00:00Z', 1500, 850, { att: 300, zul: 12 }), // Dec 1
  snap('2026-12-02T03:00:00Z', 1600, 840, { att: 350, zul: 30 }), // Dec 1, 9 PM
  snap('2026-12-02T18:00:00Z', 4600, 700, { att: 2000, zul: 31, vork: 9 }), // Dec 2
  snap('2026-12-03T18:00:00Z', 4700, 690, { att: 2000, zul: 31, vork: 9 }), // Dec 3
  snap('2026-12-10T18:00:00Z', 9999, 100, { att: 9000 }), // after a week-long hole
];

test('addDays crosses months and years', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('dayGains skips days with a hole before them', () => {
  const days = dayGains(history, { isBoss });
  assert.deepEqual(days.map((d) => d.day), ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.equal(days[0].xp, 600);
  assert.equal(days[1].xp, 3000);
  assert.equal(days[1].rank, 140);
});

test('computeRecords picks the best day, rank day, boss day and skill days', () => {
  const r = computeRecords(history, { isBoss, now: Date.parse('2026-12-03T20:00:00Z') });
  assert.deepEqual(r.bestDay, { day: '2026-12-02', xp: 3000 });
  assert.deepEqual(r.bestRankDay, { day: '2026-12-02', rank: 140 });
  assert.deepEqual(r.bestBossDay, { day: '2026-12-01', boss: 'zulrah', kills: 20 });
  assert.deepEqual(r.skillBest.attack, { day: '2026-12-02', xp: 1650 });
  assert.deepEqual(r.longestStreak, { days: 3, start: '2026-12-01', end: '2026-12-03' });
  assert.equal(r.currentStreak.days, 3);
});

test('best week is Monday to Sunday, best month is the calendar month', () => {
  const r = computeRecords(history, { isBoss, now: Date.parse('2026-12-03T20:00:00Z') });
  assert.equal(r.bestWeek, null); // no snapshot before Mon Nov 30, and a week-long hole before Mon Dec 7
  assert.deepEqual(r.bestMonth, { start: '2026-12-01', end: '2026-12-31', xp: 8999 });
});

test('current streak still counts yesterday when today has no XP yet', () => {
  const r = computeRecords(history, { isBoss, now: Date.parse('2026-12-04T15:00:00Z') });
  assert.equal(r.currentStreak.days, 3);
  const later = computeRecords(history, { isBoss, now: Date.parse('2026-12-06T15:00:00Z') });
  assert.equal(later.currentStreak.days, 0);
});

test('records are empty without enough history', () => {
  const r = computeRecords([history[0]], { isBoss });
  assert.equal(r.bestDay, null);
  assert.equal(r.bestWeek, null);
  assert.equal(r.longestStreak, null);
});

test('cellOf uses Central time, Monday first', () => {
  assert.deepEqual(cellOf(Date.parse('2026-12-07T15:30:00Z')), [0, 4]); // Mon 9:30 AM
  assert.deepEqual(cellOf(Date.parse('2026-12-14T05:59:00Z')), [6, 11]); // Sun 11:59 PM
});

test('heatmap credits a normal run to the later block and spreads a missed-run gap', () => {
  const s = (t, xp) => ({ t, s: { overall: [1, 1, xp] }, a: {} });
  const h = playHeatmap([
    s('2026-12-07T14:00:00Z', 0), // Mon 8 AM
    s('2026-12-07T16:00:00Z', 1200), // Mon 10 AM: one run, +1200
    s('2026-12-07T22:00:00Z', 1800), // Mon 4 PM: 6h gap, +600 over 3 blocks
  ]);
  assert.equal(h.cells[0][5], 1200 + 200); // 10 AM-noon: the one-run gain plus a third of the gap
  assert.equal(h.cells[0][6], 200);
  assert.equal(h.cells[0][7], 200);
  assert.equal(h.cells[0][4], 0);
  assert.equal(h.total, 1800);
});

test('wikiUrl maps names to pages and falls back to search', () => {
  assert.equal(wikiUrl('attack', 'Attack'), 'https://oldschool.runescape.wiki/w/Attack');
  assert.equal(wikiUrl('kril_tsutsaroth', "K'ril Tsutsaroth"), "https://oldschool.runescape.wiki/w/K'ril_Tsutsaroth");
  assert.equal(wikiUrl('clue_scrolls_hard', 'Clue Scrolls (hard)'), 'https://oldschool.runescape.wiki/w/Clue_scroll_(hard)');
  assert.equal(wikiUrl('lms_rank', 'LMS - Rank'), 'https://oldschool.runescape.wiki/w/Last_Man_Standing');
  assert.match(wikiUrl('chambers_of_xeric_challenge_mode', 'Chambers of Xeric: Challenge Mode'), /Special:Search\?search=Chambers%20of%20Xeric%3A%20Challenge%20Mode$/);
});

test('real history: records and heatmap work out without errors', async () => {
  const p = JSON.parse(await readFile(new URL('../data/players/talented.json', import.meta.url)));
  const r = computeRecords(p.snapshots, { isBoss: (k) => !k.startsWith('clue_') && k !== 'collections_logged' });
  assert.ok(r.daysMeasured >= 1);
  const h = playHeatmap(p.snapshots);
  assert.ok(h.total > 0 && h.max > 0);
});
