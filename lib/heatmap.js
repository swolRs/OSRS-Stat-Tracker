// "When you play": XP or boss kills by weekday x 2-hour block (Central time).
//
// Each gain between two consecutive snapshots is credited to the 2-hour block
// of the later snapshot. When the snapshots are further apart than one run
// (missed runs), the gain is spread evenly over every block the gap covers.
// Gaps longer than MAX_GAP_HOURS are left out: we can't say when that XP came.

import { TIME_ZONE } from './gains.js';

const HOUR = 3_600_000;
export const MAX_GAP_HOURS = 48;
const ONE_RUN = 2.25 * HOUR; // a normal run plus a little scheduling slack
const WEEKDAYS = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

const fmtCache = new Map();
function partsFor(tz) {
  if (!fmtCache.has(tz)) {
    fmtCache.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', hourCycle: 'h23' }));
  }
  return fmtCache.get(tz);
}

// [weekday (Mon = 0), block (0-11)] for instant `ms`.
export function cellOf(ms, tz = TIME_ZONE) {
  const p = Object.fromEntries(partsFor(tz).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return [WEEKDAYS[p.weekday], Math.floor((+p.hour % 24) / 2)];
}

// Blocks a gap (a, b] touches, in order, without repeats.
function blocksBetween(a, b, tz) {
  const out = [];
  let ms = Math.floor(a / HOUR) * HOUR;
  for (; ms < b; ms += HOUR) {
    if (ms + HOUR <= a) continue;
    const c = cellOf(Math.max(ms, a + 1), tz);
    const last = out[out.length - 1];
    if (!last || last[0] !== c[0] || last[1] !== c[1]) out.push(c);
  }
  return out;
}

function gainOf(from, to, metric, isBoss) {
  if (metric === 'xp') {
    const a = from.s?.overall?.[2];
    const b = to.s?.overall?.[2];
    return a != null && b != null && b > a ? b - a : 0;
  }
  let n = 0;
  for (const k of Object.keys(to.a || {})) {
    if (!isBoss(k)) continue;
    const a = from.a?.[k]?.[1];
    const b = to.a?.[k]?.[1];
    if (a != null && b != null && a >= 0 && b > a) n += b - a;
  }
  return n;
}

// Returns { cells: 7 x 12 numbers, max, total, from, skipped }.
export function playHeatmap(snapshots, { metric = 'xp', since = null, tz = TIME_ZONE, isBoss = () => false } = {}) {
  const cells = Array.from({ length: 7 }, () => new Array(12).fill(0));
  let total = 0;
  let skipped = 0;
  let from = null;
  for (let i = 1; i < snapshots.length; i++) {
    const a = Date.parse(snapshots[i - 1].t);
    const b = Date.parse(snapshots[i].t);
    if (since != null && b < since) continue;
    const g = gainOf(snapshots[i - 1], snapshots[i], metric, isBoss);
    if (!g) continue;
    if (b - a > MAX_GAP_HOURS * HOUR) { skipped += g; continue; }
    const blocks = b - a <= ONE_RUN ? [cellOf(b, tz)] : blocksBetween(a, b, tz);
    for (const [d, h] of blocks) cells[d][h] += g / blocks.length;
    total += g;
    if (from == null) from = snapshots[i - 1].t;
  }
  const max = Math.max(0, ...cells.flat());
  return { cells, max, total, from, skipped };
}
