// Scheduled job: fetch every tracked account from the official Hiscores and
// append a snapshot to data/players/<name>.json when something changed.
// Run with: node scripts/snapshot.mjs  (Node 20+, no dependencies)

import { mkdir } from 'node:fs/promises';
import { hiscoresUrl, parseHiscores, detectType, ranksOnly, MODES } from '../lib/hiscores.js';
import { shouldStore, pruneSnapshots } from '../lib/gains.js';
import { DATA_DIR, loadAccounts, loadPlayer, savePlayer, writeIndex, sleep } from './store.mjs';

const USER_AGENT = 'osrs-stat-tracker (personal stats dashboard)';

async function fetchTable(mode, name) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(hiscoresUrl(mode, name), { headers: { 'User-Agent': USER_AGENT } });
    if (res.status === 404) return null; // not on this table
    if (res.ok) return parseHiscores(await res.json());
    if (attempt < 3) await sleep(2000 * attempt);
    else throw new Error(`${mode} ${name}: HTTP ${res.status}`);
  }
}

export async function snapshotAccount(name, now = new Date()) {
  const tables = {};
  for (const mode of Object.keys(MODES)) {
    tables[mode] = await fetchTable(mode, name);
    await sleep(500);
  }
  if (!tables.regular) return { name, ok: false, error: 'Not found on the Hiscores' };

  const player = await loadPlayer(name);
  const last = player.snapshots[player.snapshots.length - 1];
  const { type, modeTable } = detectType(tables, { type: player.type, xp: last?.s?.overall?.[2] ?? null });
  const snap = { t: now.toISOString(), s: tables.regular.s, a: tables.regular.a };
  if (modeTable) snap.m = ranksOnly(tables[modeTable]);

  player.type = type;
  player.lastChecked = snap.t;
  player.names = { ...player.names, ...tables.regular.names };
  player.firstTracked ??= snap.t;

  const stored = shouldStore(last, snap);
  if (stored) player.snapshots.push(snap);
  player.snapshots = pruneSnapshots(player.snapshots);
  await savePlayer(player);
  return { name, ok: true, type, stored };
}

async function main() {
  await mkdir(`${DATA_DIR}/players`, { recursive: true });
  const accounts = await loadAccounts();
  const names = [accounts.main, ...accounts.watchlist].filter(Boolean);
  const results = [];
  for (const name of names) {
    try {
      results.push(await snapshotAccount(name));
    } catch (err) {
      results.push({ name, ok: false, error: err.message });
    }
  }
  for (const r of results) {
    console.log(r.ok ? `${r.name}: ${r.type}, ${r.stored ? 'snapshot saved' : 'no change'}` : `${r.name}: FAILED (${r.error})`);
  }
  await writeIndex(accounts);
  if (results.every((r) => !r.ok)) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
