// Display helpers: numbers, names, categories, icons.

import { wikiUrl } from '../lib/wiki.js';

export const fmt = (n) => (n == null ? '–' : Number(n).toLocaleString('en-US'));

export function short(n) {
  if (n == null) return '–';
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return n.toLocaleString('en-US');
}

// "+1,234" / "−56" / "0"
export function signed(n, { compact = false } = {}) {
  if (n == null) return '–';
  if (n === 0) return '0';
  const body = compact ? short(Math.abs(n)) : Math.abs(n).toLocaleString('en-US');
  return (n > 0 ? '+' : '−') + body;
}

export const trendClass = (n) => (n == null || n === 0 ? 'flat' : n > 0 ? 'up' : 'down');

// Rank change as arrows: positive = places gained.
export function rankChange(n) {
  if (n == null || n === 0) return `<span class="flat">–</span>`;
  return `<span class="${n > 0 ? 'up' : 'down'}" title="${n > 0 ? 'Gained' : 'Lost'} ${Math.abs(n).toLocaleString('en-US')} rank${Math.abs(n) === 1 ? '' : 's'}">${n > 0 ? '▲ +' : '▼ −'}${Math.abs(n).toLocaleString('en-US')}</span>`;
}

export function titleize(key) {
  const upper = new Set(['lms', 'pvp']);
  const lower = new Set(['of', 'the', 'and']);
  return key.split('_').filter(Boolean).map((w, i) =>
    upper.has(w) ? w.toUpperCase() : i > 0 && lower.has(w) ? w : w[0].toUpperCase() + w.slice(1),
  ).join(' ');
}

export function displayName(key, names = {}) {
  return names[key] || titleize(key);
}

// Name that opens its OSRS Wiki page in a new tab. `label` overrides the text.
export function wikiLink(key, names = {}, label = null) {
  const name = displayName(key, names);
  return `<a class="wiki" href="${esc(wikiUrl(key, name))}" target="_blank" rel="noopener" title="${esc(name)} on the OSRS Wiki">${esc(label ?? name)}</a>`;
}

export const SKILL_ICONS = {
  overall: '📊', attack: '⚔️', defence: '🛡️', strength: '💪', hitpoints: '❤️',
  ranged: '🏹', prayer: '✨', magic: '🔮', cooking: '🍲', woodcutting: '🪓',
  fletching: '🪶', fishing: '🎣', firemaking: '🔥', crafting: '🧵', smithing: '🔨',
  mining: '⛏️', herblore: '🌿', agility: '🏃', thieving: '🗝️', slayer: '💀',
  farming: '🌱', runecraft: '🌀', hunter: '🐾', construction: '🏠', sailing: '⛵',
};

// Wiki icons downloaded by scripts/fetch-icons.mjs; emoji when there isn't one.
let ICONS = new Set();
export function setIcons(keys) { ICONS = new Set(keys); }
export function icon(key) {
  if (ICONS.has(key)) return `<img class="ico" src="data/icons/${key}.png" alt="" loading="lazy">`;
  return SKILL_ICONS[key] ? `<span class="ico ico-emoji">${SKILL_ICONS[key]}</span>` : '';
}

const NOT_BOSSES = new Set([
  'league_points', 'deadman_points', 'bounty_hunter_hunter', 'bounty_hunter_rogue',
  'bounty_hunter_legacy_hunter', 'bounty_hunter_legacy_rogue', 'lms_rank', 'pvp_arena_rank',
  'soul_wars_zeal', 'rifts_closed', 'colosseum_glory', 'collections_logged',
  'grid_points',
]);

export function categoryOf(key) {
  if (key.startsWith('clue_scrolls_')) return 'clue';
  if (key === 'collections_logged') return 'collection';
  if (NOT_BOSSES.has(key)) return 'activity';
  return 'boss';
}

export const CLUE_ORDER = ['all', 'beginner', 'easy', 'medium', 'hard', 'elite', 'master'];

export const TYPE_BADGE = {
  regular: { label: 'Regular', cls: 'regular' },
  ironman: { label: 'Ironman', cls: 'ironman' },
  ironman_ex_hardcore: { label: 'Ironman (ex-HC)', cls: 'ironman' },
  hardcore: { label: 'Hardcore', cls: 'hardcore' },
  ultimate: { label: 'Ultimate', cls: 'ultimate' },
  deironed: { label: 'De-ironed', cls: 'regular' },
  unknown: { label: 'Unknown', cls: 'regular' },
};

export function typeBadge(type) {
  const b = TYPE_BADGE[type] || TYPE_BADGE.unknown;
  const helmet = ['ironman', 'hardcore', 'ultimate'].includes(b.cls) && ICONS.has(`type_${b.cls}`)
    ? `<img class="ico helmet" src="data/icons/type_${b.cls}.png" alt="">` : '';
  return `<span class="badge badge-${b.cls}">${helmet}${b.label}</span>`;
}

export function timeAgo(iso) {
  if (!iso) return 'never';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
