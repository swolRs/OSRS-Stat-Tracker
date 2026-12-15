// Goals: targets for a skill, boss, clue or collection log, with progress and
// an estimated finish date from the recent pace. Pure functions.

import { XP_TABLE, levelForXp } from './xp.js';

const DAY = 86_400_000;

// Goal: { id, type: 'level' | 'xp' | 'kc' | 'score', key, target, created, start }
//   level: target level in a skill (measured in XP)    xp: target XP in a skill
//   kc / score: target kill count or activity score (clues, collection log)
export function valueOf(goal, snap) {
  if (!snap) return null;
  if (goal.type === 'level' || goal.type === 'xp') return snap.s?.[goal.key]?.[2] ?? null;
  const v = snap.a?.[goal.key]?.[1];
  return v == null || v < 0 ? 0 : v;
}

export function targetOf(goal) {
  return goal.type === 'level' ? XP_TABLE[Math.min(goal.target, XP_TABLE.length - 1)] ?? null : goal.target;
}

// Value at `ms` (last snapshot at or before it), or the first snapshot's.
function valueAt(goal, snapshots, ms) {
  let s = snapshots[0];
  for (const x of snapshots) { if (Date.parse(x.t) <= ms) s = x; else break; }
  return valueOf(goal, s);
}

// Recent pace per day, from the last `days` days of history (or as much as
// there is, at least 2 days' worth).
export function pacePerDay(goal, snapshots, { days = 14, now = Date.now() } = {}) {
  if (snapshots.length < 2) return null;
  const last = snapshots[snapshots.length - 1];
  const since = Math.max(Date.parse(snapshots[0].t), now - days * DAY);
  const span = (Date.parse(last.t) - since) / DAY;
  if (span < 2) return null;
  const a = valueAt(goal, snapshots, since);
  const b = valueOf(goal, last);
  if (a == null || b == null) return null;
  return (b - a) / span;
}

export function progress(goal, snapshots, { now = Date.now() } = {}) {
  const last = snapshots[snapshots.length - 1];
  const cur = valueOf(goal, last);
  const target = targetOf(goal);
  if (cur == null || target == null) return { cur, target, pct: null, done: false };
  const start = goal.start ?? cur;
  const done = cur >= target;
  const span = target - start;
  const pct = done ? 1 : span > 0 ? Math.max(0, Math.min(1, (cur - start) / span)) : 0;
  const left = Math.max(0, target - cur);
  const pace = pacePerDay(goal, snapshots, { now });
  const daysLeft = !done && pace > 0 ? left / pace : null;
  const level = goal.type === 'level' || goal.type === 'xp' ? levelForXp(cur) : null;
  return { cur, target, start, pct, done, left, pace, daysLeft, eta: daysLeft != null ? new Date(now + daysLeft * DAY) : null, level };
}

// A few sensible next goals for an account.
export function suggestGoals(snap, { isBoss = () => false } = {}) {
  const out = [];
  const skills = Object.entries(snap.s || {}).filter(([k, v]) => k !== 'overall' && v[1] != null);
  const near99 = skills.filter(([, v]) => v[1] < 99).sort((a, b) => b[1][2] - a[1][2])[0];
  if (near99) out.push({ type: 'level', key: near99[0], target: 99 });
  const lowest = skills.filter(([, v]) => v[1] < 99).sort((a, b) => a[1][1] - b[1][1])[0];
  if (lowest && lowest[0] !== near99?.[0]) out.push({ type: 'level', key: lowest[0], target: Math.min(99, Math.ceil((lowest[1][1] + 1) / 10) * 10) });
  const marks = [50, 100, 250, 500, 1000, 2000, 5000];
  const bosses = Object.entries(snap.a || {}).filter(([k, v]) => isBoss(k) && v[1] > 0).sort((a, b) => b[1][1] - a[1][1]).slice(0, 2);
  for (const [k, v] of bosses) out.push({ type: 'kc', key: k, target: marks.find((m) => m > v[1]) ?? v[1] + 1000 });
  const cl = snap.a?.collections_logged?.[1];
  if (cl > 0) out.push({ type: 'score', key: 'collections_logged', target: Math.ceil((cl + 1) / 50) * 50 });
  return out;
}
