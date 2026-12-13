// Personal records worked out from stored snapshot history. Pure functions.
//
// A day's gain is measured the same way the Gains page measures a picked day:
// from the last snapshot before midnight (Central) to the last snapshot of the
// day. When the snapshot before midnight is more than MAX_BASELINE_GAP older,
// there's a hole in history and we can't tell which day the XP belongs to, so
// that day is left out of the records.

import { TIME_ZONE, dayKey, startOfDay } from './gains.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const MAX_BASELINE_GAP = 30 * HOUR;

const t = (s) => Date.parse(s.t);
const xpOf = (s, k = 'overall') => s?.s?.[k]?.[2] ?? null;
const rankOf = (s) => s?.s?.overall?.[0] ?? null;
const scoreOf = (s, k) => {
  const v = s?.a?.[k]?.[1];
  return v == null || v < 0 ? null : v;
};

// "2026-12-07" -> "2026-12-08" (calendar arithmetic, no time zone involved).
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const weekdayOf = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Mon = 0
};
const startOfKey = (key, tz) => startOfDay(Date.parse(key + 'T12:00:00Z'), tz);

// Gain over [start, end): last snapshot before start -> last snapshot before end.
function periodGain(snapshots, start, end, isBoss) {
  let from = null;
  let to = null;
  for (const s of snapshots) {
    const ms = t(s);
    if (ms < start) from = s;
    else if (ms < end) to = s;
    else break;
  }
  if (!from || !to || start - t(from) > MAX_BASELINE_GAP) return null;
  const xp = xpOf(to) != null && xpOf(from) != null ? xpOf(to) - xpOf(from) : null;
  const r0 = rankOf(from);
  const r1 = rankOf(to);
  const skills = {};
  for (const k of Object.keys(to.s || {})) {
    if (k === 'overall') continue;
    const a = xpOf(from, k);
    const b = xpOf(to, k);
    if (a != null && b != null && b > a) skills[k] = b - a;
  }
  const bosses = {};
  for (const k of Object.keys(to.a || {})) {
    if (!isBoss(k)) continue;
    const a = scoreOf(from, k);
    const b = scoreOf(to, k);
    if (a != null && b != null && b > a) bosses[k] = b - a;
  }
  return { from: from.t, to: to.t, xp, rank: r0 != null && r1 != null ? r0 - r1 : null, skills, bosses };
}

// One entry per day (that has a snapshot and a usable baseline), oldest first.
export function dayGains(snapshots, { tz = TIME_ZONE, isBoss = () => false } = {}) {
  const days = [...new Set(snapshots.map((s) => dayKey(t(s), tz)))];
  const out = [];
  for (const day of days) {
    const g = periodGain(snapshots, startOfKey(day, tz), startOfKey(addDays(day, 1), tz), isBoss);
    if (g) out.push({ day, ...g });
  }
  return out;
}

function periodBest(snapshots, keyOf, nextKey, tz, isBoss) {
  const keys = [...new Set(snapshots.map((s) => keyOf(dayKey(t(s), tz))))];
  let best = null;
  for (const k of keys) {
    const g = periodGain(snapshots, startOfKey(k, tz), startOfKey(nextKey(k), tz), isBoss);
    if (g?.xp > 0 && (!best || g.xp > best.xp)) best = { start: k, end: addDays(nextKey(k), -1), xp: g.xp };
  }
  return best;
}

const mondayOf = (key) => addDays(key, -weekdayOf(key));
const monthOf = (key) => key.slice(0, 8) + '01';
const nextMonth = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
};

// All records for one account. Any record that can't be worked out is null.
export function computeRecords(snapshots, { now = Date.now(), tz = TIME_ZONE, isBoss = () => false } = {}) {
  const days = dayGains(snapshots, { tz, isBoss });
  const maxBy = (list, f) => list.reduce((b, x) => (f(x) != null && f(x) > 0 && (!b || f(x) > f(b)) ? x : b), null);

  const bestDay = maxBy(days, (d) => d.xp);
  const bestRank = maxBy(days, (d) => d.rank);

  let bestBoss = null;
  for (const d of days) {
    for (const [k, v] of Object.entries(d.bosses)) {
      if (!bestBoss || v > bestBoss.kills) bestBoss = { day: d.day, boss: k, kills: v };
    }
  }

  const skillBest = {};
  for (const d of days) {
    for (const [k, v] of Object.entries(d.skills)) {
      if (!skillBest[k] || v > skillBest[k].xp) skillBest[k] = { day: d.day, xp: v };
    }
  }

  // Streaks of consecutive calendar days with XP gained.
  const played = new Set(days.filter((d) => d.xp > 0).map((d) => d.day));
  let longest = null;
  for (const day of [...played].sort()) {
    if (played.has(addDays(day, -1))) continue; // not the start of a run
    let end = day;
    let n = 1;
    while (played.has(addDays(end, 1))) { end = addDays(end, 1); n++; }
    if (!longest || n > longest.days) longest = { days: n, start: day, end };
  }
  const today = dayKey(now, tz);
  let current = 0;
  let cur = played.has(today) ? today : addDays(today, -1); // today isn't over yet
  let currentStart = null;
  while (played.has(cur)) { current++; currentStart = cur; cur = addDays(cur, -1); }

  return {
    daysMeasured: days.length,
    bestDay: bestDay && { day: bestDay.day, xp: bestDay.xp },
    bestWeek: periodBest(snapshots, mondayOf, (k) => addDays(k, 7), tz, isBoss),
    bestMonth: periodBest(snapshots, monthOf, nextMonth, tz, isBoss),
    bestRankDay: bestRank && { day: bestRank.day, rank: bestRank.rank },
    bestBossDay: bestBoss,
    skillBest,
    longestStreak: longest,
    currentStreak: { days: current, start: currentStart },
  };
}
