// Themes ("skins"). Every value is a CSS variable, so the whole app restyles
// from one object. The chosen theme and saved custom skins live in localStorage.

import { setFx } from './fx.js';

export const COLOR_FIELDS = [
  ['bg', 'Page background'], ['surface', 'Card background'], ['surface2', 'Raised / hover'],
  ['border', 'Borders'], ['text', 'Main text'], ['muted', 'Secondary text'],
  ['accent', 'Accent'], ['accent2', 'Second accent'], ['up', 'Gains / rank up'], ['down', 'Losses / rank down'],
  ['c1', 'Chart 1'], ['c2', 'Chart 2'], ['c3', 'Chart 3'], ['c4', 'Chart 4'], ['c5', 'Chart 5'], ['c6', 'Chart "other"'],
];

export const FONTS = {
  system: { label: 'System', css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  inter: { label: 'Inter', css: "'Inter', system-ui, sans-serif", google: 'Inter:wght@400;600;700' },
  rubik: { label: 'Rubik', css: "'Rubik', system-ui, sans-serif", google: 'Rubik:wght@400;600;700' },
  cinzel: { label: 'Cinzel (fantasy)', css: "'Cinzel', Georgia, serif", google: 'Cinzel:wght@400;600;700' },
  merriweather: { label: 'Merriweather (serif)', css: "'Merriweather', Georgia, serif", google: 'Merriweather:wght@400;700' },
  vt323: { label: 'VT323 (retro)', css: "'VT323', monospace", google: 'VT323' },
  oswald: { label: 'Oswald (military)', css: "'Oswald', 'Arial Narrow', sans-serif", google: 'Oswald:wght@400;600;700' },
  stencil: { label: 'Stardos Stencil', css: "'Stardos Stencil', 'Arial Narrow', sans-serif", google: 'Stardos+Stencil:wght@400;700' },
  pixel: { label: 'Silkscreen (pixel)', css: "'Silkscreen', monospace", google: 'Silkscreen:wght@400;700' },
  mono: { label: 'JetBrains Mono', css: "'JetBrains Mono', ui-monospace, monospace", google: 'JetBrains+Mono:wght@400;700' },
};

const base = {
  font: 'system', headingFont: 'system', fontSize: 15, radius: 10, density: 'comfortable',
  cardStyle: 'bordered', shadow: 'soft', numberStyle: 'full', animations: true, fx: 'none',
};

export const PRESETS = {
  midnight: { ...base, name: 'Midnight', mode: 'dark', colors: { bg: '#0f1117', surface: '#171a23', surface2: '#202431', border: '#2a2f3d', text: '#e7e9ee', muted: '#8b92a5', accent: '#f5b942', accent2: '#5aa9ff', up: '#3ecf8e', down: '#f0616d', c1: '#f5b942', c2: '#5aa9ff', c3: '#3ecf8e', c4: '#c879ff', c5: '#ff8a4c', c6: '#4b5163' } },
  daylight: { ...base, name: 'Daylight', mode: 'light', colors: { bg: '#f4f5f8', surface: '#ffffff', surface2: '#eef0f4', border: '#dde1e8', text: '#1b1f2a', muted: '#646b7d', accent: '#c4810c', accent2: '#2167d1', up: '#138a5a', down: '#cc2f3d', c1: '#d98e0b', c2: '#2167d1', c3: '#17a06a', c4: '#8a4fd6', c5: '#e0662a', c6: '#c3c8d2' } },
  parchment: { ...base, name: 'Parchment', mode: 'light', font: 'merriweather', headingFont: 'cinzel', cardStyle: 'bordered', colors: { bg: '#e9dcc0', surface: '#f4ead3', surface2: '#e6d6b4', border: '#b79e72', text: '#3a2a14', muted: '#7a6440', accent: '#8a1c1c', accent2: '#2f5d3a', up: '#2f7a3a', down: '#a3261f', c1: '#8a1c1c', c2: '#2f5d3a', c3: '#b8860b', c4: '#4b3a8a', c5: '#a0522d', c6: '#c7b38a' } },
  steel: { ...base, name: 'Iron Steel', mode: 'dark', headingFont: 'rubik', font: 'rubik', colors: { bg: '#121416', surface: '#1b1e22', surface2: '#25292e', border: '#363b42', text: '#e2e5e9', muted: '#8f98a3', accent: '#a7b4c2', accent2: '#6fb3d2', up: '#5cd6a0', down: '#ef6b6b', c1: '#a7b4c2', c2: '#6fb3d2', c3: '#5cd6a0', c4: '#d6a35c', c5: '#b48ce0', c6: '#3e444c' } },
  hardcore: { ...base, name: 'Hardcore', mode: 'dark', colors: { bg: '#140c0d', surface: '#1e1214', surface2: '#2a181b', border: '#3d2226', text: '#f2e4e4', muted: '#a68a8d', accent: '#e0403d', accent2: '#f0a04b', up: '#56d08a', down: '#ff5f5f', c1: '#e0403d', c2: '#f0a04b', c3: '#56d08a', c4: '#d07bd6', c5: '#6fa8ff', c6: '#4a2a2e' } },
  abyss: { ...base, name: 'Abyss', mode: 'dark', cardStyle: 'glass', colors: { bg: '#0d0a17', surface: '#171127', surface2: '#221a38', border: '#33284f', text: '#ece6ff', muted: '#9a8fbf', accent: '#a374ff', accent2: '#ff6fb5', up: '#4be0a8', down: '#ff6b81', c1: '#a374ff', c2: '#ff6fb5', c3: '#4be0a8', c4: '#ffd166', c5: '#5ec8ff', c6: '#3b3157' } },
  gilded: { ...base, name: 'Gilded', mode: 'dark', headingFont: 'cinzel', colors: { bg: '#0b0b0b', surface: '#151412', surface2: '#1f1d19', border: '#3a3326', text: '#f3ead6', muted: '#a89b7c', accent: '#d4af37', accent2: '#e8d48b', up: '#7fd18b', down: '#e06c5f', c1: '#d4af37', c2: '#e8d48b', c3: '#7fd18b', c4: '#b0855b', c5: '#8fb3d9', c6: '#3a3326' } },
  retro: { ...base, name: 'Retro Terminal', mode: 'dark', font: 'vt323', headingFont: 'pixel', fontSize: 18, radius: 0, cardStyle: 'bordered', shadow: 'none', colors: { bg: '#050805', surface: '#0a110a', surface2: '#112011', border: '#1f4d1f', text: '#7dff7d', muted: '#3fae3f', accent: '#b6ff4a', accent2: '#4affd2', up: '#7dff7d', down: '#ff5a5a', c1: '#7dff7d', c2: '#b6ff4a', c3: '#4affd2', c4: '#ffd84a', c5: '#ff9a4a', c6: '#1f4d1f' } },
  warfront: { ...base, name: 'Warfront', mode: 'dark', fx: 'warfront', font: 'system', headingFont: 'oswald', radius: 4, cardStyle: 'warfront', shadow: 'strong', colors: { bg: '#0c0807', surface: '#17100e', surface2: '#241815', border: '#4a2a20', text: '#efe3d3', muted: '#a8907c', accent: '#d8462a', accent2: '#e8a95a', up: '#8fc46a', down: '#ff5a4a', c1: '#d8462a', c2: '#e8a95a', c3: '#8fc46a', c4: '#c9b48a', c5: '#7fa3c4', c6: '#4a2a20' } },
  bunker: { ...base, name: 'Bunker', mode: 'dark', fx: 'concrete', font: 'system', headingFont: 'stencil', radius: 2, cardStyle: 'warfront', shadow: 'strong', colors: { bg: '#0d0c0b', surface: '#181614', surface2: '#24211e', border: '#3d3833', text: '#ece6dc', muted: '#a39a8c', accent: '#e08a3c', accent2: '#c9b48a', up: '#9cc46a', down: '#ff6a55', c1: '#e08a3c', c2: '#c9b48a', c3: '#9cc46a', c4: '#7fa3c4', c5: '#d06a5a', c6: '#3d3833' } },
  snow: { ...base, name: 'Ultimate Snow', mode: 'light', cardStyle: 'flat', shadow: 'none', colors: { bg: '#ffffff', surface: '#f7f7f8', surface2: '#ececef', border: '#e2e2e6', text: '#111111', muted: '#6b6b72', accent: '#111111', accent2: '#7a7a85', up: '#0f8a4f', down: '#c62a2a', c1: '#111111', c2: '#5c5c66', c3: '#9a9aa3', c4: '#0f8a4f', c5: '#c62a2a', c6: '#d9d9de' } },
};

const KEY = 'ost.theme';
const SKINS_KEY = 'ost.skins';

export function loadTheme() {
  try {
    const t = JSON.parse(localStorage.getItem(KEY));
    if (t?.colors) return { ...PRESETS.midnight, ...t, colors: { ...PRESETS.midnight.colors, ...t.colors } };
  } catch { /* fall through */ }
  const prefersLight = window.matchMedia?.('(prefers-color-scheme: light)').matches;
  return structuredClone(prefersLight ? PRESETS.daylight : PRESETS.midnight);
}

export function saveTheme(t) {
  localStorage.setItem(KEY, JSON.stringify(t));
}

export function getSkins() {
  try { return JSON.parse(localStorage.getItem(SKINS_KEY)) || {}; } catch { return {}; }
}

export function saveSkin(name, t) {
  const skins = getSkins();
  skins[name] = { ...t, name };
  localStorage.setItem(SKINS_KEY, JSON.stringify(skins));
}

export function deleteSkin(name) {
  const skins = getSkins();
  delete skins[name];
  localStorage.setItem(SKINS_KEY, JSON.stringify(skins));
}

const loadedFonts = new Set();
function ensureFont(id) {
  const f = FONTS[id];
  if (!f?.google || loadedFonts.has(id)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
  document.head.appendChild(link);
  loadedFonts.add(id);
}

const DENSITY = { compact: 0.7, comfortable: 1, spacious: 1.35 };
const SHADOWS = {
  none: 'none',
  soft: '0 1px 2px rgba(0,0,0,.12), 0 4px 14px rgba(0,0,0,.10)',
  strong: '0 2px 4px rgba(0,0,0,.25), 0 10px 30px rgba(0,0,0,.25)',
};

export function applyTheme(t) {
  const r = document.documentElement.style;
  for (const [k, v] of Object.entries(t.colors)) r.setProperty(`--${k}`, v);
  ensureFont(t.font);
  ensureFont(t.headingFont);
  r.setProperty('--font', FONTS[t.font]?.css || FONTS.system.css);
  r.setProperty('--heading-font', FONTS[t.headingFont]?.css || FONTS.system.css);
  r.setProperty('--font-size', `${t.fontSize}px`);
  r.setProperty('--radius', `${t.radius}px`);
  r.setProperty('--space', String(DENSITY[t.density] ?? 1));
  r.setProperty('--shadow', SHADOWS[t.shadow] ?? SHADOWS.soft);
  const root = document.documentElement;
  root.dataset.mode = t.mode;
  root.dataset.card = t.cardStyle;
  root.dataset.anim = t.animations ? 'on' : 'off';
  root.dataset.fx = t.fx || 'none';
  setFx(t.fx, t.animations, t.colors.accent);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.colors.bg);
}
