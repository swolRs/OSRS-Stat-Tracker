import { slug } from '../lib/hiscores.js';
import { gainsForPeriod, dailySeries, topRankedSkills, periodStart, baselineAt, gainsBetween } from '../lib/gains.js';
import { computeRecords } from '../lib/records.js';
import { renderGe } from './ge.js';
import { findMilestones } from '../lib/milestones.js';
import { progress as goalProgress, suggestGoals, targetOf } from '../lib/goals.js';
import { bossLuck, clogCounts, luckLabel } from '../lib/luck.js';
import { XP_TABLE } from '../lib/xp.js';
import { playHeatmap, MAX_GAP_HOURS } from '../lib/heatmap.js';
import { levelForXp, xpToNext, levelProgress, virtualTotal } from '../lib/xp.js';
import { loadIndex, loadAccounts, loadPlayer, lookupLive, checkNow, rankView, loadClog, loadWom, loadNews, getSaved, rememberSearch, togglePin, removeSaved } from './data.js';
import { fmt, short, signed, trendClass, rankChange, displayName, wikiLink, icon, setIcons, categoryOf, CLUE_ORDER, typeBadge, timeAgo, esc } from './format.js';
import { dailyGainsChart, lineChart } from './chart.js';
import { renderTheme, initTheme, toggleMode } from './theme-page.js';
import { PETS, petKc, chanceByNow } from './pets.js';

const REPO = 'swolRs/OSRS-Stat-Tracker';
const app = document.getElementById('app');
const state = { accounts: null, index: null, current: null };

// ---- Preferences --------------------------------------------------------
const PREFS_KEY = 'ost.prefs';
const prefs = Object.assign({ topN: 10, virtual: false, chartDays: 30, bossSort: 'kc', heatMetric: 'xp', heatRange: 'all' }, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'));
const savePrefs = () => localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));

// ---- Account loading ----------------------------------------------------
// Returns { name, type, snapshots, latest, names, tracked, lastChecked }.
async function getAccount(name) {
  if (state.current && slug(state.current.name) === slug(name)) return state.current;
  const tracked = await loadPlayer(name);
  let acc;
  if (tracked && tracked.snapshots.length) {
    const view = rankView(tracked.type, tracked.snapshots);
    acc = {
      ...view, name: tracked.name, type: tracked.type,
      latest: view.snapshots[view.snapshots.length - 1], names: tracked.names || {},
      tracked: true, lastChecked: tracked.lastChecked,
    };
  } else {
    const live = await lookupLive(name);
    acc = { ...rankView('regular', []), name: live.name, type: live.type, snapshots: [live.snapshot], latest: live.snapshot, names: {}, tracked: false, lastChecked: live.snapshot.t };
  }
  state.current = acc;
  return acc;
}

// ---- Routing ------------------------------------------------------------
const PAGES = {
  dashboard: { label: 'Dashboard', render: renderDashboard },
  gains: { label: 'Gains', render: renderGains },
  records: { label: 'Records', render: renderRecords },
  goals: { label: 'Goals', render: renderGoals },
  milestones: { label: 'Milestones', render: renderMilestones },
  stats: { label: 'Stats', render: renderStats },
  ranks: { label: 'Top ranks', render: renderRanks },
  bosses: { label: 'Bosses', render: renderBosses },
  luck: { label: 'Dry calc', render: renderLuck },
  clues: { label: 'Clues', render: renderClues },
  collection: { label: 'Collection log', render: renderCollection },
  pets: { label: 'Pets', render: renderPets },
};
const GLOBAL_PAGES = {
  news: { label: '📰 News', render: (el) => renderNews(el) },
  ge: { label: '📊 GE', render: (el) => renderGe(el) },
  watchlist: { label: 'Watchlist', render: renderWatchlist },
  saved: { label: 'Saved', render: renderSaved },
  theme: { label: 'Theme', render: (el) => renderTheme(el) },
};

function parseRoute() {
  const path = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [page = 'dashboard', name] = path.split('/').map(decodeURIComponent);
  return { page: PAGES[page] || GLOBAL_PAGES[page] ? page : 'dashboard', name: name || state.accounts?.main };
}

const LOOT_URL = 'https://claude.ai/artifact/Bk44PMNCmV2xUAVLRaNXAK';

export const link = (page, name) => `#/${page}${name ? '/' + encodeURIComponent(name) : ''}`;

function renderNav(page, name) {
  const nav = document.getElementById('nav');
  nav.innerHTML = Object.entries(PAGES).map(([k, p]) => `<a href="${link(k, name)}" class="${k === page ? 'active' : ''}">${p.label}</a>`).join('')
    + '<span class="nav-sep"></span>'
    + Object.entries(GLOBAL_PAGES).map(([k, p]) => `<a href="${link(k)}" class="${k === page ? 'active' : ''}">${p.label}</a>`).join('')
    + `<a href="${LOOT_URL}" target="_blank" rel="noopener">💰 Loot ↗</a>`;
}

function renderPicker(name) {
  const sel = document.getElementById('picker');
  const tracked = state.index?.players || [];
  const saved = getSaved().filter((s) => !tracked.some((t) => slug(t.name) === slug(s.name)));
  const opt = (n, label) => `<option value="${esc(n)}" ${slug(n) === slug(name || '') ? 'selected' : ''}>${esc(label)}</option>`;
  let html = '<optgroup label="Tracked">' + tracked.map((p) => opt(p.name, p.main ? `★ ${p.name}` : p.name)).join('') + '</optgroup>';
  if (saved.length) html += '<optgroup label="Saved">' + saved.map((s) => opt(s.name, s.name)).join('') + '</optgroup>';
  if (name && ![...tracked, ...saved].some((p) => slug(p.name) === slug(name))) html = opt(name, name) + html;
  sel.innerHTML = html;
}

async function route() {
  const { page, name } = parseRoute();
  renderNav(page, name);
  renderPicker(name);
  window.scrollTo(0, 0);
  if (GLOBAL_PAGES[page]) { await GLOBAL_PAGES[page].render(app); return; }
  if (!name) { app.innerHTML = '<div class="card empty">Search for a player to get started.</div>'; return; }
  app.innerHTML = '<div class="loading">Loading…</div>';
  try {
    const acc = await getAccount(name);
    app.innerHTML = '';
    await PAGES[page].render(app, acc);
    wireCheckNow(acc);
  } catch (err) {
    app.innerHTML = `<div class="card empty"><h2>Couldn't load ${esc(name)}</h2><p class="muted">${esc(err.message)}</p></div>`;
  }
}

// "Check now": pull fresh numbers through Wise Old Man and show them on top
// of the stored history (in this browser only; the scheduled job saves them).
function wireCheckNow(acc) {
  const btn = app.querySelector('#check-now');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Checking…';
    try {
      const fresh = await checkNow(acc.name);
      const last = acc.latest;
      // WOM ranks can come from a different Hiscores table, so keep our own.
      for (const [k, v] of Object.entries(fresh.s)) v[0] = last.s[k]?.[0] ?? null;
      for (const [k, v] of Object.entries(fresh.a)) v[0] = last.a[k]?.[0] ?? null;
      if (last.m) fresh.m = last.m;
      fresh.t = new Date().toISOString();
      fresh.src = 'live';
      const gained = (fresh.s.overall?.[2] ?? 0) - (last.s.overall?.[2] ?? 0);
      if (acc.snapshots[acc.snapshots.length - 1].src === 'live') acc.snapshots.pop();
      acc.snapshots.push(fresh);
      acc.latest = fresh;
      acc.liveChecked = fresh.t;
      toast(gained > 0 ? `Up to date: +${fmt(gained)} XP since the last saved update.` : 'Up to date. No new XP since the last saved update.');
      route();
    } catch (err) {
      toast(err.message);
      btn.disabled = false;
      btn.textContent = 'Check now';
    }
  });
}

// ---- Shared bits --------------------------------------------------------
function header(acc) {
  const o = acc.latest.s.overall || [];
  const modeRank = acc.latest.m?.overall;
  const note = acc.liveChecked
    ? `Checked live ${timeAgo(acc.liveChecked)}. Ranks refresh on the next saved update.`
    : acc.tracked
    ? `Updated ${timeAgo(acc.lastChecked)}`
    : `Live lookup, not tracked yet. <a href="${link('saved')}">Track this account</a> to record gains.`;
  return `<section class="hero card">
    <div>
      <h1>${esc(acc.name)} ${typeBadge(acc.type)}</h1>
      <p class="muted small">${note}</p>
      <div class="toolbar"><button class="btn small" id="check-now">Check now</button>${acc.tracked ? `<a class="small" href="https://github.com/${REPO}/actions/workflows/update.yml" target="_blank" rel="noopener" title="Owner only: run the update so this check is saved to history">Save to history</a>` : ''}</div>
    </div>
    <div class="hero-stats">
      <div><span class="label">Total level</span><b>${fmt(o[1])}</b></div>
      <div><span class="label">Total XP</span><b title="${fmt(o[2])}">${short(o[2])}</b></div>
      <div><span class="label">${acc.rankLabel === 'Rank' ? 'Overall rank' : acc.rankLabel}</span><b>${o[0] ? '#' + fmt(o[0]) : 'Unranked'}</b></div>
      ${acc.secondaryLabel && modeRank ? `<div class="secondary"><span class="label">${acc.secondaryLabel}</span><b>#${fmt(modeRank)}</b></div>` : ''}
    </div>
  </section>`;
}

const needsHistory = (acc) => (!acc.tracked ? '<p class="muted">Gains need history. This account is a live lookup, so only current stats are shown.</p>' : '');

function segmented(name, options, value) {
  return `<div class="seg" data-seg="${name}">${options.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
function onSeg(el, name, fn) {
  el.querySelector(`[data-seg="${name}"]`)?.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) fn(b.dataset.v);
  });
}

const activityEntries = (snap, cat) => Object.entries(snap.a || {}).filter(([k]) => categoryOf(k) === cat);

// ---- Dashboard ----------------------------------------------------------
async function renderDashboard(el, acc) {
  const day = acc.tracked ? gainsForPeriod(acc.snapshots, 'day') : null;
  const week = acc.tracked ? gainsForPeriod(acc.snapshots, 'week') : null;
  const o = day?.skills.overall;

  const since = (g) => (g?.gap ? `<span class="muted small">since tracking began ${new Date(g.from).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>` : '');
  const tiles = acc.tracked ? `<section class="tiles">
    <div class="tile card"><span class="label">XP today</span><b class="${trendClass(o?.xp)}">${signed(o?.xp, { compact: true })}</b>${since(day)}</div>
    <div class="tile card"><span class="label">${acc.rankShort === 'Rank' ? 'Rank' : acc.rankLabel} today</span><b>${rankChange(o?.rank)}</b></div>
    <div class="tile card"><span class="label">Levels today</span><b class="${trendClass(o?.levels)}">${signed(o?.levels)}</b></div>
    <div class="tile card"><span class="label">XP this week</span><b class="${trendClass(week?.skills.overall?.xp)}">${signed(week?.skills.overall?.xp, { compact: true })}</b>${since(week)}</div>
  </section>` : '';

  el.innerHTML = header(acc) + tiles + `
    <section class="card">
      <div class="card-head"><h2>Daily gains</h2>${segmented('days', [[7, '7d'], [30, '30d'], [90, '90d']], prefs.chartDays)}</div>
      ${acc.tracked ? '<div id="daily"></div>' : needsHistory(acc)}
    </section>
    <div class="grid-2">
      <section class="card"><div class="card-head"><h2>Top gains today</h2><a href="${link('gains', acc.name)}" class="small">All gains →</a></div><div id="topgains"></div></section>
      <section class="card"><div class="card-head"><h2>Top ranked skills</h2>${topNSelect()}</div><div id="topranks"></div></section>
      <section class="card"><div class="card-head"><h2>Boss kills this week</h2><a href="${link('bosses', acc.name)}" class="small">All bosses →</a></div><div id="bossweek"></div></section>
      <section class="card"><div class="card-head"><h2>Clues & collection log</h2></div><div id="cluecl"></div></section>
      <section class="card"><div class="card-head"><h2>Latest milestones</h2><a href="${link('milestones', acc.name)}" class="small">All →</a></div><div id="dash-ms"></div></section>
      <section class="card"><div class="card-head"><h2>Goals</h2><a href="${link('goals', acc.name)}" class="small">Edit →</a></div><div id="dash-goals"></div></section>
      <section class="card"><div class="card-head"><h2>Efficiency</h2><span class="small muted">from Wise Old Man</span></div><div id="dash-eff"></div></section>
    </div>
    <section class="card" id="dash-news-card"><div class="card-head"><h2>OSRS news &amp; updates</h2><a href="#/news" class="small">All news →</a></div><div id="dash-news"><p class="muted small">Loading…</p></div></section>`;

  if (acc.tracked) {
    const draw = () => dailyGainsChart(el.querySelector('#daily'), dailySeries(acc.snapshots, +prefs.chartDays), { names: acc.names, rankLabel: acc.rankShort === 'Rank' ? 'Overall rank' : 'Overall ' + acc.rankLabel.toLowerCase() });
    draw();
    onSeg(el, 'days', (v) => { prefs.chartDays = +v; savePrefs(); el.querySelectorAll('[data-seg="days"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); draw(); });
    el.querySelector('#daily').addEventListener('daypick', (e) => { location.hash = link('gains', acc.name) + '?day=' + e.detail; });
  }

  // Top gains today (fall back to the week when nothing today).
  const tg = el.querySelector('#topgains');
  if (!acc.tracked) tg.innerHTML = needsHistory(acc);
  else {
    let g = day; let label = 'today';
    if (!Object.values(day.skills).some((v) => v.xp > 0 && v !== day.skills.overall)) { g = week; label = 'this week'; }
    const rows = Object.entries(g.skills).filter(([k, v]) => k !== 'overall' && v.xp > 0).sort((a, b) => b[1].xp - a[1].xp).slice(0, 6);
    tg.innerHTML = rows.length ? (label !== 'today' ? '<p class="muted small">Nothing yet today, showing this week.</p>' : '') + skillRows(rows, acc) : '<p class="muted">No XP gained this week.</p>';
  }

  drawTopRanks(el.querySelector('#topranks'), acc);
  el.querySelector('.topn')?.addEventListener('change', (e) => { prefs.topN = e.target.value === 'all' ? 'all' : +e.target.value; savePrefs(); drawTopRanks(el.querySelector('#topranks'), acc); });

  const bw = el.querySelector('#bossweek');
  if (!acc.tracked) bw.innerHTML = needsHistory(acc);
  else {
    const rows = Object.entries(week.activities).filter(([k, v]) => categoryOf(k) === 'boss' && v.score > 0).sort((a, b) => b[1].score - a[1].score).slice(0, 8);
    bw.innerHTML = rows.length ? `<table class="tbl"><tbody>${rows.map(([k, v]) => `<tr><td>${icon(k)} ${wikiLink(k, acc.names)}</td><td class="num up">+${fmt(v.score)}</td><td class="num muted">${fmt(v.now.score)} kc</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No boss kills this week.</p>';
  }

  const cc = el.querySelector('#cluecl');
  const clues = acc.latest.a.clue_scrolls_all;
  const cl = acc.latest.a.collections_logged;
  const wa = week?.activities || {};
  cc.innerHTML = `<div class="mini-stats">
    <div><span class="label">Clues completed</span><b>${fmt(clues?.[1])}</b>${acc.tracked ? `<span class="${trendClass(wa.clue_scrolls_all?.score)} small">${signed(wa.clue_scrolls_all?.score)} this week</span>` : ''}</div>
    <div><span class="label">Collections logged</span><b>${fmt(cl?.[1])}</b>${acc.tracked ? `<span class="${trendClass(wa.collections_logged?.score)} small">${signed(wa.collections_logged?.score)} this week</span>` : ''}</div>
  </div><p class="small"><a href="${link('clues', acc.name)}">Clue details →</a> · <a href="${link('collection', acc.name)}">Collection log →</a></p>`;

  loadClog(acc.name).then((log) => {
    const box = el.querySelector('#dash-ms'); if (!box) return;
    const ms = acc.tracked ? milestonesFor(acc, log) : [];
    box.innerHTML = ms.length ? milestoneList(ms.slice(0, 6), acc) : `<p class="muted">${acc.tracked ? 'No milestones yet. They show up as you level, hit kill counts and log items.' : 'Milestones show up once this account is tracked.'}</p>`;
  });
  const gbox = el.querySelector('#dash-goals');
  const goals = loadGoals(acc).slice(0, 3);
  gbox.innerHTML = goals.length && acc.tracked ? goals.map((g) => goalRow(g, acc, true)).join('') : `<p class="muted">No goals yet. <a href="${link('goals', acc.name)}">Set one →</a></p>`;
  loadWom(acc.name).then((w) => { const b = el.querySelector('#dash-eff'); if (b) b.innerHTML = efficiencySummary(w); });
  loadNews().then((n) => { const b = el.querySelector('#dash-news'); if (b) b.innerHTML = newsList(n, 5); });
}

function topNSelect() {
  return `<select class="topn" aria-label="How many to show">${[5, 10, 15, 'all'].map((n) => `<option value="${n}" ${String(prefs.topN) === String(n) ? 'selected' : ''}>${n === 'all' ? 'All' : 'Top ' + n}</option>`).join('')}</select>`;
}

function drawTopRanks(target, acc) {
  const list = topRankedSkills(acc.latest, prefs.topN);
  target.innerHTML = list.length ? `<table class="tbl"><thead><tr><th>#</th><th>Skill</th><th class="num">${acc.rankShort === 'Rank' ? 'Rank' : acc.rankLabel}</th><th class="num">Level</th></tr></thead><tbody>${list.map((s, i) =>
    `<tr><td class="muted">${i + 1}</td><td>${icon(s.key)} ${wikiLink(s.key, acc.names)}</td><td class="num">#${fmt(s.rank)}</td><td class="num">${levelOf(s.xp, s.level)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No ranked skills.</p>';
}

function levelOf(xp, level) {
  return prefs.virtual ? levelForXp(xp ?? 0, { virtual: true }) : level;
}

function skillRows(rows, acc) {
  return `<table class="tbl"><tbody>${rows.map(([k, v]) => `<tr><td>${icon(k)} ${wikiLink(k, acc.names)}</td><td class="num up">+${fmt(v.xp)}</td><td class="num">${v.levels ? `<span class="up">+${v.levels} lvl</span>` : ''}</td><td class="num">${rankChange(v.rank)}</td></tr>`).join('')}</tbody></table>`;
}

// ---- Gains --------------------------------------------------------------
async function renderGains(el, acc) {
  if (!acc.tracked) { el.innerHTML = header(acc) + `<section class="card">${needsHistory(acc)}</section>`; return; }
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  let period = q.get('day') ? 'pickday' : (sessionStorage.getItem('ost.period') || 'day');
  const pickedDay = q.get('day');

  const draw = () => {
    let g;
    if (period === 'pickday' && pickedDay) {
      const start = Date.parse(pickedDay + 'T12:00:00Z');
      const s0 = periodStart('day', start);
      const s1 = s0 + 86_400_000;
      const from = baselineAt(acc.snapshots, s0);
      const to = baselineAt(acc.snapshots, s1 - 1);
      g = gainsBetween(from, to);
    } else g = gainsForPeriod(acc.snapshots, period);

    const skills = Object.entries(g.skills).sort((a, b) => (a[0] === 'overall' ? -1 : b[0] === 'overall' ? 1 : (b[1].xp ?? 0) - (a[1].xp ?? 0)));
    const showMode = acc.latest.m != null;
    const actTable = (cat, title) => {
      const rows = Object.entries(g.activities).filter(([k]) => categoryOf(k) === cat).sort((a, b) => (b[1].score ?? 0) - (a[1].score ?? 0) || (b[1].now.score ?? 0) - (a[1].now.score ?? 0));
      const changed = rows.filter(([, v]) => v.score || v.rank);
      return `<section class="card"><div class="card-head"><h2>${title}</h2><span class="muted small">${changed.length} changed</span></div>
        <table class="tbl"><thead><tr><th>Name</th><th class="num">Gained</th><th class="num">Total</th><th class="num">${acc.rankShort === 'Rank' ? 'Rank' : acc.rankShort + ' rank'} change</th></tr></thead><tbody>
        ${rows.filter(([, v]) => v.now.score).map(([k, v]) => `<tr class="${v.score ? '' : 'dim'}"><td>${icon(k)} ${wikiLink(k, acc.names)}</td><td class="num ${trendClass(v.score)}">${signed(v.score)}</td><td class="num">${fmt(v.now.score)}</td><td class="num">${rankChange(v.rank)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nothing yet.</td></tr>'}
        </tbody></table></section>`;
    };

    el.querySelector('#gains-body').innerHTML = `
      <p class="muted small">From ${new Date(g.from).toLocaleString()} to ${new Date(g.to).toLocaleString()}${g.gap ? '. Tracking began during this period, so gains start from the first check.' : ''}</p>
      <section class="card"><div class="card-head"><h2>Overall XP</h2></div><div id="xpline"></div></section>
      <section class="card"><div class="card-head"><h2>Skills</h2></div>
      <table class="tbl"><thead><tr><th>Skill</th><th class="num">XP gained</th><th class="num">Levels</th><th class="num">${acc.rankShort === 'Rank' ? 'Rank' : acc.rankShort + ' rank'} change</th>${showMode ? `<th class="num">${acc.secondaryLabel || 'Regular rank'} change</th>` : ''}<th class="num">${acc.rankShort === 'Rank' ? 'Rank' : acc.rankShort + ' rank'} now</th></tr></thead><tbody>
      ${skills.map(([k, v]) => `<tr class="${v.xp ? '' : 'dim'} ${k === 'overall' ? 'total' : ''}"><td>${icon(k)} ${wikiLink(k, acc.names)}</td><td class="num ${trendClass(v.xp)}">${signed(v.xp)}</td><td class="num ${trendClass(v.levels)}">${v.levels ? signed(v.levels) : ''}</td><td class="num">${rankChange(v.rank)}</td>${showMode ? `<td class="num">${rankChange(v.modeRank)}</td>` : ''}<td class="num muted">${v.now.rank ? '#' + fmt(v.now.rank) : '–'}</td></tr>`).join('')}
      </tbody></table></section>
      <div class="grid-2">${actTable('boss', 'Bosses')}${actTable('clue', 'Clues')}${actTable('collection', 'Collection log')}${actTable('activity', 'Minigames & other')}</div>`;

    const from = Date.parse(g.from);
    const pts = acc.snapshots.filter((s) => Date.parse(s.t) >= from && Date.parse(s.t) <= Date.parse(g.to)).map((s) => ({ t: Date.parse(s.t), v: s.s.overall?.[2] })).filter((p) => p.v != null);
    lineChart(el.querySelector('#xpline'), pts, { label: 'Overall XP over the period' });
  };

  const periods = [['day', 'Today'], ['week', '7 days'], ['month', '30 days'], ['year', '365 days']];
  if (pickedDay) periods.unshift(['pickday', pickedDay]);
  el.innerHTML = header(acc) + `<div class="toolbar">${segmented('period', periods, period)}</div><div id="gains-body"></div>`;
  onSeg(el, 'period', (v) => {
    period = v;
    if (v !== 'pickday') sessionStorage.setItem('ost.period', v);
    el.querySelectorAll('[data-seg="period"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    draw();
  });
  draw();
}

// ---- Records ------------------------------------------------------------
const isBoss = (k) => categoryOf(k) === 'boss';
const NOT_ENOUGH = '<span class="muted small">Not enough history yet</span>';
const dayText = (key, opts = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) =>
  new Date(key + 'T12:00:00Z').toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
const dayLink = (acc, key) => `<a href="${link('gains', acc.name)}?day=${key}" title="Open this day on the Gains page">${dayText(key)}</a>`;
const rangeText = (a, b) => `${dayText(a, { month: 'short', day: 'numeric' })} – ${dayText(b, { month: 'short', day: 'numeric', year: 'numeric' })}`;

async function renderRecords(el, acc) {
  if (!acc.tracked) { el.innerHTML = header(acc) + `<section class="card">${needsHistory(acc)}</section>`; return; }
  const r = computeRecords(acc.snapshots, { isBoss });
  const none = r.daysMeasured === 0;
  const tile = (label, value, sub) => `<div class="tile card record"><span class="label">${label}</span>${value}${sub ? `<span class="small">${sub}</span>` : ''}</div>`;
  const rankWord = acc.rankShort === 'Rank' ? 'Overall rank' : 'Overall ' + acc.rankLabel.toLowerCase();

  const tiles = [
    tile('Best XP day', r.bestDay ? `<b class="up">+${short(r.bestDay.xp)}</b>` : NOT_ENOUGH, r.bestDay && dayLink(acc, r.bestDay.day)),
    tile('Best week', r.bestWeek ? `<b class="up">+${short(r.bestWeek.xp)}</b>` : NOT_ENOUGH, r.bestWeek && `<span class="muted">Mon–Sun, ${rangeText(r.bestWeek.start, r.bestWeek.end)}</span>`),
    tile('Best month', r.bestMonth ? `<b class="up">+${short(r.bestMonth.xp)}</b>` : NOT_ENOUGH, r.bestMonth && `<span class="muted">${dayText(r.bestMonth.start, { month: 'long', year: 'numeric' })}</span>`),
    tile(`Biggest ${esc(rankWord)} gain in a day`, r.bestRankDay ? `<b class="up">▲ ${fmt(r.bestRankDay.rank)}</b>` : (none ? NOT_ENOUGH : '<span class="muted small">No day with a rank gain yet</span>'), r.bestRankDay && dayLink(acc, r.bestRankDay.day)),
    tile('Most boss kills in a day', r.bestBossDay ? `<b>${fmt(r.bestBossDay.kills)}</b>` : (none ? NOT_ENOUGH : '<span class="muted small">No boss kills on a measured day yet</span>'), r.bestBossDay && `${icon(r.bestBossDay.boss)} ${wikiLink(r.bestBossDay.boss, acc.names)} · ${dayLink(acc, r.bestBossDay.day)}`),
    tile('Longest streak', r.longestStreak ? `<b>${fmt(r.longestStreak.days)} day${r.longestStreak.days === 1 ? '' : 's'}</b>` : NOT_ENOUGH, r.longestStreak && `<span class="muted">${r.longestStreak.days === 1 ? dayText(r.longestStreak.start) : rangeText(r.longestStreak.start, r.longestStreak.end)}</span>`),
    tile('Current streak', none ? NOT_ENOUGH : `<b class="${r.currentStreak.days ? 'up' : 'flat'}">${fmt(r.currentStreak.days)} day${r.currentStreak.days === 1 ? '' : 's'}</b>`, !none && (r.currentStreak.days ? `<span class="muted">since ${dayText(r.currentStreak.start, { month: 'short', day: 'numeric' })}</span>` : '<span class="muted">Gain XP today to start one</span>')),
  ].join('');

  const skills = Object.keys(acc.latest.s).filter((k) => k !== 'overall');
  const skillRowsHtml = skills.map((k) => {
    const b = r.skillBest[k];
    return `<tr class="${b ? '' : 'dim'}"><td>${icon(k)} ${wikiLink(k, acc.names)}</td><td class="num ${b ? 'up' : 'muted'}">${b ? '+' + fmt(b.xp) : '–'}</td><td class="num">${b ? dayLink(acc, b.day) : '<span class="muted small">No gains yet</span>'}</td></tr>`;
  }).join('');

  el.innerHTML = header(acc) + `
    <section class="card">
      <div class="card-head"><h2>Records</h2><span class="muted small">${r.daysMeasured ? `From ${fmt(r.daysMeasured)} measured day${r.daysMeasured === 1 ? '' : 's'} · days start at midnight Central` : 'Days start at midnight Central'}</span></div>
      <div class="tiles records">${tiles}</div>
      <p class="muted small">A day counts once there's a saved update before its midnight and one during it, so days right after a long gap in history are left out. Tap a date to open that day on the Gains page.</p>
    </section>
    <section class="card">
      <details class="skill-records" ${matchMedia('(min-width: 641px)').matches ? 'open' : ''}>
        <summary><h2>Best day for each skill</h2></summary>
        <table class="tbl"><thead><tr><th>Skill</th><th class="num">XP in a day</th><th class="num">Day</th></tr></thead><tbody>${skillRowsHtml}</tbody></table>
      </details>
    </section>
    <section class="card" id="heat-card">
      <div class="card-head"><h2>When you play</h2>
        <div class="toolbar">${segmented('hmetric', [['xp', 'XP gained'], ['kills', 'Boss kills']], prefs.heatMetric)}${segmented('hrange', [['all', 'All time'], ['30', 'Last 30 days']], prefs.heatRange)}</div>
      </div>
      <div id="heatmap"></div>
    </section>`;

  const drawHeat = () => {
    const since = prefs.heatRange === '30' ? Date.now() - 30 * 86_400_000 : null;
    heatmapGrid(el.querySelector('#heatmap'), playHeatmap(acc.snapshots, { metric: prefs.heatMetric, since, isBoss }), prefs.heatMetric);
  };
  const segSet = (name, key) => onSeg(el, name, (v) => {
    prefs[key] = v; savePrefs();
    el.querySelectorAll(`[data-seg="${name}"] button`).forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    drawHeat();
  });
  segSet('hmetric', 'heatMetric');
  segSet('hrange', 'heatRange');
  drawHeat();
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hourText = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
const blockText = (b) => `${hourText(b * 2)}–${hourText((b * 2 + 2) % 24)}`;

function heatmapGrid(target, h, metric) {
  const unit = metric === 'xp' ? 'XP' : 'boss kills';
  const val = (v) => (metric === 'xp' ? '+' + fmt(Math.round(v)) + ' XP' : fmt(Math.round(v * 10) / 10) + ' kill' + (Math.round(v * 10) / 10 === 1 ? '' : 's'));
  if (!h.total) {
    target.innerHTML = `<p class="muted">Not enough history yet: no ${unit} between saved updates in this range.</p>`;
    return;
  }
  const level = (v) => (v <= 0 ? 0 : Math.max(8, Math.round(Math.sqrt(v / h.max) * 100)));
  let html = '<div class="heat" role="grid" aria-label="' + esc(unit) + ' by weekday and time of day, Central time"><span></span>';
  for (let b = 0; b < 12; b++) html += `<span class="heat-hour">${b % 2 === 0 ? hourText(b * 2) : ''}</span>`;
  h.cells.forEach((row, d) => {
    html += `<span class="heat-day">${DAYS[d]}</span>`;
    row.forEach((v, b) => {
      html += `<button class="heat-cell" data-d="${d}" data-b="${b}" style="--lvl:${level(v)}%" aria-label="${DAY_NAMES[d]} ${blockText(b)}: ${esc(val(v))}"></button>`;
    });
  });
  html += '</div>';
  html += `<div class="heat-foot"><span class="heat-info muted small" aria-live="polite">Hover or tap a square to see its total.</span>
    <span class="heat-legend small muted">Less ${[0, 25, 50, 75, 100].map((l) => `<i style="--lvl:${l}%"></i>`).join('')} More</span></div>`;
  html += `<p class="muted small">Approximate. ${unit === 'XP' ? 'XP' : 'Kills'} gained between two saved updates is credited to the 2-hour block of the later one; when updates are further apart (missed runs), it's spread evenly over the blocks in between. Gaps over ${MAX_GAP_HOURS / 24} days are left out. Times are Central.${h.from ? ` Based on ${metric === 'xp' ? short(h.total) + ' XP' : fmt(h.total) + ' kills'} since ${new Date(h.from).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.` : ''}</p>`;
  target.innerHTML = html;

  const info = target.querySelector('.heat-info');
  let pinned = null;
  const show = (cell) => {
    if (!cell) { info.textContent = 'Hover or tap a square to see its total.'; return; }
    const d = +cell.dataset.d; const b = +cell.dataset.b;
    info.innerHTML = `<b>${DAY_NAMES[d]} ${blockText(b)}</b>: ${esc(val(h.cells[d][b]))}`;
  };
  const grid = target.querySelector('.heat');
  grid.addEventListener('mouseover', (e) => { const c = e.target.closest('.heat-cell'); if (c) show(c); });
  grid.addEventListener('mouseleave', () => show(pinned));
  grid.addEventListener('focusin', (e) => { const c = e.target.closest('.heat-cell'); if (c) show(c); });
  grid.addEventListener('click', (e) => {
    const c = e.target.closest('.heat-cell'); if (!c) return;
    grid.querySelectorAll('.heat-cell.on').forEach((x) => x.classList.remove('on'));
    if (pinned === c) { pinned = null; show(null); return; }
    pinned = c; c.classList.add('on'); show(c);
  });
}

// ---- Milestones ---------------------------------------------------------
const isBossKey = (k) => categoryOf(k) === 'boss';
function milestonesFor(acc, log) {
  return findMilestones(acc.snapshots, { name: (k) => displayName(k, acc.names), isBoss: isBossKey, clog: log });
}
const MS_ICON = { max: '🏆', level: '⬆️', xp: '✨', total: '📈', kc: '⚔️', clue: '📜', clog: '📖', item: '🎁' };
function milestoneList(ms, acc) {
  return `<ul class="ms-list">${ms.map((m) => {
    const ic = m.kind === 'item' ? `<img class="ms-img" src="${wikiImg(m.item)}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('🎁'))">`
      : (m.key && m.key !== 'overall' && m.kind !== 'clog' && m.kind !== 'clue' ? icon(m.key) : MS_ICON[m.kind] || '•');
    const when = new Date(m.t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' });
    return `<li class="${m.big ? 'big' : ''}"><span class="ms-ic">${ic}</span><span class="ms-text">${esc(m.text)}</span><span class="ms-when small muted">${when}</span></li>`;
  }).join('')}</ul>`;
}

async function renderMilestones(el, acc) {
  if (!acc.tracked) { el.innerHTML = header(acc) + `<section class="card">${needsHistory(acc)}</section>`; return; }
  const log = await loadClog(acc.name);
  const all = milestonesFor(acc, log);
  const groups = [['all', 'All'], ['big', 'Big'], ['skills', 'Skills'], ['bosses', 'Bosses'], ['clog', 'Log']];
  const inGroup = { all: () => true, big: (m) => m.big, skills: (m) => ['max', 'level', 'xp', 'total'].includes(m.kind), bosses: (m) => m.kind === 'kc', clog: (m) => m.kind === 'item' || m.kind === 'clog' || m.kind === 'clue' };
  let group = 'all';
  el.innerHTML = header(acc) + `
    <section class="card">
      <div class="card-head"><h2>Milestones</h2><span class="small muted">${fmt(all.length)} so far</span></div>
      <div class="toolbar">${segmented('msg', groups, group)}</div>
      <div id="ms-body"></div>
      <p class="small muted">Worked out from saved updates: level-ups, 99s, XP marks, total level every 100, boss kill counts (10, 25, 50, 100 …), clue and collection log counts${log?.items ? ', and collection log items with their unlock date' : ''}. Where updates are far apart, several levels show as one step.</p>
    </section>`;
  const draw = () => {
    const ms = all.filter(inGroup[group]);
    el.querySelector('#ms-body').innerHTML = ms.length ? milestoneList(ms.slice(0, 300), acc) : '<p class="muted">Nothing here yet.</p>';
  };
  onSeg(el, 'msg', (v) => { group = v; el.querySelectorAll('[data-seg="msg"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); draw(); });
  draw();
}

// ---- Goals --------------------------------------------------------------
// Saved on this device, per account.
function loadGoals(acc) {
  try { return JSON.parse(localStorage.getItem('ost.goals') || '{}')[acc.name.toLowerCase()] || []; } catch { return []; }
}
function saveGoals(acc, goals) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem('ost.goals') || '{}'); } catch { /* reset */ }
  all[acc.name.toLowerCase()] = goals;
  localStorage.setItem('ost.goals', JSON.stringify(all));
}
function goalLabel(g, acc) {
  const n = displayName(g.key, acc.names);
  if (g.type === 'level') return `Level ${g.target} ${n}`;
  if (g.type === 'xp') return `${short(g.target)} ${n} XP`;
  if (g.type === 'kc') return `${fmt(g.target)} ${n} kills`;
  if (g.key === 'collections_logged') return `${fmt(g.target)} collection log slots`;
  return `${fmt(g.target)} ${n}`;
}
function goalRow(g, acc, compact = false) {
  const p = goalProgress(g, acc.snapshots);
  const unit = g.type === 'level' || g.type === 'xp' ? ' XP' : '';
  const pct = p.pct == null ? 0 : Math.round(p.pct * 100);
  const eta = p.done ? '<span class="up">Done! 🎉</span>'
    : p.eta ? `about ${p.daysLeft < 1 ? 'a day' : fmt(Math.ceil(p.daysLeft)) + ' days'} at your recent pace · ${p.eta.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
    : 'no recent progress to estimate from';
  return `<div class="goal ${p.done ? 'done' : ''}" data-id="${esc(g.id || '')}">
    <div class="goal-top">${icon(g.key)} <b>${esc(goalLabel(g, acc))}</b><span class="num small">${pct}%</span>
      ${compact ? '' : `<button class="icon-btn goal-del" data-id="${esc(g.id)}" title="Remove goal" aria-label="Remove goal">✕</button>`}</div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="small muted">${p.cur == null ? 'No data' : `${fmt(p.done ? p.target : p.cur)} / ${fmt(p.target)}${unit}${p.done ? '' : ` · ${fmt(p.left)}${unit} to go`}`}${p.level && g.type === 'level' && !p.done ? ` · level ${p.level} now` : ''}</div>
    ${compact ? '' : `<div class="small">${eta}</div>`}
  </div>`;
}

async function renderGoals(el, acc) {
  if (!acc.tracked) { el.innerHTML = header(acc) + `<section class="card">${needsHistory(acc)}</section>`; return; }
  const skills = Object.keys(acc.latest.s).filter((k) => k !== 'overall');
  const bosses = Object.keys(acc.latest.a).filter(isBossKey).sort((a, b) => displayName(a, acc.names).localeCompare(displayName(b, acc.names)));
  const others = ['clue_scrolls_all', 'collections_logged'].filter((k) => k in acc.latest.a);
  const keysFor = { level: skills, xp: skills, kc: bosses, score: others };
  const opt = (k) => `<option value="${k}">${esc(displayName(k, acc.names))}</option>`;

  el.innerHTML = header(acc) + `
    <section class="card">
      <div class="card-head"><h2>Goals</h2><span class="small muted">saved on this device</span></div>
      <div id="goal-list"></div>
    </section>
    <section class="card">
      <h2>Add a goal</h2>
      <form id="goal-form" class="goal-form">
        <select id="g-type" aria-label="Goal type"><option value="level">Skill level</option><option value="xp">Skill XP</option><option value="kc">Boss kills</option>${others.length ? '<option value="score">Clues / collection log</option>' : ''}</select>
        <select id="g-key" aria-label="Skill, boss or activity"></select>
        <input id="g-target" type="number" min="1" inputmode="numeric" placeholder="Target" aria-label="Target" required>
        <button class="btn" type="submit">Add goal</button>
      </form>
      <div id="g-suggest" class="g-suggest"></div>
      <p class="small muted">Finish dates use your average progress over the last 14 days of saved updates.</p>
    </section>`;

  let goals = loadGoals(acc);
  const list = el.querySelector('#goal-list');
  const draw = () => {
    list.innerHTML = goals.length ? goals.map((g) => goalRow(g, acc)).join('') : '<p class="muted">No goals yet. Add one below, or tap a suggestion.</p>';
  };
  const add = (g) => {
    const start = g.type === 'level' || g.type === 'xp' ? acc.latest.s[g.key]?.[2] : Math.max(0, acc.latest.a[g.key]?.[1] ?? 0);
    goals = [...goals, { ...g, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: new Date().toISOString(), start }];
    saveGoals(acc, goals); draw(); drawSuggest();
  };
  list.addEventListener('click', (e) => {
    const b = e.target.closest('.goal-del'); if (!b) return;
    goals = goals.filter((g) => g.id !== b.dataset.id); saveGoals(acc, goals); draw(); drawSuggest();
  });

  const type = el.querySelector('#g-type'); const key = el.querySelector('#g-key'); const target = el.querySelector('#g-target');
  const fillKeys = () => {
    key.innerHTML = keysFor[type.value].map(opt).join('');
    target.placeholder = { level: 'Level, e.g. 99', xp: 'XP, e.g. 50000000', kc: 'Kill count', score: 'Count' }[type.value];
    target.max = type.value === 'level' ? 126 : '';
  };
  type.addEventListener('change', fillKeys); fillKeys();
  el.querySelector('#goal-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = Math.floor(+target.value);
    if (!t || t < 1) return;
    add({ type: type.value, key: key.value, target: type.value === 'level' ? Math.min(t, 126) : t });
    target.value = '';
  });

  const sbox = el.querySelector('#g-suggest');
  const drawSuggest = () => {
    const have = new Set(goals.map((g) => `${g.type}:${g.key}:${g.target}`));
    const sug = suggestGoals(acc.latest, { isBoss: isBossKey }).filter((g) => !have.has(`${g.type}:${g.key}:${g.target}`));
    sbox.innerHTML = sug.length ? `<span class="small muted">Suggestions:</span> ${sug.map((g, i) => `<button type="button" class="chip" data-i="${i}">${icon(g.key)} ${esc(goalLabel(g, acc))}</button>`).join('')}` : '';
    sbox.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => add(sug[+b.dataset.i])));
  };
  draw(); drawSuggest();
}

// ---- Dry calculator -----------------------------------------------------
const oneIn = (n) => `1/${fmt(n)}`;
const pctOf = (x) => (x == null ? '–' : x >= 0.995 ? '>99%' : x < 0.005 ? '<1%' : Math.round(x * 100) + '%');

async function renderLuck(el, acc) {
  const log = await loadClog(acc.name);
  const counts = log?.items ? clogCounts(log) : null;
  const luck = bossLuck((k) => { const v = acc.latest.a[k]?.[1]; return v == null || v < 0 ? null : v; }, counts);
  const withRatio = luck.filter((b) => b.ratio != null && b.expected >= 0.3);
  const got = withRatio.reduce((s, b) => s + b.got, 0);
  const exp = withRatio.reduce((s, b) => s + b.expected, 0);
  const overall = exp ? got / exp : null;

  el.innerHTML = header(acc) + `
    ${counts ? `<section class="tiles">
      <div class="tile card"><span class="label">Overall luck</span><b class="${overall >= 1 ? 'up' : 'down'}">${overall == null ? '–' : luckLabel(overall)}</b><span class="small muted">${fmt(got)} uniques vs ${exp.toFixed(1)} expected</span></div>
      <div class="tile card"><span class="label">Luckiest boss</span><b>${withRatio.length ? esc(displayName([...withRatio].sort((a, b) => b.ratio - a.ratio)[0].boss, acc.names)) : '–'}</b></div>
      <div class="tile card"><span class="label">Driest boss</span><b>${withRatio.length ? esc(displayName([...withRatio].sort((a, b) => a.ratio - b.ratio)[0].boss, acc.names)) : '–'}</b></div>
    </section>` : ''}
    <section class="card">
      <div class="card-head"><h2>Dry calculator</h2><span class="small muted">${fmt(luck.length)} bosses with drop rates</span></div>
      ${counts ? '' : `<p class="muted">No collection log synced for ${esc(acc.name)}, so this shows the odds for your kill counts without what you've actually got. Sync it with the Temple OSRS RuneLite plugin to see your luck.</p>`}
      <div id="luck-body"></div>
      <p class="small muted">Rates are the OSRS Wiki's per-kill rates for each unique and pet (check any boss on its wiki page). <b>By now</b> is the chance of having had at least one by your kill count. <b>This dry</b> is the chance of still having none. Kill counts are from the Hiscores, which only list a boss after a few kills. Items that also drop from other bosses, or drop in stacks, are shown but left out of the luck score. Raids, Barrows, Wintertodt, Tempoross, Moons and the newest bosses aren't included yet.</p>
    </section>`;

  const body = el.querySelector('#luck-body');
  if (!luck.length) { body.innerHTML = '<p class="muted">No kills yet at a boss with drop rates here.</p>'; return; }
  body.innerHTML = luck.map((b) => {
    const label = b.expected >= 0.3 ? luckLabel(b.ratio) : null;
    const rows = b.items.map((it) => {
      const status = it.have == null ? '<span class="muted">–</span>' : it.have > 0 ? `<span class="up">✓${it.have > 1 ? ' ×' + fmt(it.have) : ''}</span>` : '<span class="down">Missing</span>';
      const note = it.shared ? '<span class="muted">also drops elsewhere</span>' : it.stacks && it.have > 0 ? '<span class="muted">drops in stacks</span>'
        : it.have === 0 ? `<span class="${it.dry < 0.25 ? 'down' : 'muted'}">${pctOf(it.dry)} this dry</span>` : it.have > 0 ? `<span class="muted">${it.expected.toFixed(2)} expected</span>` : '';
      return `<tr><td><img class="luck-img" src="${wikiImg(it.name)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"> ${esc(it.name)}</td><td class="num">${oneIn(it.n)}</td><td class="num">${pctOf(it.chance)}</td><td class="num">${status}</td><td class="num small">${note}</td></tr>`;
    }).join('');
    return `<details class="luck-boss">
      <summary>${icon(b.boss)} <b>${b.also ? wikiLink('the_gauntlet', acc.names, 'The Gauntlet (both)') : wikiLink(b.boss, acc.names)}</b><span class="muted small">${b.kcs ? `${fmt(b.kcs[0])} corrupted + ${fmt(b.kcs[1])} normal` : fmt(b.kc) + ' kc'}</span>
        ${label ? `<span class="luck-tag ${b.ratio >= 1.1 ? 'up' : b.ratio > 0.9 ? 'flat' : 'down'}">${label}</span><span class="small muted">${fmt(b.got)} / ${b.expected.toFixed(1)} expected</span>` : `<span class="small muted">${b.got != null && b.expected < 0.3 ? 'too few kills to judge' : b.expected.toFixed(1) + ' uniques expected'}</span>`}</summary>
      <div class="ge-scroll"><table class="tbl"><thead><tr><th>Item</th><th class="num">Rate</th><th class="num">By now</th><th class="num">Have</th><th class="num"></th></tr></thead><tbody>${rows}</tbody></table></div>
    </details>`;
  }).join('');
}

// ---- Efficiency ---------------------------------------------------------
const hrs = (h) => (h == null ? '–' : fmt(Math.round(h)) + 'h');
function efficiencySummary(w) {
  if (!w || w.ehp == null) return '<p class="muted">Efficiency appears after the next update, once Wise Old Man has the account.</p>';
  return `<div class="mini-stats">
    <div><span class="label">EHP</span><b>${fmt(Math.round(w.ehp))}</b><span class="small muted">efficient hours played${w.ehpRank ? ` · #${fmt(w.ehpRank)}` : ''}</span></div>
    <div><span class="label">EHB</span><b>${fmt(Math.round(w.ehb ?? 0))}</b><span class="small muted">efficient hours bossed${w.ehbRank ? ` · #${fmt(w.ehbRank)}` : ''}</span></div>
    <div><span class="label">Time to max</span><b>${w.ttm ? hrs(w.ttm) : w.ttm === 0 ? 'Maxed' : '–'}</b><span class="small muted">at max efficiency</span></div>
    <div><span class="label">Time to 200M all</span><b>${hrs(w.tt200m)}</b><span class="small muted">at max efficiency</span></div>
  </div>`;
}
function efficiencyBreakdown(w, acc) {
  if (!w || w.ehp == null) return efficiencySummary(w);
  const bars = (obj, unit) => {
    const rows = Object.entries(obj || {}).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const max = rows[0]?.[1] || 1;
    return rows.length ? `<table class="tbl"><tbody>${rows.map(([k, v]) => `<tr><td>${icon(k)} ${wikiLink(k, acc.names)}</td><td style="width:45%"><div class="bar"><i style="width:${(v / max) * 100}%"></i></div></td><td class="num">${v.toFixed(1)}${unit}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">None yet.</p>';
  };
  const hist = (w.history || []).map((h) => ({ t: Date.parse(h.t), v: h.ehp }));
  return efficiencySummary(w) + `
    <div class="grid-2 eff-grid"><div><h3>Most EHP by skill</h3>${bars(w.skills, 'h')}</div><div><h3>Most EHB by boss</h3>${bars(w.bosses, 'h')}</div></div>
    ${hist.length > 1 ? '<h3>EHP over time</h3><div id="ehp-line"></div>' : ''}
    <p class="small muted">EHP and EHB are Wise Old Man's estimates of hours spent at the fastest known rates. Updated with each stats update${w.updatedAt ? `; WOM last saw this account ${new Date(w.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}.</p>`;
}

// ---- News ---------------------------------------------------------------
// Jagex dates posts at midnight UTC, so show them as posted rather than shifting to Central.
const newsDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '');
const safeUrl = (u) => (/^https:\/\//.test(u || '') ? u : null);
function newsSummary(x) {
  const w = x.wiki;
  if (!w || (!w.intro && !w.points?.length && !w.sections?.length)) {
    return `<p class="muted small">No OSRS Wiki summary yet${x.category === 'Game Updates' ? ': the wiki usually writes one up within a day or two of an update' : ''}.</p>`;
  }
  return `${w.intro ? `<p>${esc(w.intro)}</p>` : ''}
    ${w.points?.length ? `<h4>Key changes</h4><ul class="news-points">${w.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    ${w.sections?.length ? `<p class="small muted"><b>Covers:</b> ${w.sections.map(esc).join(' · ')}</p>` : ''}`;
}
function newsItem(x, open = false) {
  const link = safeUrl(x.link); const img = safeUrl(x.image); const wiki = safeUrl(x.wiki?.url);
  return `<article class="news-item">
    ${img ? `<img class="news-thumb" src="${esc(img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
    <div class="news-body">
      <div class="news-meta small muted">${x.category ? `<span class="news-cat">${esc(x.category)}</span>` : ''}${esc(newsDate(x.date))}</div>
      <h3>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title)}</h3>
      <p class="news-desc">${esc(x.description)}</p>
      <details class="news-sum" ${open ? 'open' : ''}><summary>Summary</summary>${newsSummary(x)}
        <p class="small">${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">Read the full post ↗</a>` : ''}${wiki ? ` · <a href="${esc(wiki)}" target="_blank" rel="noopener">Update page on the OSRS Wiki ↗</a>` : ''}</p>
      </details>
    </div>
  </article>`;
}
function newsList(n, limit) {
  if (!n?.items?.length) return '<p class="muted">News appears after the next stats update fetches it.</p>';
  return n.items.slice(0, limit).map((x) => newsItem(x)).join('') +
    `<p class="small muted">From the official Old School RuneScape news, with summaries from each update's OSRS Wiki page. Checked with every stats update${n.fetched ? `, last ${new Date(n.fetched).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })}` : ''}.</p>`;
}

async function renderNews(el) {
  const n = await loadNews();
  const cats = [...new Set((n?.items || []).map((x) => x.category).filter(Boolean))];
  let cat = '';
  el.innerHTML = `<section class="card">
      <div class="card-head"><h2>OSRS news &amp; updates</h2>
        ${cats.length > 1 ? `<div class="toolbar news-cats">${segmented('newscat', [['', 'All'], ...cats.map((c) => [c, c])], cat)}</div>` : ''}</div>
      <div id="news-body"></div>
    </section>`;
  const draw = () => {
    const items = (n?.items || []).filter((x) => !cat || x.category === cat);
    el.querySelector('#news-body').innerHTML = newsList({ ...n, items }, 40);
  };
  onSeg(el, 'newscat', (v) => { cat = v; el.querySelectorAll('[data-seg="newscat"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); draw(); });
  draw();
}

// ---- Stats --------------------------------------------------------------
async function renderStats(el, acc) {
  const skills = Object.entries(acc.latest.s).filter(([k]) => k !== 'overall');
  const today = acc.tracked ? gainsForPeriod(acc.snapshots, 'day') : null;
  const modeLabel = acc.secondaryShort;
  const draw = () => {
    const v = prefs.virtual;
    const total = v ? virtualTotal(acc.latest.s) : acc.latest.s.overall?.[1];
    el.querySelector('#stat-grid').innerHTML = skills.map(([k, [rank, level, xp]]) => {
      const lvl = v ? levelForXp(xp ?? 0, { virtual: true }) : level;
      const next = xpToNext(xp ?? 0, { virtual: v });
      const pct = Math.round(levelProgress(xp ?? 0, { virtual: v }) * 100);
      return `<div class="skill card ${lvl >= 99 ? 'maxed' : ''}">
        <div class="skill-top"><span class="icon">${icon(k)}</span><span class="name">${wikiLink(k, acc.names)}</span><span class="lvl">${lvl ?? '–'}</span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <div class="skill-meta"><span title="${fmt(xp)} XP">${short(xp)} xp</span><span>${next == null ? 'Max' : short(next) + ' to go'}</span></div>
        <div class="skill-ranks">
          <div><span class="muted">${acc.rankShort}</span> <b title="${rank ? '#' + fmt(rank) : ''}">${rank ? '#' + short(rank) : 'Unranked'}</b> ${today ? `<span class="small">${rankChange(today.skills[k]?.rank)}</span>` : ''}</div>
          ${modeLabel ? `<div><span class="muted">${modeLabel}</span> <b title="${acc.latest.m?.[k] ? '#' + fmt(acc.latest.m[k]) : ''}">${acc.latest.m?.[k] ? '#' + short(acc.latest.m[k]) : 'Unranked'}</b> ${today ? `<span class="small">${rankChange(today.skills[k]?.modeRank)}</span>` : ''}</div>` : ''}
        </div>
      </div>`;
    }).join('');
    el.querySelector('#total-level').textContent = fmt(total);
  };
  el.innerHTML = header(acc) + `<div class="toolbar"><label class="switch"><input type="checkbox" id="virt" ${prefs.virtual ? 'checked' : ''}><span></span> Virtual levels</label><span class="muted">Total level: <b id="total-level"></b></span>${acc.tracked ? '<span class="muted small">Arrows show rank change today</span>' : ''}</div><div id="stat-grid" class="skill-grid"></div>
    <section class="card" id="eff-card"><div class="card-head"><h2>Efficiency</h2><span class="small muted">from Wise Old Man</span></div><div id="eff-body"><p class="muted small">Loading…</p></div></section>`;
  el.querySelector('#virt').addEventListener('change', (e) => { prefs.virtual = e.target.checked; savePrefs(); draw(); });
  draw();
  const w = await loadWom(acc.name);
  const box = el.querySelector('#eff-body');
  if (!box) return;
  box.innerHTML = efficiencyBreakdown(w, acc);
  const line = el.querySelector('#ehp-line');
  if (line) lineChart(line, (w.history || []).map((h) => ({ t: Date.parse(h.t), v: Math.round(h.ehp * 10) / 10 })), { label: 'EHP over time' });
}

// ---- Top ranks ----------------------------------------------------------
async function renderRanks(el, acc) {
  el.innerHTML = header(acc) + `
    <section class="card"><div class="card-head"><h2>Top ranked skills</h2>${topNSelect()}</div><div id="topranks"></div></section>
    <section class="card"><div class="card-head"><h2>${acc.rankShort === 'Rank' ? 'Overall rank' : 'Overall ' + acc.rankLabel.toLowerCase()} over time</h2></div><div id="rankline"></div><p class="muted small">Lower is better. The line is drawn so that climbing the Hiscores goes up.</p></section>
    <section class="card"><div class="card-head"><h2>Overall rank changes</h2></div><div id="rankchanges"></div></section>`;
  drawTopRanks(el.querySelector('#topranks'), acc);
  el.querySelector('.topn').addEventListener('change', (e) => { prefs.topN = e.target.value === 'all' ? 'all' : +e.target.value; savePrefs(); drawTopRanks(el.querySelector('#topranks'), acc); });

  const pts = acc.snapshots.filter((s) => s.s.overall?.[0]).map((s) => ({ t: Date.parse(s.t), v: -s.s.overall[0] }));
  lineChart(el.querySelector('#rankline'), pts, { label: 'Overall rank over time' });
  el.querySelectorAll('#rankline text.axis').forEach((t) => { if (/^[−-]/.test(t.textContent)) t.textContent = '#' + t.textContent.replace(/^[−-]/, ''); });

  if (!acc.tracked) { el.querySelector('#rankchanges').innerHTML = needsHistory(acc); return; }
  const rows = ['day', 'week', 'month', 'year'].map((p) => [p, gainsForPeriod(acc.snapshots, p).skills.overall]);
  const labels = { day: 'Today', week: '7 days', month: '30 days', year: '365 days' };
  el.querySelector('#rankchanges').innerHTML = `<table class="tbl"><thead><tr><th>Period</th><th class="num">${acc.rankShort === 'Rank' ? 'Overall rank' : acc.rankLabel}</th>${acc.latest.m ? `<th class="num">${acc.secondaryLabel || 'Regular rank'}</th>` : ''}</tr></thead><tbody>${rows.map(([p, v]) => `<tr><td>${labels[p]}</td><td class="num">${rankChange(v?.rank)}</td>${acc.latest.m ? `<td class="num">${rankChange(v?.modeRank)}</td>` : ''}</tr>`).join('')}</tbody></table>`;
}

// ---- Bosses -------------------------------------------------------------
async function renderBosses(el, acc) {
  const week = acc.tracked ? gainsForPeriod(acc.snapshots, 'week') : null;
  const draw = () => {
    let rows = activityEntries(acc.latest, 'boss').filter(([, v]) => v[1]);
    if (prefs.bossSort === 'kc') rows.sort((a, b) => b[1][1] - a[1][1]);
    else if (prefs.bossSort === 'week') rows.sort((a, b) => (week?.activities[b[0]]?.score ?? 0) - (week?.activities[a[0]]?.score ?? 0) || b[1][1] - a[1][1]);
    else rows.sort((a, b) => (a[1][0] ?? Infinity) - (b[1][0] ?? Infinity));
    el.querySelector('#boss-table').innerHTML = rows.length ? `<table class="tbl"><thead><tr><th>Boss</th><th class="num">Kills</th><th class="num">This week</th><th class="num">${acc.rankShort === 'Rank' ? 'Rank' : acc.rankShort + ' rank'}</th><th class="num">Change (7d)</th></tr></thead><tbody>${rows.map(([k, [rank, kc]]) => {
      const w = week?.activities[k];
      return `<tr><td>${icon(k)} ${wikiLink(k, acc.names)}</td><td class="num"><b>${fmt(kc)}</b></td><td class="num ${trendClass(w?.score)}">${w ? signed(w.score) : '–'}</td><td class="num muted">${rank ? '#' + fmt(rank) : 'Unranked'}</td><td class="num">${rankChange(w?.rank)}</td></tr>`;
    }).join('')}</tbody></table>` : '<p class="muted">No boss kills on the Hiscores yet. Bosses show once an account has 5 kills.</p>';
  };
  el.innerHTML = header(acc) + `<section class="card"><div class="card-head"><h2>Boss kill counts</h2>${segmented('bsort', [['kc', 'Most kills'], ['week', 'This week'], ['rank', 'Best rank']], prefs.bossSort)}</div><div id="boss-table"></div></section>`;
  onSeg(el, 'bsort', (v) => { prefs.bossSort = v; savePrefs(); el.querySelectorAll('[data-seg="bsort"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); draw(); });
  draw();
}

// ---- Clues --------------------------------------------------------------
async function renderClues(el, acc) {
  const periods = acc.tracked ? Object.fromEntries(['day', 'week', 'month'].map((p) => [p, gainsForPeriod(acc.snapshots, p)])) : null;
  const tiers = CLUE_ORDER.map((t) => [t, acc.latest.a[`clue_scrolls_${t}`]]);
  el.innerHTML = header(acc) + `<section class="clue-grid">${tiers.map(([t, v]) => {
    const k = `clue_scrolls_${t}`;
    return `<div class="card clue clue-${t}"><span class="clue-icon">${icon(k)}</span><span class="label">${wikiLink(k, acc.names, t === 'all' ? 'All clues' : t[0].toUpperCase() + t.slice(1))}</span><b>${fmt(v?.[1] ?? 0)}</b>
      <span class="muted small">${v?.[0] ? `${acc.rankShort === 'Rank' ? 'Rank' : acc.rankShort + ' rank'} #` + fmt(v[0]) : 'Unranked'}</span>
      ${periods ? `<div class="clue-gains"><span class="${trendClass(periods.day.activities[k]?.score)}">${signed(periods.day.activities[k]?.score ?? 0)} today</span><span class="${trendClass(periods.week.activities[k]?.score)}">${signed(periods.week.activities[k]?.score ?? 0)} week</span><span class="${trendClass(periods.month.activities[k]?.score)}">${signed(periods.month.activities[k]?.score ?? 0)} month</span></div>` : ''}
    </div>`;
  }).join('')}</section>
  <section class="card"><div class="card-head"><h2>All clues over time</h2></div><div id="clueline"></div></section>`;
  lineChart(el.querySelector('#clueline'), acc.snapshots.map((s) => ({ t: Date.parse(s.t), v: s.a.clue_scrolls_all?.[1] ?? 0 })), { label: 'Clues completed over time' });
}

// ---- Collection log -----------------------------------------------------
const CLOG_GROUPS = [
  ['bosses', 'Bosses', null], ['raids', 'Raids', 'chambers_of_xeric'], ['clues', 'Clues', 'beginner_treasure_trails'],
  ['minigames', 'Minigames', 'barbarian_assault'], ['other', 'Other', 'aerial_fishing'],
];
const wikiImg = (name) => `https://oldschool.runescape.wiki/images/${encodeURIComponent(name.replace(/ /g, '_'))}.png`;
const clogTitle = (key) => titleizeClog(key);
function titleizeClog(key) {
  return displayName(key).replace(/^The /, 'The ').replace(/ And /g, ' & ');
}

async function renderCollection(el, acc) {
  const cl = acc.latest.a.collections_logged;
  const periods = acc.tracked ? ['day', 'week', 'month'].map((p) => [p, gainsForPeriod(acc.snapshots, p).activities.collections_logged]) : [];
  const labels = { day: 'Today', week: '7 days', month: '30 days' };
  const log = await loadClog(acc.name);

  el.innerHTML = header(acc) + `
    <section class="tiles">
      <div class="tile card"><span class="label">Collections logged</span><b>${fmt(log?.total_collections_finished ?? cl?.[1])}${log ? `<span class="muted small"> / ${fmt(log.total_collections_available)}</span>` : ''}</b></div>
      <div class="tile card"><span class="label">${acc.rankShort === 'Rank' ? 'Rank' : acc.rankLabel}</span><b>${cl?.[0] ? '#' + fmt(cl[0]) : 'Unranked'}</b></div>
      ${log ? `<div class="tile card"><span class="label">Categories complete</span><b>${fmt(log.total_categories_finished)}<span class="muted small"> / ${fmt(log.total_categories_available)}</span></b></div>` : ''}
      ${periods.map(([p, v]) => `<div class="tile card"><span class="label">${labels[p]}</span><b class="${trendClass(v?.score)}">${signed(v?.score ?? 0)}</b></div>`).join('')}
    </section>
    <div id="clog-body"></div>
    <section class="card"><div class="card-head"><h2>Collections logged over time</h2></div><div id="clline"></div></section>`;
  lineChart(el.querySelector('#clline'), acc.snapshots.filter((s) => s.a.collections_logged?.[1] != null).map((s) => ({ t: Date.parse(s.t), v: s.a.collections_logged[1] })), { label: 'Collections logged over time' });

  const body = el.querySelector('#clog-body');
  if (!log?.items) {
    body.innerHTML = `<section class="card"><h2>Full collection log</h2><p class="muted">No collection log synced for ${esc(acc.name)} yet. Install the <b>Temple OSRS</b> plugin in RuneLite, turn on collection log sync, then open the collection log in game and click through the tabs. It shows up here after the next update.</p></section>`;
    return;
  }

  // Split categories into groups using the order TempleOSRS lists them in.
  const keys = Object.keys(log.items);
  const groupOf = {};
  let g = 0;
  for (const k of keys) {
    while (g + 1 < CLOG_GROUPS.length && CLOG_GROUPS[g + 1][2] === k) g++;
    groupOf[k] = CLOG_GROUPS[g][0];
  }
  const recent = keys.flatMap((k) => log.items[k].filter((i) => i.count > 0 && i.date).map((i) => ({ ...i, cat: k })))
    .sort((a, b) => b.date - a.date);
  const distinctDates = new Set(recent.map((i) => i.date)).size;

  let group = sessionStorage.getItem('ost.clogGroup') || 'bosses';
  let showMissing = localStorage.getItem('ost.clogMissing') !== 'off';
  let query = '';

  const itemHtml = (i) => `<div class="clog-item ${i.count > 0 ? 'got' : 'missing'}" title="${esc(i.name)}${i.count > 0 ? ` ×${fmt(i.count)}` : ' (missing)'}">
      <img src="${wikiImg(i.name)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      ${i.count > 1 ? `<span class="qty">${short(i.count)}</span>` : ''}
    </div>`;

  const draw = () => {
    const q = query.toLowerCase();
    const cats = keys.filter((k) => (q ? true : groupOf[k] === group)).map((k) => {
      let items = log.items[k];
      if (q) items = items.filter((i) => i.name.toLowerCase().includes(q) || clogTitle(k).toLowerCase().includes(q));
      return [k, items];
    }).filter(([, items]) => items.length);
    body.querySelector('#clog-cats').innerHTML = cats.map(([k, items]) => {
      const all = log.items[k];
      const got = all.filter((i) => i.count > 0).length;
      const shown = showMissing ? items : items.filter((i) => i.count > 0);
      return `<section class="card clog-cat ${got === all.length ? 'complete' : ''}">
        <div class="card-head"><h3>${esc(clogTitle(k))}</h3><span class="small ${got === all.length ? 'up' : 'muted'}">${got} / ${all.length}</span></div>
        <div class="bar"><i style="width:${Math.round((got / all.length) * 100)}%"></i></div>
        <div class="clog-items">${shown.map(itemHtml).join('') || '<span class="muted small">None yet</span>'}</div>
      </section>`;
    }).join('') || '<p class="muted">No matches.</p>';
  };

  const groupStats = CLOG_GROUPS.map(([gk, label]) => {
    const ks = keys.filter((k) => groupOf[k] === gk);
    const items = ks.flatMap((k) => log.items[k]);
    const got = items.filter((i) => i.count > 0).length;
    return { gk, label, got, all: items.length, done: ks.filter((k) => log.items[k].every((i) => i.count > 0)).length, cats: ks.length };
  });
  // Some items sit in more than one category; count each once for the total.
  const uniq = new Map();
  for (const k of keys) for (const i of log.items[k]) uniq.set(i.id ?? i.name, (uniq.get(i.id ?? i.name) || 0) || i.count > 0 ? 1 : 0);
  const totalGot = [...uniq.values()].filter(Boolean).length;
  const totalAll = uniq.size;
  const closest = keys.map((k) => ({ k, items: log.items[k], miss: log.items[k].filter((i) => !(i.count > 0)) }))
    .filter((c) => c.miss.length > 0 && c.miss.length < c.items.length)
    .sort((a, b) => a.miss.length - b.miss.length || b.items.length - a.items.length).slice(0, 8);
  const overviewHtml = `<section class="card">
      <div class="card-head"><h2>Completion</h2><span class="small muted">${fmt(totalGot)} / ${fmt(totalAll)} items · ${totalAll ? Math.round((totalGot / totalAll) * 100) : 0}%</span></div>
      <div class="clog-groups">${groupStats.filter((g) => g.all).map((g) => `<button type="button" class="clog-group" data-g="${g.gk}"><span class="label">${g.label}</span><b>${Math.round((g.got / g.all) * 100)}%</b><div class="bar"><i style="width:${(g.got / g.all) * 100}%"></i></div><span class="small muted">${fmt(g.got)} / ${fmt(g.all)} · ${g.done} of ${g.cats} done</span></button>`).join('')}</div>
    </section>
    ${closest.length ? `<section class="card"><div class="card-head"><h2>Closest to complete</h2><a class="small" href="${link('luck', acc.name)}">Dry calculator →</a></div>
      <div class="clog-close">${closest.map((c) => `<div class="close-cat"><div class="close-head"><b>${esc(clogTitle(c.k))}</b><span class="small muted">${c.miss.length} missing</span></div><div class="clog-items">${c.miss.slice(0, 8).map(itemHtml).join('')}</div></div>`).join('')}</div></section>` : ''}`;

  body.innerHTML = overviewHtml + `
    ${distinctDates > 1 ? `<section class="card"><div class="card-head"><h2>Newest items</h2></div><div class="clog-recent">${recent.slice(0, 12).map((i) => `<div class="recent-item">${itemHtml(i)}<div><b>${esc(i.name)}</b><span class="muted small">${esc(clogTitle(i.cat))} · ${new Date(i.date * 1000).toLocaleDateString()}</span></div></div>`).join('')}</div></section>` : ''}
    <section class="card">
      <div class="card-head"><h2>Full collection log</h2><span class="muted small">Synced through TempleOSRS · ${log.last_changed ? 'last change ' + new Date(log.last_changed * 1000).toLocaleString() : ''}</span></div>
      <div class="toolbar">${segmented('cgroup', CLOG_GROUPS.map(([k, l]) => [k, l]), group)}
        <input type="text" id="clog-search" placeholder="Find an item…" style="max-width:220px">
        <label class="switch"><input type="checkbox" id="clog-missing" ${showMissing ? 'checked' : ''}><span></span> Show missing</label></div>
    </section>
    <div id="clog-cats" class="clog-grid"></div>`;
  body.querySelectorAll('.clog-group').forEach((b) => b.addEventListener('click', () => {
    group = b.dataset.g; sessionStorage.setItem('ost.clogGroup', group);
    body.querySelectorAll('[data-seg="cgroup"] button').forEach((x) => x.classList.toggle('on', x.dataset.v === group));
    draw(); body.querySelector('#clog-cats').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  onSeg(body, 'cgroup', (v) => { group = v; sessionStorage.setItem('ost.clogGroup', v); body.querySelectorAll('[data-seg="cgroup"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); draw(); });
  body.querySelector('#clog-search').addEventListener('input', (e) => { query = e.target.value.trim(); draw(); });
  body.querySelector('#clog-missing').addEventListener('change', (e) => { showMissing = e.target.checked; localStorage.setItem('ost.clogMissing', showMissing ? 'on' : 'off'); draw(); });
  draw();
}

// ---- Pets ---------------------------------------------------------------
let publicPets = null;
async function loadPublicPets() {
  if (publicPets) return publicPets;
  try { publicPets = await (await fetch(`pets.json?v=${Date.now()}`)).json(); } catch { publicPets = {}; }
  return publicPets;
}
const localPetsKey = (name) => `ost.pets.${slug(name)}`;

async function renderPets(el, acc) {
  const pub = (await loadPublicPets())[acc.name] || (await loadPublicPets())[slug(acc.name)] || [];
  const local = JSON.parse(localStorage.getItem(localPetsKey(acc.name)) || 'null');
  // Synced collection log knows which pets you have.
  const log = await loadClog(acc.name);
  const logPets = log?.items?.all_pets || null;
  const extra = (logPets || []).filter((i) => !PETS.some((p) => p.name.toLowerCase() === i.name.toLowerCase())).map((i) => ({ name: i.name, source: 'Collection log', keys: [], rate: null }));
  const ALL_PETS = [...PETS, ...extra];
  const fromLog = logPets ? ALL_PETS.filter((p) => logPets.some((i) => i.count > 0 && i.name.toLowerCase() === p.name.toLowerCase())).map((p) => p.name) : null;
  let owned = new Set(fromLog ?? local ?? pub);
  let filter = 'all';

  const draw = () => {
    const list = ALL_PETS.filter((p) => filter === 'all' || (filter === 'owned' ? owned.has(p.name) : !owned.has(p.name)));
    el.querySelector('#pet-count').textContent = `${owned.size} / ${ALL_PETS.length}`;
    el.querySelector('#pet-list').innerHTML = list.map((p) => {
      const kc = petKc(p, acc.latest.a);
      const chance = chanceByNow(p.rate, kc);
      const has = owned.has(p.name);
      let dry = '';
      if (!has && chance != null && kc > 0) dry = `<span class="small ${chance > 0.5 ? 'down' : 'muted'}">${Math.round(chance * 100)}% would have it by now</span>`;
      return `<label class="pet card ${has ? 'owned' : ''}">
        <input type="checkbox" data-pet="${esc(p.name)}" ${has ? 'checked' : ''} ${fromLog ? 'disabled' : ''}>
        <span class="pet-icon">${icon('pet_' + slug(p.name))}</span>
        <div class="pet-body"><b>${esc(p.name)}</b><span class="muted small">${esc(p.source)}${p.rate ? ` · 1/${fmt(p.rate)}` : ''}</span>
        ${kc != null ? `<span class="small">${fmt(kc)} kc</span>` : ''}${dry}</div>
      </label>`;
    }).join('');
  };

  el.innerHTML = header(acc) + `
    <section class="card"><div class="card-head"><h2>Pets <span class="muted" id="pet-count"></span></h2>${segmented('pfilter', [['all', 'All'], ['owned', 'Owned'], ['missing', 'Missing']], filter)}</div>
    ${fromLog ? '<p class="muted small">Filled in from your synced collection log.</p>' : `<p class="muted small">Pets aren't on the Hiscores, so tick the ones you have (or sync your collection log with the Temple OSRS RuneLite plugin to fill this in). Ticks save in this browser. To show them to everyone, use “Publish” and paste into <code>pets.json</code> on GitHub.</p>
    <div class="toolbar"><button class="btn" id="pet-publish">Publish to site</button>${local ? '<button class="btn ghost" id="pet-reset">Reset to published</button>' : ''}</div>`}
    <div id="pet-list" class="pet-grid"></div></section>`;

  onSeg(el, 'pfilter', (v) => { filter = v; el.querySelectorAll('[data-seg="pfilter"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); draw(); });
  el.querySelector('#pet-list').addEventListener('change', (e) => {
    const n = e.target.dataset.pet;
    if (!n) return;
    if (e.target.checked) owned.add(n); else owned.delete(n);
    localStorage.setItem(localPetsKey(acc.name), JSON.stringify([...owned]));
    draw();
  });
  el.querySelector('#pet-publish')?.addEventListener('click', async () => {
    const all = { ...(await loadPublicPets()), [acc.name]: [...owned].sort() };
    await navigator.clipboard?.writeText(JSON.stringify(all, null, 2) + '\n');
    window.open(`https://github.com/${REPO}/edit/main/pets.json`, '_blank', 'noopener');
    toast('Copied. Paste it over the file on GitHub and commit.');
  });
  el.querySelector('#pet-reset')?.addEventListener('click', () => { localStorage.removeItem(localPetsKey(acc.name)); owned = new Set(pub); route(); });
  draw();
}

// ---- Watchlist ----------------------------------------------------------
async function renderWatchlist(el) {
  const players = state.index?.players || [];
  el.innerHTML = `<section class="card"><div class="card-head"><h2>Tracked accounts</h2><a class="small" href="https://github.com/${REPO}/edit/main/accounts.json" target="_blank" rel="noopener">Edit watchlist on GitHub →</a></div>
    <p class="muted small">These accounts are checked every 2 hours and build a gains history.</p><div id="wl" class="watch-grid"></div></section>`;
  const wl = el.querySelector('#wl');
  if (!players.length) { wl.innerHTML = '<p class="muted">No tracked accounts yet.</p>'; return; }
  wl.innerHTML = players.map((p) => `<a class="card watch" href="${link('dashboard', p.name)}" data-name="${esc(p.name)}"><div><b>${p.main ? '★ ' : ''}${esc(p.name)}</b> ${typeBadge(p.type)}</div><div class="watch-stats muted small">Loading…</div></a>`).join('');
  for (const p of players) {
    const data = await loadPlayer(p.name);
    const card = wl.querySelector(`[data-name="${CSS.escape(p.name)}"] .watch-stats`);
    if (!data?.snapshots.length) { card.textContent = 'No data yet'; continue; }
    const view = rankView(data.type, data.snapshots);
    const latest = view.snapshots[view.snapshots.length - 1];
    const d = gainsForPeriod(view.snapshots, 'day').skills.overall;
    card.innerHTML = `Total ${fmt(latest.s.overall?.[1])} · ${short(latest.s.overall?.[2])} xp · <span class="${trendClass(d?.xp)}">${signed(d?.xp, { compact: true })} today</span> · ${latest.s.overall?.[0] ? `${view.rankShort === 'Rank' ? '' : view.rankShort + ' '}#${short(latest.s.overall[0])}` : ''} ${rankChange(d?.rank)}`;
  }
}

// ---- Saved accounts -----------------------------------------------------
async function renderSaved(el) {
  const tracked = new Set((state.index?.players || []).map((p) => slug(p.name)));
  const list = getSaved().sort((a, b) => (b.pinned - a.pinned) || b.lastViewed.localeCompare(a.lastViewed));
  el.innerHTML = `<section class="card"><div class="card-head"><h2>Saved accounts</h2><span class="muted small">${list.length} saved in this browser</span></div>
    <p class="muted small">Everyone you search for lands here. Pin your favourites. To record gains for one, add it to the watchlist.</p>
    ${list.length ? `<table class="tbl"><thead><tr><th></th><th>Name</th><th>Type</th><th>Last viewed</th><th></th></tr></thead><tbody>${list.map((s) => `
      <tr><td><button class="icon-btn ${s.pinned ? 'on' : ''}" data-pin="${esc(s.name)}" title="${s.pinned ? 'Unpin' : 'Pin'}">${s.pinned ? '★' : '☆'}</button></td>
      <td><a href="${link('dashboard', s.name)}">${esc(s.name)}</a></td><td>${typeBadge(s.type)}</td><td class="muted small">${timeAgo(s.lastViewed)}</td>
      <td class="actions">${tracked.has(slug(s.name)) ? '<span class="muted small">Tracked</span>' : `<button class="btn ghost small" data-track="${esc(s.name)}">Track</button>`}<button class="icon-btn" data-rm="${esc(s.name)}" title="Remove">✕</button></td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">Nothing saved yet. Use the search box at the top to look someone up.</p>'}</section>`;
  el.querySelector('section').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pin) { togglePin(b.dataset.pin); renderSaved(el); }
    if (b.dataset.rm) { removeSaved(b.dataset.rm); renderSaved(el); renderPicker(parseRoute().name); }
    if (b.dataset.track) {
      const acc = await loadAccounts();
      if (!acc.watchlist.some((n) => slug(n) === slug(b.dataset.track))) acc.watchlist.push(b.dataset.track);
      await navigator.clipboard?.writeText(JSON.stringify(acc, null, 2) + '\n');
      window.open(`https://github.com/${REPO}/edit/main/accounts.json`, '_blank', 'noopener');
      toast('Copied the new watchlist. Paste it over the file on GitHub and commit.');
    }
  });
}

// ---- Toast --------------------------------------------------------------
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 5000);
}

// ---- Boot ---------------------------------------------------------------
async function boot() {
  initTheme();
  document.getElementById('mode-toggle').addEventListener('click', () => { toggleMode(); if (parseRoute().page === 'theme') route(); });
  let manifest;
  [state.accounts, state.index, manifest] = await Promise.all([
    loadAccounts(), loadIndex(),
    fetch('data/icons/manifest.json').then((r) => (r.ok ? r.json() : { icons: {} })).catch(() => ({ icons: {} })),
  ]);
  setIcons(Object.keys(manifest.icons || {}));

  document.getElementById('search').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = e.target.elements.q;
    const name = input.value.trim();
    if (!name) return;
    input.blur();
    state.current = null;
    location.hash = link('dashboard', name);
    try {
      const acc = await getAccount(name);
      rememberSearch(acc.name, acc.type);
      renderPicker(acc.name);
      input.value = '';
    } catch { /* route() shows the error */ }
  });
  document.getElementById('picker').addEventListener('change', (e) => {
    const { page } = parseRoute();
    location.hash = link(PAGES[page] ? page : 'dashboard', e.target.value);
  });
  window.addEventListener('hashchange', () => {
    const { name } = parseRoute();
    if (state.current && name && slug(state.current.name) !== slug(name)) state.current = null;
    route();
  });
  route();
}

boot();
