// Downloads skill, boss, activity and pet icons from the OSRS Wiki into
// data/icons/, so the site serves its own copies instead of hotlinking.
// Only fetches icons we don't have yet; misses are retried after 7 days.
// Usage: node scripts/fetch-icons.mjs

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { DATA_DIR, sleep } from './store.mjs';
import { PETS } from '../site/js/pets.js';
import { slug } from '../lib/hiscores.js';

const API = 'https://oldschool.runescape.wiki/api.php';
const USER_AGENT = 'osrs-stat-tracker icon fetcher (personal stats dashboard; github.com/swolRs/OSRS-Stat-Tracker)';
const ICON_DIR = `${DATA_DIR}/icons`;
const MANIFEST = `${ICON_DIR}/manifest.json`;
const RETRY_MS = 7 * 86_400_000;

const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Wiki file names to try for each key, best first.
function candidates(key, name, kind) {
  if (kind === 'type') return [name];
  if (kind === 'pet') {
    const pet = PETS.find((p) => p.name === name);
    return [...(pet?.img || []), `${name}.png`, `${cap(name.toLowerCase())}.png`];
  }
  if (kind === 'skill') return key === 'overall' ? ['Stats icon.png'] : [`${name} icon.png`];
  if (key.startsWith('clue_scrolls_')) {
    const tier = key.replace('clue_scrolls_', '');
    return tier === 'all' ? ['Clue scroll.png'] : [`Clue scroll (${tier}).png`];
  }
  const special = {
    collections_logged: ['Collection log.png'],
    lms_rank: ['Last Man Standing icon.png'],
    soul_wars_zeal: ['Soul Wars icon.png'],
    rifts_closed: ['Guardians of the Rift icon.png'],
    league_points: ['Leagues icon.png'],
    colosseum_glory: ['Fortis Colosseum icon.png'],
    pvp_arena_rank: ['PvP Arena icon.png'],
    bounty_hunter_hunter: ['Bounty Hunter icon.png'],
    bounty_hunter_rogue: ['Bounty Hunter icon.png'],
  };
  if (special[key]) return special[key];
  const list = [`${name} icon.png`];
  // Fall back to the boss's pet image, which reads well at icon size.
  const pet = PETS.find((p) => p.keys.includes(key));
  if (pet) list.push(`${pet.name}.png`);
  return list;
}

async function resolve(titles) {
  // Returns { "File:X.png": url } for titles that exist.
  const out = {};
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const url = `${API}?action=query&format=json&redirects=1&prop=imageinfo&iiprop=url&titles=${encodeURIComponent(batch.map((t) => 'File:' + t).join('|'))}`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`Wiki API ${res.status}`);
    const json = await res.json();
    const back = {};
    for (const n of json.query?.normalized || []) back[n.to] = n.from;
    for (const r of json.query?.redirects || []) back[r.to] = back[r.from] || r.from;
    for (const page of Object.values(json.query?.pages || {})) {
      const u = page.imageinfo?.[0]?.url;
      if (!u) continue;
      out[page.title] = u;
      if (back[page.title]) out[back[page.title]] = u;
    }
    await sleep(500);
  }
  return out;
}

async function main() {
  await mkdir(ICON_DIR, { recursive: true });
  let manifest = { icons: {}, misses: {} };
  try { manifest = JSON.parse(await readFile(MANIFEST, 'utf8')); } catch { /* first run */ }

  // Everything we might show: skills and activities seen in any player's data, plus pets.
  const wanted = new Map(); // key -> { name, kind }
  for (const f of await readdir(`${DATA_DIR}/players`).catch(() => [])) {
    if (!f.endsWith('.json')) continue;
    const p = JSON.parse(await readFile(`${DATA_DIR}/players/${f}`, 'utf8'));
    const last = p.snapshots?.[p.snapshots.length - 1];
    if (!last) continue;
    for (const k of Object.keys(last.s || {})) wanted.set(k, { name: p.names?.[k] || cap(k), kind: 'skill' });
    for (const k of Object.keys(last.a || {})) if (p.names?.[k]) wanted.set(k, { name: p.names[k], kind: 'activity' });
  }
  for (const pet of PETS) wanted.set(`pet_${slug(pet.name)}`, { name: pet.name, kind: 'pet' });
  // Account type helmets (chat badges).
  wanted.set('type_ironman', { name: 'Ironman chat badge.png', kind: 'type' });
  wanted.set('type_hardcore', { name: 'Hardcore ironman chat badge.png', kind: 'type' });
  wanted.set('type_ultimate', { name: 'Ultimate ironman chat badge.png', kind: 'type' });

  const now = Date.now();
  const todo = [...wanted].filter(([k]) => !manifest.icons[k] && !(manifest.misses[k] > now - RETRY_MS));
  if (!todo.length) { console.log('Icons up to date.'); return; }

  const tries = todo.map(([k, v]) => [k, candidates(k, v.name, v.kind)]);
  const found = await resolve([...new Set(tries.flatMap(([, c]) => c))]);

  let got = 0;
  for (const [key, cands] of tries) {
    const hit = cands.map((c) => found['File:' + c]).find(Boolean);
    if (!hit) { manifest.misses[key] = now; continue; }
    const res = await fetch(hit, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) { manifest.misses[key] = now; continue; }
    await writeFile(`${ICON_DIR}/${key}.png`, Buffer.from(await res.arrayBuffer()));
    manifest.icons[key] = hit;
    delete manifest.misses[key];
    got++;
    await sleep(200);
  }
  await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Icons: downloaded ${got}, missing ${todo.length - got}.`);
  const missing = Object.keys(manifest.misses);
  if (missing.length) console.log('No wiki icon for:', missing.join(', '));
}

main().catch((e) => { console.error('Icon fetch failed (site still works without icons):', e.message); });
