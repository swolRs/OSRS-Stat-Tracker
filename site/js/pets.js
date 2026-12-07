// Pet list. Source: https://oldschool.runescape.wiki/w/Pet (December 2026).
// `keys` are the Hiscores kill-count entries that roll for the pet (summed).
// `rate` is the base 1/N chance per kill; null where it varies or isn't a drop.

export const PETS = [
  // Bosses and raids
  { name: 'Abyssal orphan', source: 'Abyssal Sire', keys: ['abyssal_sire'], rate: 2560 },
  { name: 'Baby Mole', source: 'Giant Mole', keys: ['giant_mole'], rate: 3000, img: ['Baby mole.png', 'Baby mole (normal).png'] },
  { name: 'Baron', source: 'Duke Sucellus', keys: ['duke_sucellus'], rate: 2500 },
  { name: 'Beef', source: 'Brutus', keys: ['brutus'], rate: 1000 },
  { name: 'Bran', source: 'Royal Titans', keys: ['the_royal_titans', 'royal_titans'], rate: 3000 },
  { name: 'Butch', source: 'Vardorvis', keys: ['vardorvis'], rate: 3000 },
  { name: 'Callisto Cub', source: 'Callisto / Artio', keys: ['callisto', 'artio'], rate: 1500 },
  { name: 'Dom', source: 'Doom of Mokhaiotl', keys: ['doom_of_mokhaiotl'], rate: null },
  { name: 'Gull', source: 'Shellbane Gryphon', keys: ['shellbane_gryphon'], rate: 3000 },
  { name: 'Hellpuppy', source: 'Cerberus', keys: ['cerberus'], rate: 3000 },
  { name: 'Huberte', source: 'The Hueycoatl', keys: ['the_hueycoatl'], rate: 400 },
  { name: 'Ikkle Hydra', source: 'Alchemical Hydra', keys: ['alchemical_hydra'], rate: 3000 },
  { name: 'Jal-Nib-Rek', source: 'The Inferno', keys: ['tzkal_zuk'], rate: 100 },
  { name: 'Kalphite Princess', source: 'Kalphite Queen', keys: ['kalphite_queen'], rate: 3000 },
  { name: "Lil' Zik", source: 'Theatre of Blood', keys: ['theatre_of_blood', 'theatre_of_blood_hard_mode'], rate: 650 },
  { name: "Lil'viathan", source: 'The Leviathan', keys: ['the_leviathan'], rate: 2500 },
  { name: 'Little Nightmare', source: 'The Nightmare', keys: ['nightmare', 'phosanis_nightmare'], rate: 800 },
  { name: 'Moxi', source: 'Amoxliatl', keys: ['amoxliatl'], rate: 3000 },
  { name: 'Muphin', source: 'Phantom Muspah', keys: ['phantom_muspah'], rate: 2500 },
  { name: 'Nexling', source: 'Nex', keys: ['nex'], rate: 500 },
  { name: 'Nid', source: 'Araxxor', keys: ['araxxor'], rate: 3000 },
  { name: 'Noon', source: 'Grotesque Guardians', keys: ['grotesque_guardians'], rate: 3000 },
  { name: 'Olmlet', source: 'Chambers of Xeric', keys: ['chambers_of_xeric', 'chambers_of_xeric_challenge_mode'], rate: null },
  { name: 'Pet Chaos Elemental', source: 'Chaos Elemental', keys: ['chaos_elemental'], rate: 300 },
  { name: 'Pet Dagannoth Prime', source: 'Dagannoth Prime', keys: ['dagannoth_prime'], rate: 5000 },
  { name: 'Pet Dagannoth Rex', source: 'Dagannoth Rex', keys: ['dagannoth_rex'], rate: 5000 },
  { name: 'Pet Dagannoth Supreme', source: 'Dagannoth Supreme', keys: ['dagannoth_supreme'], rate: 5000 },
  { name: 'Pet Dark Core', source: 'Corporeal Beast', keys: ['corporeal_beast'], rate: 5000 },
  { name: 'Pet General Graardor', source: 'General Graardor', keys: ['general_graardor'], rate: 5000 },
  { name: "Pet K'ril Tsutsaroth", source: "K'ril Tsutsaroth", keys: ['kril_tsutsaroth'], rate: 5000 },
  { name: 'Pet Kraken', source: 'Kraken', keys: ['kraken'], rate: 3000 },
  { name: "Pet Kree'arra", source: "Kree'arra", keys: ['kreearra'], rate: 5000 },
  { name: 'Pet Smoke Devil', source: 'Thermonuclear Smoke Devil', keys: ['thermonuclear_smoke_devil'], rate: 3000 },
  { name: 'Pet Snakeling', source: 'Zulrah', keys: ['zulrah'], rate: 4000, img: ['Pet snakeling.png', 'Pet snakeling (green).png'] },
  { name: 'Pet Zilyana', source: 'Commander Zilyana', keys: ['commander_zilyana'], rate: 5000 },
  { name: 'Phoenix', source: 'Wintertodt', keys: ['wintertodt'], rate: 5000 },
  { name: 'Prince Black Dragon', source: 'King Black Dragon', keys: ['king_black_dragon'], rate: 3000 },
  { name: "Scorpia's offspring", source: 'Scorpia', keys: ['scorpia'], rate: 2016 },
  { name: 'Scurry', source: 'Scurrius', keys: ['scurrius'], rate: 3000 },
  { name: 'Skotos', source: 'Skotizo', keys: ['skotizo'], rate: 65 },
  { name: 'Smol Heredit', source: 'Fortis Colosseum', keys: ['sol_heredit'], rate: 200 },
  { name: 'Smolcano', source: 'Zalcano', keys: ['zalcano'], rate: 2250 },
  { name: 'Sraracha', source: 'Sarachnis', keys: ['sarachnis'], rate: 3000 },
  { name: 'Tiny tempor', source: 'Tempoross', keys: ['tempoross'], rate: 8000 },
  { name: "Tumeken's guardian", source: 'Tombs of Amascut', keys: ['tombs_of_amascut', 'tombs_of_amascut_expert_mode'], rate: null },
  { name: 'TzRek-Jad', source: 'TzHaar Fight Cave', keys: ['tztok_jad'], rate: 200 },
  { name: 'Venenatis Spiderling', source: 'Venenatis / Spindel', keys: ['venenatis', 'spindel'], rate: 1500 },
  { name: "Vet'ion Jr.", source: "Vet'ion / Calvar'ion", keys: ['vetion', 'calvarion'], rate: 1500 },
  { name: 'Vorki', source: 'Vorkath', keys: ['vorkath'], rate: 3000 },
  { name: 'Wisp', source: 'The Whisperer', keys: ['the_whisperer'], rate: 2000 },
  { name: 'Yami', source: 'Yama', keys: ['yama'], rate: 2500 },
  { name: 'Youngllef', source: 'The Gauntlet', keys: ['the_gauntlet', 'the_corrupted_gauntlet'], rate: null },
  // Skilling
  { name: 'Baby chinchompa', source: 'Hunter', keys: [], rate: null, img: ['Baby chinchompa (grey).png', 'Baby chinchompa (red).png'] },
  { name: 'Beaver', source: 'Woodcutting', keys: [], rate: null },
  { name: 'Giant Squirrel', source: 'Agility', keys: [], rate: null },
  { name: 'Heron', source: 'Fishing', keys: [], rate: null },
  { name: 'Rift guardian', source: 'Runecraft', keys: [], rate: null, img: ['Rift guardian (fire).png', 'Rift guardian (air).png'] },
  { name: 'Rock golem', source: 'Mining', keys: [], rate: null },
  { name: 'Rocky', source: 'Thieving', keys: [], rate: null },
  { name: 'Soup', source: 'Sailing', keys: [], rate: null },
  { name: 'Tangleroot', source: 'Farming', keys: [], rate: null },
  // Other
  { name: 'Abyssal protector', source: 'Guardians of the Rift', keys: [], rate: 4000 },
  { name: 'Bloodhound', source: 'Master clues', keys: ['clue_scrolls_master'], rate: 1000 },
  { name: 'Chompy chick', source: 'Chompy bird hunting', keys: [], rate: 500 },
  { name: 'Herbi', source: 'Herbiboar', keys: [], rate: 6500 },
  { name: "Lil' Creator", source: 'Soul Wars', keys: [], rate: 400 },
  { name: 'Pet Penance Queen', source: 'Barbarian Assault', keys: [], rate: 1000 },
  { name: 'Quetzin', source: "Hunters' Guild rumours", keys: [], rate: 1000 },
];

// Kill count across the pet's sources, from a snapshot's activities.
export function petKc(pet, activities) {
  let total = 0;
  let found = false;
  for (const k of pet.keys) {
    const v = activities?.[k]?.[1];
    if (v != null) { total += v; found = true; }
  }
  return found ? total : null;
}

// Chance (0..1) of having had at least one pet roll hit by this KC.
export function chanceByNow(rate, kc) {
  if (!rate || kc == null) return null;
  return 1 - Math.pow(1 - 1 / rate, kc);
}
