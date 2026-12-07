// Gains maths over stored snapshots. Pure functions, used by the dashboard and tests.
//
// A snapshot looks like:
//   { t: ISO time, s: { skill: [rank, level, xp] }, a: { activity: [rank, score] },
//     m?: { key: modeRank }, src?: 'wom' }

export const TIME_ZONE = 'America/Chicago';

// Offset in ms between UTC and the given zone at instant `ms`.
function tzOffset(ms, tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ms));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

// "2026-12-07" for the calendar day `ms` falls on in the zone.
export function dayKey(ms, tz = TIME_ZONE) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(ms));
}

// Midnight (as a UTC ms instant) at the start of the zone's day containing `ms`.
export function startOfDay(ms, tz = TIME_ZONE) {
  const [y, m, d] = dayKey(ms, tz).split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let start = guess - tzOffset(guess, tz);
  // Re-check once in case the offset differs at midnight (DST change).
  start = guess - tzOffset(start, tz);
  return start;
}

// Start instant for a named period. 'day' = since local midnight,
// 'week' = last 7 days, 'month' = last 30 days.
export function periodStart(period, now = Date.now(), tz = TIME_ZONE) {
  const DAY = 86_400_000;
  switch (period) {
    case 'day': return startOfDay(now, tz);
    case 'week': return now - 7 * DAY;
    case 'month': return now - 30 * DAY;
    case 'year': return now - 365 * DAY;
    default: throw new Error(`Unknown period: ${period}`);
  }
}

const ms = (snap) => Date.parse(snap.t);

// Baseline for "gains since X": the last snapshot at or before X. If tracking
// started after X, fall back to the earliest snapshot we have.
export function baselineAt(snapshots, sinceMs) {
  if (!snapshots.length) return null;
  let base = null;
  for (const s of snapshots) {
    if (ms(s) <= sinceMs) base = s; else break;
  }
  return base ?? snapshots[0];
}

const diff = (a, b) => (a == null || b == null ? null : b - a);
// Rank change as "places gained": positive = moved up, negative = dropped.
const rankDiff = (a, b) => (a == null || b == null ? null : a - b);

// Change from snapshot `from` to snapshot `to`.
export function gainsBetween(from, to) {
  const skills = {};
  for (const [k, cur] of Object.entries(to.s || {})) {
    const old = from.s?.[k] || [null, null, null];
    skills[k] = {
      xp: diff(old[2], cur[2]),
      levels: diff(old[1], cur[1]),
      rank: rankDiff(old[0], cur[0]),
      modeRank: rankDiff(from.m?.[k] ?? null, to.m?.[k] ?? null),
      now: { rank: cur[0], level: cur[1], xp: cur[2], modeRank: to.m?.[k] ?? null },
    };
  }
  const activities = {};
  for (const [k, cur] of Object.entries(to.a || {})) {
    const old = from.a?.[k] || [null, null];
    activities[k] = {
      score: diff(old[1] ?? 0, cur[1] ?? 0),
      rank: rankDiff(old[0], cur[0]),
      modeRank: rankDiff(from.m?.[k] ?? null, to.m?.[k] ?? null),
      now: { rank: cur[0], score: cur[1], modeRank: to.m?.[k] ?? null },
    };
  }
  return { from: from.t, to: to.t, skills, activities };
}

export function gainsForPeriod(snapshots, period, now = Date.now(), tz = TIME_ZONE) {
  if (!snapshots.length) return null;
  const latest = snapshots[snapshots.length - 1];
  const start = periodStart(period, now, tz);
  let base = baselineAt(snapshots, start);
  // If the last snapshot before the period is more than a day older than its
  // start, there's a gap in history. Counting from it would credit weeks of
  // XP to "today", so count from the first snapshot inside the period instead.
  const gap = Date.parse(base.t) < start - 86_400_000;
  if (gap) base = snapshots.find((s) => ms(s) >= start) || latest;
  const g = gainsBetween(base, latest);
  g.gap = gap;
  return g;
}

// Daily series for the dashboard chart: one entry per calendar day (in the
// zone) for the last `days` days, with XP gained per skill and the Overall rank
// at the end of the day. Days without a snapshot carry the previous values,
// so they show zero gain.
export function dailySeries(snapshots, days = 30, now = Date.now(), tz = TIME_ZONE) {
  if (!snapshots.length) return [];
  // Last snapshot of each day.
  const endOfDay = new Map();
  for (const s of snapshots) endOfDay.set(dayKey(ms(s), tz), s);

  const DAY = 86_400_000;
  const keys = [];
  for (let i = days - 1; i >= 0; i--) {
    // Noon-ish anchor avoids DST edge cases when stepping back whole days.
    keys.push(dayKey(startOfDay(now, tz) + 12 * 3_600_000 - i * DAY, tz));
  }

  // Value at the end of the day before the window starts.
  const firstStart = startOfDay(Date.parse(keys[0] + 'T12:00:00Z'), tz);
  let prev = baselineAt(snapshots, firstStart - 1);
  if (prev && ms(prev) >= firstStart) prev = null; // tracking started inside the window

  const out = [];
  for (const key of keys) {
    const end = endOfDay.get(key) || prev;
    const entry = { day: key, xp: 0, skills: {}, overallRank: end?.s?.overall?.[0] ?? null, rankChange: null, since: null };
    if (end && prev && end !== prev) {
      // If the previous snapshot is older than the day before, there's a gap
      // in history: flag it and don't credit the gap's XP to this day.
      const dayBefore = dayKey(startOfDay(Date.parse(key + 'T12:00:00Z'), tz) - 12 * 3_600_000, tz);
      if (dayKey(ms(prev), tz) < dayBefore) {
        // Gap in history: only count what happened within this day.
        entry.since = prev.t;
        const dayStart = startOfDay(Date.parse(key + 'T12:00:00Z'), tz);
        prev = snapshots.find((s) => ms(s) >= dayStart) || end;
      }
      const g = gainsBetween(prev, end);
      entry.xp = g.skills.overall?.xp ?? 0;
      entry.rankChange = g.skills.overall?.rank ?? null;
      for (const [k, v] of Object.entries(g.skills)) {
        if (k !== 'overall' && v.xp) entry.skills[k] = v.xp;
      }
    }
    out.push(entry);
    if (end) prev = end;
  }
  return out;
}

// Skills sorted by best (lowest) rank, for the "Top ranks" list.
export function topRankedSkills(snapshot, limit = 10) {
  return Object.entries(snapshot.s || {})
    .filter(([k, v]) => k !== 'overall' && v[0] != null)
    .sort((a, b) => a[1][0] - b[1][0])
    .slice(0, limit === 'all' ? undefined : limit)
    .map(([k, v]) => ({ key: k, rank: v[0], level: v[1], xp: v[2] }));
}

// Should the snapshot job store `next`, given the last stored snapshot?
// Store when any XP, score or rank changed, so rank gains and losses are
// recorded even on days without XP.
export function shouldStore(last, next) {
  if (!last) return true;
  for (const [k, v] of Object.entries(next.s)) if (last.s?.[k]?.[2] !== v[2] || last.s?.[k]?.[0] !== v[0]) return true;
  for (const [k, v] of Object.entries(next.a)) if (last.a?.[k]?.[1] !== v[1] || last.a?.[k]?.[0] !== v[0]) return true;
  for (const [k, v] of Object.entries(next.m || {})) if (last.m?.[k] !== v) return true;
  return false;
}

// Keeps history small: every snapshot from the last `keepDays`, then only the
// last snapshot of each day before that.
export function pruneSnapshots(snapshots, now = Date.now(), keepDays = 35, tz = TIME_ZONE) {
  const cutoff = now - keepDays * 86_400_000;
  const lastOfDay = new Map();
  for (const s of snapshots) if (ms(s) < cutoff) lastOfDay.set(dayKey(ms(s), tz), s);
  const keepOld = new Set(lastOfDay.values());
  return snapshots.filter((s) => ms(s) >= cutoff || keepOld.has(s));
}
