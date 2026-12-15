// Dry calculator: how lucky an account has been at each boss, from its kill
// count, the boss's drop rates and the collection log. Pure functions.

import { DROP_RATES, SHARED, STACKS } from './droprates.js';

// Chance of at least one drop in `kc` kills at 1 in `n`.
export const chanceByNow = (kc, n) => 1 - (1 - 1 / n) ** kc;

// Poisson tail: chance of getting `k` or more when `mean` are expected.
function atLeast(k, mean) {
  if (k <= 0) return 1;
  let term = Math.exp(-mean);
  let cdf = term;
  for (let i = 1; i < k; i++) { term *= mean / i; cdf += term; }
  return Math.max(0, 1 - cdf);
}

// Collection log counts by item name (lower case) across all categories.
export function clogCounts(clog) {
  const out = new Map();
  for (const items of Object.values(clog?.items || {})) {
    for (const it of items) {
      const k = it.name.toLowerCase();
      out.set(k, Math.max(out.get(k) ?? 0, it.count || 0));
    }
  }
  return out;
}

// One entry per boss with rates that the account has killed.
// kcOf(key) -> kill count (or null); counts -> Map from clogCounts, or null.
export function bossLuck(kcOf, counts, { rates = DROP_RATES } = {}) {
  const out = [];
  for (const [boss, def] of Object.entries(rates)) {
    const kc1 = kcOf(boss) || 0;
    const kc2 = def.also ? kcOf(def.also) || 0 : 0; // a second boss sharing the same drops
    const kc = kc1 + kc2;
    if (!kc || kc < 1) continue;
    let expected = 0;
    let got = 0;
    const items = def.items.map(([name, n1, n2]) => {
      const have = counts ? counts.get(name.toLowerCase()) ?? null : null;
      const exp = kc1 / n1 + (n2 ? kc2 / n2 : 0);
      const none = (1 - 1 / n1) ** kc1 * (n2 ? (1 - 1 / n2) ** kc2 : 1);
      const n = exp > 0 ? Math.round(kc / exp) : n1; // blended 1-in-N for display
      const scored = !SHARED.has(name) && !STACKS.has(name);
      if (scored) { expected += exp; if (have) got += have; }
      return {
        name, n, have, expected: exp, scored, shared: SHARED.has(name), stacks: STACKS.has(name),
        chance: 1 - none, // chance you'd have it by now
        dry: have === 0 ? none : null, // chance of being this dry
        lucky: have > 0 ? atLeast(have, exp) : null, // chance of doing this well
      };
    });
    // Shared and stacked items are left out of got/expected (see droprates.js).
    const known = counts != null;
    out.push({ boss, also: def.also || null, kc, kcs: def.also ? [kc1, kc2] : null, items, expected, got: known ? got : null, ratio: known && expected > 0 ? got / expected : null });
  }
  return out.sort((a, b) => b.kc - a.kc);
}

export function luckLabel(ratio) {
  if (ratio == null) return null;
  if (ratio >= 1.5) return 'Spooned';
  if (ratio >= 1.1) return 'Lucky';
  if (ratio > 0.9) return 'On rate';
  if (ratio > 0.5) return 'Dry';
  return 'Very dry';
}
