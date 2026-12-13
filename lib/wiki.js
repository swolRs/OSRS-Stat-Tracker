// OSRS Wiki links for Hiscores keys (skills, bosses, raids, clue tiers, activities).

const WIKI = 'https://oldschool.runescape.wiki/w/';
const SEARCH = 'https://oldschool.runescape.wiki/w/Special:Search?search=';

// Keys whose Hiscores name isn't the wiki page title.
const PAGE = {
  overall: 'Skills',
  clue_scrolls_all: 'Treasure Trails',
  clue_scrolls_beginner: 'Clue scroll (beginner)',
  clue_scrolls_easy: 'Clue scroll (easy)',
  clue_scrolls_medium: 'Clue scroll (medium)',
  clue_scrolls_hard: 'Clue scroll (hard)',
  clue_scrolls_elite: 'Clue scroll (elite)',
  clue_scrolls_master: 'Clue scroll (master)',
  lms_rank: 'Last Man Standing',
  pvp_arena_rank: 'PvP Arena',
  soul_wars_zeal: 'Soul Wars',
  rifts_closed: 'Guardians of the Rift',
  colosseum_glory: 'Fortis Colosseum',
  collections_logged: 'Collection log',
  league_points: 'Leagues',
  deadman_points: 'Deadman mode',
  bounty_hunter_hunter: 'Bounty Hunter',
  bounty_hunter_rogue: 'Bounty Hunter',
  bounty_hunter_legacy_hunter: 'Bounty Hunter',
  bounty_hunter_legacy_rogue: 'Bounty Hunter',
  barrows_chests: 'Barrows',
  lunar_chests: 'Perilous Moons',
  kreearra: "Kree'arra",
  nightmare: 'The Nightmare',
  mimic: 'The Mimic',
  the_royal_titans: 'Royal Titans',
  wintertodt: 'Wintertodt',
  tempoross: 'Tempoross',
};

// Keys that don't map cleanly to one page: send them to wiki search, which
// opens the page directly when a title matches.
const SEARCH_ONLY = new Set([
  'chambers_of_xeric_challenge_mode', 'theatre_of_blood_hard_mode', 'tombs_of_amascut_expert_mode',
  'the_corrupted_gauntlet', 'grid_points', 'the_fractured_archive', 'maggot_king',
]);

const title = (s) => encodeURIComponent(s.replace(/ /g, '_')).replace(/%2F/g, '/');

// `name` is the display name (e.g. from the Hiscores names table).
export function wikiUrl(key, name) {
  if (PAGE[key]) return WIKI + title(PAGE[key]);
  const n = (name || key.replace(/_/g, ' ')).trim();
  if (SEARCH_ONLY.has(key) || /[:(]| - /.test(n)) return SEARCH + encodeURIComponent(n);
  return WIKI + title(n);
}
