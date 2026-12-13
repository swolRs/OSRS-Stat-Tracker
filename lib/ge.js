// Grand Exchange market maths on OSRS Wiki real-time price data. Pure functions.
//
// Data shapes (prices.runescape.wiki/api/v2/osrs):
//   mapping: [{ id, name, members, limit, value, highalch, lowalch, icon, examine }]
//   latest:  { [id]: { high, highTime, low, lowTime } }        (instant buy / instant sell)
//   hour:    { [id]: { avgHighPrice, highPriceVolume, avgLowPrice, lowPriceVolume } }
//   series:  [{ timestamp, avgHighPrice, avgLowPrice, highPriceVolume, lowPriceVolume }]

export const TAX_RATE = 0.02;
export const TAX_CAP = 5_000_000;
export const TAX_FREE_BELOW = 50;
// Old School Bond: sold tax-free.
export const TAX_EXEMPT = new Set([13190]);

// GE tax on selling one item at `price`.
export function geTax(price, id = null) {
  if (!price || price < TAX_FREE_BELOW || TAX_EXEMPT.has(id)) return 0;
  return Math.min(Math.floor(price * TAX_RATE), TAX_CAP);
}

// Middle of an hour's buy and sell averages (or whichever side traded).
export function hourMid(h) {
  if (!h) return null;
  const a = h.avgHighPrice;
  const b = h.avgLowPrice;
  if (a != null && b != null) return (a + b) / 2;
  return a ?? b ?? null;
}
const hourVolume = (h) => (h ? (h.highPriceVolume || 0) + (h.lowPriceVolume || 0) : 0);
const pct = (now, then) => (now != null && then ? (now - then) / then : null);

// One row per tradeable item with everything the market page shows.
export function buildMarket({ mapping, latest, hourNow, hour24, hour7d }, { nowSec = Date.now() / 1000 } = {}) {
  const rows = [];
  for (const m of mapping) {
    const l = latest[m.id];
    const h = hourNow[m.id];
    if (!l && !h) continue;
    const mid = hourMid(h) ?? (l && l.high != null && l.low != null ? (l.high + l.low) / 2 : l?.high ?? l?.low ?? null);
    if (mid == null) continue;
    const vol = hourVolume(h);
    const high = l?.high ?? null;
    const low = l?.low ?? null;
    const fresh = l && l.highTime && l.lowTime ? Math.max(nowSec - l.highTime, nowSec - l.lowTime) : null;
    const margin = high != null && low != null ? high - geTax(high, m.id) - low : null;
    rows.push({
      id: m.id,
      name: m.name,
      icon: m.icon,
      members: m.members,
      limit: m.limit ?? null,
      highalch: m.highalch ?? null,
      price: mid,
      high,
      low,
      highTime: l?.highTime ?? null,
      lowTime: l?.lowTime ?? null,
      fresh, // seconds since the older of the last buy and last sell
      volume: vol, // trades in the last full hour
      gpVolume: vol * mid,
      vol24: hourVolume(hour24?.[m.id]),
      vol7d: hourVolume(hour7d?.[m.id]),
      change24: pct(mid, hourMid(hour24?.[m.id])),
      change7d: pct(mid, hourMid(hour7d?.[m.id])),
      margin,
      roi: margin != null && low ? margin / low : null,
    });
  }
  return rows;
}

// Items traded enough that their price moves mean something.
export function liquid(rows, { minVolume = 20, minGp = 1_000_000 } = {}) {
  return rows.filter((r) => r.volume >= minVolume && r.gpVolume >= minGp);
}

export function movers(rows, key = 'change24', n = 10, opts = {}) {
  const ok = liquid(rows, opts).filter((r) => r[key] != null && Number.isFinite(r[key])
    && (key === 'change24' ? r.vol24 : r.vol7d) >= (opts.minVolume ?? 20) / 2);
  const sorted = ok.sort((a, b) => b[key] - a[key]);
  return { up: sorted.filter((r) => r[key] > 0).slice(0, n), down: sorted.filter((r) => r[key] < 0).reverse().slice(0, n) };
}

export function mostTraded(rows, n = 10) {
  return [...rows].sort((a, b) => b.gpVolume - a.gpVolume).slice(0, n);
}

// "GE index": change of the most traded items, weighted by GP traded.
export function marketIndex(rows, key = 'change24', n = 100) {
  const top = mostTraded(rows.filter((r) => r[key] != null && Number.isFinite(r[key])), n);
  const w = top.reduce((s, r) => s + r.gpVolume, 0);
  if (!w) return null;
  const change = top.reduce((s, r) => s + r[key] * r.gpVolume, 0) / w;
  const up = top.filter((r) => r[key] > 0.001).length;
  const down = top.filter((r) => r[key] < -0.001).length;
  return { change, up, down, flat: top.length - up - down, items: top.length, gp: w };
}

// Priciest trades in the last hour: the highest instant-buy and instant-sell prices.
export function topTrades(rows, n = 8, { nowSec = Date.now() / 1000, maxAgeSec = 3600 } = {}) {
  const recent = (t) => t && nowSec - t <= maxAgeSec;
  return {
    highs: rows.filter((r) => r.high != null && recent(r.highTime)).sort((a, b) => b.high - a.high).slice(0, n),
    lows: rows.filter((r) => r.low != null && recent(r.lowTime)).sort((a, b) => b.low - a.low).slice(0, n),
  };
}

// Mid prices from a time series, oldest first, skipping empty steps.
export function seriesMids(series) {
  return series.map((p) => ({ t: p.timestamp, v: hourMid(p) })).filter((p) => p.v != null && p.v > 0);
}

// Volatility: standard deviation of step-to-step log returns, scaled to one day.
export function volatility(series, stepSec = 3600) {
  const mids = seriesMids(series);
  if (mids.length < 12) return null;
  const r = [];
  for (let i = 1; i < mids.length; i++) r.push(Math.log(mids[i].v / mids[i - 1].v));
  const mean = r.reduce((s, x) => s + x, 0) / r.length;
  const sd = Math.sqrt(r.reduce((s, x) => s + (x - mean) ** 2, 0) / (r.length - 1));
  const lo = Math.min(...mids.map((p) => p.v));
  const hi = Math.max(...mids.map((p) => p.v));
  return { daily: sd * Math.sqrt(86400 / stepSec), low: lo, high: hi, range: (hi - lo) / lo, points: mids.length };
}

// Investment ideas from price data. Not guarantees.
//  flips: buy at the instant-sell price, sell at the instant-buy price, after tax,
//         ranked by profit for one 4-hour buy limit the market can absorb.
//  dips:  liquid items down a lot on the week but turning up in the last day.
//  momentum: liquid items up on both the day and the week.
export function ideas(rows, { n = 8, nowSec = Date.now() / 1000 } = {}) {
  const fresh = (r) => r.highTime && r.lowTime && nowSec - r.highTime < 1800 && nowSec - r.lowTime < 1800;
  const flips = liquid(rows, { minVolume: 40, minGp: 2_000_000 })
    .filter((r) => fresh(r) && r.margin > 0 && r.roi >= 0.005 && r.roi <= 0.15 && r.limit)
    .map((r) => {
      const qty = Math.max(1, Math.min(r.limit, Math.floor(r.volume * 4 * 0.1))); // ~10% of 4 hours' trades
      return { ...r, qty, profit: r.margin * qty };
    })
    .sort((a, b) => b.profit - a.profit)
    .slice(0, n);
  const solid = liquid(rows, { minVolume: 30, minGp: 3_000_000 }).filter((r) => r.vol7d > 0 && r.vol24 > 0);
  const dips = solid.filter((r) => r.change7d <= -0.08 && r.change24 > 0).sort((a, b) => a.change7d - b.change7d).slice(0, n);
  const momentum = solid.filter((r) => r.change7d >= 0.05 && r.change24 > 0.01)
    .sort((a, b) => b.change7d + b.change24 - (a.change7d + a.change24)).slice(0, n);
  return { flips, dips, momentum };
}
