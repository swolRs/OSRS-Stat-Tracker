// Animated page backgrounds. "warfront": a burning, ruined skyline at dusk with
// drifting smoke, rising embers, searchlights, distant flashes and film grain.
// One fixed canvas behind the page, drawn at low resolution and ~30 fps, paused
// when the tab is hidden; a single still frame when animations are off or the
// device asks for reduced motion.

let state = null;

export function setFx(name, animate = true, accent = null) {
  const want = name === 'warfront' ? 'warfront' : null;
  if (!want || document.body?.classList.contains('map-page')) { stop(); return; }
  const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const moving = animate && !reduce;
  if (state) { state.moving = moving; if (moving) loop(); else drawFrame(performance.now()); }
  else start(moving);
  state.canvas.style.filter = tintFilter(accent);
}

// The scene is painted in fire reds (hue ~10°). Rather than repaint it, shift
// it towards the theme's accent colour with a CSS filter: a blue accent gives
// a cold blue night, green a toxic haze, a grey accent a black-and-white film.
const SCENE_HUE = 10;
export function tintFilter(accent) {
  const m = /^#?([0-9a-f]{6})$/i.exec(accent || '');
  if (!m) return '';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  let rot = ((h - SCENE_HUE + 540) % 360) - 180;
  if (Math.abs(rot) < 6) rot = 0;
  const satAmt = Math.min(1.2, Math.max(0, sat / 0.68));
  const parts = [];
  if (rot) parts.push(`hue-rotate(${Math.round(rot)}deg)`);
  if (Math.abs(satAmt - 1) > 0.08) parts.push(`saturate(${satAmt.toFixed(2)})`);
  return parts.join(' ');
}

function stop() {
  if (!state) return;
  cancelAnimationFrame(state.raf);
  window.removeEventListener('resize', state.onResize);
  document.removeEventListener('visibilitychange', state.onVis);
  state.wrap.remove();
  state = null;
}

function start(moving) {
  const wrap = document.createElement('div');
  wrap.className = 'fx-layer';
  wrap.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  wrap.appendChild(canvas);
  const vignette = document.createElement('div');
  vignette.className = 'fx-vignette';
  wrap.appendChild(vignette);
  document.body.prepend(wrap);

  state = { wrap, canvas, ctx: canvas.getContext('2d'), moving, raf: 0, last: 0, t0: performance.now() };
  state.onResize = () => { build(); drawFrame(performance.now()); };
  state.onVis = () => { if (document.hidden) cancelAnimationFrame(state.raf); else if (state.moving) loop(); };
  window.addEventListener('resize', state.onResize);
  document.addEventListener('visibilitychange', state.onVis);
  build();
  if (moving) loop(); else drawFrame(performance.now());
}

// Seeded random so the skyline doesn't change between reloads.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function off(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

function build() {
  const vw = window.innerWidth, vh = window.innerHeight;
  // Soft scene, so a low-res buffer upscaled by CSS is fine and cheap.
  const scale = Math.min(1, 900 / vw, 900 / vh) * Math.min(window.devicePixelRatio || 1, 1.25);
  const W = Math.round(vw * scale), H = Math.round(vh * scale);
  const { canvas } = state;
  canvas.width = W; canvas.height = H;
  state.W = W; state.H = H;
  state.horizon = H * 0.84;

  state.sky = skyLayer(W, H);
  state.far = skyline(W, H, 11, H * 0.80, H * 0.17, '#2a120d', 0.5);
  state.near = skyline(W, H, 7, H * 0.88, H * 0.22, '#060303', 1);
  state.smoke = [smokeSprite(260, 3), smokeSprite(260, 9), smokeSprite(260, 21)];
  state.grain = [0, 1, 2, 3].map((i) => grainTile(128, i));

  const r = rng(42);
  const n = Math.round(Math.min(70, (W * H) / 6000));
  state.embers = Array.from({ length: n }, () => ember(r, W, H, true));
  state.puffs = Array.from({ length: 9 }, (_, i) => ({
    x: r() * W * 1.4 - W * 0.2, y: H * (0.3 + r() * 0.5), s: (0.9 + r() * 1.6) * Math.max(W, H) / 520,
    v: (4 + r() * 8) * (W / 900), k: i % 3, a: 0.35 + r() * 0.25,
  }));
  state.beams = [{ x: W * 0.22, a: -0.35, sp: 0.07, ph: 0 }, { x: W * 0.74, a: 0.3, sp: 0.05, ph: 2 }];
  state.fires = Array.from({ length: 4 }, () => ({ x: W * (0.08 + r() * 0.84), r: Math.max(W, H) * (0.12 + r() * 0.12), f: 2 + r() * 3, ph: r() * 6 }));
  state.flash = { t: 0, x: 0, next: 2 };
  state.rand = r;
}

function ember(r, W, H, scatter) {
  return {
    x: r() * W, y: scatter ? r() * H : H * (0.75 + r() * 0.3),
    vy: (10 + r() * 28) * (H / 800), sway: 6 + r() * 16, ph: r() * 6.28, f: 0.6 + r() * 2,
    size: 0.6 + r() * 1.6, life: 0.4 + r() * 0.6, hot: r(),
  };
}

function skyLayer(W, H) {
  const c = off(W, H), g = c.getContext('2d');
  const lin = g.createLinearGradient(0, 0, 0, H);
  lin.addColorStop(0, '#070404');
  lin.addColorStop(0.35, '#1c0907');
  lin.addColorStop(0.65, '#4a120a');
  lin.addColorStop(0.84, '#8a2a0e');
  lin.addColorStop(1, '#1a0806');
  g.fillStyle = lin; g.fillRect(0, 0, W, H);
  // Fire glow along the horizon, strongest off-centre.
  for (const [cx, rad, col] of [[0.28, 0.5, 'rgba(255,110,40,0.38)'], [0.76, 0.38, 'rgba(255,70,20,0.32)'], [0.55, 0.8, 'rgba(170,30,10,0.3)']]) {
    const rg = g.createRadialGradient(W * cx, H * 0.84, 0, W * cx, H * 0.84, Math.max(W, H) * rad);
    rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }
  return c;
}

// A row of bombed-out buildings: broken rooflines, gaps, a few lit windows,
// a leaning pole or two. Purely procedural.
function skyline(W, H, seed, base, maxH, colour, windowAlpha) {
  const c = off(W, H), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = colour;
  let x = -10;
  const unit = Math.max(W, 500) / 900;
  const windows = [];
  while (x < W + 10) {
    const w = (24 + r() * 70) * unit;
    if (r() < 0.12) { x += w * 0.5; continue; } // rubble gap
    const h = maxH * (0.25 + r() * 0.75);
    const top = base - h;
    g.beginPath();
    g.moveTo(x, H);
    g.lineTo(x, top + r() * h * 0.2);
    // jagged, broken roofline
    const steps = 3 + Math.floor(r() * 5);
    for (let i = 1; i <= steps; i++) {
      const px = x + (w * i) / steps;
      const drop = r() < 0.35 ? r() * h * 0.45 : r() * h * 0.08;
      g.lineTo(px - w / steps / 2, top + drop);
      g.lineTo(px, top + r() * h * 0.15);
    }
    g.lineTo(x + w, H);
    g.closePath();
    g.fill();
    // windows: empty frames glowing with fire behind
    if (windowAlpha && r() < 0.7) {
      const cols = Math.max(1, Math.floor(w / (12 * unit)));
      const rows = Math.max(1, Math.floor(h / (16 * unit)) - 1);
      for (let cx = 0; cx < cols; cx++) for (let ry = 0; ry < rows; ry++) {
        if (r() < 0.93) continue;
        windows.push([x + 5 * unit + cx * 12 * unit, top + h * 0.25 + ry * 16 * unit, 4 * unit, 6 * unit, r()]);
      }
    }
    // occasional spire / chimney / bare pole
    if (r() < 0.12) g.fillRect(x + w * r(), top - h * 0.5, 3 * unit, h * 0.5 + 2);
    x += w + r() * 4 * unit;
  }
  for (const [wx, wy, ww, wh, k] of windows) {
    g.fillStyle = `rgba(255,${110 + Math.round(k * 60)},40,${(0.25 + k * 0.5) * windowAlpha})`;
    g.fillRect(wx, wy, ww, wh);
  }
  // ground line and barbed-wire posts on the near layer
  if (windowAlpha === 1) {
    g.fillStyle = colour;
    g.fillRect(0, base + maxH * 0.05, W, H);
    g.strokeStyle = colour; g.lineWidth = Math.max(1, unit);
    const gy = base + maxH * 0.05;
    for (let px = 8; px < W; px += 38 * unit + r() * 30 * unit) {
      const lean = (r() - 0.5) * 6 * unit;
      g.beginPath(); g.moveTo(px, gy); g.lineTo(px + lean, gy - 16 * unit); g.stroke();
    }
    g.beginPath();
    for (let px = 0; px < W; px += 6 * unit) g.lineTo(px, gy - 11 * unit + Math.sin(px * 0.9) * 2 * unit);
    g.stroke();
  }
  return c;
}

function smokeSprite(size, seed) {
  const c = off(size, size), g = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 28; i++) {
    const x = size * (0.2 + r() * 0.6), y = size * (0.25 + r() * 0.5), rad = size * (0.08 + r() * 0.22);
    const rg = g.createRadialGradient(x, y, 0, x, y, rad);
    const shade = 30 + Math.round(r() * 30);
    rg.addColorStop(0, `rgba(${shade + 45},${shade + 8},${shade - 4},0.4)`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, rad, 0, 6.29); g.fill();
  }
  return c;
}

function grainTile(size, seed) {
  const c = off(size, size), g = c.getContext('2d'), r = rng(100 + seed);
  const img = g.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.round(r() * 255);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function loop() {
  cancelAnimationFrame(state.raf);
  const tick = (now) => {
    if (!state || !state.moving) return;
    state.raf = requestAnimationFrame(tick);
    if (now - state.last < 33) return; // ~30 fps is plenty for smoke
    const dt = Math.min(0.1, (now - (state.last || now)) / 1000);
    state.last = now;
    step(dt);
    drawFrame(now);
  };
  state.last = 0;
  state.raf = requestAnimationFrame(tick);
}

function step(dt) {
  const { W, H, rand: r } = state;
  for (const p of state.puffs) {
    p.x += p.v * dt;
    if (p.x - 130 * p.s > W) { p.x = -130 * p.s; p.y = H * (0.3 + r() * 0.5); }
  }
  for (let i = 0; i < state.embers.length; i++) {
    const e = state.embers[i];
    e.y -= e.vy * dt; e.ph += e.f * dt;
    e.x += Math.sin(e.ph) * e.sway * dt + 6 * dt * (W / 900);
    if (e.y < H * (1 - e.life) - 20 || e.x > W + 10) state.embers[i] = ember(r, W, H, false);
  }
  const f = state.flash;
  f.next -= dt; f.t = Math.max(0, f.t - dt * 2.2);
  if (f.next <= 0) { f.t = 1; f.x = W * (0.1 + r() * 0.8); f.next = 3 + r() * 7; }
}

function drawFrame(now) {
  const { ctx: g, W, H } = state;
  const t = (now - state.t0) / 1000;
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.drawImage(state.sky, 0, 0);

  // Artillery flash: brief orange bloom on the horizon.
  const f = state.flash;
  if (f.t > 0) {
    const rg = g.createRadialGradient(f.x, state.horizon, 0, f.x, state.horizon, Math.max(W, H) * 0.45);
    rg.addColorStop(0, `rgba(255,170,80,${0.35 * f.t})`); rg.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }

  // Searchlights sweeping behind the city.
  g.globalCompositeOperation = 'lighter';
  for (const b of state.beams) {
    const ang = b.a + Math.sin(t * b.sp * 6.28 + b.ph) * 0.45;
    const len = H * 1.1, spread = 0.045;
    const x0 = b.x, y0 = state.horizon;
    const lg = g.createLinearGradient(x0, y0, x0 + Math.sin(ang) * len, y0 - Math.cos(ang) * len);
    lg.addColorStop(0, 'rgba(255,225,190,0.10)'); lg.addColorStop(1, 'rgba(255,225,190,0)');
    g.fillStyle = lg;
    g.beginPath(); g.moveTo(x0, y0);
    g.lineTo(x0 + Math.sin(ang - spread) * len, y0 - Math.cos(ang - spread) * len);
    g.lineTo(x0 + Math.sin(ang + spread) * len, y0 - Math.cos(ang + spread) * len);
    g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'source-over';

  g.drawImage(state.far, 0, 0);

  // Smoke between the far and near rows of ruins.
  for (const p of state.puffs) {
    const img = state.smoke[p.k], s = 260 * p.s;
    g.globalAlpha = p.a * (0.85 + 0.15 * Math.sin(t * 0.3 + p.k));
    g.drawImage(img, p.x - s / 2, p.y - s / 2, s * 1.6, s);
  }
  g.globalAlpha = 1;

  // Fires flickering behind the nearest ruins.
  g.globalCompositeOperation = 'lighter';
  for (const fx of state.fires) {
    const k = 0.75 + 0.25 * Math.sin(t * fx.f + fx.ph) * Math.sin(t * fx.f * 1.7);
    const rad = fx.r * (0.9 + 0.1 * k);
    const rg = g.createRadialGradient(fx.x, state.horizon, 0, fx.x, state.horizon, rad);
    rg.addColorStop(0, `rgba(255,140,50,${0.32 * k})`); rg.addColorStop(0.4, `rgba(230,60,15,${0.16 * k})`); rg.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = rg; g.fillRect(fx.x - rad, state.horizon - rad, rad * 2, rad * 2);
  }
  g.globalCompositeOperation = 'source-over';

  g.drawImage(state.near, 0, 0);

  // Embers.
  g.globalCompositeOperation = 'lighter';
  for (const e of state.embers) {
    const fl = 0.55 + 0.45 * Math.sin(e.ph * 3);
    const fade = Math.min(1, (e.y - H * (1 - e.life)) / (H * 0.2));
    if (fade <= 0) continue;
    const a = fl * fade;
    g.fillStyle = `rgba(255,${120 + Math.round(e.hot * 90)},40,${0.85 * a})`;
    g.beginPath(); g.arc(e.x, e.y, e.size, 0, 6.29); g.fill();
    g.fillStyle = `rgba(255,90,20,${0.18 * a})`;
    g.beginPath(); g.arc(e.x, e.y, e.size * 3.5, 0, 6.29); g.fill();
  }
  g.globalCompositeOperation = 'source-over';

  // Film grain and a faint projector flicker.
  g.globalAlpha = 0.07;
  g.globalCompositeOperation = 'overlay';
  const tile = state.grain[Math.floor(t * 24) % state.grain.length];
  const ox = Math.floor((Math.sin(t * 13.1) * 0.5 + 0.5) * 128), oy = Math.floor((Math.cos(t * 7.3) * 0.5 + 0.5) * 128);
  for (let y = -oy; y < H; y += 128) for (let x = -ox; x < W; x += 128) g.drawImage(tile, x, y);
  g.globalCompositeOperation = 'source-over';
  const flick = state.moving ? 0.04 + 0.04 * Math.max(0, Math.sin(t * 17) * Math.sin(t * 5.3)) : 0.04;
  g.globalAlpha = flick;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalAlpha = 1;
}
