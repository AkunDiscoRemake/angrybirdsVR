/* ============================================================
   Scenery.js — the six themed worlds.
   Everything is generated at runtime and merged down to a
   handful of draw calls: terrain, ground pad, vegetation,
   structures, glow accents, background, sky, sun, clouds,
   water and a mote field.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { colorize, colorizeVaried, toonVertexColor, matWater, matSky } from '../core/Materials.js';
import {
  grassTexture, rockTexture, pavementTexture, cloudPuff,
  sunTexture, streakTexture, auroraTexture, particleDot, toonGradient,
} from '../core/Textures.js';
import { TAU, clamp, lerp, makeRng, shade } from '../core/Util.js';

/* ------------------------------------------------------------------ */
/* Value noise (deterministic for a given seed)                        */
/* ------------------------------------------------------------------ */

function hash2(x, y, s) {
  let n = (x | 0) * 1619 + (y | 0) * 31337 + (s | 0) * 6971;
  n = (n << 13) ^ n;
  return 1 - ((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 1073741824;
}
const sstep = (t) => t * t * (3 - 2 * t);
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  const u = sstep(xf), v = sstep(yf);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, y, s, oct) {
  let v = 0, a = 0.5, f = 1;
  const n = oct || 4;
  for (let i = 0; i < n; i++) { v += a * vnoise(x * f, y * f, s + i * 131); f *= 2.03; a *= 0.5; }
  return v;
}

/** 1 inside the shooting corridor, 0 well outside it. */
export function playMask(x, z) {
  const fx = 1 - clamp((Math.abs(x) - 15) / 12, 0, 1);
  const back = -z - 33, front = z - 3;
  const fz = 1 - clamp(Math.max(back, front) / 14, 0, 1);
  return sstep(clamp(fx * fz, 0, 1));
}

function terrainParams(kind) {
  if (kind === 'rock') return { amp: 15, freq: 0.011, ridge: 0.55 };
  if (kind === 'island') return { amp: 5.5, freq: 0.017, ridge: 0 };
  return { amp: 7.5, freq: 0.012, ridge: 0 };
}

/** The single source of truth for ground height — used by the mesh AND by prop placement. */
export function terrainHeight(theme, seed, x, z) {
  const kind = theme.terrain;
  const P = terrainParams(kind);
  const mask = playMask(x, z);
  let h = fbm(x * P.freq, z * P.freq, seed, 4) * P.amp;
  if (P.ridge) h = h * (1 - P.ridge) + Math.abs(h) * P.ridge * 1.7;
  h += fbm(x * P.freq * 4.2, z * P.freq * 4.2, seed + 77, 2) * P.amp * 0.14;
  h *= (1 - mask);

  const d = Math.sqrt(x * x + z * z);
  const rim = clamp((d - 112) / 60, 0, 1);
  h -= rim * rim * 30;

  if (kind === 'island') {
    const isl = clamp(1 - d / 80, 0, 1);
    h = h * isl - (1 - isl) * 34 - Math.pow(clamp(d / 80 - 0.8, 0, 1), 0.6) * 18;
  }

  const wb = theme.waterBody;
  if (wb) {
    const dx = x - wb.x, dz = z - wb.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    let k;
    if (wb.r0 === undefined) {
      k = sstep(clamp(1 - dist / (wb.r1 * 0.82), 0, 1));
    } else {
      const w = (wb.r1 - wb.r0) * 0.5;
      const mid = (wb.r0 + wb.r1) * 0.5;
      k = 1 - sstep(clamp((Math.abs(dist - mid) - w) / (w * 0.9), 0, 1));
    }
    if (k > 0.001) {
      // pull the bed down to a fixed depth below the water surface so the
      // water can never poke through naturally-rough terrain
      const bed = wb.y - wb.depth;
      h = h + (Math.min(h, bed) - h) * k;
    }
  }
  return h;
}

/* ------------------------------------------------------------------ */
/* Theme definitions                                                   */
/* ------------------------------------------------------------------ */

export const THEMES = {
  pigcity: {
    id: 'pigcity', name: 'Pig City', blurb: 'A sprawling piggy metropolis',
    art: [0x2f7fd4, 0xffd23f, 0xd8c9a8],
    sky: [0x1f6fc4, 0x8ed0f7, 0xffe6b0, 0.36],
    fog: [0xb6ddf2, 55, 230],
    sun: { color: 0xfff3d6, intensity: 1.32, dir: [-0.5, 0.78, 0.38] },
    hemi: [0xa8dcff, 0x71806a, 0.9],
    ambience: 'wind',
    terrain: 'meadow', terrainTint: 0x74b85a, pad: 'pavement', padColor: 0x9fb0bd,
    motes: { color: 0xffffff, count: 34, size: 0.055, speed: 0.5, spread: 26, kind: 'dust' },
    water: null, bg: 'skyline',
  },
  islands: {
    id: 'islands', name: 'Sky Islands', blurb: 'Floating colour islands',
    art: [0x1a86e0, 0x63c74d, 0xffffff],
    sky: [0x1a86e0, 0x7fd0ff, 0xd8f4ff, 0.42],
    fog: [0xbfe6ff, 70, 260],
    sun: { color: 0xffffff, intensity: 1.42, dir: [0.42, 0.8, -0.42] },
    hemi: [0xbfe8ff, 0x63c74d, 1.0],
    ambience: 'wind',
    terrain: 'island', terrainTint: 0x63c74d, pad: null,
    motes: { color: 0xffffff, count: 40, size: 0.1, speed: 0.9, spread: 32, kind: 'feather' },
    water: 'cloudsea', bg: 'floaties',
  },
  jungle: {
    id: 'jungle', name: 'Deep Jungle', blurb: 'Vines, ruins and warm mist',
    art: [0x2f7a2c, 0x63c74d, 0xa89b82],
    sky: [0x2f7a5e, 0x9fd8b0, 0xe8f6c8, 0.38],
    fog: [0xa9cfa8, 34, 165],
    sun: { color: 0xfff0c0, intensity: 1.16, dir: [0.3, 0.72, 0.62] },
    hemi: [0xc6e8a8, 0x2f5c2a, 1.0],
    ambience: 'jungle',
    terrain: 'meadow', terrainTint: 0x4fa33c, pad: null,
    motes: { color: 0xfff6b0, count: 46, size: 0.075, speed: 0.35, spread: 22, kind: 'pollen' },
    water: 'pond', waterBody: { x: -38, z: -46, r1: 20, depth: 3.2, y: -1.1 },
    bg: 'hills',
  },
  mountain: {
    id: 'mountain', name: 'Frost Peaks', blurb: 'Snow, stone and mine shafts',
    art: [0x9aa4ad, 0xdcefff, 0x2f6b3f],
    sky: [0x2a6fb5, 0xa8d8f0, 0xf2fbff, 0.3],
    fog: [0xd6e8f4, 45, 200],
    sun: { color: 0xfff8ee, intensity: 1.46, dir: [-0.62, 0.62, -0.48] },
    hemi: [0xdcefff, 0x7d8a94, 1.0],
    ambience: 'wind',
    terrain: 'rock', terrainTint: 0x93a0a8, pad: null,
    motes: { color: 0xffffff, count: 58, size: 0.075, speed: 1.5, spread: 26, kind: 'snow' },
    water: 'lake', waterBody: { x: 40, z: -48, r1: 26, depth: 4.5, y: -1.5 },
    bg: 'peaks',
  },
  fortress: {
    id: 'fortress', name: 'Pig Fortress', blurb: 'Walls, towers and banners',
    art: [0xe08a6a, 0xb9a68c, 0xe8384f],
    sky: [0x6b4a8f, 0xe08a6a, 0xffd9a0, 0.46],
    fog: [0xd9b39a, 55, 215],
    sun: { color: 0xffd9a8, intensity: 1.2, dir: [0.55, 0.5, 0.66] },
    hemi: [0xffc9a0, 0x4a4038, 0.95],
    ambience: 'wind',
    terrain: 'meadow', terrainTint: 0x8aa84e, pad: 'castle', padColor: 0xb9a68c,
    motes: { color: 0xffcf8a, count: 30, size: 0.065, speed: 0.7, spread: 24, kind: 'ember' },
    water: 'moat', waterBody: { x: 0, z: -14, r0: 40, r1: 52, depth: 4.0, y: -1.4 },
    bg: 'badlands',
  },
  fantasy: {
    id: 'fantasy', name: 'Crystal Realm', blurb: 'Wizard spires under an aurora',
    art: [0x5b3a9e, 0xbfe0ff, 0xd86ac0],
    sky: [0x1b1240, 0x5b3a9e, 0xc46fb0, 0.44],
    fog: [0x6a4a9a, 45, 190],
    sun: { color: 0xd8c0ff, intensity: 1.06, dir: [-0.4, 0.66, -0.62] },
    hemi: [0xa98cff, 0x3a2a5e, 1.05],
    ambience: 'wind',
    terrain: 'rock', terrainTint: 0x6d5a94, pad: 'crystal', padColor: 0x7a68b8,
    motes: { color: 0xbfe0ff, count: 52, size: 0.095, speed: 0.55, spread: 26, kind: 'spark' },
    water: 'glow', waterBody: { x: -36, z: -42, r1: 19, depth: 3.6, y: -1.2 },
    bg: 'spires', aurora: true,
  },
};

export const THEME_ORDER = ['pigcity', 'islands', 'jungle', 'mountain', 'fortress', 'fantasy'];

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

const _m4 = new THREE.Matrix4();
const _qq = new THREE.Quaternion();
const _ee = new THREE.Euler();
const _vv = new THREE.Vector3();
const _ss = new THREE.Vector3();

export function push(list, geo, color, x, y, z, rx, ry, rz, sx, sy, sz) {
  _vv.set(x || 0, y || 0, z || 0);
  _ss.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
  _ee.set(rx || 0, ry || 0, rz || 0, 'XYZ');
  _qq.setFromEuler(_ee);
  _m4.compose(_vv, _qq, _ss);
  geo.applyMatrix4(_m4);
  list.push(colorize(geo, color));
  return geo;
}

export function pushV(list, geo, color, amount, rng, x, y, z, rx, ry, rz, sx, sy, sz) {
  _vv.set(x || 0, y || 0, z || 0);
  _ss.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
  _ee.set(rx || 0, ry || 0, rz || 0, 'XYZ');
  _qq.setFromEuler(_ee);
  _m4.compose(_vv, _qq, _ss);
  geo.applyMatrix4(_m4);
  list.push(colorizeVaried(geo, color, amount, rng.next));
  return geo;
}

function pushAcc(list, geo, color, x, y, z, rx, ry, rz, sx, sy, sz) {
  return push(list, geo, color, x, y, z, rx, ry, rz, sx, sy, sz);
}

export const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const sp = (r, a, b, ps, pl2, ts, tl) => new THREE.SphereGeometry(r, a || 10, b || 8, ps || 0, pl2 === undefined ? TAU : pl2, ts || 0, tl === undefined ? Math.PI : tl);
export const cy = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s || 8);
export const cn = (r, h, s) => new THREE.ConeGeometry(r, h, s || 8);
export const ico = (r, d) => new THREE.IcosahedronGeometry(r, d === undefined ? 0 : d);
export const oct = (r) => new THREE.OctahedronGeometry(r, 0);
const pl = (w, h) => new THREE.PlaneGeometry(w, h, 1, 1);

export function merge(list) {
  if (!list || !list.length) return null;
  if (list.length === 1) { const g = list[0]; g.computeBoundingSphere(); return g; }
  const g = mergeGeometries(list, false);
  for (let i = 0; i < list.length; i++) list[i].dispose();
  if (g) g.computeBoundingSphere();
  return g;
}

export function meshOf(geo, mat, name, castShadow, receiveShadow, staticMatrix) {
  if (!geo) return null;
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = !!castShadow;
  m.receiveShadow = !!receiveShadow;
  if (staticMatrix !== false) { m.matrixAutoUpdate = false; m.updateMatrix(); }
  return m;
}

/* ------------------------------------------------------------------ */
/* Flora & structures                                                  */
/* ------------------------------------------------------------------ */

export function treeRound(list, x, y, z, s, rng, leaf, trunk) {
  push(list, cy(0.14 * s, 0.22 * s, 1.5 * s, 7), trunk, x, y + 0.7 * s, z, 0, rng.range(0, TAU), rng.range(-0.06, 0.06));
  const blobs = rng.int(3, 4);
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * TAU + rng.range(-0.4, 0.4);
    const r = (0.9 - i * 0.1) * s * rng.range(0.85, 1.15);
    pushV(list, ico(r, 1), leaf, 0.18, rng,
      x + Math.cos(a) * r * 0.44, y + (1.5 + 0.45 * (i % 2)) * s + r * 0.25, z + Math.sin(a) * r * 0.44,
      rng.range(0, 1), rng.range(0, 2), rng.range(0, 1), 1, rng.range(0.78, 1.0), 1);
  }
}

export function treePine(list, x, y, z, s, rng, leaf, trunk) {
  push(list, cy(0.1 * s, 0.18 * s, 1.1 * s, 6), trunk, x, y + 0.5 * s, z);
  const tiers = rng.int(3, 4);
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    pushV(list, cn((1.3 - t * 0.78) * s, (1.55 - t * 0.3) * s, 7), leaf, 0.14, rng,
      x, y + (0.95 + i * 0.82) * s, z, 0, rng.range(0, TAU), 0);
  }
}

export function treePalm(list, x, y, z, s, rng, leaf, trunk) {
  const lean = rng.range(-0.24, 0.24);
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    push(list, cy(0.15 * s * (1 - t * 0.35), 0.17 * s * (1 - t * 0.3), 0.86 * s, 6),
      i % 2 ? shade(trunk, 0.07) : trunk,
      x + lean * t * t * 2.2 * s, y + (0.42 + i * 0.8) * s, z, 0, 0, -lean * t * 0.9);
  }
  const topX = x + lean * 2.2 * s, topY = y + (0.42 + segs * 0.8) * s;
  const fronds = rng.int(6, 7);
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * TAU + rng.range(-0.2, 0.2);
    pushV(list, bx(0.22 * s, 0.05 * s, 2.1 * s), leaf, 0.18, rng,
      topX + Math.cos(a) * 0.9 * s, topY + rng.range(-0.22, 0.2) * s, z + Math.sin(a) * 0.9 * s,
      rng.range(0.14, 0.42), -a, 0);
  }
  push(list, sp(0.22 * s, 8, 6), 0x8a5a2a, topX, topY - 0.1 * s, z);
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, TAU);
    push(list, sp(0.13 * s, 7, 5), 0x6dbf4a, topX + Math.cos(a) * 0.2 * s, topY - 0.28 * s, z + Math.sin(a) * 0.2 * s);
  }
}

export function bush(list, x, y, z, s, rng, color) {
  const n = rng.int(2, 3);
  for (let i = 0; i < n; i++) {
    pushV(list, ico(s * rng.range(0.5, 0.9), 0), color, 0.2, rng,
      x + rng.range(-0.5, 0.5) * s, y + s * 0.4, z + rng.range(-0.5, 0.5) * s,
      rng.range(0, 2), rng.range(0, 2), rng.range(0, 2));
  }
}

export function grassTuft(list, x, y, z, s, rng, color) {
  const n = rng.int(3, 4);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, TAU);
    push(list, cn(0.035 * s, 0.5 * s * rng.range(0.7, 1.3), 3), i % 2 ? shade(color, 0.12) : color,
      x + Math.cos(a) * 0.1 * s, y + 0.2 * s, z + Math.sin(a) * 0.1 * s,
      rng.range(-0.3, 0.3), a, rng.range(-0.3, 0.3));
  }
}

export function flower(list, x, y, z, s, rng) {
  const petal = rng.pick([0xff6b8a, 0xffd23f, 0xffffff, 0xc084fc, 0xff9f43]);
  push(list, cy(0.02 * s, 0.025 * s, 0.36 * s, 4), 0x3f8c2b, x, y + 0.18 * s, z);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    push(list, sp(0.07 * s, 6, 5), petal, x + Math.cos(a) * 0.08 * s, y + 0.38 * s, z + Math.sin(a) * 0.08 * s, 0, 0, 0, 1, 0.7, 1);
  }
  push(list, sp(0.055 * s, 6, 5), 0xffe066, x, y + 0.39 * s, z);
}

export function rockPile(list, x, y, z, s, rng, color) {
  const n = rng.int(1, 3);
  for (let i = 0; i < n; i++) {
    pushV(list, ico(s * rng.range(0.5, 1.1), 0), color, 0.18, rng,
      x + rng.range(-0.7, 0.7) * s, y + s * 0.28, z + rng.range(-0.7, 0.7) * s,
      rng.range(0, 3), rng.range(0, 3), rng.range(0, 3),
      rng.range(0.8, 1.3), rng.range(0.6, 0.95), rng.range(0.8, 1.3));
  }
}

export function mushroom(list, x, y, z, s, rng, cap, stem) {
  push(list, cy(0.1 * s, 0.14 * s, 0.42 * s, 7), stem, x, y + 0.21 * s, z);
  push(list, sp(0.34 * s, 10, 6, 0, TAU, 0, Math.PI / 2), cap, x, y + 0.4 * s, z, 0, 0, 0, 1, 0.72, 1);
  for (let i = 0; i < 4; i++) {
    const a = rng.range(0, TAU);
    push(list, sp(0.06 * s, 6, 5), 0xffffff, x + Math.cos(a) * 0.2 * s, y + 0.5 * s, z + Math.sin(a) * 0.2 * s, 0, 0, 0, 1, 0.5, 1);
  }
}

export function crystalSpire(list, x, y, z, s, rng, color) {
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, TAU), d = i === 0 ? 0 : rng.range(0.3, 0.8) * s;
    const h = (i === 0 ? 2.2 : rng.range(0.9, 1.7)) * s;
    push(list, oct(0.34 * s), color, x + Math.cos(a) * d, y + h * 0.48, z + Math.sin(a) * d,
      rng.range(-0.16, 0.16), rng.range(0, 2), rng.range(-0.16, 0.16), 1, h / (0.68 * s), 1);
  }
}

function cityBuilding(list, x, y, z, rng, pal) {
  const w = rng.range(2.6, 4.8), d = rng.range(2.6, 4.4), h = rng.range(3.4, 10);
  const body = rng.pick(pal.walls);
  const yaw = rng.range(-0.2, 0.2);
  push(list, bx(w, h, d), body, x, y + h / 2, z, 0, yaw, 0);
  const roof = rng.pick(pal.roofs);
  if (rng.chance(0.45)) {
    push(list, cn(Math.max(w, d) * 0.78, h * 0.34, 4), roof, x, y + h + h * 0.17, z, 0, yaw + Math.PI / 4, 0);
  } else {
    push(list, bx(w * 1.12, 0.28, d * 1.12), roof, x, y + h + 0.14, z, 0, yaw, 0);
    if (rng.chance(0.55)) push(list, bx(w * 0.24, h * 0.2, d * 0.24), shade(body, -0.2), x + w * 0.3, y + h + h * 0.1 + 0.28, z, 0, yaw, 0);
  }
  const floors = Math.max(1, Math.floor(h / 1.5));
  const perRow = Math.max(1, Math.floor(w / 1.15));
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < perRow; i++) {
      const u = -w / 2 + (i + 0.5) * (w / perRow);
      const wy = 1.05 + f * 1.45;
      if (wy > h - 0.7) continue;
      const lit = rng.chance(0.32);
      const wc = lit ? 0xffe08a : rng.pick(pal.windows);
      const cz = Math.cos(yaw), sx2 = Math.sin(yaw);
      push(list, bx(0.5, 0.62, 0.1), wc, x + u * cz - (-d / 2 - 0.04) * sx2, y + wy, z + u * sx2 + (-d / 2 - 0.04) * cz, 0, yaw, 0);
      push(list, bx(0.5, 0.62, 0.1), wc, x + u * cz - (d / 2 + 0.04) * sx2, y + wy, z + u * sx2 + (d / 2 + 0.04) * cz, 0, yaw, 0);
    }
  }
  push(list, bx(0.72, 1.08, 0.12), rng.pick(pal.doors), x, y + 0.54, z - d / 2 - 0.05, 0, yaw, 0);
  if (rng.chance(0.4)) {
    push(list, cy(0.05, 0.05, 1.7, 5), 0x8a8f96, x + w * 0.4, y + h + 0.85, z);
    push(list, bx(0.72, 0.46, 0.04), rng.pick(pal.flags), x + w * 0.4 + 0.37, y + h + 1.45, z);
  }
}

function lampPost(list, x, y, z) {
  push(list, cy(0.06, 0.1, 2.6, 6), 0x4a525c, x, y + 1.3, z);
  push(list, sp(0.17, 8, 6), 0x6d7681, x, y + 2.66, z);
  push(list, sp(0.12, 7, 5), 0xffe9a8, x, y + 2.58, z - 0.06);
}

function castleTower(list, x, y, z, r, h, rng, pal) {
  // the skirt is buried so the tower always meets rough terrain cleanly
  push(list, cy(r * 1.1, r * 1.25, 10, 12), shade(pal.stone, -0.08), x, y - 4.4, z);
  push(list, cy(r, r * 1.08, h + 9, 12), pal.stone, x, y + (h + 9) / 2 - 9, z);
  push(list, cy(r * 1.22, r * 1.22, 0.32, 12), shade(pal.stone, -0.12), x, y + h + 0.16, z);
  const n = 10;
  for (let i = 0; i < n; i++) {
    if (i % 2) continue;
    const a = (i / n) * TAU;
    push(list, bx(0.55, 0.55, 0.36), pal.stone, x + Math.cos(a) * r * 1.12, y + h + 0.6, z + Math.sin(a) * r * 1.12, 0, -a, 0);
  }
  push(list, cn(r * 1.28, h * 0.44, 12), pal.roof, x, y + h + 0.32 + h * 0.22, z);
  push(list, cy(0.05, 0.05, 1.2, 4), 0x8a8f96, x, y + h + 0.32 + h * 0.44 + 0.6, z);
  push(list, bx(0.82, 0.52, 0.05), pal.banner, x + 0.43, y + h + 0.32 + h * 0.44 + 0.9, z);
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, TAU);
    push(list, bx(0.42, 0.72, 0.12), 0x2c3440, x + Math.cos(a) * r * 0.99, y + h * (0.34 + i * 0.22), z + Math.sin(a) * r * 0.99, 0, -a, 0);
  }
}

function castleWall(list, x1, y1, z1, x2, y2, z2, h, stone) {
  const dx = x2 - x1, dz = z2 - z1;
  const len = Math.sqrt(dx * dx + dz * dz);
  const ang = Math.atan2(dx, dz);
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const y = Math.min(y1, y2);
  const depth = Math.max(y1, y2) - y + 10;
  push(list, bx(1.6, h + depth, len), stone, cx, y + (h + depth) / 2 - depth, cz, 0, ang, 0);
  const n = Math.max(2, Math.floor(len / 1.3));
  for (let i = 0; i < n; i++) {
    if (i % 2) continue;
    const t = (i + 0.5) / n;
    push(list, bx(0.65, 0.62, 0.85), stone, x1 + dx * t, y + h + 0.31, z1 + dz * t, 0, ang, 0);
  }
  push(list, bx(1.8, 0.24, len), shade(stone, -0.1), cx, y + h + 0.12, cz, 0, ang, 0);
}

function ruinArch(list, x, y, z, s, rng, color) {
  push(list, cy(0.34 * s, 0.4 * s, 3.0 * s, 9), color, x - 1.1 * s, y + 1.5 * s, z);
  push(list, cy(0.34 * s, 0.4 * s, 2.1 * s, 9), shade(color, -0.08), x + 1.1 * s, y + 1.05 * s, z);
  push(list, bx(3.1 * s, 0.44 * s, 0.82 * s), color, x, y + 3.1 * s, z, 0, 0, rng.range(-0.05, 0.05));
  for (let i = 0; i < 3; i++) {
    push(list, bx(0.52 * s, 0.34 * s, 0.52 * s), shade(color, -0.14),
      x + rng.range(-2.2, 2.2) * s, y + 0.17 * s, z + rng.range(-1.5, 1.5) * s, 0, rng.range(0, 2), rng.range(-0.2, 0.2));
  }
}

function pigStatue(list, x, y, z, s, rng, color) {
  push(list, bx(1.7 * s, 0.36 * s, 1.7 * s), shade(color, -0.16), x, y + 0.18 * s, z);
  push(list, sp(0.72 * s, 12, 9), color, x, y + 1.15 * s, z);
  push(list, sp(0.25 * s, 9, 7), shade(color, 0.16), x, y + 1.02 * s, z - 0.68 * s, 0, 0, 0, 1.2, 0.9, 0.6);
  push(list, sp(0.17 * s, 7, 6), color, x - 0.32 * s, y + 1.78 * s, z, 0, 0, 0.5, 0.5, 1, 0.8);
  push(list, sp(0.17 * s, 7, 6), color, x + 0.32 * s, y + 1.78 * s, z, 0, 0, -0.5, 0.5, 1, 0.8);
}

function mineCart(list, x, y, z) {
  push(list, bx(1.5, 0.8, 1.0), 0x8d5a2e, x, y + 0.72, z);
  push(list, bx(1.36, 0.22, 0.86), 0x4a4f57, x, y + 1.06, z);
  for (let i = -1; i <= 1; i += 2) {
    for (let j = -1; j <= 1; j += 2) {
      push(list, cy(0.22, 0.22, 0.1, 9), 0x3b4048, x + i * 0.5, y + 0.24, z + j * 0.5, Math.PI / 2, 0, 0);
    }
  }
}

function railTrack(list, x1, z1, x2, z2, y) {
  const dx = x2 - x1, dz = z2 - z1;
  const len = Math.sqrt(dx * dx + dz * dz);
  const ang = Math.atan2(dx, dz);
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  const px = Math.cos(ang), pz = -Math.sin(ang);
  for (let i = -1; i <= 1; i += 2) {
    push(list, bx(0.09, 0.09, len), 0x6d7178, cx + px * i * 0.34, y + 0.14, cz + pz * i * 0.34, 0, ang, 0);
  }
  const n = Math.max(2, Math.floor(len / 0.95));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    push(list, bx(0.98, 0.08, 0.17), 0x7a5334, x1 + dx * t, y + 0.05, z1 + dz * t, 0, ang, 0);
  }
}

function wizardTower(list, x, y, z, s, rng, pal) {
  push(list, cy(0.9 * s, 1.28 * s, 5.6 * s, 10), pal.wall, x, y + 2.8 * s, z);
  push(list, cy(1.08 * s, 1.08 * s, 0.32 * s, 10), shade(pal.wall, -0.14), x, y + 5.7 * s, z);
  push(list, cn(1.34 * s, 2.5 * s, 10), pal.roof, x, y + 7.05 * s, z);
  push(list, sp(0.26 * s, 8, 6), pal.glow, x, y + 8.35 * s, z);
  for (let i = 0; i < 4; i++) {
    const a = rng.range(0, TAU);
    push(list, bx(0.38 * s, 0.62 * s, 0.12 * s), 0x2c2340, x + Math.cos(a) * 0.92 * s, y + (1.6 + i * 1.1) * s, z + Math.sin(a) * 0.92 * s, 0, -a, 0);
  }
  push(list, new THREE.TorusGeometry(1.75 * s, 0.12 * s, 5, 16), pal.glow, x, y + 4.4 * s, z, Math.PI / 2 + 0.32, 0, 0);
}

function floatRock(list, x, y, z, s, rng, top, rock) {
  pushV(list, ico(s, 1), rock, 0.22, rng, x, y - s * 0.5, z,
    rng.range(0, 3), rng.range(0, 3), rng.range(0, 3), 1.2, 0.8, 1.1);
  push(list, cy(s * 1.16, s * 0.92, s * 0.44, 10), top, x, y + s * 0.06, z);
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, TAU);
    push(list, cn(s * 0.22, s * rng.range(0.5, 1.15), 5), shade(top, -0.16),
      x + Math.cos(a) * s * 0.62, y + s * 0.55, z + Math.sin(a) * s * 0.62);
  }
}

function miniIsland(list, x, y, z, s, rng, top, rock) {
  push(list, cy(s, s * 0.92, s * 0.38, 12), top, x, y, z);
  push(list, cn(s * 0.92, s * 1.6, 10), rock, x, y - s * 0.98, z, Math.PI, 0, 0);
  if (rng.chance(0.8)) treePalm(list, x + rng.range(-0.3, 0.3) * s, y + s * 0.19, z + rng.range(-0.3, 0.3) * s, s * 0.42, rng, 0x4fae3c, 0x8a5a2a);
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, TAU);
    pushV(list, ico(s * 0.17, 0), rock, 0.2, rng, x + Math.cos(a) * s * 0.72, y + s * 0.2, z + Math.sin(a) * s * 0.72);
  }
}

/* ------------------------------------------------------------------ */
/* Background                                                          */
/* ------------------------------------------------------------------ */

function buildBackground(theme, rng) {
  const list = [];
  const far = (theme.fog[2] || 200) * 0.74;
  const haze = (hex, t) => new THREE.Color(hex).lerp(new THREE.Color(theme.fog[0]), clamp(t, 0, 1)).getHex();

  if (theme.bg === 'skyline') {
    for (let ring = 0; ring < 2; ring++) {
      const dist = far * (0.6 + ring * 0.32);
      const n = 44;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng.range(-0.02, 0.02);
        const x = Math.cos(a) * dist, z = Math.sin(a) * dist - 30;
        const h = rng.range(8, 34) * (1 - ring * 0.3);
        const w = rng.range(4, 9);
        push(list, bx(w, h, w), haze(rng.pick([0x6f86a8, 0x8296b0, 0x5d7595]), 0.34 + ring * 0.3), x, h / 2 - 3, z, 0, rng.range(0, 1), 0);
        if (rng.chance(0.3)) push(list, cn(w * 0.8, h * 0.2, 4), haze(0x4f6480, 0.4 + ring * 0.3), x, h - 3 + h * 0.1, z, 0, Math.PI / 4, 0);
      }
    }
  } else if (theme.bg === 'peaks') {
    for (let ring = 0; ring < 3; ring++) {
      const dist = far * (0.5 + ring * 0.26);
      const n = 15 + ring * 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng.range(-0.05, 0.05);
        const x = Math.cos(a) * dist, z = Math.sin(a) * dist * 0.85 - 20;
        const h = rng.range(26, 66) * (1 - ring * 0.2);
        push(list, cn(h * rng.range(0.42, 0.62), h, 5), haze(0x7f93a8, 0.3 + ring * 0.28), x, h / 2 - 8, z, 0, rng.range(0, 2), 0);
        push(list, cn(h * 0.2, h * 0.34, 5), haze(0xffffff, 0.24 + ring * 0.3), x, h * 0.83 - 8, z, 0, rng.range(0, 2), 0);
      }
    }
  } else if (theme.bg === 'hills') {
    for (let ring = 0; ring < 3; ring++) {
      const dist = far * (0.44 + ring * 0.24);
      const n = 13 + ring * 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng.range(-0.06, 0.06);
        const x = Math.cos(a) * dist, z = Math.sin(a) * dist * 0.9 - 14;
        const h = rng.range(11, 32) * (1 - ring * 0.22);
        const w = rng.range(17, 42);
        push(list, sp(w, 10, 6, 0, TAU, 0, Math.PI / 2), haze(ring === 0 ? 0x4f8f4a : 0x6fa86a, 0.26 + ring * 0.3),
          x, -3, z, 0, 0, 0, 1, h / w, 1);
      }
    }
  } else if (theme.bg === 'badlands') {
    for (let ring = 0; ring < 2; ring++) {
      const dist = far * (0.54 + ring * 0.3);
      const n = 20 + ring * 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng.range(-0.05, 0.05);
        const x = Math.cos(a) * dist, z = Math.sin(a) * dist * 0.9 - 18;
        const h = rng.range(7, 24);
        push(list, cy(h * rng.range(0.18, 0.4), h * rng.range(0.3, 0.6), h, 6),
          haze(0xa9755a, 0.3 + ring * 0.32), x, h / 2 - 4, z, 0, rng.range(0, 2), 0);
      }
    }
    const d = far * 0.5;
    for (let i = 0; i < 4; i++) {
      const a = -1.95 + i * 0.3;
      const x = Math.cos(a) * d, z = Math.sin(a) * d - 26;
      const h = 22 + i * 4;
      push(list, cy(3.6, 4.2, h, 10), haze(0x8f8577, 0.42), x, h / 2 - 2, z);
      push(list, cn(4.8, 7.5, 10), haze(0x8f4a5a, 0.42), x, h + 1.6, z);
    }
  } else if (theme.bg === 'spires') {
    for (let ring = 0; ring < 2; ring++) {
      const dist = far * (0.5 + ring * 0.3);
      const n = 17 + ring * 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng.range(-0.05, 0.05);
        const x = Math.cos(a) * dist, z = Math.sin(a) * dist * 0.9 - 16;
        const h = rng.range(18, 56);
        push(list, oct(h * 0.2), haze(rng.pick([0x8f6ad8, 0x6a8fe0, 0xb06ad8]), 0.24 + ring * 0.3),
          x, h * 0.5 + rng.range(-8, 14), z, rng.range(-0.2, 0.2), rng.range(0, 2), rng.range(-0.2, 0.2),
          1, h / (h * 0.4), 1);
      }
    }
  } else if (theme.bg === 'floaties') {
    for (let i = 0; i < 11; i++) {
      const a = rng.range(0, TAU);
      const dist = rng.range(far * 0.32, far * 0.72);
      const x = Math.cos(a) * dist, z = Math.sin(a) * dist * 0.9 - 20;
      miniIsland(list, x, rng.range(-16, 36), z, rng.range(4, 12), rng, haze(0x63c74d, 0.26), haze(0x8a6a4a, 0.3));
    }
  }

  const geo = merge(list);
  return meshOf(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }), 'bg', false, false);
}

/* ------------------------------------------------------------------ */
/* Environment                                                         */
/* ------------------------------------------------------------------ */

export class Environment {
  constructor(themeId, opts = {}) {
    this.themeId = THEMES[themeId] ? themeId : 'pigcity';
    this.theme = THEMES[this.themeId];
    this.density = opts.density === undefined ? 1 : opts.density;
    this.seed = opts.seed === undefined ? 20260101 : (opts.seed | 0);
    const rng = makeRng(this.seed);
    this.rng = rng;
    this.time = 0;
    this.own = [];                 // materials this instance owns

    this.group = new THREE.Group();
    this.group.name = 'env_' + this.themeId;

    this._buildLights();
    this._buildSky();
    this._buildTerrain(rng);
    this._buildProps(rng);
    const bgMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    this.own.push(bgMat);
    const bg = buildBackground(this.theme, rng);
    if (bg) { bg.material = bgMat; this.group.add(bg); }
    this._buildClouds(rng, opts.clouds === undefined ? 8 : opts.clouds);
    this._buildWater(rng);
    if (this.theme.aurora) this._buildAurora();
    this._buildMotes(rng);
  }

  groundHeight(x, z) { return terrainHeight(this.theme, this.seed, x, z); }

  /* ---------------- lights ---------------- */

  _buildLights() {
    const s = this.theme.sun;
    this.sun = new THREE.DirectionalLight(s.color, s.intensity);
    this.sun.position.set(s.dir[0] * 62, s.dir[1] * 62, s.dir[2] * 62);
    this.sun.target.position.set(0, 2, -16);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -27; sc.right = 27; sc.top = 26; sc.bottom = -16; sc.near = 8; sc.far = 160;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0009;
    this.sun.shadow.normalBias = 0.04;
    this.sun.userData.canShadow = true;
    this.group.add(this.sun);
    this.group.add(this.sun.target);

    const h = this.theme.hemi;
    this.hemi = new THREE.HemisphereLight(h[0], h[1], h[2]);
    this.group.add(this.hemi);

    this.fill = new THREE.DirectionalLight(0xffffff, 0.2);
    this.fill.position.set(-s.dir[0] * 30, 20, -s.dir[2] * 30 - 24);
    this.group.add(this.fill);
  }

  /* ---------------- sky ---------------- */

  _buildSky() {
    const sky = this.theme.sky;
    const geo = new THREE.SphereGeometry(420, 22, 14);
    this.skyMesh = new THREE.Mesh(geo, matSky(sky[0], sky[1], sky[2], sky[3]));
    this.skyMesh.name = 'sky';
    this.skyMesh.renderOrder = -10;
    this.skyMesh.matrixAutoUpdate = false;
    this.skyMesh.updateMatrix();
    this.group.add(this.skyMesh);

    const s = this.theme.sun;
    const sm = new THREE.MeshBasicMaterial({
      map: sunTexture(), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
    });
    this.own.push(sm);
    this.sunSprite = new THREE.Mesh(pl(160, 160), sm);
    this.sunSprite.position.set(s.dir[0] * 340, Math.max(34, s.dir[1] * 340), s.dir[2] * 340);
    this.sunSprite.lookAt(0, 4, 0);
    this.sunSprite.renderOrder = -9;
    this.group.add(this.sunSprite);
  }

  /* ---------------- terrain ---------------- */

  _buildTerrain(rng) {
    const th = this.theme;
    const size = 350;
    const segs = Math.round(46 * (0.62 + this.density * 0.45));
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const n = pos.count;
    const colors = new Float32Array(n * 3);
    const c = new THREE.Color();
    const tint = new THREE.Color(th.terrainTint);
    const low = new THREE.Color(shade(th.terrainTint, -0.34));
    const high = new THREE.Color(shade(th.terrainTint, 0.32));
    const white = new THREE.Color(0xffffff);
    const P = terrainParams(th.terrain);

    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = terrainHeight(th, this.seed, x, z);
      pos.setY(i, h);
      const t = clamp((h + P.amp * 0.35) / (P.amp * 1.15), 0, 1);
      c.copy(low).lerp(tint, clamp(t * 1.7, 0, 1));
      if (t > 0.6) c.lerp(high, (t - 0.6) / 0.4);
      if (th.terrain === 'rock' && h > P.amp * 0.4) c.lerp(white, clamp((h - P.amp * 0.4) / (P.amp * 0.55), 0, 0.7));
      const j = 1 + vnoise(x * 0.8, z * 0.8, this.seed + 900) * 0.08;
      colors[i * 3] = c.r * j; colors[i * 3 + 1] = c.g * j; colors[i * 3 + 2] = c.b * j;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    const mapTex = th.terrain === 'rock' ? rockTexture(th.id === 'fantasy' ? 0x6d5a94 : 0x8c8577) : grassTexture(th.terrainTint);
    mapTex.repeat.set(48, 48);
    const mat = new THREE.MeshToonMaterial({ map: mapTex, vertexColors: true, gradientMap: toonGradient(4) });
    this.own.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.name = 'terrain';
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    this.group.add(m);
    this.terrainMesh = m;

    if (th.terrain === 'island') this._buildIslandUnderside();

    if (th.pad) {
      const pad = this._buildPad(th);
      if (pad) this.group.add(pad);
    }
  }

  _buildIslandUnderside() {
    const rings = 9, radial = 26, stride = radial + 1;
    const verts = [], idx = [], uvs = [], cols = [];
    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const rad = 80 * (1 - Math.pow(t, 1.45)) * (1 - t * 0.14);
      const y = -2 - t * t * 36;
      for (let a = 0; a <= radial; a++) {
        const ang = (a / radial) * TAU;
        const wob = 1 + vnoise(Math.cos(ang) * 2 + 5, Math.sin(ang) * 2 + t * 4, 4242) * 0.15 * (1 - t * 0.5);
        verts.push(Math.cos(ang) * rad * wob, y + vnoise(a * 0.7, r * 1.3, 99) * 2.6 * t, Math.sin(ang) * rad * wob);
        uvs.push(a / radial * 6, t * 6);
        const cc = new THREE.Color(0x8a6a4a).lerp(new THREE.Color(0x4e3b2a), t);
        const j = 1 + vnoise(verts[(r * stride + a) * 3] * 0.3, verts[(r * stride + a) * 3 + 2] * 0.3, 7) * 0.14;
        cols.push(cc.r * j, cc.g * j, cc.b * j);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let a = 0; a < radial; a++) {
        const i0 = r * stride + a, i1 = i0 + 1, i2 = i0 + stride, i3 = i2 + 1;
        idx.push(i0, i2, i1, i1, i2, i3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const rt = rockTexture(0x8a6a4a);
    rt.repeat.set(1, 1);
    const mat = new THREE.MeshToonMaterial({ map: rt, vertexColors: true, gradientMap: toonGradient(3), side: THREE.DoubleSide });
    this.own.push(mat);
    const m = new THREE.Mesh(g, mat);
    m.name = 'islandUnder';
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    this.group.add(m);
  }

  _buildPad(th) {
    const w = 48, d = 64;
    const geo = new THREE.PlaneGeometry(w, d, 10, 14);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const n = pos.count;
    const colors = new Float32Array(n * 3);
    const c = new THREE.Color();
    const base = th.padColor;
    const tintC = new THREE.Color(th.terrainTint);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), z = pos.getZ(i) - 12;
      pos.setY(i, 0.06 + vnoise(x * 0.5, z * 0.5, 555) * 0.014);
      const edge = clamp((Math.max(Math.abs(x) / (w / 2), Math.max((-z - 33) / 14, (z - 3) / 14)) - 0.6) / 0.4, 0, 1);
      c.setHex(base);
      c.multiplyScalar(1 + vnoise(x * 1.4, z * 1.4, 91) * 0.09);
      c.lerp(tintC, edge * 0.9);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.translate(0, 0, -12);
    const mapTex = th.pad === 'crystal' ? rockTexture(base) : pavementTexture(base);
    mapTex.repeat.set(17, 23);
    const mat = new THREE.MeshToonMaterial({ map: mapTex, vertexColors: true, gradientMap: toonGradient(4) });
    this.own.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.name = 'pad';
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    return m;
  }

  /* ---------------- props ---------------- */

  _buildProps(rng) {
    const th = this.theme;
    const id = th.id;
    const density = this.density;
    const count = (n) => Math.max(2, Math.round(n * density));
    const green = [], structs = [], accents = [];

    const spot = (rMin, rMax, zBias) => {
      for (let tries = 0; tries < 26; tries++) {
        const a = rng.range(0, TAU);
        const r = rng.range(rMin, rMax);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r + (zBias || 0);
        if (playMask(x, z) > 0.05) continue;
        if (Math.abs(x) < 10 && z > -42 && z < 9) continue;
        if (Math.sqrt(x * x + z * z) > 105) continue;
        return { x: x, z: z, y: this.groundHeight(x, z) };
      }
      return null;
    };

    if (id === 'pigcity') {
      const pal = {
        walls: [0xd8c9a8, 0xc4b393, 0xe0d4b8, 0xb9a98c, 0xcfd8dd, 0xe8b8a0],
        roofs: [0xb4553c, 0x8f4230, 0x6f7f8c, 0x9c6b3f, 0x4f7f6f],
        windows: [0x7fb6d8, 0x9fd0e8, 0x6f9fc0],
        doors: [0x7a4f26, 0x5e3b21, 0x8f5c26],
        flags: [0xe8384f, 0x3fb0e8, 0xffd23f, 0x59b64a],
      };
      for (let i = 0; i < count(22); i++) { const p = spot(21, 64, -14); if (p) cityBuilding(structs, p.x, p.y, p.z, rng, pal); }
      for (let i = 0; i < count(9); i++) { const p = spot(12, 24, -5); if (p) lampPost(structs, p.x, p.y, p.z); }
      for (let i = 0; i < count(12); i++) {
        const p = spot(11, 28, -6); if (!p) continue;
        if (rng.chance(0.5)) {
          push(structs, cy(0.32, 0.32, rng.range(1.8, 3.6), 8), 0x8a9099, p.x, p.y + 0.32, p.z, Math.PI / 2, rng.range(0, 2), 0);
        } else {
          const s = rng.range(0.5, 1.05);
          push(structs, bx(s, s, s), rng.pick([0xb5793c, 0xa06a34]), p.x, p.y + s / 2, p.z, 0, rng.range(0, 1), 0);
        }
      }
      for (let i = 0; i < count(34); i++) { const p = spot(8, 44, -4); if (p) grassTuft(green, p.x, p.y, p.z, rng.range(0.7, 1.5), rng, 0x5cae46); }
      for (let i = 0; i < count(9); i++) { const p = spot(13, 44, -6); if (p) treeRound(green, p.x, p.y, p.z, rng.range(0.7, 1.2), rng, 0x4f9e3c, 0x7a5334); }
    } else if (id === 'islands') {
      for (let i = 0; i < count(28); i++) {
        const p = spot(7, 50, -6); if (!p) continue;
        const r = rng.next();
        if (r < 0.4) treePalm(green, p.x, p.y, p.z, rng.range(0.75, 1.4), rng, 0x4fae3c, 0x8a5a2a);
        else if (r < 0.72) bush(green, p.x, p.y, p.z, rng.range(0.5, 1.05), rng, rng.pick([0x59b64a, 0x63c74d, 0x3f9b3a]));
        else grassTuft(green, p.x, p.y, p.z, rng.range(0.8, 1.6), rng, 0x63c74d);
      }
      for (let i = 0; i < count(15); i++) { const p = spot(8, 46, -6); if (p) flower(green, p.x, p.y, p.z, rng.range(0.7, 1.4), rng); }
      for (let i = 0; i < count(5); i++) {
        const p = spot(16, 42, -12); if (!p) continue;
        const a = rng.range(0, TAU), len = rng.range(6, 14);
        const cols = [0xe8384f, 0xf5a623, 0xffd23f, 0x59b64a, 0x3fb0e8, 0x9b59d0];
        for (let k = 0; k < 6; k++) {
          const t = (k - 2.5) / 6;
          push(structs, bx(1.7, 0.17, len / 6), cols[k],
            p.x - Math.sin(a) * t * len, p.y + 0.16 + Math.cos(k * 0.7) * 0.12, p.z - Math.cos(a) * t * len, 0, a, 0);
        }
      }
      for (let i = 0; i < count(7); i++) {
        const p = spot(9, 44, -6); if (!p) continue;
        rockPile(structs, p.x, p.y, p.z, rng.range(0.5, 1.5), rng, 0x8a6a4a);
      }
      for (let i = 0; i < count(4); i++) {
        const a = rng.range(0, TAU), d = rng.range(28, 54);
        const x = Math.cos(a) * d, z = Math.sin(a) * d - 12, y = rng.range(-8, 14);
        miniIsland(structs, x, y, z, rng.range(2.6, 5.4), rng, 0x63c74d, 0x8a6a4a);
        this._addWaterfall(x + rng.range(-1.5, 1.5), y - 0.6, z + rng.range(-1, 1), rng.range(9, 20), rng.range(1.3, 2.6));
      }
    } else if (id === 'jungle') {
      for (let i = 0; i < count(42); i++) {
        const p = spot(8, 48, -8); if (!p) continue;
        const r = rng.next();
        if (r < 0.38) treeRound(green, p.x, p.y, p.z, rng.range(0.9, 1.75), rng, rng.pick([0x2f7a2c, 0x3f9b3a, 0x4fae3c]), 0x6b4a2a);
        else if (r < 0.6) treePalm(green, p.x, p.y, p.z, rng.range(0.8, 1.4), rng, 0x3f9b3a, 0x7a5334);
        else if (r < 0.82) bush(green, p.x, p.y, p.z, rng.range(0.6, 1.35), rng, rng.pick([0x2f7a2c, 0x3f9b3a]));
        else grassTuft(green, p.x, p.y, p.z, rng.range(0.9, 1.8), rng, 0x4fa33c);
      }
      for (let i = 0; i < count(7); i++) { const p = spot(14, 42, -10); if (p) ruinArch(structs, p.x, p.y, p.z, rng.range(0.7, 1.3), rng, rng.pick([0xa89b82, 0x8f8570, 0xb9a68c])); }
      for (let i = 0; i < count(4); i++) { const p = spot(17, 42, -12); if (p) pigStatue(structs, p.x, p.y, p.z, rng.range(0.8, 1.4), rng, 0xa89b82); }
      for (let i = 0; i < count(16); i++) { const p = spot(8, 36, -6); if (p) mushroom(green, p.x, p.y, p.z, rng.range(0.6, 1.5), rng, rng.pick([0xe8384f, 0xf5a623, 0xd86ac0]), 0xf0e6d2); }
      for (let i = 0; i < count(13); i++) { const p = spot(9, 40, -6); if (p) rockPile(structs, p.x, p.y, p.z, rng.range(0.5, 1.5), rng, 0x8a8577); }
      for (let i = 0; i < count(10); i++) {
        const p = spot(13, 38, -10); if (!p) continue;
        const h = rng.range(6, 13);
        push(green, cy(0.17, 0.3, h, 6), 0x5c4326, p.x, p.y + h / 2, p.z);
        for (let v = 0; v < 4; v++) {
          const a = rng.range(0, TAU);
          push(green, cy(0.045, 0.055, rng.range(2, 5.5), 4), 0x3f8c2b,
            p.x + Math.cos(a) * 0.55, p.y + h - rng.range(0.6, 2.4), p.z + Math.sin(a) * 0.55);
        }
        pushV(green, ico(rng.range(1.5, 2.5), 1), 0x2f7a2c, 0.2, rng, p.x, p.y + h + 0.7, p.z);
      }
    } else if (id === 'mountain') {
      for (let i = 0; i < count(28); i++) {
        const p = spot(9, 50, -8); if (!p) continue;
        if (rng.chance(0.5)) treePine(green, p.x, p.y, p.z, rng.range(0.8, 1.65), rng, rng.pick([0x2f6b3f, 0x357a48, 0x28593a]), 0x6b4a2a);
        else rockPile(structs, p.x, p.y, p.z, rng.range(0.6, 1.9), rng, rng.pick([0x8c8577, 0x9aa4ad, 0x77808a]));
      }
      for (let i = 0; i < count(11); i++) { const p = spot(11, 40, -6); if (p) crystalSpire(structs, p.x, p.y, p.z, rng.range(0.6, 1.5), rng, rng.pick([0x9fd8ff, 0xbfeaff, 0xdff6ff])); }
      {
        const a = rng.range(2.1, 3.7), d = rng.range(21, 29);
        const x = Math.cos(a) * d, z = Math.sin(a) * d - 12;
        const y = this.groundHeight(x, z);
        push(structs, sp(3.6, 12, 8, 0, TAU, 0, Math.PI / 2), 0x77808a, x, y, z, 0, 0, 0, 1, 0.9, 0.7);
        push(structs, bx(2.5, 2.7, 0.34), 0x2a2f36, x, y + 1.25, z - 0.5);
        push(structs, bx(3.2, 0.34, 0.66), 0x7a5334, x, y + 2.8, z - 0.4);
        railTrack(structs, x, z + 0.6, x + rng.range(-7, 7), z + rng.range(9, 16), y);
        mineCart(structs, x + rng.range(-2.5, 2.5), y, z + rng.range(5, 9));
      }
      for (let i = 0; i < count(11); i++) {
        const p = spot(9, 36, -6); if (!p) continue;
        push(structs, cy(0.13, 0.15, 2.7, 6), 0x7a5334, p.x - 0.95, p.y + 1.35, p.z);
        push(structs, cy(0.13, 0.15, 2.7, 6), 0x7a5334, p.x + 0.95, p.y + 1.35, p.z);
        push(structs, bx(2.4, 0.19, 0.22), 0x8a5f38, p.x, p.y + 2.72, p.z);
      }
      for (let i = 0; i < count(20); i++) { const p = spot(8, 38, -6); if (p) grassTuft(green, p.x, p.y, p.z, rng.range(0.6, 1.25), rng, rng.chance(0.4) ? 0xdfe9ef : 0x6f9c5a); }
    } else if (id === 'fortress') {
      const R = 34;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.2;
        const x = Math.cos(a) * R, z = Math.sin(a) * R - 14;
        const y = this.groundHeight(x, z);
        castleTower(structs, x, y, z, rng.range(1.9, 2.7), rng.range(7.5, 12.5), rng, {
          stone: rng.pick([0xb9a68c, 0xa89b82, 0xc4b393]),
          roof: rng.pick([0x8f4230, 0x6b4a8f, 0x3f6b8f]),
          banner: rng.pick([0xe8384f, 0xffd23f, 0x59b64a]),
        });
        const a2 = ((i + 1) / 8) * TAU + 0.2;
        const x2 = Math.cos(a2) * R, z2 = Math.sin(a2) * R - 14;
        castleWall(structs, x, y, z, x2, this.groundHeight(x2, z2), z2, rng.range(3.6, 5.2), 0xb9a68c);
      }
      for (let i = 0; i < count(10); i++) {
        const p = spot(12, 29, -6); if (!p) continue;
        const s = rng.range(1.2, 2.2);
        push(structs, cn(s * 1.32, s * 1.95, 8), rng.pick([0xe0d4b8, 0xd8c9a8]), p.x, p.y + s * 0.97, p.z);
        push(structs, bx(s * 2.3, 0.12, s * 2.3), 0x8a7a5c, p.x, p.y + 0.06, p.z);
        push(structs, cn(0.09, s * 0.52, 6), rng.pick([0xe8384f, 0x3fb0e8]), p.x, p.y + s * 2.15, p.z);
      }
      for (let i = 0; i < count(14); i++) {
        const p = spot(11, 31, -6); if (!p) continue;
        push(structs, cy(0.35, 0.35, 0.88, 10), 0x8a5f38, p.x, p.y + 0.44, p.z);
        push(structs, cy(0.37, 0.37, 0.11, 10), 0x6b4a2a, p.x, p.y + 0.9, p.z);
      }
      for (let i = 0; i < count(22); i++) {
        const p = spot(9, 44, -6); if (!p) continue;
        if (rng.chance(0.5)) grassTuft(green, p.x, p.y, p.z, rng.range(0.7, 1.45), rng, 0x8aa84e);
        else bush(green, p.x, p.y, p.z, rng.range(0.5, 1.05), rng, 0x6f8c3f);
      }
      for (let i = 0; i < count(8); i++) { const p = spot(15, 44, -8); if (p) treeRound(green, p.x, p.y, p.z, rng.range(0.7, 1.2), rng, 0x6f8c3f, 0x6b4a2a); }
      for (let i = 0; i < count(7); i++) {
        const p = spot(13, 28, -8); if (!p) continue;
        push(structs, cy(0.11, 0.22, 1.25, 6), 0x4a4f57, p.x, p.y + 0.62, p.z);
        push(structs, cy(0.44, 0.25, 0.36, 8), 0x6d7681, p.x, p.y + 1.34, p.z);
        pushAcc(accents, sp(0.34, 8, 6), 0xff9f43, p.x, p.y + 1.56, p.z);
      }
    } else if (id === 'fantasy') {
      for (let i = 0; i < count(5); i++) {
        const p = spot(19, 48, -10); if (!p) continue;
        wizardTower(structs, p.x, p.y, p.z, rng.range(0.7, 1.3), rng, {
          wall: rng.pick([0x6d5a94, 0x7a68b8, 0x5b4a86]),
          roof: rng.pick([0x9b59d0, 0x5b8fd8, 0xd86ac0]),
          glow: 0xbfe0ff,
        });
      }
      for (let i = 0; i < count(24); i++) {
        const p = spot(8, 44, -6); if (!p) continue;
        crystalSpire(structs, p.x, p.y, p.z, rng.range(0.5, 1.8), rng, rng.pick([0xbfe0ff, 0x9b59d0, 0x5b8fd8, 0xff9fd8]));
        pushAcc(accents, oct(rng.range(0.2, 0.5)), rng.pick([0xd8f0ff, 0xe0c0ff]), p.x, p.y + rng.range(1.2, 3.2), p.z);
      }
      for (let i = 0; i < count(8); i++) {
        const a = rng.range(0, TAU), d = rng.range(22, 52);
        floatRock(structs, Math.cos(a) * d, rng.range(5, 22), Math.sin(a) * d - 10, rng.range(1.7, 4.2), rng, 0x7a68b8, 0x5b4a86);
      }
      for (let i = 0; i < count(18); i++) {
        const p = spot(8, 38, -6); if (!p) continue;
        mushroom(green, p.x, p.y, p.z, rng.range(0.7, 1.8), rng, rng.pick([0x9b59d0, 0x5b8fd8, 0xd86ac0]), 0xe6dcf2);
        pushAcc(accents, sp(0.13, 6, 5), 0xd8f0ff, p.x, p.y + rng.range(0.6, 1.4), p.z);
      }
      for (let i = 0; i < count(13); i++) {
        const p = spot(9, 42, -6); if (!p) continue;
        push(green, cy(0.17, 0.32, 3.6, 6), 0x4a3a6b, p.x, p.y + 1.8, p.z, 0, 0, rng.range(-0.22, 0.22));
        for (let k = 0; k < 3; k++) {
          const a = rng.range(0, TAU);
          pushV(green, ico(rng.range(0.9, 1.55), 0), 0xb06ad8, 0.24, rng,
            p.x + Math.cos(a) * 0.75, p.y + 3.5 + k * 0.55, p.z + Math.sin(a) * 0.75);
        }
      }
      for (let i = 0; i < count(4); i++) {
        const p = spot(15, 36, -8); if (!p) continue;
        const s = rng.range(1.2, 2.0);
        push(structs, bx(0.52 * s, 4.1 * s, 0.52 * s), 0x5b4a86, p.x - 1.45 * s, p.y + 2.05 * s, p.z);
        push(structs, bx(0.52 * s, 4.1 * s, 0.52 * s), 0x5b4a86, p.x + 1.45 * s, p.y + 2.05 * s, p.z);
        push(structs, bx(3.7 * s, 0.62 * s, 0.62 * s), 0x6d5a94, p.x, p.y + 4.3 * s, p.z);
        pushAcc(accents, sp(0.32 * s, 8, 6), 0xd8f0ff, p.x, p.y + 5.0 * s, p.z);
      }
    }

    this.greenMesh = meshOf(merge(green), toonVertexColor(), 'propsGreen', true, true);
    this.structMesh = meshOf(merge(structs), toonVertexColor(), 'propsStruct', true, true);
    if (this.greenMesh) this.group.add(this.greenMesh);
    if (this.structMesh) this.group.add(this.structMesh);

    if (accents.length) {
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, toneMapped: false });
      this.own.push(mat);
      this.accentMesh = meshOf(merge(accents), mat, 'propsAccent', false, false);
      if (this.accentMesh) this.group.add(this.accentMesh);
    }
  }

  _addWaterfall(x, y, z, h, w) {
    const g = new THREE.PlaneGeometry(w, h, 1, 4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + h / 2) / h;
      pos.setX(i, pos.getX(i) * (0.5 + t * 0.7));
    }
    g.computeVertexNormals();
    const t2 = streakTexture();
    t2.repeat.set(1, 2);
    const mat = new THREE.MeshBasicMaterial({
      map: t2, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, fog: true, toneMapped: false,
    });
    this.own.push(mat);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y - h / 2, z);
    m.lookAt(0, m.position.y, 0);
    m.renderOrder = 2;
    this.group.add(m);
    if (!this.waterfalls) this.waterfalls = [];
    this.waterfalls.push(m);
  }

  /* ---------------- clouds ---------------- */

  _buildClouds(rng, n) {
    const mat = new THREE.MeshBasicMaterial({
      map: cloudPuff(), transparent: true, depthWrite: false, opacity: 0.94, fog: true, toneMapped: false,
    });
    this.own.push(mat);
    const list = [];
    const look = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const origin = new THREE.Vector3(0, 6, 0);
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU);
      const d = rng.range(52, 220);
      const x = Math.cos(a) * d, z = Math.sin(a) * d - 30;
      const y = rng.range(22, 72);
      const s = rng.range(11, 32);
      const g = pl(s * 2.5, s);
      look.lookAt(new THREE.Vector3(x, y, z), origin, new THREE.Vector3(0, 1, 0));
      q.setFromRotationMatrix(look);
      _m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(_m4);
      list.push(colorize(g, rng.chance(0.28) ? 0xffe9d0 : 0xffffff));
    }
    this.cloudMesh = meshOf(merge(list), mat, 'clouds', false, false, true);
    if (this.cloudMesh) {
      this.cloudMesh.renderOrder = -5;
      this.cloudMesh.matrixAutoUpdate = true;   // drifts slowly
      this.group.add(this.cloudMesh);
    }
  }

  /* ---------------- water ---------------- */

  _buildWater(rng) {
    const kind = this.theme.water;
    if (!kind) return;
    const wb = this.theme.waterBody;

    if (kind === 'cloudsea') {
      const t = cloudPuff().clone();
      t.needsUpdate = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(16, 16);
      if (!this.ownMaps) this.ownMaps = [];
      this.ownMaps.push(t);
      const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.9, depthWrite: false, fog: true, toneMapped: false });
      this.own.push(mat);
      const geo = pl(560, 560);
      geo.rotateX(-Math.PI / 2);
      this.water = new THREE.Mesh(geo, mat);
      this.water.position.set(0, -28, -20);
      this.water.renderOrder = -4;
      this.water.matrixAutoUpdate = false;
      this.water.updateMatrix();
      this.group.add(this.water);
      this.waterScroll = 0.0035;
      return;
    }
    if (!wb) return;

    const col = kind === 'glow' ? 0x8a5ae0 : kind === 'moat' ? 0x4a7fa8 : kind === 'lake' ? 0x5aa8d8 : 0x4f9ec8;
    let geo;
    if (wb.r0 === undefined) geo = new THREE.CircleGeometry(wb.r1 * 0.97, 30);
    else geo = new THREE.RingGeometry(wb.r0 * 1.02, wb.r1 * 0.98, 40, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = matWater(col);
    this.water = new THREE.Mesh(geo, mat);
    this.water.position.set(wb.x, wb.y, wb.z);
    this.water.matrixAutoUpdate = false;
    this.water.updateMatrix();
    this.group.add(this.water);
    this.waterScroll = 0;

    if (kind === 'glow') {
      const gm = new THREE.MeshBasicMaterial({ color: 0xb08cff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      this.own.push(gm);
      const gg = new THREE.CircleGeometry(wb.r1 * 1.05, 30);
      gg.rotateX(-Math.PI / 2);
      const glow = new THREE.Mesh(gg, gm);
      glow.position.set(wb.x, wb.y + 0.06, wb.z);
      this.group.add(glow);
      this.waterGlow = glow;
    }
  }

  /* ---------------- aurora ---------------- */

  _buildAurora() {
    this.auroras = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: auroraTexture(), transparent: true, opacity: 0.45, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false, toneMapped: false, side: THREE.DoubleSide,
      });
      this.own.push(mat);
      const mesh = new THREE.Mesh(pl(340, 96), mat);
      const a = -1.2 + i * 0.95;
      mesh.position.set(Math.cos(a) * 250, 74 + i * 14, Math.sin(a) * 250 - 40);
      mesh.lookAt(0, 24, 0);
      mesh.rotateZ(i * 0.42);
      mesh.renderOrder = -8;
      this.group.add(mesh);
      this.auroras.push({ mesh: mesh, phase: i * 1.7, baseY: mesh.position.y });
    }
  }

  /* ---------------- motes ---------------- */

  _buildMotes(rng) {
    const cfg = this.theme.motes;
    if (!cfg) return;
    const n = Math.max(6, Math.round(cfg.count * (0.4 + this.density * 0.6)));
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const data = [];
    const c = new THREE.Color(cfg.color);
    for (let i = 0; i < n; i++) {
      const x = rng.range(-cfg.spread, cfg.spread);
      const z = rng.range(-cfg.spread - 12, 8);
      const y = rng.range(0.4, cfg.kind === 'snow' ? 17 : 12);
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const j = rng.range(0.7, 1);
      col[i * 3] = c.r * j; col[i * 3 + 1] = c.g * j; col[i * 3 + 2] = c.b * j;
      data.push({ phase: rng.range(0, TAU), spin: rng.range(0.4, 1.6), base: y, x: x, z: z });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const additive = cfg.kind === 'spark' || cfg.kind === 'ember' || cfg.kind === 'pollen';
    const mat = new THREE.PointsMaterial({
      map: particleDot(), size: cfg.size, sizeAttenuation: true, transparent: true, depthWrite: false,
      vertexColors: true, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      opacity: cfg.kind === 'snow' ? 0.92 : 0.78, fog: true,
    });
    this.own.push(mat);
    this.motes = new THREE.Points(geo, mat);
    this.motes.name = 'motes';
    this.motes.frustumCulled = false;
    this.moteData = data;
    this.moteCfg = cfg;
    this.group.add(this.motes);
  }

  /* ---------------- runtime ---------------- */

  applyTo(scene, quality) {
    const f = this.theme.fog;
    const k = quality === 'low' ? 0.68 : 1;
    scene.fog = new THREE.Fog(f[0], f[1] * k, f[2] * k);
    scene.background = new THREE.Color(f[0]);
    if (this.sun) {
      this.sun.castShadow = quality !== 'low';
      const size = quality === 'high' ? 2048 : 1024;
      if (this.sun.shadow.mapSize.x !== size) {
        this.sun.shadow.mapSize.set(size, size);
        if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      }
    }
  }

  update(dt, camPos) {
    this.time += dt;
    const t = this.time;

    if (this.motes) {
      const attr = this.motes.geometry.attributes.position;
      const cfg = this.moteCfg;
      const n = this.moteData.length;
      const cx = camPos ? camPos.x : 0, cz = camPos ? camPos.z : 0;
      for (let i = 0; i < n; i++) {
        const d = this.moteData[i];
        let x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i);
        if (cfg.kind === 'snow') {
          y -= d.spin * cfg.speed * dt * 1.5;
          x += Math.sin(t * d.spin + d.phase) * dt * 0.55;
          z += Math.cos(t * d.spin * 0.8 + d.phase) * dt * 0.35;
          if (y < 0.1) { y = 17; x = cx + (Math.random() * 2 - 1) * cfg.spread; z = cz - Math.random() * cfg.spread - 6; }
        } else if (cfg.kind === 'ember') {
          y += d.spin * dt * 0.95;
          x += Math.sin(t * d.spin + d.phase) * dt * 0.42;
          if (y > 13) y = 0.4;
        } else if (cfg.kind === 'feather') {
          y -= dt * 0.4 * d.spin;
          x += Math.sin(t * 0.7 * d.spin + d.phase) * dt * 0.95;
          z += Math.cos(t * 0.5 * d.spin + d.phase) * dt * 0.6;
          if (y < -8) y = 19;
        } else {
          x = d.x + Math.sin(t * 0.4 * d.spin + d.phase) * 2.2;
          z = d.z + Math.cos(t * 0.33 * d.spin + d.phase) * 1.8;
          y = d.base + Math.sin(t * 0.6 * d.spin + d.phase) * 0.7;
        }
        attr.setXYZ(i, x, y, z);
      }
      attr.needsUpdate = true;
    }

    if (this.water && this.waterScroll && this.water.material.map) {
      this.water.material.map.offset.x = (t * this.waterScroll) % 1;
      this.water.material.map.offset.y = (t * this.waterScroll * 0.6) % 1;
    }
    if (this.waterfalls) {
      for (let i = 0; i < this.waterfalls.length; i++) {
        const m = this.waterfalls[i];
        if (m.material.map) m.material.map.offset.y = (-t * 0.55) % 1;
      }
    }
    if (this.waterGlow) this.waterGlow.material.opacity = 0.16 + Math.sin(t * 0.8) * 0.07;

    if (this.auroras) {
      for (let i = 0; i < this.auroras.length; i++) {
        const a = this.auroras[i];
        a.mesh.material.opacity = 0.3 + Math.sin(t * 0.34 + a.phase) * 0.16;
        a.mesh.position.y = a.baseY + Math.sin(t * 0.2 + a.phase) * 2.2;
        if (a.mesh.material.map) a.mesh.material.map.offset.x = (t * 0.007 + a.phase * 0.1) % 1;
      }
    }

    if (this.cloudMesh) this.cloudMesh.rotation.y = t * 0.0035;
    if (this.sunSprite) this.sunSprite.material.opacity = 0.86 + Math.sin(t * 0.6) * 0.07;
    if (this.accentMesh) {
      const k = 0.82 + Math.sin(t * 1.7) * 0.18;
      this.accentMesh.material.color.setRGB(k, k, k);
    }
    if (camPos) {
      this.skyMesh.position.set(camPos.x, 0, camPos.z);
      this.skyMesh.updateMatrix();
    }
  }

  dispose(scene) {
    if (scene) scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (let i = 0; i < this.own.length; i++) this.own[i].dispose();
    this.own.length = 0;
    if (this.ownMaps) {
      for (let i = 0; i < this.ownMaps.length; i++) this.ownMaps[i].dispose();
      this.ownMaps.length = 0;
    }
    if (this.sun && this.sun.shadow && this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this.group.clear();
  }
}

export function themeName(id) { return (THEMES[id] || THEMES.pigcity).name; }
