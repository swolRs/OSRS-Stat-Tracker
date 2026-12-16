// The Theme page: presets, every colour, fonts, shapes, saved skins, import/export.

import { PRESETS, COLOR_FIELDS, FONTS, loadTheme, saveTheme, applyTheme, getSkins, saveSkin, deleteSkin } from './theme.js';
import { esc } from './format.js';

let theme;

export function initTheme() {
  theme = loadTheme();
  applyTheme(theme);
}

function commit() {
  applyTheme(theme);
  saveTheme(theme);
}

// Header button: flip between the last dark and last light theme used.
export function toggleMode() {
  const other = theme.mode === 'dark' ? 'light' : 'dark';
  localStorage.setItem(`ost.last.${theme.mode}`, JSON.stringify(theme));
  let next = null;
  try { next = JSON.parse(localStorage.getItem(`ost.last.${other}`)); } catch { /* none */ }
  theme = next?.colors ? next : structuredClone(other === 'light' ? PRESETS.daylight : PRESETS.midnight);
  commit();
}

const swatches = (t) => ['bg', 'surface', 'accent', 'accent2', 'up', 'down'].map((k) => `<i style="background:${t.colors[k]}"></i>`).join('');

export function renderTheme(el) {
  const skins = getSkins();
  const select = (key, options) => `<select data-key="${key}">${options.map(([v, l]) => `<option value="${v}" ${String(theme[key]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const fontOptions = Object.entries(FONTS).map(([k, f]) => [k, f.label]);

  el.innerHTML = `
  <section class="card"><div class="card-head"><h2>Skins</h2><span class="muted small">Click to apply</span></div>
    <div class="preset-grid">
      ${Object.entries(PRESETS).map(([k, p]) => `<button class="preset" data-preset="${k}" style="background:${p.colors.bg};color:${p.colors.text};border-color:${p.colors.border}"><span class="sw">${swatches(p)}</span><b>${p.name}</b><span class="small" style="color:${p.colors.muted}">${p.mode}</span></button>`).join('')}
      ${Object.entries(skins).map(([k, p]) => `<div class="preset custom" style="background:${p.colors.bg};color:${p.colors.text};border-color:${p.colors.border}"><button class="preset-apply" data-skin="${esc(k)}"><span class="sw">${swatches(p)}</span><b>${esc(k)}</b><span class="small" style="color:${p.colors.muted}">your skin</span></button><button class="icon-btn" data-delskin="${esc(k)}" title="Delete">✕</button></div>`).join('')}
    </div>
  </section>

  <div class="grid-2">
    <section class="card"><div class="card-head"><h2>Colours</h2>
      <label class="switch"><input type="checkbox" data-key="mode" ${theme.mode === 'dark' ? 'checked' : ''}><span></span> Dark mode</label></div>
      <div class="color-grid">${COLOR_FIELDS.map(([k, label]) => `<label class="color-field"><input type="color" data-color="${k}" value="${theme.colors[k]}"><span>${label}</span><code>${theme.colors[k]}</code></label>`).join('')}</div>
    </section>

    <section class="card"><div class="card-head"><h2>Style</h2></div>
      <div class="form-grid">
        <label>Body font ${select('font', fontOptions)}</label>
        <label>Heading font ${select('headingFont', fontOptions)}</label>
        <label>Text size <span class="range"><input type="range" min="12" max="20" step="1" data-key="fontSize" value="${theme.fontSize}"><output>${theme.fontSize}px</output></span></label>
        <label>Corner roundness <span class="range"><input type="range" min="0" max="24" step="1" data-key="radius" value="${theme.radius}"><output>${theme.radius}px</output></span></label>
        <label>Spacing ${select('density', [['compact', 'Compact'], ['comfortable', 'Comfortable'], ['spacious', 'Spacious']])}</label>
        <label>Card style ${select('cardStyle', [['bordered', 'Bordered'], ['flat', 'Flat'], ['raised', 'Raised'], ['glass', 'Glass'], ['warfront', 'Battle-worn'], ['outline', 'Outline only']])}</label>
        <label>Shadows ${select('shadow', [['none', 'None'], ['soft', 'Soft'], ['strong', 'Strong']])}</label>
        <label>Background ${select('fx', [['none', 'Plain'], ['warfront', 'Warfront: burning city (animated)'], ['concrete', 'Bunker: broken concrete (animated)']])}</label>
        <label class="switch"><input type="checkbox" data-key="animations" ${theme.animations ? 'checked' : ''}><span></span> Animations</label>
      </div>
    </section>
  </div>

  <section class="card"><div class="card-head"><h2>Save and share</h2></div>
    <div class="toolbar">
      <input type="text" id="skin-name" placeholder="Name this skin" maxlength="30">
      <button class="btn" id="save-skin">Save skin</button>
      <button class="btn ghost" id="export">Copy theme code</button>
      <button class="btn ghost" id="import">Paste theme code</button>
      <button class="btn ghost" id="reset">Reset to default</button>
    </div>
    <textarea id="theme-code" rows="3" placeholder="Theme code appears here, or paste one and press “Paste theme code”." spellcheck="false"></textarea>
  </section>

  <section class="card preview"><div class="card-head"><h2>Preview</h2></div>
    <p>Body text in your chosen font. <span class="muted">Secondary text.</span> <a href="#/theme">A link</a>.</p>
    <p><span class="up">▲ 1,204 ranks</span> · <span class="down">▼ 87 ranks</span> · <span class="badge badge-ironman">Ironman</span> <span class="badge badge-hardcore">Hardcore</span> <span class="badge badge-ultimate">Ultimate</span></p>
    <div class="bar"><i style="width:64%"></i></div>
  </section>`;

  el.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => { theme = structuredClone(PRESETS[b.dataset.preset]); commit(); renderTheme(el); }));
  el.querySelectorAll('[data-skin]').forEach((b) => b.addEventListener('click', () => { theme = structuredClone(skins[b.dataset.skin]); commit(); renderTheme(el); }));
  el.querySelectorAll('[data-delskin]').forEach((b) => b.addEventListener('click', () => { deleteSkin(b.dataset.delskin); renderTheme(el); }));

  el.querySelectorAll('[data-color]').forEach((inp) => inp.addEventListener('input', () => {
    theme.colors[inp.dataset.color] = inp.value;
    inp.parentElement.querySelector('code').textContent = inp.value;
    commit();
  }));
  el.querySelectorAll('[data-key]').forEach((inp) => inp.addEventListener('input', () => {
    const k = inp.dataset.key;
    if (k === 'mode') theme.mode = inp.checked ? 'dark' : 'light';
    else if (inp.type === 'checkbox') theme[k] = inp.checked;
    else if (inp.type === 'range') { theme[k] = +inp.value; inp.nextElementSibling.textContent = `${inp.value}px`; }
    else theme[k] = inp.value;
    commit();
  }));

  const code = el.querySelector('#theme-code');
  el.querySelector('#save-skin').addEventListener('click', () => {
    const name = el.querySelector('#skin-name').value.trim();
    if (!name) { el.querySelector('#skin-name').focus(); return; }
    saveSkin(name, theme);
    renderTheme(el);
  });
  el.querySelector('#export').addEventListener('click', async () => {
    code.value = btoa(unescape(encodeURIComponent(JSON.stringify(theme))));
    code.select();
    await navigator.clipboard?.writeText(code.value);
  });
  el.querySelector('#import').addEventListener('click', () => {
    try {
      const t = JSON.parse(decodeURIComponent(escape(atob(code.value.trim()))));
      if (!t.colors) throw new Error();
      theme = { ...PRESETS.midnight, ...t, colors: { ...PRESETS.midnight.colors, ...t.colors } };
      commit();
      renderTheme(el);
    } catch { code.value = 'That theme code did not work. Check it was copied whole.'; }
  });
  el.querySelector('#reset').addEventListener('click', () => { theme = structuredClone(PRESETS.midnight); commit(); renderTheme(el); });
}
