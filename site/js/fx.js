// Animated page backgrounds.
//  "warfront": a burning, ruined skyline at dusk with drifting smoke, rising
//    embers, searchlights, distant flashes and film grain.
//  "concrete": a cracked, shot-up concrete bunker wall with exposed rebar and
//    water stains, with ash and dying embers drifting down and grit
//    trickling from the cracks.
// One fixed canvas behind the page, drawn at low resolution and ~30 fps, paused
// when the tab is hidden; a single still frame when animations are off or the
// device asks for reduced motion.

let state = null;

export function setFx(name, animate = true, accent = null) {
  const want = SCENES[name] ? name : null;
  if (!want || document.body?.classList.contains('map-page')) { stop(); return; }
  if (state && state.scene !== want) stop();
  const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const moving = animate && !reduce;
  if (state) { state.moving = moving; if (moving) loop(); else drawFrame(performance.now()); }
  else start(moving, want);
  state.canvas.style.filter = tintFilter(accent, SCENES[want].hue);
}

// Each scene is painted in warm fire/lamp tones (its `hue`). Rather than repaint it, shift
// it towards the theme's accent colour with a CSS filter: a blue accent gives
// a cold blue night, green a toxic haze, a grey accent a black-and-white film.
export function tintFilter(accent, sceneHue = 10) {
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
  let rot = ((h - sceneHue + 540) % 360) - 180;
  if (Math.abs(rot) < 6 || sat < 0.05) rot = 0;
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

function start(moving, scene) {
  const wrap = document.createElement('div');
  wrap.className = 'fx-layer';
  wrap.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  wrap.appendChild(canvas);
  const vignette = document.createElement('div');
  vignette.className = 'fx-vignette';
  wrap.appendChild(vignette);
  document.body.prepend(wrap);

  state = { scene, wrap, canvas, ctx: canvas.getContext('2d'), moving, raf: 0, last: 0, t0: performance.now() };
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
  const sharp = SCENES[state.scene].sharp;
  const cap = sharp ? 1100 : 900;
  const scale = Math.min(1, cap / vw, cap / vh) * Math.min(window.devicePixelRatio || 1, sharp ? 1.5 : 1.25);
  const W = Math.round(vw * scale), H = Math.round(vh * scale);
  const { canvas } = state;
  canvas.width = W; canvas.height = H;
  state.W = W; state.H = H;
  state.grain = [0, 1, 2, 3].map((i) => grainTile(128, i));
  SCENES[state.scene].build(W, H);
}

function warBuild(W, H) {
  state.horizon = H * 0.84;

  state.sky = skyLayer(W, H);
  state.far = skyline(W, H, 11, H * 0.80, H * 0.17, '#2a120d', 0.5);
  state.near = skyline(W, H, 7, H * 0.88, H * 0.22, '#060303', 1);
  state.smoke = [smokeSprite(260, 3), smokeSprite(260, 9), smokeSprite(260, 21)];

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

function warStep(dt) {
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

function step(dt) { SCENES[state.scene].step(dt); }

function drawFrame(now) {
  // rAF timestamps can be a hair earlier than t0 on the first frame.
  const t = Math.max(0, (now - state.t0) / 1000);
  SCENES[state.scene].draw(state.ctx, state.W, state.H, t);
  filmGrain(state.ctx, state.W, state.H, t);
}

function warDraw(g, W, H, t) {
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

}

// Film grain and a faint projector flicker, shared by every scene.
function filmGrain(g, W, H, t) {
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

// ---------------------------------------------------------------- concrete

// Smooth value noise, a few octaves, for the concrete surface.
function valueNoise(W, H, seed, cell) {
  const r = rng(seed);
  const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2;
  const grid = new Float32Array(gw * gh).map(() => r());
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const gy = y / cell, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
    for (let x = 0; x < W; x++) {
      const gx = x / cell, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
      const i = y0 * gw + x0;
      const a = grid[i] + (grid[i + 1] - grid[i]) * sx;
      const b = grid[i + gw] + (grid[i + gw + 1] - grid[i + gw]) * sx;
      out[y * W + x] = a + (b - a) * sy;
    }
  }
  return out;
}

function concreteBuild(W, H) {
  const u = Math.max(W, H) / 900; // size unit
  const r = rng(77);
  const c = off(W, H), g = c.getContext('2d');

  // Surface: mottled grey with fine pitting.
  const n1 = valueNoise(W, H, 1, 90 * u), n2 = valueNoise(W, H, 2, 22 * u), n3 = valueNoise(W, H, 3, 5 * u);
  const img = g.createImageData(W, H), d = img.data, pr = rng(5);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    let v = 0.45 * n1[i] + 0.3 * n2[i] + 0.25 * n3[i];
    v = 34 + Math.pow(v, 1.4) * 95 + (pr() - 0.5) * 10;
    if (pr() < 0.015) v -= 22 + pr() * 22; // air pockets
    d[p] = v + 3; d[p + 1] = v + 2; d[p + 2] = v; d[p + 3] = 255;
  }
  g.putImageData(img, 0, 0);

  // Form-work panels: seams and tie holes.
  const pw = 230 * u, ph = 150 * u;
  g.strokeStyle = 'rgba(15,12,10,0.55)'; g.lineWidth = Math.max(1, 1.6 * u);
  for (let y = ph * 0.6; y < H; y += ph) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (r() - 0.5) * 3 * u); g.stroke(); }
  for (let x = pw * 0.4; x < W; x += pw) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 3 * u, H); g.stroke(); }
  for (let y = ph * 0.6 + ph * 0.25; y < H; y += ph * 0.5) for (let x = pw * 0.4 + pw * 0.25; x < W; x += pw * 0.5) {
    g.fillStyle = 'rgba(10,8,7,0.7)'; g.beginPath(); g.arc(x, y, 3.2 * u, 0, 6.29); g.fill();
    g.fillStyle = 'rgba(140,90,50,0.25)'; g.beginPath(); g.arc(x, y + 5 * u, 2.5 * u, 0, 6.29); g.fill();
  }

  // Water and rust stains running down from the seams.
  for (let i = 0; i < 18; i++) {
    const x0 = r() * W, y = r() * H * 0.7, h = (80 + r() * 260) * u;
    const rust = r() < 0.35;
    const lg = g.createLinearGradient(0, y, 0, y + h);
    lg.addColorStop(0, rust ? 'rgba(105,55,28,0.22)' : 'rgba(8,7,6,0.22)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    g.strokeStyle = lg; g.lineCap = 'round';
    // a bundle of thin drips of different lengths
    for (let k = 0, n = 4 + Math.floor(r() * 8); k < n; k++) {
      const x = x0 + (r() - 0.5) * 24 * u, hh = h * (0.3 + r() * 0.7);
      g.lineWidth = (1 + r() * 4) * u;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3 * u, y + hh); g.stroke();
    }
  }

  // Broken-away chunks with rebar showing.
  for (let i = 0; i < 3; i++) {
    const cx = W * (0.12 + r() * 0.76), cy = H * (0.15 + r() * 0.7), rad = (30 + r() * 50) * u;
    const pts = [];
    let k = 0.8;
    for (let a = 0; a < 6.2; a += 0.1 + r() * 0.15) { k = Math.min(1.1, Math.max(0.55, k + (r() - 0.5) * 0.22)); const j = r() < 0.15 ? 0.85 : 1; pts.push([cx + Math.cos(a) * rad * k * j * 1.25, cy + Math.sin(a) * rad * k * j * 0.85]); }
    // spalled halo: outer skin flaked off around the hole
    { g.beginPath(); pts.forEach(([x, y], k) => { const ex = cx + (x - cx) * (1.35 + r() * 0.25), ey = cy + (y - cy) * (1.35 + r() * 0.25); k ? g.lineTo(ex, ey) : g.moveTo(ex, ey); }); g.closePath();
      g.fillStyle = 'rgba(120,115,108,0.22)'; g.fill(); g.strokeStyle = 'rgba(20,18,16,0.45)'; g.lineWidth = u; g.stroke(); }
    const path = () => { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    // recess
    path(); g.fillStyle = '#1b1715'; g.fill();
    g.save(); path(); g.clip();
    const rg = g.createRadialGradient(cx, cy - rad * 0.3, 0, cx, cy, rad * 1.1);
    rg.addColorStop(0, 'rgba(70,62,55,0.6)'); rg.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = rg; g.fillRect(cx - rad * 1.2, cy - rad * 1.2, rad * 2.4, rad * 2.4);
    // aggregate stones
    for (let q = 0; q < 70; q++) { const v = 60 + r() * 45; g.fillStyle = `rgba(${v},${v - 3},${v - 6},0.45)`; g.beginPath(); g.ellipse(cx + (r() - 0.5) * rad * 2.4, cy + (r() - 0.5) * rad * 1.8, (0.8 + r() * 2.2) * u, (0.6 + r() * 1.6) * u, r() * 3, 0, 6.29); g.fill(); }
    // rebar: two bars, rusty, with ridges
    const bars = 1 + Math.floor(r() * 2);
    for (let b = 0; b < bars; b++) {
      g.lineCap = 'round';
      const vert = b === 1, o = (r() - 0.5) * rad * 0.8;
      // a bar that bows and is bent where the blast hit it
      const a = vert ? [cx + o, cy - rad * 1.4] : [cx - rad * 1.6, cy + o];
      const m = vert ? [cx + o + (r() - 0.5) * rad * 0.6, cy + (r() - 0.5) * rad * 0.4] : [cx + (r() - 0.5) * rad * 0.4, cy + o + (r() - 0.3) * rad * 0.5];
      const e = vert ? [cx + o + (r() - 0.5) * 8 * u, cy + rad * 1.4] : [cx + rad * 1.6, cy + o + (r() - 0.5) * 8 * u];
      const line = (dx, dy) => { g.beginPath(); g.moveTo(a[0] + dx, a[1] + dy); g.quadraticCurveTo(m[0] + dx, m[1] + dy, e[0] + dx, e[1] + dy); g.stroke(); };
      g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 6 * u; line(3 * u, 4 * u);
      g.strokeStyle = '#4e2c1a'; g.lineWidth = 4.5 * u; line(0, 0);
      g.strokeStyle = 'rgba(175,100,55,0.55)'; g.lineWidth = 1.3 * u; line(-u, -u);
      g.setLineDash([1.2 * u, 3 * u]); g.strokeStyle = 'rgba(20,10,5,0.6)'; g.lineWidth = 4 * u; line(0, 0); g.setLineDash([]);
    }
    g.restore();
    // chipped lip: light edge on the bottom, dark on top
    path(); g.lineWidth = 2 * u; g.strokeStyle = 'rgba(150,140,128,0.35)'; g.stroke();
  }

  // Cracks: branching random walks, dark line with a lit edge.
  const crack = (x, y, ang, len, w, depth) => {
    const pts = [[x, y]], base = ang;
    for (let i = 0; i < len; i++) {
      ang = base + (ang - base) * 0.6 + (r() - 0.5) * 1.6; // zig-zag around a heading
      const st = (2 + r() * 4) * u;
      x += Math.cos(ang) * st; y += Math.sin(ang) * st; pts.push([x, y]);
    }
    g.lineJoin = 'miter'; g.lineCap = 'round';
    for (let k = 1; k < pts.length; k++) {
      const taper = w * (1 - (k / pts.length) * 0.85);
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
      g.strokeStyle = 'rgba(150,145,135,0.22)'; g.lineWidth = taper * u; g.beginPath(); g.moveTo(ax + u, ay + u); g.lineTo(bx + u, by + u); g.stroke();
      g.strokeStyle = 'rgba(6,5,4,0.9)'; g.lineWidth = taper * u; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    }
    if (depth < 3) for (let k = 0; k < 3; k++) if (r() < 0.55) { const at = Math.floor(r() * pts.length * 0.8); const [bx, by] = pts[at]; crack(bx, by, base + (r() < 0.5 ? 1 : -1) * (0.4 + r() * 0.8), len * 0.45, w * (1 - at / pts.length) * 0.7, depth + 1); }
    return pts;
  };
  state.cracks = [];
  for (let i = 0; i < 6; i++) state.cracks.push(crack(r() * W, r() * H, r() * 6.28, 40 + r() * 70, 1.6 + r() * 1.2, 0));

  // Bullet holes: dark core, chipped light ring, little radial cracks.
  const holes = Array.from({ length: 22 }, () => [r() * W, r() * H]);
  // a few clusters
  for (let k = 0; k < 3; k++) { const hx = r() * W, hy = r() * H; for (let j = 0; j < 6; j++) holes.push([hx + (r() - 0.5) * 90 * u, hy + (r() - 0.5) * 70 * u]); }
  for (const [x, y] of holes) {
    const s = (2.5 + r() * 3) * u;
    g.fillStyle = 'rgba(150,145,135,0.2)'; g.beginPath(); for (let a = 0; a < 6.28; a += 0.5) { const q = s * (1.6 + r() * 1.1); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill();
    g.strokeStyle = 'rgba(10,8,7,0.6)'; g.lineWidth = 0.8 * u;
    for (let a = r() * 6.28, e = a + 6.28; a < e; a += 1.4 + r() * 1.6) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s * (1.6 + r() * 1.6), y + Math.sin(a) * s * (1.6 + r() * 1.6)); g.stroke(); }
    const rg = g.createRadialGradient(x, y, 0, x, y, s * 1.3);
    rg.addColorStop(0, '#050404'); rg.addColorStop(0.7, '#14110f'); rg.addColorStop(1, 'rgba(20,17,15,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, s * 1.3, 0, 6.29); g.fill();
  }

  // Grime: darker at the floor and in the corners.
  const lg = g.createLinearGradient(0, 0, 0, H);
  lg.addColorStop(0, 'rgba(0,0,0,0.35)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = lg; g.fillRect(0, 0, W, H);

  state.wall = c;
  const n = Math.round(Math.min(110, (W * H) / 4000));
  state.ash = Array.from({ length: n }, () => ashFlake(r, W, H, u, true));
  state.embers = Array.from({ length: Math.round(n / 6) }, () => fallingEmber(r, W, H, u, true));
  state.grit = [];
  state.gritNext = 1;
  state.u = u;
  state.rand = r;
}

// Ash: small irregular grey flakes that tumble and drift down slowly.
function ashFlake(r, W, H, u, scatter) {
  const pts = [];
  for (let a = 0; a < 6.28; a += 0.9 + r() * 0.8) pts.push([Math.cos(a) * (0.5 + r() * 0.6), Math.sin(a) * (0.5 + r() * 0.6)]);
  const v = 95 + r() * 90;
  return {
    x: r() * W, y: scatter ? r() * H : -10 - r() * 40, s: (1.2 + r() * 2.6) * u,
    vy: (9 + r() * 16) * u, sway: (6 + r() * 14) * u, ph: r() * 6.28, f: 0.4 + r() * 0.9,
    rot: r() * 6.28, spin: (r() - 0.5) * 2.5, pts, col: `rgba(${v},${v - 4},${v - 8},${0.35 + r() * 0.4})`,
  };
}

// Embers: hot flecks carried down with the ash, glowing and slowly dying.
function fallingEmber(r, W, H, u, scatter) {
  return {
    x: r() * W, y: scatter ? r() * H : -10 - r() * 60, s: (0.8 + r() * 1.4) * u,
    vy: (7 + r() * 12) * u, sway: (8 + r() * 16) * u, ph: r() * 6.28, f: 0.5 + r(),
    heat: 0.6 + r() * 0.4, cool: 0.02 + r() * 0.05, hot: r(),
  };
}

function concreteStep(dt) {
  const { W, H, rand: r, u } = state;
  for (let i = 0; i < state.ash.length; i++) {
    const a = state.ash[i];
    a.ph += a.f * dt; a.rot += a.spin * dt;
    a.y += a.vy * dt * (0.7 + 0.3 * Math.sin(a.ph * 0.7));
    a.x += (Math.sin(a.ph) * a.sway + 4 * u) * dt;
    if (a.y > H + 10 || a.x > W + 10) state.ash[i] = ashFlake(r, W, H, u, false);
  }
  for (let i = 0; i < state.embers.length; i++) {
    const e = state.embers[i];
    e.ph += e.f * dt; e.heat -= e.cool * dt;
    e.y += e.vy * dt; e.x += (Math.sin(e.ph) * e.sway + 4 * u) * dt;
    if (e.y > H + 10 || e.heat <= 0 || e.x > W + 10) state.embers[i] = fallingEmber(r, W, H, u, false);
  }
  // Grit trickling out of a crack every few seconds.
  state.gritNext -= dt;
  if (state.gritNext <= 0 && state.cracks.length) {
    const c = state.cracks[Math.floor(r() * state.cracks.length)], [x, y] = c[Math.floor(r() * c.length)];
    for (let k = 0; k < 10 + r() * 14; k++) state.grit.push({ x: x + (r() - 0.5) * 4 * u, y, vx: (r() - 0.5) * 8 * u, vy: r() * 10 * u, delay: k * 0.04, s: (0.6 + r()) * u });
    state.gritNext = 2 + r() * 5;
  }
  state.grit = state.grit.filter((p) => {
    if (p.delay > 0) { p.delay -= dt; return true; }
    p.vy += 300 * u * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    return p.y < H + 5;
  });
}

function concreteDraw(g, W, H, t) {
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.drawImage(state.wall, 0, 0);
  g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(0, 0, W, H);

  // Ash.
  for (const a of state.ash) {
    g.save(); g.translate(a.x, a.y); g.rotate(a.rot);
    g.scale(a.s, a.s * (0.45 + 0.55 * Math.abs(Math.cos(a.rot * 0.7)))); // tumbling flake
    g.fillStyle = a.col;
    g.beginPath(); a.pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.fill();
    g.restore();
  }

  // Embers.
  g.globalCompositeOperation = 'lighter';
  for (const e of state.embers) {
    const a = Math.max(0, e.heat) * (0.6 + 0.4 * Math.sin(e.ph * 4 + e.hot * 6));
    g.fillStyle = `rgba(255,${110 + Math.round(e.hot * 80)},40,${0.9 * a})`;
    g.beginPath(); g.arc(e.x, e.y, e.s, 0, 6.29); g.fill();
    g.fillStyle = `rgba(255,80,20,${0.2 * a})`;
    g.beginPath(); g.arc(e.x, e.y, e.s * 4, 0, 6.29); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(150,135,115,0.8)';
  for (const p of state.grit) if (p.delay <= 0) g.fillRect(p.x, p.y, p.s, p.s * 1.6);
}

const SCENES = {
  warfront: { build: warBuild, step: warStep, draw: warDraw, hue: 10 },
  concrete: { build: concreteBuild, step: concreteStep, draw: concreteDraw, sharp: true, hue: 22 },
};
