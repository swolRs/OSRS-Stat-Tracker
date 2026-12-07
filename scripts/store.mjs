// File storage for player history. Each tracked account has one JSON file:
//   data/players/<slug>.json = { name, type, firstTracked, lastChecked, names, snapshots: [...] }
// data/index.json lists every tracked account for the dashboard.

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { slug } from '../lib/hiscores.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const DATA_DIR = process.env.DATA_DIR || `${ROOT}data`;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function loadAccounts() {
  const raw = JSON.parse(await readFile(`${ROOT}accounts.json`, 'utf8'));
  return { main: raw.main, watchlist: raw.watchlist || [] };
}

const playerPath = (name) => `${DATA_DIR}/players/${slug(name)}.json`;

export async function loadPlayer(name) {
  try {
    return JSON.parse(await readFile(playerPath(name), 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return { name, type: 'unknown', firstTracked: null, lastChecked: null, names: {}, snapshots: [] };
  }
}

export async function savePlayer(player) {
  player.snapshots.sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  // One snapshot per line keeps git diffs small and readable.
  const { snapshots, ...meta } = player;
  const body = JSON.stringify(meta, null, 2).replace(/\n}$/, '') +
    ',\n  "snapshots": [\n' + snapshots.map((s) => '    ' + JSON.stringify(s)).join(',\n') + '\n  ]\n}\n';
  await writeFile(playerPath(player.name), body);
}

export async function writeIndex(accounts) {
  const players = [];
  for (const name of [accounts.main, ...accounts.watchlist].filter(Boolean)) {
    const p = await loadPlayer(name);
    players.push({
      name: p.name, slug: slug(p.name), type: p.type,
      main: name === accounts.main,
      lastChecked: p.lastChecked, snapshots: p.snapshots.length,
    });
  }
  await writeFile(`${DATA_DIR}/index.json`, JSON.stringify({ updated: new Date().toISOString(), players }, null, 2) + '\n');
}
