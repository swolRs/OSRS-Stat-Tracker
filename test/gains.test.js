import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pruneSnapshots, gainsBetween, gainsForPeriod, dailySeries, startOfDay, dayKey, shouldStore, topRankedSkills, baselineAt } from '../lib/gains.js';

const snap = (t, xp, rank, kc = 0) => ({
  t, s: { overall: [rank, 1500, xp], attack: [rank * 2, 80, xp / 2], mining: [rank * 3, 70, xp / 4] },
  a: { zulrah: [null, kc] },
});

test('startOfDay uses Chicago midnight (CST = UTC-6)', () => {
  const now = Date.parse('2026-12-07T21:00:00Z'); // 3 PM Chicago
  assert.equal(new Date(startOfDay(now)).toISOString(), '2026-12-07T06:00:00.000Z');
  assert.equal(dayKey(Date.parse('2026-12-08T05:59:00Z')), '2026-12-07');
  assert.equal(dayKey(Date.parse('2026-12-08T06:00:00Z')), '2026-12-08');
});

test('startOfDay in summer (CDT = UTC-5)', () => {
  assert.equal(new Date(startOfDay(Date.parse('2026-07-01T18:00:00Z'))).toISOString(), '2026-07-01T05:00:00.000Z');
});

test('gainsBetween: xp, levels, rank as places gained', () => {
  const g = gainsBetween(snap('2026-12-07T06:00:00Z', 1000, 500, 10), snap('2026-12-07T20:00:00Z', 1400, 450, 13));
  assert.equal(g.skills.overall.xp, 400);
  assert.equal(g.skills.overall.rank, 50); // moved up 50 places
  assert.equal(g.activities.zulrah.score, 3);
});

test('rank change is null when either side is unranked', () => {
  const a = snap('2026-12-07T06:00:00Z', 1000, 500);
  const b = snap('2026-12-07T08:00:00Z', 1000, 500);
  a.s.overall[0] = null;
  assert.equal(gainsBetween(a, b).skills.overall.rank, null);
});

test('gainsForPeriod day uses last snapshot before midnight', () => {
  const snaps = [
    snap('2026-12-06T20:00:00Z', 900, 600),
    snap('2026-12-07T05:00:00Z', 1000, 550), // 11 PM Dec 6 Chicago
    snap('2026-12-07T15:00:00Z', 1300, 500),
  ];
  const g = gainsForPeriod(snaps, 'day', Date.parse('2026-12-07T21:00:00Z'));
  assert.equal(g.skills.overall.xp, 300);
  assert.equal(g.skills.overall.rank, 50);
});

test('baseline falls back to first snapshot when tracking began later', () => {
  const snaps = [snap('2026-12-07T15:00:00Z', 1000, 1), snap('2026-12-07T17:00:00Z', 1100, 1)];
  assert.equal(baselineAt(snaps, Date.parse('2026-11-01T00:00:00Z')), snaps[0]);
});

test('dailySeries gives one entry per day with per-skill gains', () => {
  const snaps = [
    snap('2026-12-05T12:00:00Z', 1000, 600),
    snap('2026-12-06T12:00:00Z', 1200, 590),
    snap('2026-12-07T12:00:00Z', 1600, 560),
  ];
  const s = dailySeries(snaps, 3, Date.parse('2026-12-07T21:00:00Z'));
  assert.deepEqual(s.map((d) => d.day), ['2026-12-05', '2026-12-06', '2026-12-07']);
  assert.deepEqual(s.map((d) => d.xp), [0, 200, 400]);
  assert.equal(s[2].skills.attack, 200);
  assert.equal(s[2].rankChange, 30);
  assert.equal(s[2].overallRank, 560);
});

test('dailySeries shows zero on days with no snapshot', () => {
  const snaps = [snap('2026-12-05T12:00:00Z', 1000, 600), snap('2026-12-06T12:00:00Z', 1300, 600)];
  const s = dailySeries(snaps, 3, Date.parse('2026-12-07T21:00:00Z'));
  assert.deepEqual(s.map((d) => d.xp), [0, 300, 0]);
});

test('shouldStore: stores XP, score and rank changes only', () => {
  const a = snap('2026-12-07T15:00:00Z', 1000, 5);
  assert.equal(shouldStore(null, a), true);
  assert.equal(shouldStore(a, snap('2026-12-07T17:00:00Z', 1000, 5)), false);
  assert.equal(shouldStore(a, snap('2026-12-07T17:00:00Z', 1000, 4)), true);
  assert.equal(shouldStore(a, snap('2026-12-07T17:00:00Z', 1001, 5)), true);
  assert.equal(shouldStore(a, snap('2026-12-07T17:00:00Z', 1000, 5, 1)), true);
});

test('pruneSnapshots keeps recent ones and the last per day before that', () => {
  const now = Date.parse('2026-12-07T21:00:00Z');
  const snaps = [
    snap('2026-10-01T14:00:00Z', 1, 1), snap('2026-10-01T20:00:00Z', 2, 1), // same old day
    snap('2026-10-02T14:00:00Z', 3, 1),
    snap('2026-12-06T14:00:00Z', 4, 1), snap('2026-12-06T16:00:00Z', 5, 1),
  ];
  assert.deepEqual(pruneSnapshots(snaps, now).map((s) => s.s.overall[2]), [2, 3, 4, 5]);
});

test('topRankedSkills sorts by best rank and respects the limit', () => {
  const s = snap('2026-12-07T15:00:00Z', 1000, 100);
  assert.deepEqual(topRankedSkills(s, 1).map((x) => x.key), ['attack']);
  assert.equal(topRankedSkills(s, 'all').length, 2);
});

test('gaps in history are flagged', () => {
  const snaps = [snap('2026-11-14T12:00:00Z', 1000, 600), snap('2026-12-07T15:00:00Z', 1300, 500)];
  const now = Date.parse('2026-12-07T21:00:00Z');
  const g = gainsForPeriod(snaps, 'day', now);
  assert.equal(g.gap, true);
  assert.equal(g.skills.overall.xp, 0); // gap XP is not credited to today
  const s = dailySeries(snaps, 2, now);
  assert.equal(s[1].since, '2026-11-14T12:00:00Z');
  assert.equal(s[1].xp, 0);
  const three = [...snaps, snap('2026-12-07T19:00:00Z', 1350, 490)];
  assert.equal(gainsForPeriod(three, 'day', now).skills.overall.xp, 50);
  assert.equal(dailySeries(three, 2, now)[1].xp, 50);
  const fresh = [snap('2026-12-06T12:00:00Z', 1000, 600), snap('2026-12-07T15:00:00Z', 1300, 500)];
  assert.equal(gainsForPeriod(fresh, 'day', now).gap, false);
  assert.equal(dailySeries(fresh, 2, now)[1].since, null);
});
