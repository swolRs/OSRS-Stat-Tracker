// Loading tracked history, live lookups, and the Saved accounts list.

import { slug } from '../lib/hiscores.js';

const cache = new Map();

export async function loadIndex() {
  const res = await fetch(`data/index.json?v=${Date.now()}`);
  if (!res.ok) return { players: [] };
  return res.json();
}

export async function loadAccounts() {
  const res = await fetch(`accounts.json?v=${Date.now()}`);
  return res.ok ? res.json() : { main: null, watchlist: [] };
}

// Full stored history for a tracked account, or null if not tracked.
export async function loadPlayer(name) {
  const key = slug(name);
  if (cache.has(key)) return cache.get(key);
  const res = await fetch(`data/players/${key}.json?v=${Date.now()}`);
  const player = res.ok ? await res.json() : null;
  cache.set(key, player);
  return player;
}

// Collection log synced through the Temple OSRS RuneLite plugin, or null.
export async function loadClog(name) {
  const res = await fetch(`data/clog/${slug(name)}.json?v=${Date.now()}`);
  if (!res.ok) return null;
  const json = await res.json();
  return { fetched: json.fetched, ...(json.data?.data || json.data || {}) };
}

// OSRS news posts (with wiki summaries) saved by the update, or null.
export async function loadNews() {
  try {
    const res = await fetch(`data/news.json?v=${Math.floor(Date.now() / 600000)}`);
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

// Efficiency stats saved from Wise Old Man by the update, or null.
export async function loadWom(name) {
  try {
    const res = await fetch(`data/wom/${slug(name)}.json?v=${Date.now()}`);
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

// ---- Rank view -----------------------------------------------------------
// For ironman-type accounts the account's own table (ironman, HCIM, UIM) is
// the rank that matters, so we swap it in as the main rank everywhere and
// keep the regular-table rank as the secondary one (in `m`). Every page then
// shows, sorts and diffs by the ironman rank without special cases.
export const MODE_RANK_LABELS = {
  ironman: ['Ironman rank', 'Iron'],
  ironman_ex_hardcore: ['Ironman rank', 'Iron'],
  hardcore: ['Hardcore rank', 'HCIM'],
  ultimate: ['Ultimate rank', 'UIM'],
};

export function rankView(type, snapshots) {
  const labels = MODE_RANK_LABELS[type];
  if (!labels) return { snapshots, rankLabel: 'Rank', rankShort: 'Rank', secondaryLabel: null, secondaryShort: null };
  const swapped = snapshots.map((snap) => {
    if (!snap.m) return snap;
    const s = {}; const a = {}; const m = {};
    for (const [k, v] of Object.entries(snap.s)) { s[k] = [snap.m[k] ?? null, v[1], v[2]]; m[k] = v[0]; }
    for (const [k, v] of Object.entries(snap.a)) { a[k] = [snap.m[k] ?? null, v[1]]; m[k] = v[0]; }
    return { ...snap, s, a, m };
  });
  return { snapshots: swapped, rankLabel: labels[0], rankShort: labels[1], secondaryLabel: 'Regular rank', secondaryShort: 'Reg' };
}

// ---- Live lookup for accounts we don't track ---------------------------
// The official Hiscores block browser requests, so live search goes through
// the Wise Old Man API, which allows them.

const WOM = 'https://api.wiseoldman.net/v2';

function womToSnapshot(snap) {
  const s = {};
  const a = {};
  const names = {};
  const n = (x) => (typeof x === 'number' && x >= 0 ? x : null);
  const alias = {
    corrupted_gauntlet: 'the_corrupted_gauntlet',
    tombs_of_amascut_expert: 'tombs_of_amascut_expert_mode',
    last_man_standing: 'lms_rank',
    pvp_arena: 'pvp_arena_rank',
    guardians_of_the_rift: 'rifts_closed',
  };
  for (const [k, v] of Object.entries(snap.data?.skills || {})) s[alias[k] || k] = [n(v.rank), n(v.level), n(v.experience)];
  for (const [k, v] of Object.entries(snap.data?.bosses || {})) a[alias[k] || k] = [n(v.rank), n(v.kills)];
  for (const [k, v] of Object.entries(snap.data?.activities || {})) a[alias[k] || k] = [n(v.rank), n(v.score)];
  return { t: snap.createdAt, s, a, names, src: 'wom' };
}

const WOM_TYPES = { regular: 'regular', ironman: 'ironman', hardcore: 'hardcore', ultimate: 'ultimate' };

// Returns { name, type, snapshot, source } or throws with a readable message.
export async function lookupLive(name) {
  let res = await fetch(`${WOM}/players/${encodeURIComponent(name)}`);
  if (res.status === 404) {
    // Not on Wise Old Man yet: ask it to start tracking (this fetches the Hiscores).
    res = await fetch(`${WOM}/players/${encodeURIComponent(name)}`, { method: 'POST' });
  }
  if (res.status === 400 || res.status === 404) throw new Error(`Couldn't find "${name}" on the Hiscores.`);
  if (res.status === 429) throw new Error('Too many lookups right now. Try again in a minute.');
  if (!res.ok) throw new Error(`Lookup failed (${res.status}).`);
  const p = await res.json();
  if (!p.latestSnapshot) throw new Error(`No stats found for "${name}".`);
  return {
    name: p.displayName || name,
    type: WOM_TYPES[p.type] || 'regular',
    snapshot: womToSnapshot(p.latestSnapshot),
    source: 'wom',
  };
}

// Ask Wise Old Man to re-read the Hiscores right now and return the fresh
// snapshot. WOM refuses updates more often than once a minute; then we just
// read what it has.
export async function checkNow(name) {
  let res = await fetch(`${WOM}/players/${encodeURIComponent(name)}`, { method: 'POST' });
  if (res.status === 429) throw new Error('Too many checks right now. Try again in a minute.');
  if (!res.ok) res = await fetch(`${WOM}/players/${encodeURIComponent(name)}`);
  if (!res.ok) throw new Error(`Check failed (${res.status}).`);
  const p = await res.json();
  if (!p.latestSnapshot) throw new Error('No stats came back.');
  return womToSnapshot(p.latestSnapshot);
}

// ---- Saved accounts (kept in this browser) -----------------------------

const SAVED_KEY = 'ost.saved';

export function getSaved() {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; }
}

function setSaved(list) {
  localStorage.setItem(SAVED_KEY, JSON.stringify(list));
}

export function rememberSearch(name, type) {
  const list = getSaved();
  const i = list.findIndex((x) => slug(x.name) === slug(name));
  const now = new Date().toISOString();
  if (i >= 0) list[i] = { ...list[i], name, type: type || list[i].type, lastViewed: now };
  else list.push({ name, type: type || 'regular', savedAt: now, lastViewed: now, pinned: false });
  setSaved(list);
}

export function togglePin(name) {
  setSaved(getSaved().map((x) => (slug(x.name) === slug(name) ? { ...x, pinned: !x.pinned } : x)));
}

export function removeSaved(name) {
  setSaved(getSaved().filter((x) => slug(x.name) !== slug(name)));
}
