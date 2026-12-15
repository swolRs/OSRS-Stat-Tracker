// Saves each tracked account's efficiency stats from Wise Old Man into
// data/wom/<name>.json: efficient hours played (EHP) and bossed (EHB), time to
// max and to 200M all, per-skill EHP and per-boss EHB, plus a small history so
// the site can show how they change.
// Usage: node scripts/fetch-wom.mjs   (failures never break the update)

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { DATA_DIR, loadAccounts, sleep } from './store.mjs';
import { slug } from '../lib/hiscores.js';

const API = 'https://api.wiseoldman.net/v2';
const USER_AGENT = 'osrs-stat-tracker (personal stats dashboard; github.com/swolRs/OSRS-Stat-Tracker)';
const KEEP_HISTORY = 400;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

async function call(method, path) {
  const res = await fetch(API + path, { method, headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`WOM ${res.status} ${method} ${path}`);
  return res.json();
}

// Ask WOM to refresh the player from the Hiscores; fall back to what it has.
async function getPlayer(name) {
  const path = `/players/${encodeURIComponent(name)}`;
  try { return await call('POST', path); } catch (err) {
    console.log(`${name}: WOM update skipped (${err.message}), using its last snapshot`);
    return call('GET', path);
  }
}

export function summarise(p) {
  const data = p.latestSnapshot?.data || {};
  const computed = data.computed || {};
  const skills = {};
  for (const [k, v] of Object.entries(data.skills || {})) if (num(v?.ehp) != null) skills[k] = v.ehp;
  const bosses = {};
  for (const [k, v] of Object.entries(data.bosses || {})) if (num(v?.ehb) != null) bosses[k] = v.ehb;
  return {
    type: p.type ?? null,
    build: p.build ?? null,
    ehp: num(p.ehp) ?? num(computed.ehp?.value),
    ehb: num(p.ehb) ?? num(computed.ehb?.value),
    ehpRank: num(computed.ehp?.rank),
    ehbRank: num(computed.ehb?.rank),
    ttm: num(p.ttm),
    tt200m: num(p.tt200m),
    updatedAt: p.updatedAt ?? p.latestSnapshot?.createdAt ?? null,
    skills,
    bosses,
  };
}

async function main() {
  await mkdir(`${DATA_DIR}/wom`, { recursive: true });
  const accounts = await loadAccounts();
  for (const name of [accounts.main, ...accounts.watchlist].filter(Boolean)) {
    const file = `${DATA_DIR}/wom/${slug(name)}.json`;
    try {
      const s = summarise(await getPlayer(name));
      let old = null;
      try { old = JSON.parse(await readFile(file, 'utf8')); } catch { /* first time */ }
      const history = old?.history || [];
      const last = history[history.length - 1];
      if (s.ehp != null && (!last || last.ehp !== s.ehp || last.ehb !== s.ehb)) {
        history.push({ t: new Date().toISOString(), ehp: s.ehp, ehb: s.ehb });
      }
      await writeFile(file, JSON.stringify({ fetched: new Date().toISOString(), ...s, history: history.slice(-KEEP_HISTORY) }) + '\n');
      console.log(`${name}: EHP ${s.ehp?.toFixed?.(1)} EHB ${s.ehb?.toFixed?.(1)}`);
    } catch (err) {
      console.log(`${name}: ${err.message}`);
    }
    await sleep(1500);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => console.error('Wise Old Man fetch failed (site still works without it):', e.message));
}
