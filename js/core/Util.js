/* ============================================================
   Util.js — maths, easing, RNG, canvas + object helpers
   No dependencies. Kept ES2017-compatible on purpose so the
   Oculus Go browser (Chromium ~83) parses everything happily.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
export const smoothstep = (t) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
export const sign = (v) => (v < 0 ? -1 : 1);

/** Frame-rate independent exponential approach. */
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const randSign = () => (Math.random() < 0.5 ? -1 : 1);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const shuffle = (arr) => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
};

/** Deterministic RNG so a level always looks the same. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const r = mulberry32(seed);
  return {
    next: r,
    range: (a, b) => a + r() * (b - a),
    int: (a, b) => Math.floor(a + r() * (b - a + 1)),
    sign: () => (r() < 0.5 ? -1 : 1),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
    chance: (p) => r() < p,
  };
}

/* ------------------------------ Easing ------------------------------ */

export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
export const easeInQuad = (t) => t * t;
export const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeOutBack = (t, s = 1.70158) => { const c = t - 1; return 1 + (s + 1) * c * c * c + s * c * c; };
export const easeOutElastic = (t) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const p = 0.35;
  return Math.pow(2, -10 * t) * Math.sin(((t - p / 4) * TAU) / p) + 1;
};
export const easeOutBounce = (t) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) { t -= 1.5 / d; return n * t * t + 0.75; }
  if (t < 2.5 / d) { t -= 2.25 / d; return n * t * t + 0.9375; }
  t -= 2.625 / d; return n * t * t + 0.984375;
};

/* ------------------------------ Angles ------------------------------ */

export function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}

/* ------------------------------ Numbers ----------------------------- */

export function formatScore(n) {
  n = Math.max(0, Math.round(n));
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function romanUnused() { return ''; }

/* ------------------------------ Colour ------------------------------ */

const _c1 = new THREE.Color();
const _c2 = new THREE.Color();

export function mixHex(a, b, t) {
  _c1.setHex(a); _c2.setHex(b);
  _c1.lerp(_c2, clamp01(t));
  return _c1.getHex();
}

export function shade(hex, amount) {
  // amount > 0 lightens toward white, < 0 darkens toward black
  return amount >= 0 ? mixHex(hex, 0xffffff, amount) : mixHex(hex, 0x000000, -amount);
}

export function cssColor(hex) {
  return '#' + ('000000' + (hex >>> 0).toString(16)).slice(-6);
}

/* ------------------------------ Geometry ---------------------------- */

/** Round the top/bottom edges of a box so props read as "cartoon". */
export function roundedBoxGeometry(w, h, d, r = 0.02, seg = 2) {
  r = Math.min(r, Math.min(w, Math.min(h, d)) * 0.49);
  const shape = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r,
    bevelSegments: seg, curveSegments: seg,
  });
  geo.translate(0, 0, -(d - r * 2) / 2);
  geo.computeVertexNormals();
  return geo;
}

export const tmpV3A = new THREE.Vector3();
export const tmpV3B = new THREE.Vector3();
export const tmpV3C = new THREE.Vector3();
export const tmpQ = new THREE.Quaternion();
export const tmpE = new THREE.Euler();

/* ------------------------------ Cleanup ----------------------------- */

const _geoCache = new Set();
const _matCache = new Set();

/**
 * Recursively dispose an object graph. Materials/geometries that are shared
 * between meshes are only disposed once because of the two caches above,
 * which are cleared by resetDisposeCaches() at the start of a teardown.
 */
export function resetDisposeCaches() { _geoCache.clear(); _matCache.clear(); }

export function disposeObject(root, disposeShared = true) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry && (disposeShared || !o.userData.shared)) {
      if (!_geoCache.has(o.geometry)) { _geoCache.add(o.geometry); o.geometry.dispose(); }
    }
    const m = o.material;
    if (m) {
      const list = Array.isArray(m) ? m : [m];
      for (const mat of list) {
        if (!mat || _matCache.has(mat)) continue;
        _matCache.add(mat);
        for (const key in mat) {
          const v = mat[key];
          if (v && v.isTexture) v.dispose();
        }
        mat.dispose();
      }
    }
  });
  if (root.parent) root.parent.remove(root);
}

/* ------------------------------ Canvas ------------------------------ */

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Trace a rounded rectangle path (used by every UI + texture painter). */
export function rrPath(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.min(w, h) * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export const UI_FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Chunky outlined cartoon text — the Angry Birds UI voice. */
export function drawText(ctx, text, x, y, opts = {}) {
  const size = opts.size || 24;
  const weight = opts.weight || 900;
  const family = opts.font || UI_FONT;
  ctx.font = weight + ' ' + size + 'px ' + family;
  ctx.textAlign = opts.align || 'center';
  ctx.textBaseline = opts.baseline || 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  if (opts.shadow) {
    ctx.save();
    ctx.shadowColor = opts.shadow;
    ctx.shadowBlur = opts.shadowBlur === undefined ? 8 : opts.shadowBlur;
    ctx.shadowOffsetY = opts.shadowY === undefined ? 3 : opts.shadowY;
    ctx.fillStyle = opts.fill || '#fff';
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  if (opts.outline) {
    ctx.strokeStyle = opts.outline;
    ctx.lineWidth = opts.outlineWidth || Math.max(2, size * 0.16);
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = opts.fill || '#fff';
  ctx.fillText(text, x, y);
  return ctx.measureText(text).width;
}

/** Fit text to a maximum width by shrinking the font size. */
export function fitText(ctx, text, maxW, size, weight = 900, family = UI_FONT) {
  let s = size;
  for (let i = 0; i < 14; i++) {
    ctx.font = weight + ' ' + s + 'px ' + family;
    if (ctx.measureText(text).width <= maxW || s < 8) break;
    s *= 0.92;
  }
  return s;
}

/* ------------------------------ Misc -------------------------------- */

export function nowMs() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

export function group(name) {
  const g = new THREE.Group();
  g.name = name || 'group';
  return g;
}

/** Attach userData to a mesh and return it (tiny helper, saves lines). */
export function tag(obj, data) {
  for (const k in data) obj.userData[k] = data[k];
  return obj;
}

export function setMatrixColor(matrix, hex) {
  return new THREE.Color(hex);
}
