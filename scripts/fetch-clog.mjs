// Pulls each tracked account's collection log from TempleOSRS (uploaded by
// the Temple OSRS RuneLite plugin) into data/clog/<name>.json.
// Usage: node scripts/fetch-clog.mjs

import { writeFile, mkdir } from 'node:fs/promises';
import { DATA_DIR, loadAccounts, sleep } from './store.mjs';
import { slug } from '../lib/hiscores.js';

const API = 'https://templeosrs.com/api/collection-log';
const USER_AGENT = 'osrs-stat-tracker (personal stats dashboard; github.com/swolRs/OSRS-Stat-Tracker)';

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`TempleOSRS ${res.status}: ${url}`);
  return res.json();
}

async function main() {
  await mkdir(`${DATA_DIR}/clog`, { recursive: true });
  const cats = await getJson(`${API}/category_parameters.php`);
  await writeFile(`${DATA_DIR}/clog/_categories.json`, JSON.stringify(cats, null, 2) + '\n');
  const names = Array.isArray(cats) ? cats : Object.values(cats).flat();
  const catParam = names.map((c) => (typeof c === 'string' ? c : c.key || c.name || c.parameter)).filter(Boolean).join(',');

  const accounts = await loadAccounts();
  for (const name of [accounts.main, ...accounts.watchlist].filter(Boolean)) {
    try {
      const url = `${API}/player_collection_log.php?player=${encodeURIComponent(name)}&categories=${catParam || 'all'}&includenames=1&includemissingitems=1&dateformat=unix`;
      const data = await getJson(url);
      if (data.error) { console.log(`${name}: ${data.error.message || JSON.stringify(data.error)}`); continue; }
      await writeFile(`${DATA_DIR}/clog/${slug(name)}.json`, JSON.stringify({ fetched: new Date().toISOString(), data }) + '\n');
      console.log(`${name}: collection log saved`);
    } catch (err) {
      console.log(`${name}: ${err.message}`);
    }
    await sleep(1000);
  }
}

main().catch((e) => console.error('Collection log fetch failed (site still works without it):', e.message));
