// Milestones worked out from snapshot history (and collection log dates).
// Pure functions: each milestone is { t, kind, key, text, big }.

const XP_MARKS = [1e6, 5e6, 10e6, 13_034_431, 25e6, 50e6, 100e6, 200e6];
const OVERALL_MARKS = Array.from({ length: 60 }, (_, i) => (i + 1) * 50e6); // every 50M
const KC_MARKS = [10, 25, 50, 100, 250, 500, 1000, 2000, 2500, 5000, 10000];
const CLUE_MARKS = [10, 25, 50, 100, 250, 500, 1000, 2500];
const CLOG_STEP = 50;

const crossed = (marks, a, b) => marks.filter((m) => a < m && b >= m);
const xpLabel = (m) => (m === 13_034_431 ? '99 worth of XP' : m >= 1e6 ? `${m / 1e6}M XP` : `${m} XP`);

// `name(key)` turns a Hiscores key into a display name; `isBoss(key)` says
// whether an activity key is a boss.
export function findMilestones(snapshots, { name = (k) => k, isBoss = () => false, clog = null } = {}) {
  const out = [];
  for (let i = 1; i < snapshots.length; i++) {
    const a = snapshots[i - 1];
    const b = snapshots[i];
    const t = b.t;

    for (const [k, v] of Object.entries(b.s || {})) {
      const pa = a.s?.[k];
      if (!pa || pa[1] == null || v[1] == null || pa[2] == null || v[2] == null) continue;
      if (k === 'overall') {
        if (v[1] > pa[1]) {
          const step = Math.floor(v[1] / 100) > Math.floor(pa[1] / 100);
          if (step) out.push({ t, kind: 'total', key: k, text: `Total level ${Math.floor(v[1] / 100) * 100}`, big: v[1] >= 2000 });
        }
        for (const m of crossed(OVERALL_MARKS, pa[2], v[2])) out.push({ t, kind: 'xp', key: k, text: `${m / 1e6}M total XP`, big: m % 250e6 === 0 });
        continue;
      }
      if (v[1] > pa[1]) {
        const hit99 = pa[1] < 99 && v[1] >= 99;
        out.push({
          t, kind: hit99 ? 'max' : 'level', key: k,
          text: hit99 ? `99 ${name(k)}!` : v[1] - pa[1] === 1 ? `${name(k)} level ${v[1]}` : `${name(k)} ${pa[1]} → ${v[1]}`,
          big: hit99,
        });
      }
      for (const m of crossed(XP_MARKS, pa[2], v[2])) {
        if (m === 13_034_431) continue; // the 99 itself already says this
        out.push({ t, kind: 'xp', key: k, text: `${xpLabel(m)} in ${name(k)}`, big: m >= 50e6 });
      }
    }

    for (const [k, v] of Object.entries(b.a || {})) {
      const pa = a.a?.[k];
      const x = pa?.[1];
      const y = v?.[1];
      if (x == null || y == null || x < 0 || y <= x) continue;
      if (isBoss(k)) {
        for (const m of crossed(KC_MARKS, x, y)) out.push({ t, kind: 'kc', key: k, text: `${m.toLocaleString('en-US')} ${name(k)} kills`, big: m >= 1000 });
      } else if (k === 'clue_scrolls_all') {
        for (const m of crossed(CLUE_MARKS, x, y)) out.push({ t, kind: 'clue', key: k, text: `${m.toLocaleString('en-US')} clue scrolls`, big: m >= 500 });
      } else if (k === 'collections_logged') {
        if (Math.floor(y / CLOG_STEP) > Math.floor(x / CLOG_STEP)) out.push({ t, kind: 'clog', key: k, text: `${Math.floor(y / CLOG_STEP) * CLOG_STEP} collection log slots`, big: y % 500 < CLOG_STEP });
      }
    }
  }

  // Collection log items with a real unlock date. The first sync stamps
  // everything with one date, so dates shared by many items are skipped.
  if (clog?.items) {
    const all = Object.entries(clog.items).flatMap(([cat, items]) => items.filter((it) => it.count > 0 && it.date).map((it) => ({ ...it, cat })));
    const perDate = new Map();
    for (const it of all) perDate.set(it.date, (perDate.get(it.date) || 0) + 1);
    for (const it of all) {
      if (perDate.get(it.date) > 10) continue;
      out.push({ t: new Date(it.date * 1000).toISOString(), kind: 'item', key: it.cat, item: it.name, text: `New collection log item: ${it.name}`, big: false });
    }
  }

  return out.sort((x, y) => (x.t < y.t ? 1 : x.t > y.t ? -1 : 0));
}
