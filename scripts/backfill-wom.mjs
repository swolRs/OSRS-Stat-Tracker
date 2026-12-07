// One-time import of an account's past history from Wise Old Man.
// Usage: node scripts/backfill-wom.mjs <name>
//
// WOM snapshots carry XP, levels and kill counts going back as far as WOM has
// tracked the player. Ranks are left out on purpose: WOM ranks may come from
// a different Hiscores table than ours, so mixing them would show fake rank
// changes. Imported snapshots are marked src: "wom".

import { loadPlayer, savePlayer, sleep } from './store.mjs';

const API = 'https://api.wiseoldman.net/v2';
const USER_AGENT = 'osrs-stat-tracker (personal stats dashboard)';
const PAGE = 50;

// WOM metric name -> our key, where they differ (our keys are slugs of the
// official Hiscores names).
const ALIASES = {
  corrupted_gauntlet: 'the_corrupted_gauntlet',
  tombs_of_amascut_expert: 'tombs_of_amascut_expert_mode',
  last_man_standing: 'lms_rank',
  pvp_arena: 'pvp_arena_rank',
  guardians_of_the_rift: 'rifts_closed',
};
const key = (k) => ALIASES[k] || k;
const num = (n) => (typeof n === 'number' && n >= 0 ? n : null);

export function convertWomSnapshot(w) {
  const s = {};
  const a = {};
  for (const [k, v] of Object.entries(w.data?.skills || {})) {
    s[key(k)] = [null, num(v.level), num(v.experience)];
  }
  for (const [k, v] of Object.entries(w.data?.bosses || {})) a[key(k)] = [null, num(v.kills)];
  for (const [k, v] of Object.entries(w.data?.activities || {})) a[key(k)] = [null, num(v.score)];
  return { t: new Date(w.createdAt).toISOString(), s, a, src: 'wom' };
}

async function getJson(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.status === 404) return null;
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) { await sleep(15_000 * attempt); continue; }
    throw new Error(`WOM ${res.status}: ${url}`);
  }
  throw new Error(`WOM kept failing: ${url}`);
}

async function main() {
  const name = process.argv[2];
  if (!name) { console.error('Usage: node scripts/backfill-wom.mjs <name>'); process.exit(1); }

  const player = await loadPlayer(name);
  const have = new Set(player.snapshots.map((s) => s.t));
  const firstNative = player.snapshots.find((s) => !s.src);
  const cutoff = firstNative ? Date.parse(firstNative.t) : Infinity;

  let added = 0;
  for (let offset = 0; ; offset += PAGE) {
    const url = `${API}/players/${encodeURIComponent(name)}/snapshots?startDate=2013-02-22T00:00:00.000Z&endDate=${new Date().toISOString()}&limit=${PAGE}&offset=${offset}`;
    const page = await getJson(url);
    if (page == null) { console.log(`${name} is not tracked on Wise Old Man. Nothing to import.`); break; }
    if (!page.length) break;
    for (const w of page) {
      const snap = convertWomSnapshot(w);
      // Only fill history from before our own tracking began.
      if (Date.parse(snap.t) >= cutoff || have.has(snap.t)) continue;
      player.snapshots.push(snap);
      have.add(snap.t);
      added++;
    }
    console.log(`Fetched ${offset + page.length} WOM snapshots...`);
    if (page.length < PAGE) break;
    await sleep(3500); // stay under 20 requests a minute
  }
  player.firstTracked = player.snapshots.length
    ? player.snapshots.reduce((m, s) => (s.t < m ? s.t : m), player.snapshots[0].t)
    : player.firstTracked;
  await savePlayer(player);
  console.log(`${name}: imported ${added} snapshots from Wise Old Man.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
