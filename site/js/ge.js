// GE market page: live Grand Exchange prices from the OSRS Wiki, laid out
// like a stock market. Everything is fetched in the browser; nothing is stored
// in the repo.

import { buildMarket, liquid, movers, mostTraded, marketIndex, topTrades, seriesMids, volatility, ideas, geTax } from '../lib/ge.js';
import { fmt, short } from './format.js';

const API = 'https://prices.runescape.wiki/api/v2/osrs';
const FRESH_MS = 5 * 60_000;
const VOL_ITEMS = 30;

const S = {
  data: null, at: 0, market: null, series: new Map(), vol: null,
  item: null, lookback: '7d', moveKey: 'change24', ideaTab: 'flips', loading: null,
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const gp = (n) => (n == null ? '–' : Math.abs(n) >= 10_000_000 ? short(n) : fmt(Math.round(n)));
const pctText = (x, digits = 2) => (x == null ? '–' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(digits)}%`);
const dirClass = (x) => (x == null ? 'muted' : x > 0.0005 ? 'up' : x < -0.0005 ? 'down' : 'flat');
const arrow = (x) => (x == null ? '' : x > 0.0005 ? '▲' : x < -0.0005 ? '▼' : '■');
const ago = (sec) => {
  if (!sec) return '–';
  const s = Math.max(0, Date.now() / 1000 - sec);
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`;
};
const iconUrl = (icon) => (icon ? `https://oldschool.runescape.wiki/images/${encodeURIComponent(icon.replace(/ /g, '_'))}` : '');
const wikiItem = (name) => `https://oldschool.runescape.wiki/w/${encodeURIComponent(name.replace(/ /g, '_'))}`;
const itemCell = (r) => `<button class="ge-item" data-id="${r.id}" title="Show ${esc(r.name)}">${r.icon ? `<img src="${esc(iconUrl(r.icon))}" alt="" loading="lazy">` : ''}<span>${esc(r.name)}</span></button>`;

async function getJson(path) {
  const res = await fetch(API + path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Price feed answered ${res.status}`);
  return res.json();
}

async function getMapping() {
  try {
    const c = JSON.parse(localStorage.getItem('ost.ge.mapping') || 'null');
    if (c && Date.now() - c.at < 86_400_000) return c.items;
  } catch { /* fall through */ }
  const items = await getJson('/mapping');
  try { localStorage.setItem('ost.ge.mapping', JSON.stringify({ at: Date.now(), items })); } catch { /* full storage */ }
  return items;
}

async function load(force = false) {
  if (!force && S.data && Date.now() - S.at < FRESH_MS) return;
  if (S.loading) return S.loading;
  S.loading = (async () => {
    const hour = Math.floor(Date.now() / 3_600_000) * 3600 - 3600; // last full hour
    const [mapping, latest, hourNow, hour24, hour7d] = await Promise.all([
      getMapping(),
      getJson('/latest'),
      getJson(`/1h?timestamp=${hour}`),
      getJson(`/1h?timestamp=${hour - 86400}`),
      getJson(`/1h?timestamp=${hour - 7 * 86400}`),
    ]);
    S.data = { mapping, latest: latest.data || latest, hourNow: hourNow.data || {}, hour24: hour24.data || {}, hour7d: hour7d.data || {}, hour };
    S.at = Date.now();
    S.market = buildMarket(S.data);
    S.byId = new Map(S.market.map((r) => [r.id, r]));
    S.vol = null;
  })();
  try { await S.loading; } finally { S.loading = null; }
}

async function getSeries(id, lookback = '7d') {
  const key = `${id}:${lookback}`;
  const c = S.series.get(key);
  if (c && Date.now() - c.at < FRESH_MS) return c;
  const j = await getJson(`/timeseries?lookback=${lookback}&id=${id}`);
  const v = { at: Date.now(), data: j.data || [], step: j.timestep || null };
  S.series.set(key, v);
  return v;
}

async function pool(items, n, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch { out[k] = null; } }
  }));
  return out;
}

// ---- Drawing helpers ------------------------------------------------------

function spark(series, w = 84, h = 26) {
  const m = seriesMids(series || []);
  if (m.length < 2) return '<span class="muted small">–</span>';
  const xs = m.map((p) => p.t);
  const ys = m.map((p) => p.v);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  const px = (t) => ((t - x0) / (x1 - x0 || 1)) * (w - 2) + 1;
  const py = (v) => h - 2 - ((v - y0) / (y1 - y0 || 1)) * (h - 4);
  const up = ys[ys.length - 1] >= ys[0];
  return `<svg class="ge-spark ${up ? 'up' : 'down'}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${m.map((p) => `${px(p.t).toFixed(1)},${py(p.v).toFixed(1)}`).join(' ')}"/></svg>`;
}

function priceChart(el, series, stepSec) {
  const pts = series.filter((p) => p.avgHighPrice != null || p.avgLowPrice != null);
  if (pts.length < 2) { el.innerHTML = '<p class="muted">Not enough trades in this range to draw a chart.</p>'; return; }
  const W = Math.max(280, el.clientWidth || 600);
  const H = 260; const VH = 54; const M = { l: 8, r: 64, t: 10, b: 22 };
  const t0 = pts[0].timestamp; const t1 = pts[pts.length - 1].timestamp;
  const vals = pts.flatMap((p) => [p.avgHighPrice, p.avgLowPrice]).filter((v) => v != null);
  let y0 = Math.min(...vals); let y1 = Math.max(...vals);
  const pad = (y1 - y0) * 0.08 || y1 * 0.02 || 1; y0 -= pad; y1 += pad;
  const vmax = Math.max(1, ...pts.map((p) => (p.highPriceVolume || 0) + (p.lowPriceVolume || 0)));
  const X = (t) => M.l + ((t - t0) / (t1 - t0 || 1)) * (W - M.l - M.r);
  const Y = (v) => M.t + (1 - (v - y0) / (y1 - y0)) * (H - M.t - M.b - VH);
  const line = (key) => {
    let d = ''; let pen = false;
    for (const p of pts) {
      if (p[key] == null) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${X(p.timestamp).toFixed(1)},${Y(p[key]).toFixed(1)}`; pen = true;
    }
    return d;
  };
  const bw = Math.max(1, ((W - M.l - M.r) / pts.length) * 0.7);
  const bars = pts.map((p) => {
    const v = (p.highPriceVolume || 0) + (p.lowPriceVolume || 0);
    const bh = (v / vmax) * (VH - 6);
    return `<rect x="${(X(p.timestamp) - bw / 2).toFixed(1)}" y="${(H - M.b - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}"/>`;
  }).join('');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => y0 + (y1 - y0) * f);
  const span = t1 - t0;
  const tfmt = (t) => new Date(t * 1000).toLocaleString('en-US', span <= 2 * 86400 ? { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' } : { month: 'short', day: 'numeric', timeZone: 'America/Chicago' });
  const xt = [0, 1 / 3, 2 / 3, 1].map((f) => t0 + span * f);
  el.innerHTML = `<svg class="ge-chart" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Price history: buy and sell prices with trade volume">
      ${ticks.map((v) => `<line class="grid" x1="${M.l}" x2="${W - M.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="axis" x="${W - M.r + 6}" y="${(Y(v) + 4).toFixed(1)}">${gp(v)}</text>`).join('')}
      <g class="vol">${bars}</g>
      <path class="hi" d="${line('avgHighPrice')}"/><path class="lo" d="${line('avgLowPrice')}"/>
      ${xt.map((t, i) => `<text class="axis" x="${X(t).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}">${tfmt(t)}</text>`).join('')}
      <line class="cursor" x1="0" x2="0" y1="${M.t}" y2="${H - M.b}" visibility="hidden"/>
    </svg>
    <div class="ge-tip" hidden></div>
    <div class="ge-legend small muted"><span class="k hi"></span>Instant buy (high) <span class="k lo"></span>Instant sell (low) <span class="k vol"></span>Trades${stepSec ? ` per ${stepSec >= 86400 ? 'day' : stepSec >= 3600 ? (stepSec / 3600) + 'h' : (stepSec / 60) + 'm'}` : ''}</div>`;
  const svg = el.querySelector('svg'); const tip = el.querySelector('.ge-tip'); const cur = svg.querySelector('.cursor');
  const show = (clientX) => {
    const r = svg.getBoundingClientRect();
    const t = t0 + (((clientX - r.left) * (W / r.width) - M.l) / (W - M.l - M.r)) * (t1 - t0);
    let best = pts[0];
    for (const p of pts) if (Math.abs(p.timestamp - t) < Math.abs(best.timestamp - t)) best = p;
    const x = X(best.timestamp);
    cur.setAttribute('x1', x); cur.setAttribute('x2', x); cur.setAttribute('visibility', 'visible');
    tip.innerHTML = `<b>${new Date(best.timestamp * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })}</b><br>
      Buy ${gp(best.avgHighPrice)} · Sell ${gp(best.avgLowPrice)}<br>${fmt((best.highPriceVolume || 0) + (best.lowPriceVolume || 0))} traded`;
    tip.hidden = false;
    const left = (x / W) * r.width;
    tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, left - tip.offsetWidth / 2)) + 'px';
  };
  svg.addEventListener('pointermove', (e) => show(e.clientX));
  svg.addEventListener('pointerdown', (e) => show(e.clientX));
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); });
}

// ---- Page -----------------------------------------------------------------

export async function renderGe(el) {
  el.innerHTML = `<div class="ge">
    <div class="ge-tape" aria-label="Biggest movers in the last 24 hours"><div class="ge-tape-track" id="ge-tape"><span class="muted">Loading the market…</span></div></div>
    <section class="card ge-head">
      <div class="card-head">
        <div><h2>GE Market</h2><span class="small muted" id="ge-status">Connecting to the price feed…</span></div>
        <div class="toolbar"><button class="btn ghost" id="ge-refresh" type="button">↻ Refresh</button></div>
      </div>
      <div class="ge-search">
        <input id="ge-q" type="search" placeholder="Search any tradeable item…" autocomplete="off" aria-label="Search items">
        <div class="ge-results" id="ge-results" hidden></div>
      </div>
      <div class="ge-index" id="ge-index"></div>
    </section>
    <section class="card ge-detail" id="ge-detail" hidden></section>
    <div class="ge-grid">
      <section class="card">
        <div class="card-head"><h2>Top movers</h2>${seg('gemove', [['change24', '24h'], ['change7d', '7d']], S.moveKey)}</div>
        <div class="ge-two"><div><h3 class="up">▲ Gainers</h3><div id="ge-up"></div></div><div><h3 class="down">▼ Losers</h3><div id="ge-down"></div></div></div>
        <p class="small muted">Items with at least 20 trades and 1M gp traded in the last hour. Change compares this hour's average price with the same hour 24 hours or 7 days ago.</p>
      </section>
      <section class="card">
        <div class="card-head"><h2>Highs &amp; lows</h2><span class="small muted">priciest trades, last hour</span></div>
        <div class="ge-two"><div><h3>Highest buys</h3><div id="ge-highs"></div></div><div><h3>Highest sells</h3><div id="ge-lows"></div></div></div>
        <p class="small muted">Buys are instant-buy prices (the high), sells are instant-sell prices (the low).</p>
      </section>
      <section class="card">
        <div class="card-head"><h2>Most volatile</h2><span class="small muted">of the ${VOL_ITEMS} most traded items · 7 days</span></div>
        <div id="ge-vol"><p class="muted small">Loading price histories…</p></div>
        <p class="small muted">Volatility is how much the hourly price typically swings, scaled to a day. Range is the gap between the week's lowest and highest hourly price.</p>
      </section>
      <section class="card">
        <div class="card-head"><h2>Most traded</h2><span class="small muted">gp traded last hour · 10+ trades</span></div>
        <div id="ge-traded"></div>
      </section>
    </div>
    <section class="card">
      <div class="card-head"><h2>Ideas to invest in</h2>${seg('geidea', [['flips', 'Flips'], ['dips', 'Dip buys'], ['momentum', 'Momentum']], S.ideaTab)}</div>
      <div id="ge-ideas"></div>
      <p class="small muted ge-warn">Ideas worked out from recent prices, not advice: prices can keep falling, margins close fast, and buy limits reset every 4 hours. Profit is after the 2% GE tax (capped at 5M; items under 50 gp and bonds are tax-free).</p>
    </section>
    <p class="small muted ge-credit">Prices: <a href="https://prices.runescape.wiki" target="_blank" rel="noopener">OSRS Wiki real-time prices</a>. Times are Central.</p>
  </div>`;

  el.querySelector('#ge-refresh').addEventListener('click', () => refresh(el, true));
  onSegLocal(el, 'gemove', (v) => { S.moveKey = v; drawMovers(el); });
  onSegLocal(el, 'geidea', (v) => { S.ideaTab = v; drawIdeas(el); });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('.ge-item');
    if (b) { openItem(el, +b.dataset.id); el.querySelector('#ge-results').hidden = true; }
  });
  wireSearch(el);

  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  if (q.get('item')) S.item = +q.get('item');
  await refresh(el, false);
}

function seg(name, options, value) {
  return `<div class="seg" data-seg="${name}">${options.map(([v, l]) => `<button type="button" data-v="${v}" class="${v === value ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
function onSegLocal(el, name, fn) {
  el.querySelector(`[data-seg="${name}"]`)?.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    el.querySelectorAll(`[data-seg="${name}"] button`).forEach((x) => x.classList.toggle('on', x === b));
    fn(b.dataset.v);
  });
}

async function refresh(el, force) {
  const status = el.querySelector('#ge-status');
  const btn = el.querySelector('#ge-refresh');
  btn.disabled = true;
  try {
    await load(force);
  } catch (err) {
    status.innerHTML = `<span class="down">Couldn't reach the OSRS Wiki price feed.</span> ${esc(err.message || '')} Try Refresh in a moment.`;
    el.querySelector('#ge-tape').innerHTML = '<span class="muted">Market data unavailable</span>';
    btn.disabled = false;
    return;
  }
  btn.disabled = false;
  if (!el.isConnected) return;
  const hourText = new Date((S.data.hour + 3600) * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' });
  status.innerHTML = `<span class="ge-live"></span>Live prices · ${fmt(S.market.length)} items · hourly figures to ${hourText}`;
  drawTape(el); drawIndex(el); drawMovers(el); drawTrades(el); drawTraded(el); drawIdeas(el);
  if (S.item) openItem(el, S.item, false);
  drawVolatility(el);
}

function drawTape(el) {
  const { up, down } = movers(S.market, 'change24', 12);
  const items = [...up, ...down].sort(() => 0.5 - Math.random());
  const html = items.map((r) => `<button class="ge-tick ge-item-tick" data-id="${r.id}"><b>${esc(r.name)}</b> ${gp(r.price)} <span class="${dirClass(r.change24)}">${arrow(r.change24)} ${pctText(r.change24, 1)}</span></button>`).join('');
  const track = el.querySelector('#ge-tape');
  track.innerHTML = html + html; // twice, for a seamless loop
  track.style.setProperty('--dur', `${Math.max(30, items.length * 4)}s`);
  track.querySelectorAll('.ge-item-tick').forEach((b) => b.addEventListener('click', () => openItem(el, +b.dataset.id)));
}

function drawIndex(el) {
  const d = marketIndex(S.market, 'change24');
  const w = marketIndex(S.market, 'change7d');
  const tile = (label, value, sub, cls = '') => `<div class="ge-stat"><span class="label">${label}</span><b class="${cls}">${value}</b><span class="small muted">${sub}</span></div>`;
  const breadth = d ? `<div class="ge-breadth" title="${d.up} up, ${d.flat} flat, ${d.down} down"><i class="up" style="flex:${d.up}"></i><i class="flat" style="flex:${d.flat}"></i><i class="down" style="flex:${d.down}"></i></div>` : '';
  el.querySelector('#ge-index').innerHTML = [
    tile('GE index · 24h', d ? `${arrow(d.change)} ${pctText(d.change)}` : '–', `top ${d?.items ?? 100} items by gp traded`, dirClass(d?.change)),
    tile('GE index · 7d', w ? `${arrow(w.change)} ${pctText(w.change)}` : '–', 'same items, weighted by gp traded', dirClass(w?.change)),
    tile('Rising vs falling', d ? `<span class="up">${d.up}</span> / <span class="down">${d.down}</span>` : '–', breadth || 'of the top 100, over 24h'),
    tile('Traded last hour', d ? short(S.market.reduce((s, r) => s + r.gpVolume, 0)) + ' gp' : '–', `${fmt(S.market.reduce((s, r) => s + r.volume, 0))} items changed hands`),
  ].join('');
}

const table = (rows, cols) => (rows.length
  ? `<div class="ge-scroll"><table class="tbl ge-tbl"><tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td class="${c.cls || ''}">${c.html(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : '<p class="muted small">Nothing to show right now.</p>');

function drawMovers(el) {
  const key = S.moveKey;
  const { up, down } = movers(S.market, key, 8);
  const cols = [
    { html: itemCell },
    { cls: 'num', html: (r) => gp(r.price) },
    { cls: 'num', html: (r) => `<span class="ge-chip ${dirClass(r[key])}">${pctText(r[key], 1)}</span>` },
  ];
  el.querySelector('#ge-up').innerHTML = table(up, cols);
  el.querySelector('#ge-down').innerHTML = table(down, cols);
}

function drawTrades(el) {
  const { highs, lows } = topTrades(S.market, 8);
  el.querySelector('#ge-highs').innerHTML = table(highs, [{ html: itemCell }, { cls: 'num', html: (r) => `<b>${gp(r.high)}</b><div class="small muted">${ago(r.highTime)}</div>` }]);
  el.querySelector('#ge-lows').innerHTML = table(lows, [{ html: itemCell }, { cls: 'num', html: (r) => `<b>${gp(r.low)}</b><div class="small muted">${ago(r.lowTime)}</div>` }]);
}

function drawTraded(el) {
  const rows = mostTraded(liquid(S.market, { minVolume: 10, minGp: 0 }), 10);
  el.querySelector('#ge-traded').innerHTML = table(rows, [
    { html: itemCell },
    { cls: 'num', html: (r) => `${short(r.gpVolume)}<div class="small muted">${fmt(r.volume)} trades</div>` },
    { cls: 'num ge-sparkcell', html: (r) => spark(S.series.get(`${r.id}:7d`)?.data) },
    { cls: 'num', html: (r) => `<span class="${dirClass(r.change24)}">${pctText(r.change24, 1)}</span>` },
  ]);
}

async function drawVolatility(el) {
  const target = el.querySelector('#ge-vol');
  if (!S.vol) {
    const top = mostTraded(liquid(S.market, { minVolume: 10, minGp: 0 }), VOL_ITEMS);
    const got = await pool(top, 6, (r) => getSeries(r.id, '7d'));
    S.vol = top.map((r, i) => (got[i] ? { r, v: volatility(got[i].data, got[i].step || 3600) } : null)).filter((x) => x?.v);
  }
  if (!el.isConnected) return;
  drawTraded(el); // sparklines are ready now
  const rows = [...S.vol].sort((a, b) => b.v.daily - a.v.daily).slice(0, 10);
  target.innerHTML = rows.length ? table(rows, [
    { html: (x) => itemCell(x.r) },
    { cls: 'num', html: (x) => `<b>${pctText(x.v.daily, 1).replace('+', '')}</b><div class="small muted">a day</div>` },
    { cls: 'num', html: (x) => `${gp(x.v.low)}–${gp(x.v.high)}<div class="small muted">${pctText(x.v.range, 0).replace('+', '')} range</div>` },
    { cls: 'num ge-sparkcell', html: (x) => spark(S.series.get(`${x.r.id}:7d`)?.data) },
  ]) : '<p class="muted small">Couldn\'t load price histories right now.</p>';
}

function drawIdeas(el) {
  const { flips, dips, momentum } = ideas(S.market);
  const t = el.querySelector('#ge-ideas');
  if (S.ideaTab === 'flips') {
    t.innerHTML = `<p class="small muted">Buy at the current instant-sell price, sell at the instant-buy price. Margins are per item after tax. Profit is for a quantity the market traded easily in the last hour, out of the 4-hour buy limit.</p>` + table(flips, [
      { html: itemCell },
      { cls: 'num ge-hide-sm', html: (r) => `${gp(r.low)} → ${gp(r.high)}<div class="small muted">buy → sell</div>` },
      { cls: 'num', html: (r) => `<b class="up">+${gp(r.margin)}</b><div class="small muted">${pctText(r.roi, 1).replace('+', '')} each</div>` },
      { cls: 'num', html: (r) => `<b>+${short(r.profit)}</b><div class="small muted">for ${short(r.qty)} of ${short(r.limit)}</div>` },
    ]);
  } else {
    const rows = S.ideaTab === 'dips' ? dips : momentum;
    t.innerHTML = `<p class="small muted">${S.ideaTab === 'dips'
      ? 'Well-traded items down 8% or more over the week that have started to rise again in the last day.'
      : 'Well-traded items up 5% or more over the week and still rising in the last day.'}</p>` + table(rows, [
      { html: itemCell },
      { cls: 'num', html: (r) => gp(r.price) },
      { cls: 'num', html: (r) => `<span class="${dirClass(r.change7d)}">${pctText(r.change7d, 1)}</span><div class="small muted">7d</div>` },
      { cls: 'num', html: (r) => `<span class="${dirClass(r.change24)}">${pctText(r.change24, 1)}</span><div class="small muted">24h</div>` },
    ]);
  }
}

function wireSearch(el) {
  const input = el.querySelector('#ge-q');
  const box = el.querySelector('#ge-results');
  const run = () => {
    const q = input.value.trim().toLowerCase();
    if (!q || !S.market) { box.hidden = true; return; }
    const hits = S.market.filter((r) => r.name.toLowerCase().includes(q))
      .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || b.gpVolume - a.gpVolume)
      .slice(0, 8);
    box.innerHTML = hits.length ? hits.map((r) => `<div class="ge-hit">${itemCell(r)}<span class="num small">${gp(r.price)} <span class="${dirClass(r.change24)}">${pctText(r.change24, 1)}</span></span></div>`).join('')
      : '<p class="muted small">No tradeable item matches.</p>';
    box.hidden = false;
  };
  input.addEventListener('input', run);
  input.addEventListener('focus', run);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const first = box.querySelector('.ge-item'); if (first) { openItem(el, +first.dataset.id); box.hidden = true; input.blur(); } }
    if (e.key === 'Escape') box.hidden = true;
  });
  if (!S.outsideClick) {
    S.outsideClick = true;
    document.addEventListener('click', (e) => { const b = document.getElementById('ge-results'); if (b && !e.target.closest('.ge-search')) b.hidden = true; });
  }
}

async function openItem(el, id, scroll = true) {
  const r = S.byId?.get(id);
  const panel = el.querySelector('#ge-detail');
  if (!r || !panel) return;
  S.item = id;
  history.replaceState(null, '', `#/ge?item=${id}`);
  const tax = r.high != null ? geTax(r.high, r.id) : null;
  const alchProfit = r.highalch != null && r.low != null ? r.highalch - r.low : null;
  panel.hidden = false;
  panel.innerHTML = `
    <div class="ge-quote">
      <div class="ge-quote-name">${r.icon ? `<img src="${esc(iconUrl(r.icon))}" alt="">` : ''}<div><h2>${esc(r.name)}</h2>
        <a class="small" href="${esc(wikiItem(r.name))}" target="_blank" rel="noopener">OSRS Wiki ↗</a>${r.members ? ' <span class="small muted">· members</span>' : ''}</div></div>
      <div class="ge-quote-price"><b>${fmt(Math.round(r.price))}</b><span class="small muted">gp</span>
        <span class="ge-chip ${dirClass(r.change24)}">${arrow(r.change24)} ${pctText(r.change24)} 24h</span>
        <span class="ge-chip ${dirClass(r.change7d)}">${arrow(r.change7d)} ${pctText(r.change7d)} 7d</span></div>
      <button class="icon-btn" id="ge-close" title="Close" aria-label="Close item">✕</button>
    </div>
    <div class="ge-facts">
      <div><span class="label">Instant buy</span><b>${gp(r.high)}</b><span class="small muted">${ago(r.highTime)}</span></div>
      <div><span class="label">Instant sell</span><b>${gp(r.low)}</b><span class="small muted">${ago(r.lowTime)}</span></div>
      <div><span class="label">Margin after tax</span><b class="${dirClass(r.margin)}">${r.margin == null ? '–' : (r.margin > 0 ? '+' : '') + gp(r.margin)}</b><span class="small muted">tax ${tax == null ? '–' : gp(tax)}</span></div>
      <div><span class="label">Buy limit</span><b>${r.limit ? fmt(r.limit) : '–'}</b><span class="small muted">per 4 hours</span></div>
      <div><span class="label">High alch</span><b>${gp(r.highalch)}</b><span class="small muted ${dirClass(alchProfit)}">${alchProfit == null ? '' : (alchProfit > 0 ? '+' : '') + gp(alchProfit) + ' vs buying'}</span></div>
      <div><span class="label">Traded last hour</span><b>${fmt(r.volume)}</b><span class="small muted">${short(r.gpVolume)} gp</span></div>
    </div>
    <div class="card-head ge-chart-head"><span class="small muted" id="ge-range"></span>${seg('gelook', [['24h', '1D'], ['7d', '1W'], ['30d', '1M'], ['6m', '6M'], ['1y', '1Y']], S.lookback)}</div>
    <div class="ge-chartbox" id="ge-chart"><p class="muted small">Loading chart…</p></div>`;
  panel.querySelector('#ge-close').addEventListener('click', () => { panel.hidden = true; S.item = null; history.replaceState(null, '', '#/ge'); });
  onSegLocal(panel, 'gelook', (v) => { S.lookback = v; drawItemChart(panel, r); });
  if (scroll) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  drawItemChart(panel, r);
}

async function drawItemChart(panel, r) {
  const box = panel.querySelector('#ge-chart');
  const range = panel.querySelector('#ge-range');
  box.innerHTML = '<p class="muted small">Loading chart…</p>';
  try {
    const s = await getSeries(r.id, S.lookback);
    if (S.item !== r.id) return;
    priceChart(box, s.data, s.step);
    const mids = seriesMids(s.data);
    if (mids.length > 1) {
      const lo = Math.min(...mids.map((p) => p.v)); const hi = Math.max(...mids.map((p) => p.v));
      const v = volatility(s.data, s.step || 3600);
      const first = mids[0].v; const last = mids[mids.length - 1].v;
      range.innerHTML = `Range ${gp(lo)} – ${gp(hi)} · <span class="${dirClass((last - first) / first)}">${pctText((last - first) / first, 1)}</span> over the period${v ? ` · volatility ${pctText(v.daily, 1).replace('+', '')} a day` : ''}`;
    } else range.textContent = '';
  } catch {
    box.innerHTML = '<p class="muted small">Couldn\'t load this item\'s price history.</p>';
  }
}

