// XP table and virtual levels. Real levels cap at 99; virtual levels go to 126
// (the last level below 200M XP).

export const MAX_XP = 200_000_000;
export const MAX_VIRTUAL_LEVEL = 126;

// XP_TABLE[L] = XP needed for level L (index 0 unused).
export const XP_TABLE = (() => {
  const t = [0, 0];
  let points = 0;
  for (let lvl = 1; lvl < MAX_VIRTUAL_LEVEL; lvl++) {
    points += Math.floor(lvl + 300 * Math.pow(2, lvl / 7));
    t.push(Math.floor(points / 4));
  }
  return t;
})();

export function levelForXp(xp, { virtual = false } = {}) {
  if (xp == null) return null;
  const cap = virtual ? MAX_VIRTUAL_LEVEL : 99;
  let lvl = 1;
  while (lvl < cap && xp >= XP_TABLE[lvl + 1]) lvl++;
  return lvl;
}

// XP still needed for the next level, or null at the cap.
export function xpToNext(xp, { virtual = false } = {}) {
  const lvl = levelForXp(xp, { virtual });
  const cap = virtual ? MAX_VIRTUAL_LEVEL : 99;
  if (lvl == null || lvl >= cap) return null;
  return XP_TABLE[lvl + 1] - xp;
}

// 0..1 progress through the current level.
export function levelProgress(xp, { virtual = false } = {}) {
  const lvl = levelForXp(xp, { virtual });
  const cap = virtual ? MAX_VIRTUAL_LEVEL : 99;
  if (lvl == null) return 0;
  if (lvl >= cap) return 1;
  const lo = XP_TABLE[lvl];
  const hi = XP_TABLE[lvl + 1];
  return (xp - lo) / (hi - lo);
}

export const SKILLS = [
  'attack', 'hitpoints', 'mining', 'strength', 'agility', 'smithing',
  'defence', 'herblore', 'fishing', 'ranged', 'thieving', 'cooking',
  'prayer', 'crafting', 'firemaking', 'magic', 'fletching', 'woodcutting',
  'runecraft', 'slayer', 'farming', 'construction', 'hunter', 'sailing',
];

// Total level with virtual levels counted (only meaningful when asked for).
export function virtualTotal(skills) {
  let total = 0;
  for (const k of Object.keys(skills)) {
    if (k === 'overall') continue;
    total += levelForXp(skills[k][2] ?? 0, { virtual: true });
  }
  return total;
}
