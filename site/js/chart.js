// Small SVG charts that follow the theme's CSS variables.

import { short, fmt, esc, displayName } from './format.js';

const W = 800;
const PAD = { top: 16, right: 64, bottom: 28, left: 56 };

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

const dayLabel = (key) => {
  const [, m, d] = key.split('-').map(Number);
  return `${m}/${d}`;
};

// Daily gains: stacked bars of XP by skill (top skills coloured, rest grouped),
// with Overall rank as a line on the right axis (lower rank drawn higher).
export function dailyGainsChart(el, series, { names = {}, height = 280, maxSkills = 5, rankLabel = 'Overall rank' } = {}) {
  if (!series.length) { el.innerHTML = '<p class="muted">No history yet.</p>'; return; }
  const H = height;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;

  // Skills that gained the most across the window get their own colour.
  const totals = {};
  for (const d of series) for (const [k, v] of Object.entries(d.skills)) totals[k] = (totals[k] || 0) + v;
  const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, maxSkills).map(([k]) => k);
  const stackKeys = [...top, '_other'];

  const maxXp = niceMax(Math.max(...series.map((d) => d.xp), 1));
  const ranks = series.map((d) => d.overallRank).filter((r) => r != null);
  const rMin = ranks.length ? Math.min(...ranks) : 0;
  const rMax = ranks.length ? Math.max(...ranks) : 1;
  const rSpan = Math.max(rMax - rMin, 1);

  const bw = iw / series.length;
  const x = (i) => PAD.left + i * bw;
  const y = (v) => PAD.top + ih - (v / maxXp) * ih;
  const yr = (r) => PAD.top + ((r - rMin) / rSpan) * ih * 0.9 + ih * 0.05;

  let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Daily XP gained, last ${series.length} days">`;
  // Grid + left axis
  for (let i = 0; i <= 4; i++) {
    const v = (maxXp / 4) * i;
    svg += `<line class="grid" x1="${PAD.left}" x2="${W - PAD.right}" y1="${y(v)}" y2="${y(v)}"/>`;
    svg += `<text class="axis" x="${PAD.left - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  }
  // Bars
  series.forEach((d, i) => {
    let acc = 0;
    const other = d.xp - top.reduce((s, k) => s + (d.skills[k] || 0), 0);
    stackKeys.forEach((k, si) => {
      const v = k === '_other' ? Math.max(other, 0) : d.skills[k] || 0;
      if (!v) return;
      const y0 = y(acc);
      const y1 = y(acc + v);
      acc += v;
 svg += `<rect class="stack s${si}" x="${x(i) + bw * 0.15}" y="${y1}" width="${bw * 0.7}" height="${Math.max(y0 - y1, 0.5)}" rx="2"/>`;
    });
    svg += `<rect class="hit" data-i="${i}" x="${x(i)}" y="${PAD.top}" width="${bw}" height="${ih}"/>`;
    const every = Math.ceil(series.length / 10);
    if (i % every === 0 || i === series.length - 1) {
      svg += `<text class="axis" x="${x(i) + bw / 2}" y="${H - 8}" text-anchor="middle">${dayLabel(d.day)}</text>`;
    }
  });
  // Rank line
  if (ranks.length > 1) {
    const pts = series.map((d, i) => (d.overallRank == null ? null : `${x(i) + bw / 2},${yr(d.overallRank)}`)).filter(Boolean);
    svg += `<polyline class="rank-line" points="${pts.join(' ')}"/>`;
    svg += `<text class="axis rank-axis" x="${W - PAD.right + 8}" y="${yr(rMin) + 4}">#${short(rMin)}</text>`;
    svg += `<text class="axis rank-axis" x="${W - PAD.right + 8}" y="${yr(rMax) + 4}">#${short(rMax)}</text>`;
  }
  if (!series.some((d) => d.xp)) {
    svg += `<text class="axis" x="${PAD.left + iw / 2}" y="${PAD.top + ih / 2}" text-anchor="middle" style="font-size:14px">No XP gained in this window yet. Bars fill in as the tracker checks every 2 hours.</text>`;
  }
  svg += '</svg>';

  const legend = stackKeys.map((k, si) => `<span class="legend-item"><i class="swatch s${si}"></i>${k === '_other' ? 'Other skills' : esc(displayName(k, names))}</span>`).join('')
    + (ranks.length > 1 ? '<span class="legend-item"><i class="swatch rank"></i>${esc(rankLabel)}</span>' : '');

  el.innerHTML = `<div class="chart-wrap">${svg}<div class="tooltip" hidden></div></div><div class="legend">${legend}</div>`;

  const tip = el.querySelector('.tooltip');
  el.querySelectorAll('.hit').forEach((r) => {
    r.addEventListener('mouseenter', () => {
      const d = series[+r.dataset.i];
      const parts = Object.entries(d.skills).sort((a, b) => b[1] - a[1]).slice(0, 5)
        .map(([k, v]) => `<div><span>${esc(displayName(k, names))}</span><b>+${fmt(v)}</b></div>`).join('');
      const rc = d.rankChange == null ? '' : `<div><span>Rank</span><b class="${d.rankChange > 0 ? 'up' : d.rankChange < 0 ? 'down' : ''}">${d.rankChange > 0 ? '▲' : d.rankChange < 0 ? '▼' : ''} ${fmt(Math.abs(d.rankChange))}</b></div>`;
      const gap = d.since ? `<p class="muted">No history between ${new Date(d.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} and this day, so only this day's own gains are shown.</p>` : '';
      tip.innerHTML = `<strong>${d.day}</strong>${gap}<div><span>Total XP</span><b>+${fmt(d.xp)}</b></div>${parts}${rc}`;
      tip.hidden = false;
      const box = el.querySelector('svg').getBoundingClientRect();
      const left = ((+r.getAttribute('x') + bw / 2) / W) * box.width;
      tip.style.left = `${Math.min(Math.max(left, 90), box.width - 90)}px`;
    });
    r.addEventListener('mouseleave', () => { tip.hidden = true; });
    r.addEventListener('click', () => el.dispatchEvent(new CustomEvent('daypick', { detail: series[+r.dataset.i].day, bubbles: true })));
  });
}

// Simple line chart of one value over time, e.g. XP in a skill.
export function lineChart(el, points, { height = 200, label = '' } = {}) {
  if (points.length < 2) { el.innerHTML = '<p class="muted">Not enough history for a chart yet.</p>'; return; }
  const H = height;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const vs = points.map((p) => p.v);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const span = hi - lo || 1;
  const x = (t) => PAD.left + ((t - t0) / (t1 - t0 || 1)) * iw;
  const y = (v) => PAD.top + ih - ((v - lo) / span) * ih;
  const d = points.map((p) => `${x(p.t)},${y(p.v)}`).join(' ');
  const area = `${PAD.left},${PAD.top + ih} ${d} ${x(t1)},${PAD.top + ih}`;
  const dl = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(label)}">
    <line class="grid" x1="${PAD.left}" x2="${W - PAD.right}" y1="${y(hi)}" y2="${y(hi)}"/>
    <line class="grid" x1="${PAD.left}" x2="${W - PAD.right}" y1="${y(lo)}" y2="${y(lo)}"/>
    <polygon class="area" points="${area}"/>
    <polyline class="line" points="${d}"/>
    <text class="axis" x="${PAD.left - 8}" y="${y(hi) + 4}" text-anchor="end">${short(hi)}</text>
    <text class="axis" x="${PAD.left - 8}" y="${y(lo) + 4}" text-anchor="end">${short(lo)}</text>
    <text class="axis" x="${PAD.left}" y="${H - 8}">${dl(t0)}</text>
    <text class="axis" x="${W - PAD.right}" y="${H - 8}" text-anchor="end">${dl(t1)}</text>
  </svg>`;
}
