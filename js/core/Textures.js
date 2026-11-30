/* ============================================================
   Textures.js — 100% procedural canvas textures.
   Nothing is downloaded, so the game loads instantly and works
   straight from GitHub Pages / file-less hosting.
   Every texture is generated once and cached.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { makeCanvas, rrPath, makeRng, cssColor, shade, TAU } from './Util.js';

const cache = new Map();

function tex(key, w, h, painter, opts = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  painter(ctx, w, h, makeRng(opts.seed || 1337));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = opts.wrap || THREE.RepeatWrapping;
  t.anisotropy = opts.aniso === undefined ? 2 : opts.aniso;
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  if (opts.nearest) { t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  t.needsUpdate = true;
  cache.set(key, t);
  return t;
}

/* ------------------------------------------------------------------ */
/* Toon gradient map — the single most important "cartoon" ingredient  */
/* ------------------------------------------------------------------ */

let _gradient = null;
export function toonGradient(steps = 5) {
  if (_gradient && _gradient.userData.steps === steps) return _gradient;
  const c = makeCanvas(steps, 1);
  const ctx = c.getContext('2d');
  // Not a flat ramp: keep a warm mid tone so surfaces never look muddy.
  const vals = steps === 5 ? [0.42, 0.62, 0.80, 0.93, 1.0]
    : steps === 4 ? [0.46, 0.68, 0.86, 1.0]
      : [0.5, 0.78, 1.0];
  for (let i = 0; i < steps; i++) {
    const v = Math.round(vals[i] * 255);
    ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
    ctx.fillRect(i, 0, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  t.userData.steps = steps;
  _gradient = t;
  return t;
}

/* ------------------------------------------------------------------ */
/* Materials textures                                                  */
/* ------------------------------------------------------------------ */

function grain(ctx, w, h, rng, base, streaks, alpha) {
  ctx.fillStyle = cssColor(base);
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < streaks; i++) {
    const y = rng.range(0, h);
    const len = rng.range(w * 0.3, w);
    const x = rng.range(-w * 0.2, w);
    ctx.strokeStyle = cssColor(shade(base, rng.range(-0.22, 0.14)));
    ctx.globalAlpha = rng.range(alpha * 0.4, alpha);
    ctx.lineWidth = rng.range(1, 4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.33, y + rng.range(-4, 4), x + len * 0.66, y + rng.range(-4, 4), x + len, y + rng.range(-2, 2));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function woodTexture(baseHex = 0xc98b45) {
  const key = 'wood' + baseHex;
  return tex(key, 128, 128, (ctx, w, h, rng) => {
    grain(ctx, w, h, rng, baseHex, 46, 0.55);
    // knots
    for (let i = 0; i < 4; i++) {
      const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(3, 7);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, cssColor(shade(baseHex, -0.45)));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    // cartoon frame so planks read as separate pieces
    ctx.strokeStyle = cssColor(shade(baseHex, -0.34));
    ctx.lineWidth = 7; ctx.strokeRect(3.5, 3.5, w - 7, h - 7);
    ctx.strokeStyle = cssColor(shade(baseHex, 0.22));
    ctx.lineWidth = 2; ctx.strokeRect(8, 8, w - 16, h - 16);
    // nails
    ctx.fillStyle = cssColor(shade(baseHex, -0.5));
    [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]].forEach((p) => {
      ctx.beginPath(); ctx.arc(p[0], p[1], 2.6, 0, TAU); ctx.fill();
    });
  }, { seed: 7, aniso: 2 });
}

export function stoneTexture(baseHex = 0x9aa4ad) {
  const key = 'stone' + baseHex;
  return tex(key, 128, 128, (ctx, w, h, rng) => {
    ctx.fillStyle = cssColor(baseHex); ctx.fillRect(0, 0, w, h);
    // speckle
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = cssColor(shade(baseHex, rng.range(-0.16, 0.14)));
      ctx.globalAlpha = rng.range(0.15, 0.5);
      ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 3), rng.range(1, 3));
    }
    ctx.globalAlpha = 1;
    // brick courses
    ctx.strokeStyle = cssColor(shade(baseHex, -0.32));
    ctx.lineWidth = 4;
    const rows = 4;
    for (let r = 0; r <= rows; r++) {
      const y = (h / rows) * r;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      const off = (r % 2) * (w / 4);
      for (let c = 0; c <= 2; c++) {
        const x = ((w / 2) * c + off) % w;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h / rows); ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }, { seed: 21, aniso: 2 });
}

export function glassTexture() {
  return tex('glass', 64, 64, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(190,240,255,0.34)'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.06)');
    g.addColorStop(1, 'rgba(255,255,255,0.35)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }, { seed: 5, aniso: 1 });
}

export function iceTexture() {
  return tex('ice', 64, 64, (ctx, w, h, rng) => {
    ctx.fillStyle = 'rgba(200,240,255,0.6)'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 7; i++) {
      ctx.lineWidth = rng.range(1, 3);
      ctx.beginPath();
      ctx.moveTo(rng.range(0, w), 0);
      ctx.lineTo(rng.range(0, w), h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
  }, { seed: 9, aniso: 1 });
}

export function tntTexture() {
  return tex('tnt', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c0392b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8e2b20';
    ctx.fillRect(0, 0, w, 12); ctx.fillRect(0, h - 12, w, 12);
    ctx.fillStyle = '#f4e3c1';
    ctx.fillRect(10, h * 0.34, w - 20, h * 0.32);
    ctx.fillStyle = '#c0392b';
    ctx.font = '900 34px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TNT', w / 2, h * 0.51);
    ctx.strokeStyle = '#7c2318'; ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  }, { seed: 3 });
}

export function grassTexture(baseHex = 0x63c74d) {
  const key = 'grass' + baseHex;
  return tex(key, 256, 256, (ctx, w, h, rng) => {
    ctx.fillStyle = cssColor(shade(baseHex, -0.18)); ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = cssColor(shade(baseHex, rng.range(-0.16, 0.2)));
      ctx.globalAlpha = rng.range(0.25, 0.75);
      const x = rng.range(0, w), y = rng.range(0, h);
      ctx.fillRect(x, y, rng.range(1.5, 4), rng.range(1.5, 6));
    }
    ctx.globalAlpha = 1;
    // a few tiny flowers for the AB2 meadow feel
    for (let i = 0; i < 26; i++) {
      const x = rng.range(0, w), y = rng.range(0, h);
      const col = rng.pick(['#ffe066', '#ff8fa3', '#ffffff', '#c9a0ff']);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, rng.range(1.6, 3), 0, TAU); ctx.fill();
    }
  }, { seed: 44, repeat: [1, 1], aniso: 4 });
}

export function sandTexture(baseHex = 0xf0d9a4) {
  const key = 'sand' + baseHex;
  return tex(key, 256, 256, (ctx, w, h, rng) => {
    ctx.fillStyle = cssColor(baseHex); ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = cssColor(shade(baseHex, rng.range(-0.1, 0.1)));
      ctx.globalAlpha = rng.range(0.2, 0.6);
      ctx.fillRect(rng.range(0, w), rng.range(0, h), 2, 2);
    }
    ctx.globalAlpha = 1;
  }, { seed: 61, aniso: 4 });
}

export function rockTexture(baseHex = 0x8c8577) {
  const key = 'rock' + baseHex;
  return tex(key, 256, 256, (ctx, w, h, rng) => {
    ctx.fillStyle = cssColor(baseHex); ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = cssColor(shade(baseHex, rng.range(-0.22, 0.18)));
      ctx.globalAlpha = rng.range(0.2, 0.55);
      ctx.beginPath();
      const x = rng.range(0, w), y = rng.range(0, h), r = rng.range(4, 26);
      ctx.ellipse(x, y, r, r * rng.range(0.5, 1), rng.range(0, TAU), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // snow caps for mountain theme
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath();
      ctx.ellipse(rng.range(0, w), rng.range(0, h), rng.range(6, 20), rng.range(3, 9), 0, 0, TAU);
      ctx.fill();
    }
  }, { seed: 88, aniso: 4 });
}

export function barkTexture() {
  return tex('bark', 64, 128, (ctx, w, h, rng) => {
    ctx.fillStyle = '#7d5334'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.strokeStyle = rng.chance(0.5) ? '#65412a' : '#94653f';
      ctx.globalAlpha = rng.range(0.3, 0.8);
      ctx.lineWidth = rng.range(1, 4);
      const x = rng.range(0, w);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 6, h / 3, x - 6, (h * 2) / 3, x + 3, h); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, { seed: 17, aniso: 2 });
}

export function leafTexture() {
  return tex('leaf', 64, 64, (ctx, w, h, rng) => {
    ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 44; i++) {
      const x = rng.range(6, w - 6), y = rng.range(6, h - 6), r = rng.range(4, 9);
      ctx.fillStyle = cssColor(rng.pick([0x3f9b3a, 0x59b64a, 0x77cc55, 0x2f7a2c]));
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.66, rng.range(0, TAU), 0, TAU); ctx.fill();
    }
  }, { seed: 31, wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

export function crateTexture() {
  return tex('crate', 128, 128, (ctx, w, h, rng) => {
    grain(ctx, w, h, rng, 0xb5793c, 30, 0.4);
    ctx.strokeStyle = '#8a5626'; ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(w - 8, h - 8);
    ctx.moveTo(w - 8, 8); ctx.lineTo(8, h - 8); ctx.stroke();
    ctx.strokeStyle = '#d59b57'; ctx.lineWidth = 3;
    ctx.strokeRect(11, 11, w - 22, h - 22);
  }, { seed: 12, aniso: 2 });
}

export function metalTexture() {
  return tex('metal', 64, 64, (ctx, w, h, rng) => {
    ctx.fillStyle = '#98a2ab'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + rng.range(0.02, 0.1) + ')';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(2, 10), 1);
    }
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.fillRect(0, h - 6, w, 6);
  }, { seed: 55, aniso: 2 });
}

/* ------------------------------------------------------------------ */
/* Particle sprites                                                    */
/* ------------------------------------------------------------------ */

function softDot(ctx, w, h, inner, outer) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function particleDot() {
  return tex('p_dot', 64, 64, (ctx, w, h) => softDot(ctx, w, h, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
    { wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

export function particleSmoke() {
  return tex('p_smoke', 64, 64, (ctx, w, h, rng) => {
    for (let i = 0; i < 14; i++) {
      const x = rng.range(w * 0.25, w * 0.75), y = rng.range(h * 0.25, h * 0.75);
      const r = rng.range(w * 0.14, w * 0.3);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.30)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

export function particleFeather() {
  return tex('p_feather', 32, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.06);
    ctx.bezierCurveTo(w * 0.95, h * 0.4, w * 0.78, h * 0.92, w * 0.5, h * 0.96);
    ctx.bezierCurveTo(w * 0.22, h * 0.92, w * 0.05, h * 0.4, w * 0.5, h * 0.06);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(w * 0.5, h * 0.12); ctx.lineTo(w * 0.5, h * 0.9); ctx.stroke();
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

export function particleSpark() {
  return tex('p_spark', 32, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,240,180,.95)');
    g.addColorStop(0.5, 'rgba(255,150,40,.45)');
    g.addColorStop(1, 'rgba(255,90,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

export function shockRing() {
  return tex('p_ring', 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 8, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 20;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 22, 0, TAU); ctx.stroke();
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

export function cloudPuff() {
  return tex('p_cloud', 128, 128, (ctx, w, h, rng) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      const x = rng.range(w * 0.28, w * 0.72), y = rng.range(h * 0.34, h * 0.7);
      const r = rng.range(w * 0.16, w * 0.3);
      const g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,.95)');
      g.addColorStop(0.7, 'rgba(255,255,255,.72)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

/* ------------------------------------------------------------------ */
/* Sky                                                                 */
/* ------------------------------------------------------------------ */

export function skyTexture(topHex, midHex, bottomHex, sunY = 0.3) {
  const key = 'sky' + topHex + midHex + bottomHex + sunY;
  return tex(key, 512, 512, (ctx, w, h, rng) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, cssColor(topHex));
    g.addColorStop(sunY, cssColor(midHex));
    g.addColorStop(1, cssColor(bottomHex));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // soft high-altitude haze bands
    for (let i = 0; i < 26; i++) {
      const y = rng.range(0, h * 0.6);
      ctx.fillStyle = 'rgba(255,255,255,' + rng.range(0.012, 0.045) + ')';
      ctx.beginPath();
      ctx.ellipse(rng.range(0, w), y, rng.range(60, 200), rng.range(4, 14), 0, 0, TAU);
      ctx.fill();
    }
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 2 });
}

/* ------------------------------------------------------------------ */
/* Comfort vignette (attached to the camera)                           */
/* ------------------------------------------------------------------ */

export function vignetteTexture() {
  return tex('vignette', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.24, w / 2, h / 2, w * 0.52);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

/* ------------------------------------------------------------------ */
/* Small logo used inside 3D UI panels                                 */
/* ------------------------------------------------------------------ */

export function abLogoTexture() {
  return tex('logo', 512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = '900 92px "Trebuchet MS", sans-serif';
    ctx.strokeStyle = '#1a1208'; ctx.lineWidth = 20;
    ctx.strokeText('ANGRY BIRDS', w / 2, h * 0.34);
    const g = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.5);
    g.addColorStop(0, '#ff6b57'); g.addColorStop(0.5, '#e8262c'); g.addColorStop(1, '#a5121a');
    ctx.fillStyle = g;
    ctx.fillText('ANGRY BIRDS', w / 2, h * 0.34);

    ctx.font = '900 108px "Trebuchet MS", sans-serif';
    ctx.strokeStyle = '#1a1208'; ctx.lineWidth = 22;
    ctx.strokeText('2', w * 0.32, h * 0.76);
    const g2 = ctx.createLinearGradient(0, h * 0.6, 0, h * 0.94);
    g2.addColorStop(0, '#fff3b0'); g2.addColorStop(1, '#f5a623');
    ctx.fillStyle = g2; ctx.fillText('2', w * 0.32, h * 0.76);

    ctx.save();
    ctx.translate(w * 0.62, h * 0.76); ctx.rotate(-0.06);
    rrPath(ctx, -84, -38, 168, 76, 18);
    ctx.fillStyle = '#1f8a4c'; ctx.fill();
    ctx.strokeStyle = '#0f5230'; ctx.lineWidth = 8; ctx.stroke();
    ctx.font = '900 52px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0f5230'; ctx.lineWidth = 10;
    ctx.strokeText('VR', 0, 3); ctx.fillText('VR', 0, 3);
    ctx.restore();
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 4 });
}

export function starTexture(on) {
  return tex('star' + (on ? 1 : 0), 128, 128, (ctx, w, h) => {
    drawStar(ctx, w / 2, h / 2, w * 0.46, on ? '#ffd23f' : 'rgba(255,255,255,.16)',
      on ? '#c78f10' : 'rgba(255,255,255,.3)');
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 2 });
}

export function drawStar(ctx, cx, cy, r, fill, stroke, lineWidth) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.44;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth || r * 0.16; ctx.lineJoin = 'round'; ctx.stroke(); }
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}

/* ------------------------------------------------------------------ */
/* UI panel backdrop                                                   */
/* ------------------------------------------------------------------ */

export function panelBackdrop() {
  return tex('panelbg', 256, 256, (ctx, w, h, rng) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#22384c'); g.addColorStop(1, '#152634');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + rng.range(0.008, 0.03) + ')';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), 2, 2);
    }
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 2 });
}

export function disposeAll() {
  cache.forEach((t) => t.dispose());
  cache.clear();
}

export const TextureCache = cache;

/* ------------------------------------------------------------------ */
/* Extra theme textures                                                */
/* ------------------------------------------------------------------ */

export function pavementTexture(baseHex = 0x9fb0bd) {
  const key = 'pave' + baseHex;
  return tex(key, 256, 256, (ctx, w, h, rng) => {
    ctx.fillStyle = cssColor(shade(baseHex, -0.2)); ctx.fillRect(0, 0, w, h);
    const cell = 32;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const off = ((y / cell) % 2) * (cell / 2);
        ctx.fillStyle = cssColor(shade(baseHex, rng.range(-0.1, 0.12)));
        rrPath(ctx, x + off + 2, y + 2, cell - 4, cell - 4, 5);
        ctx.fill();
      }
    }
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = 'rgba(0,0,0,' + rng.range(0.01, 0.05) + ')';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), 2, 2);
    }
  }, { seed: 71, aniso: 4 });
}

export function streakTexture() {
  return tex('streak', 64, 128, (ctx, w, h, rng) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = rng.range(0, w);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.35, 'rgba(255,255,255,' + rng.range(0.25, 0.6) + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, rng.range(1.5, 5), h);
    }
  }, { seed: 19, aniso: 1 });
}

export function auroraTexture() {
  return tex('aurora', 256, 128, (ctx, w, h, rng) => {
    ctx.clearRect(0, 0, w, h);
    const cols = ['rgba(90,255,190,', 'rgba(120,190,255,', 'rgba(190,120,255,'];
    for (let i = 0; i < 26; i++) {
      const x = (i / 26) * w;
      const bw = w / 26 + 2;
      const amp = rng.range(0.3, 1);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      const c = cols[i % cols.length];
      g.addColorStop(0, c + '0)');
      g.addColorStop(0.25, c + (0.10 * amp).toFixed(3) + ')');
      g.addColorStop(0.6, c + (0.28 * amp).toFixed(3) + ')');
      g.addColorStop(1, c + '0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, bw, h);
    }
  }, { seed: 101, wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

export function sunTexture() {
  return tex('sun', 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,240,1)');
    g.addColorStop(0.24, 'rgba(255,246,200,0.95)');
    g.addColorStop(0.42, 'rgba(255,220,130,0.34)');
    g.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 1 });
}

/* ------------------------------------------------------------------ */
/* Glyph atlas for in-world score popups (4x4 grid = 16 cells)         */
/* ------------------------------------------------------------------ */

export const GLYPHS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+', ',', '!', 'x', '*', ' '];

export function glyphAtlas() {
  return tex('glyphs', 512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cell = w / 4;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    for (let i = 0; i < 16; i++) {
      const gx = (i % 4) * cell, gy = Math.floor(i / 4) * cell;
      const ch = GLYPHS[i];
      const cx = gx + cell / 2, cy = gy + cell / 2;
      if (ch === '*') {
        // five-point star
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const rad = k % 2 === 0 ? cell * 0.4 : cell * 0.17;
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          const x2 = cx + Math.cos(a) * rad, y2 = cy + Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2);
        }
        ctx.closePath();
        ctx.fillStyle = '#ffffff'; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 8; ctx.stroke();
        continue;
      }
      ctx.font = '900 ' + Math.round(cell * 0.74) + 'px "Trebuchet MS", sans-serif';
      ctx.strokeStyle = 'rgba(0,0,0,.62)';
      ctx.lineWidth = 12;
      ctx.strokeText(ch, cx, cy + 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ch, cx, cy + 2);
    }
  }, { wrap: THREE.ClampToEdgeWrapping, aniso: 2, nearest: false });
}

export function glyphIndex(ch) {
  const i = GLYPHS.indexOf(ch);
  return i < 0 ? 15 : i;
}
