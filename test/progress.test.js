import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findMilestones } from '../lib/milestones.js';
import { progress, pacePerDay, suggestGoals, targetOf } from '../lib/goals.js';
import { bossLuck, chanceByNow, clogCounts, luckLabel } from '../lib/luck.js';
import { XP_TABLE } from '../lib/xp.js';
import { summarise } from '../scripts/fetch-wom.mjs';

const isBoss = (k) => k === 'vorkath' || k === 'zulrah';
const snap = (t, { att = [80, 2e6], total = [1990, 50e6], vork = 95, clues = 9, cl = 98 } = {}) => ({
  t, s: { overall: [1, total[0], total[1]], attack: [1, att[0], att[1]] },
  a: { vorkath: [1, vork], clue_scrolls_all: [1, clues], collections_logged: [1, cl] },
});

test('milestones: level-ups, 99s, XP marks, total level, KC, clues and clog slots', () => {
  const ms = findMilestones([
    snap('2026-12-01T00:00:00Z'),
    snap('2026-12-02T00:00:00Z', { att: [82, 2.6e6], total: [2001, 50.5e6], vork: 101, clues: 11, cl: 101 }),
    snap('2026-12-03T00:00:00Z', { att: [99, 13.1e6], total: [2018, 61e6], vork: 101, clues: 11, cl: 101 }),
  ], { isBoss, name: (k) => k[0].toUpperCase() + k.slice(1) });
  const texts = ms.map((m) => m.text);
  assert.ok(texts.includes('99 Attack!'));
  assert.ok(texts.includes('Attack 80 → 82'));
  assert.ok(texts.includes('10M XP in Attack'));
  assert.ok(texts.includes('Total level 2000'));
  assert.ok(texts.includes('100 Vorkath kills'));
  assert.ok(texts.includes('10 clue scrolls'));
  assert.ok(texts.includes('100 collection log slots'));
  assert.equal(ms[0].t, '2026-12-03T00:00:00Z'); // newest first
  assert.equal(ms.find((m) => m.text === '99 Attack!').big, true);
});

test('milestones skip collection log dates shared by a bulk sync', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `Old ${i}`, count: 1, date: 1000 }));
  const clog = { items: { vorkath: [...many, { name: 'Vorki', count: 1, date: 1_800_000_000 }] } };
  const ms = findMilestones([], { clog });
  assert.deepEqual(ms.map((m) => m.item), ['Vorki']);
});

test('goals: progress, pace and finish date', () => {
  const now = Date.parse('2026-12-15T00:00:00Z');
  const hist = [0, 2, 4, 6, 8, 10].map((d) => snap(new Date(now - (10 - d) * 86400000).toISOString(), { vork: 100 + d * 10 }));
  const g = { type: 'kc', key: 'vorkath', target: 250, start: 100 };
  assert.equal(pacePerDay(g, hist, { now }), 10);
  const p = progress(g, hist, { now });
  assert.equal(p.cur, 200);
  assert.equal(p.pct, 100 / 150);
  assert.equal(Math.round(p.daysLeft), 5);
  const lvl = { type: 'level', key: 'attack', target: 99 };
  assert.equal(targetOf(lvl), XP_TABLE[99]);
  assert.equal(progress(lvl, hist, { now }).done, false);
});

test('suggestGoals offers a 99, a boss milestone and a clog target', () => {
  const s = suggestGoals(snap('2026-12-01T00:00:00Z'), { isBoss });
  assert.deepEqual(s.find((g) => g.type === 'level'), { type: 'level', key: 'attack', target: 99 });
  assert.deepEqual(s.find((g) => g.type === 'kc'), { type: 'kc', key: 'vorkath', target: 100 });
  assert.deepEqual(s.find((g) => g.key === 'collections_logged'), { type: 'score', key: 'collections_logged', target: 100 });
});

test('luck: chance maths and per-boss summary', () => {
  assert.ok(Math.abs(chanceByNow(512, 512) - 0.632) < 0.001);
  const counts = new Map([['vorki', 0], ['dragonbone necklace', 2], ['jar of decay', 0], ['draconic visage', 0], ['skeletal visage', 0]]);
  const [v] = bossLuck((k) => (k === 'vorkath' ? 1000 : null), counts);
  assert.equal(v.boss, 'vorkath');
  assert.equal(v.got, 2);
  const neck = v.items.find((i) => i.name === 'Dragonbone necklace');
  assert.equal(neck.expected, 1);
  assert.ok(neck.lucky > 0.2 && neck.lucky < 0.3);
  const vorki = v.items.find((i) => i.name === 'Vorki');
  assert.ok(Math.abs(vorki.dry - (1 - 1 / 3000) ** 1000) < 1e-12);
  assert.equal(luckLabel(2), 'Spooned');
  assert.equal(luckLabel(0.2), 'Very dry');
});

test('luck works without a collection log', () => {
  const [z] = bossLuck((k) => (k === 'zulrah' ? 100 : null), null);
  assert.equal(z.got, null);
  assert.equal(z.items[0].have, null);
});

test('WOM summary reads EHP and EHB from either place', () => {
  const s = summarise({ type: 'ironman', ehp: 812.4, ehb: 120.2, ttm: 300, latestSnapshot: { data: {
    skills: { attack: { ehp: 10.5 } }, bosses: { vorkath: { ehb: 3.2 } }, computed: { ehp: { value: 812.4, rank: 999 } } } } });
  assert.equal(s.ehp, 812.4);
  assert.equal(s.ehpRank, 999);
  assert.deepEqual(s.skills, { attack: 10.5 });
  const t = summarise({ latestSnapshot: { data: { computed: { ehp: { value: 5 }, ehb: { value: 6 } } } } });
  assert.equal(t.ehp, 5);
  assert.equal(t.ehb, 6);
});

test('real data: milestones, luck and goals run on Talented', async () => {
  const p = JSON.parse(await readFile(new URL('../data/players/talented.json', import.meta.url)));
  const clog = JSON.parse(await readFile(new URL('../data/clog/talented.json', import.meta.url))).data.data;
  const ms = findMilestones(p.snapshots, { isBoss: (k) => !k.startsWith('clue') && k !== 'collections_logged', clog });
  assert.ok(ms.length > 0);
  const last = p.snapshots[p.snapshots.length - 1];
  const luck = bossLuck((k) => last.a[k]?.[1] ?? null, clogCounts(clog));
  assert.ok(luck.length > 5);
  assert.ok(luck.every((b) => b.ratio == null || Number.isFinite(b.ratio)));
});
