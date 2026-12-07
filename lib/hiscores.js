// Shared Hiscores helpers. Pure functions only, so this file runs in Node
// (the snapshot job) and in the browser (the dashboard).

// Official Hiscores tables we read. The key is the URL segment after /m=.
export const MODES = {
  regular: 'hiscore_oldschool',
  ironman: 'hiscore_oldschool_ironman',
  hardcore: 'hiscore_oldschool_hardcore_ironman',
  ultimate: 'hiscore_oldschool_ultimate',
};

export function hiscoresUrl(mode, name) {
  const table = MODES[mode];
  if (!table) throw new Error(`Unknown mode: ${mode}`);
  return `https://secure.runescape.com/m=${table}/index_lite.json?player=${encodeURIComponent(name)}`;
}

// "Clue Scrolls (all)" -> "clue_scrolls_all", "Vet'ion" -> "vetion".
export function slug(name) {
  return String(name)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

// Hiscores use -1 for "not ranked / below the minimum".
function clean(n) {
  return typeof n === 'number' && n >= 0 ? n : null;
}

// Turns the official index_lite.json body into the compact form we store:
//   s: { attack: [rank, level, xp], ... }   (skills, including overall)
//   a: { zulrah: [rank, score], ... }        (bosses, clues, minigames, collections)
// Also returns a name lookup so the UI can show "Clue Scrolls (all)" etc.
export function parseHiscores(json) {
  const s = {};
  const a = {};
  const names = {};
  for (const sk of json.skills || []) {
    const key = slug(sk.name);
    s[key] = [clean(sk.rank), clean(sk.level), clean(sk.xp)];
    names[key] = sk.name;
  }
  for (const act of json.activities || []) {
    const key = slug(act.name);
    a[key] = [clean(act.rank), clean(act.score)];
    names[key] = act.name;
  }
  return { s, a, names };
}

// Ranks only, for the account's own game-mode table (e.g. ironman rank).
export function ranksOnly(parsed) {
  const m = {};
  for (const [k, v] of Object.entries(parsed.s)) m[k] = v[0];
  for (const [k, v] of Object.entries(parsed.a)) m[k] = v[0];
  return m;
}

function overallXp(parsed) {
  return parsed?.s?.overall?.[2] ?? null;
}

// Works out the account type from which tables the name appears on.
// `tables` maps mode -> parsed result, or null when the name is not on it.
// A table "matches" when its overall XP equals the regular table's: that means
// the account is still that type. Lower XP means it left that mode
// (de-ironed, or a hardcore that lost its status).
export function detectType(tables) {
  const main = tables.regular;
  if (!main) return { type: 'unknown', modeTable: null };
  const xp = overallXp(main);
  const matches = (mode) => tables[mode] && overallXp(tables[mode]) === xp;
  if (matches('ultimate')) return { type: 'ultimate', modeTable: 'ultimate' };
  if (matches('hardcore')) return { type: 'hardcore', modeTable: 'hardcore' };
  if (matches('ironman')) {
    const lostHc = !!tables.hardcore; // on HC table but HC XP is frozen
    return { type: lostHc ? 'ironman_ex_hardcore' : 'ironman', modeTable: 'ironman' };
  }
  if (tables.ironman || tables.hardcore || tables.ultimate) {
    return { type: 'deironed', modeTable: null };
  }
  return { type: 'regular', modeTable: null };
}

export const TYPE_LABELS = {
  regular: 'Regular',
  ironman: 'Ironman',
  ironman_ex_hardcore: 'Ironman (former Hardcore)',
  hardcore: 'Hardcore Ironman',
  ultimate: 'Ultimate Ironman',
  deironed: 'De-ironed',
  unknown: 'Unknown',
};
