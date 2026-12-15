// Unique and pet drop rates per kill, from the OSRS Wiki (December 2026).
// Keyed by Hiscores boss key; `clog` is the TempleOSRS collection log
// category the items appear in. Each item is [collection log name, 1 in N].
// Items in SHARED drop from more than one boss, and items in STACKS drop in
// stacks, so the collection log count can't tell how many drops they took;
// both are listed but left out of the luck score.
// Bosses whose loot works by points or rolls per reward (raids, Barrows,
// Wintertodt, Tempoross, Moons) are left out: a per-kill rate would mislead.

export const SHARED = new Set(['Dragon axe', 'Dragon pickaxe', 'Dragon chainbody', 'Dragon 2h sword', 'Draconic visage', 'Pet chaos elemental']);
export const STACKS = new Set(['Dragon thrownaxe', 'Dragon knife', 'Kbd heads', 'Kq head']);

export const DROP_RATES = {
  thermonuclear_smoke_devil: { clog: 'thermonuclear_smoke_devil', items: [
    ['Occult necklace', 350], ['Smoke battlestaff', 512], ['Dragon chainbody', 2000], ['Jar of smoke', 2000], ['Pet smoke devil', 3000]] },
  kraken: { clog: 'kraken', items: [
    ['Kraken tentacle', 400], ['Trident of the seas (full)', 512], ['Jar of dirt', 1000], ['Pet kraken', 3000]] },
  zulrah: { clog: 'zulrah', items: [
    ['Tanzanite fang', 512], ['Magic fang', 512], ['Serpentine visage', 512], ['Uncut onyx', 512],
    ['Tanzanite mutagen', 6554], ['Magma mutagen', 6554], ['Jar of swamp', 3000], ['Pet snakeling', 4000]] },
  cerberus: { clog: 'cerberus', items: [
    ['Primordial crystal', 520], ['Pegasian crystal', 520], ['Eternal crystal', 520], ['Smouldering stone', 520],
    ['Jar of souls', 2000], ['Hellpuppy', 3000]] },
  dagannoth_rex: { clog: 'dagannoth_kings', items: [
    ['Berserker ring', 128], ['Warrior ring', 128], ['Dragon axe', 128], ['Pet dagannoth rex', 5000]] },
  dagannoth_prime: { clog: 'dagannoth_kings', items: [
    ['Seers ring', 128], ['Mud battlestaff', 128], ['Dragon axe', 128], ['Pet dagannoth prime', 5000]] },
  dagannoth_supreme: { clog: 'dagannoth_kings', items: [
    ['Archers ring', 128], ['Seercull', 128], ['Dragon axe', 128], ['Pet dagannoth supreme', 5000]] },
  vorkath: { clog: 'vorkath', items: [
    ['Dragonbone necklace', 1000], ['Jar of decay', 3000], ['Vorki', 3000], ['Draconic visage', 5000], ['Skeletal visage', 5000]] },
  alchemical_hydra: { clog: 'alchemical_hydra', items: [
    ["Hydra's eye", 181], ["Hydra's fang", 181], ["Hydra's heart", 181], ['Hydra tail', 513], ['Hydra leather', 514],
    ["Hydra's claw", 1001], ['Dragon thrownaxe', 2000], ['Dragon knife', 2000], ['Jar of chemicals', 2000], ['Ikkle hydra', 3000]] },
  commander_zilyana: { clog: 'commander_zilyana', items: [
    ['Saradomin sword', 127], ["Saradomin's light", 254], ['Armadyl crossbow', 508], ['Saradomin hilt', 508],
    ['Godsword shard 1', 762], ['Godsword shard 2', 762], ['Godsword shard 3', 762], ['Pet zilyana', 5000]] },
  king_black_dragon: { clog: 'king_black_dragon', items: [
    ['Kbd heads', 128], ['Dragon pickaxe', 1500], ['Prince black dragon', 3000], ['Draconic visage', 5000]] },
  kalphite_queen: { clog: 'kalphite_queen', items: [
    ['Kq head', 128], ['Dragon chainbody', 128], ['Dragon 2h sword', 256], ['Jar of sand', 2000], ['Kalphite princess', 3000]] },
  corporeal_beast: { clog: 'corporeal_beast', items: [
    ['Spirit shield', 64], ['Holy elixir', 171], ['Spectral sigil', 1365], ['Arcane sigil', 1365], ['Elysian sigil', 4095],
    ['Jar of spirits', 1000], ['Pet dark core', 5000]] },
  sarachnis: { clog: 'sarachnis', items: [['Sarachnis cudgel', 384], ['Jar of eyes', 2000], ['Sraracha', 3000]] },
  giant_mole: { clog: 'giant_mole', items: [['Baby mole', 3000]] },
  chaos_elemental: { clog: 'chaos_elemental', items: [['Dragon 2h sword', 128], ['Dragon pickaxe', 256], ['Pet chaos elemental', 300]] },
  chaos_fanatic: { clog: 'chaos_fanatic', items: [['Odium shard 1', 256], ['Malediction shard 1', 256], ['Pet chaos elemental', 1000]] },
  crazy_archaeologist: { clog: 'crazy_archaeologist', items: [['Fedora', 128], ['Odium shard 2', 256], ['Malediction shard 2', 256]] },
  // Corrupted and normal Gauntlet share their uniques: [name, 1 in N corrupted, 1 in N normal].
  the_corrupted_gauntlet: { clog: 'the_gauntlet', also: 'the_gauntlet', items: [
    ['Crystal armour seed', 50, 120], ['Crystal weapon seed', 50, 120], ['Enhanced crystal weapon seed', 400, 2000], ['Youngllef', 800, 2000]] },
  zalcano: { clog: 'zalcano', items: [['Crystal tool seed', 200], ['Zalcano shard', 1500], ['Smolcano', 2250]] },
  phantom_muspah: { clog: 'phantom_muspah', items: [['Ancient icon', 50], ['Venator shard', 100], ['Muphin', 2500]] },
  hespori: { clog: 'hespori', items: [['Bottomless compost bucket', 35]] },
};
