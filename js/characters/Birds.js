/* ============================================================
   Birds.js — the Angry Birds 2 roster.
   Every bird is a real 3D character: merged vertex-coloured
   geometry for the body (one draw call) plus a handful of
   animated parts (brows/lids, wings, tail, crest, lower beak)
   driven by a small state machine.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { colorize, toonVertexColor } from '../core/Materials.js';
import { TAU, clamp, rand, damp } from '../core/Util.js';

/* ------------------------------------------------------------------ */
/* Definitions + stats                                                 */
/* ------------------------------------------------------------------ */

export const BIRD_DEFS = {
  red: {
    id: 'red', name: 'Red', tagline: 'The leader',
    radius: 0.205, mass: 1.75, restitution: 0.3, friction: 0.42,
    speedMult: 1.0, damageMult: 1.0,
    ability: { id: 'force', name: 'Force Blast', desc: 'A shockwave that shoves everything away.', key: 'force' },
    unlock: null,
  },
  chuck: {
    id: 'chuck', name: 'Chuck', tagline: 'Speed demon',
    radius: 0.19, mass: 1.25, restitution: 0.34, friction: 0.4,
    speedMult: 1.1, damageMult: 0.95,
    ability: { id: 'dash', name: 'Speed Dash', desc: 'Bursts forward at blistering speed.', key: 'dash' },
    unlock: null,
  },
  bomb: {
    id: 'bomb', name: 'Bomb', tagline: 'Short fuse',
    radius: 0.25, mass: 2.9, restitution: 0.18, friction: 0.56,
    speedMult: 0.94, damageMult: 1.45,
    ability: { id: 'detonate', name: 'Detonate', desc: 'Blows up on command — or on hard impact.', key: 'detonate' },
    unlock: null,
  },
  blues: {
    id: 'blues', name: 'The Blues', tagline: 'Triple trouble',
    radius: 0.14, mass: 0.62, restitution: 0.38, friction: 0.4,
    speedMult: 1.05, damageMult: 0.55,
    ability: { id: 'split', name: 'Split Up', desc: 'Splits into three separate birds.', key: 'split' },
    unlock: { world: 0, level: 1 },
  },
  silver: {
    id: 'silver', name: 'Silver', tagline: 'Loop & dive',
    radius: 0.21, mass: 1.85, restitution: 0.3, friction: 0.45,
    speedMult: 1.06, damageMult: 1.2,
    ability: { id: 'dive', name: 'Loop Dive', desc: 'Loops once, then slams straight down.', key: 'dive' },
    unlock: { world: 1, level: 1 },
  },
  matilda: {
    id: 'matilda', name: 'Matilda', tagline: 'Egg bomber',
    radius: 0.23, mass: 1.95, restitution: 0.26, friction: 0.45,
    speedMult: 0.96, damageMult: 0.9,
    ability: { id: 'egg', name: 'Egg Bomb', desc: 'Drops an explosive egg and lifts away.', key: 'egg' },
    unlock: { world: 2, level: 1 },
  },
  terence: {
    id: 'terence', name: 'Terence', tagline: 'Unstoppable',
    radius: 0.41, mass: 7.6, restitution: 0.14, friction: 0.62,
    speedMult: 0.82, damageMult: 3.0,
    ability: null,
    unlock: { world: 3, level: 1 },
  },
};

export const BIRD_ORDER = ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda', 'terence'];

export function birdDef(id) { return BIRD_DEFS[id] || BIRD_DEFS.red; }

/** Colours used by both the 3D builder and the 2D card painter. */
export const BIRD_COLORS = {
  red:     { body: 0xd8232a, dark: 0x8d1219, belly: 0xf2d6a8, beak: 0xf9a71b, beakLow: 0xd97f0b, eye: 0xffffff, pupil: 0x23262c, feet: 0xf9a71b },
  chuck:   { body: 0xf7c81c, dark: 0x2f2a1c, belly: 0xffe98a, beak: 0xf4761b, beakLow: 0xc8530f, eye: 0xffffff, pupil: 0x23262c, feet: 0xf4761b },
  bomb:    { body: 0x33373f, dark: 0x171a1f, belly: 0x9aa3ae, beak: 0xf0932b, beakLow: 0xc26c14, eye: 0xffffff, pupil: 0x14161a, feet: 0xf0932b },
  blues:   { body: 0x4fb3ec, dark: 0x1f6ba3, belly: 0xe6f6ff, beak: 0xf9a71b, beakLow: 0xd97f0b, eye: 0xffffff, pupil: 0x1b2733, feet: 0xf9a71b },
  silver:  { body: 0xe9eef3, dark: 0x8b97a4, belly: 0xffffff, beak: 0xf9a71b, beakLow: 0xd97f0b, eye: 0xffffff, pupil: 0x2a2f36, feet: 0xf4761b },
  matilda: { body: 0xf7f3ea, dark: 0xd8cfc0, belly: 0xffffff, beak: 0xf9b21b, beakLow: 0xe08c0c, eye: 0xffffff, pupil: 0x2a2f36, feet: 0xf9b21b, blush: 0xffa7a0 },
  terence: { body: 0x9e2b25, dark: 0x5f1613, belly: 0xd8a37e, beak: 0xe8912a, beakLow: 0xb96a15, eye: 0xffffff, pupil: 0x1b1e23, feet: 0xe8912a },
};

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

const ZERO = new THREE.Vector3(0, 0, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();

function place(geo, p, r, s) {
  _p.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
  _s.set(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1);
  _e.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0, 'XYZ');
  _q.setFromEuler(_e);
  _m.compose(_p, _q, _s);
  geo.applyMatrix4(_m);
  return geo;
}

const sph = (r, w, h) => new THREE.SphereGeometry(r, w || 12, h || 9);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s || 8);
const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s || 8);

/** Diamond-cross-section beak pointing down -Z, base at z = 0. */
function beakGeo(halfW, halfH, len) {
  const g = new THREE.ConeGeometry(1, 1, 4);
  g.rotateX(-Math.PI / 2);          // apex -> -Z
  g.scale(halfW, halfH, len);
  g.translate(0, 0, -len / 2);
  return g;
}

/** Flat tapered feather pointing +Y from the origin. */
function featherGeo(w, len, thick) {
  const g = cone(w, len, 4);
  g.scale(1, 1, thick === undefined ? 0.34 : thick);
  g.translate(0, len / 2, 0);
  return g;
}

/** Rounded wing whose pivot is the shoulder (top of the wing). */
function wingGeo(w, h, d) {
  const g = sph(1, 10, 8);
  g.scale(w, h, d);
  g.translate(0, -h * 0.62, 0);
  return g;
}

const BUCKETS = ['body', 'face', 'beakLow', 'wingL', 'wingR', 'tail', 'crest', 'extra'];

function newBuilder() {
  const b = {};
  for (let i = 0; i < BUCKETS.length; i++) b[BUCKETS[i]] = [];
  return b;
}

function add(b, bucket, geo, color, p, r, s) {
  place(geo, p, r, s);
  b[bucket].push(colorize(geo, color));
}

/* ------------------------------------------------------------------ */
/* Shared sub-assemblies                                               */
/* ------------------------------------------------------------------ */

function buildEyes(b, C, o) {
  const x = o.x, y = o.y, z = o.z, r = o.r;
  const wr = o.wide === undefined ? 0.95 : o.wide;
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -1 : 1;
    add(b, 'body', sph(r, 12, 9), C.eye, [sx * x, y, z], null, [wr, r > 0.25 ? 1.18 : 1.25, 0.52]);
    const px = x - (o.pupilInset || 0) * 0;
    add(b, 'body', sph(r * (o.pupilScale || 0.45), 10, 8), C.pupil,
      [sx * (px + (o.pupilSpread || 0)), y + (o.pupilY || 0), z - r * 0.56], null, [1, 1.15, 0.62]);
  }
  if (o.lashes) {
    for (let i = 0; i < 2; i++) {
      const sx = i === 0 ? -1 : 1;
      add(b, 'body', box(r * 0.5, r * 0.14, r * 0.16), C.pupil,
        [sx * (x + r * 0.5), y + r * 0.9, z - r * 0.1], [0, 0, sx * 0.6]);
    }
  }
}

function buildLids(b, C, o) {
  const x = o.x, y = o.y, z = o.z, r = o.r;
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -1 : 1;
    add(b, 'face', sph(r * 1.06, 10, 8), o.color, [sx * x, y + r * 1.62, z + r * 0.02], null, [1, 0.6, 0.56]);
  }
}

function buildBrows(b, C, o) {
  const x = o.x, y = o.y, z = o.z, w = o.w, h = o.h;
  const a = o.angle === undefined ? 0.42 : o.angle;
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -1 : 1;
    add(b, 'face', box(w, h, o.d || w * 0.3), C.dark, [sx * x, y, z], [0, 0, -sx * a]);
  }
}

function buildBeak(b, C, o) {
  add(b, 'body', beakGeo(o.w, o.h, o.len), C.beak, [0, o.y, o.z], o.rot || null);
  add(b, 'beakLow', beakGeo(o.w * (o.lowScale || 0.82), o.h * 0.66, o.len * (o.lowLen || 0.72)),
    C.beakLow, [0, o.y - o.h * 1.15, o.z + o.len * 0.02], o.rot || null);
}

function buildFeet(b, C, o) {
  const y = o.y, x = o.x, s = o.size;
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -1 : 1;
    add(b, 'body', cyl(s * 0.22, s * 0.26, s * 1.1, 6), C.feet, [sx * x, y + s * 0.4, o.z || 0]);
    for (let t = -1; t <= 1; t++) {
      add(b, 'body', cone(s * 0.2, s * 0.9, 4), C.feet,
        [sx * x + t * s * 0.3, y - s * 0.05, (o.z || 0) - s * 0.5], [-1.35, 0, 0], [1, 1, 0.5]);
    }
  }
}

function buildWings(b, C, o) {
  const cols = o.color || C.dark;
  add(b, 'wingL', wingGeo(o.w, o.h, o.d), cols, [-o.x, o.y, o.z], [0, 0, o.tilt || 0.16], null);
  add(b, 'wingR', wingGeo(o.w, o.h, o.d), cols, [o.x, o.y, o.z], [0, 0, -(o.tilt || 0.16)], null);
}

function buildTail(b, C, o) {
  const n = o.count || 3;
  const cols = o.color || C.dark;
  const tip = o.tipColor || null;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const len = o.len * (1 - Math.abs(t) * (o.falloff || 0.22));
    add(b, 'tail', featherGeo(o.w * (1 - Math.abs(t) * 0.16), len, 0.3),
      cols, [t * o.spread, o.y - Math.abs(t) * 0.04, o.z], [-o.tilt + t * 0.16, t * 0.3, t * 0.22]);
    if (tip) {
      add(b, 'tail', featherGeo(o.w * 0.78, len * 0.3, 0.32),
        tip, [t * o.spread, o.y - Math.abs(t) * 0.04 + len * 0.42, o.z], [-o.tilt + t * 0.16, t * 0.3, t * 0.22]);
    }
  }
}

function buildCrest(b, C, o) {
  const n = o.count || 2;
  const cols = o.color || C.dark;
  // every offset defaults to a number: an omitted `back`/`spread` used to
  // produce NaN vertex positions (the Blues' crest vanished and three.js
  // logged a NaN bounding sphere).
  const back = o.back || 0;
  const spread = o.spread || 0;
  const tilt = o.tilt || 0;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    add(b, 'crest', featherGeo(o.w * (1 - t * 0.24), o.len * (1 - t * 0.3), 0.32),
      cols, [(t - 0.5) * spread, o.y, o.z + t * back], [tilt + t * 0.3, 0, (t - 0.5) * 0.5], null);
  }
}

/* ------------------------------------------------------------------ */
/* Per-bird builds (local space: body radius == 1, forward == -Z)      */
/* ------------------------------------------------------------------ */

const BUILDERS = {
  red(b) {
    const C = BIRD_COLORS.red;
    add(b, 'body', sph(1, 18, 13), C.body, [0, 0, 0], null, [1, 1.02, 1.05]);
    add(b, 'body', sph(0.82, 14, 10), C.belly, [0, -0.36, -0.5], null, [0.94, 0.84, 0.6]);
    buildEyes(b, C, { x: 0.31, y: 0.3, z: -0.84, r: 0.31 });
    buildBeak(b, C, { w: 0.29, h: 0.2, len: 0.6, y: -0.03, z: -0.94 });
    buildBrows(b, C, { x: 0.32, y: 0.68, z: -0.82, w: 0.5, h: 0.14, angle: 0.44 });
    buildLids(b, C, { x: 0.31, y: 0.3, z: -0.85, r: 0.31, color: C.body });
    buildCrest(b, C, { count: 3, w: 0.15, len: 0.46, spread: 0.18, y: 0.98, z: 0.1, tilt: 0.34, back: 0.1 });
    buildTail(b, C, { count: 3, w: 0.17, len: 0.62, spread: 0.2, y: 0.02, z: 1.02, tilt: 1.25, tipColor: 0x2a2f36 });
    buildWings(b, C, { x: 0.86, y: 0.14, z: 0.08, w: 0.24, h: 0.58, d: 0.4, color: C.dark, tilt: 0.14 });
    buildFeet(b, C, { x: 0.27, y: -1.0, size: 0.24, z: -0.06 });
  },

  chuck(b) {
    const C = BIRD_COLORS.chuck;
    // iconic triangular body
    add(b, 'body', cone(1.02, 1.95, 4), C.body, [0, 0.06, 0], [0.26, Math.PI / 4, 0], [1, 1, 0.86]);
    add(b, 'body', sph(0.72, 12, 9), C.body, [0, -0.44, 0.1], null, [1.06, 0.8, 0.92]);
    add(b, 'body', sph(0.6, 12, 9), C.belly, [0, -0.46, -0.4], null, [0.95, 0.72, 0.5]);
    buildEyes(b, C, { x: 0.32, y: 0.26, z: -0.72, r: 0.32 });
    buildBeak(b, C, { w: 0.27, h: 0.18, len: 0.62, y: -0.08, z: -0.84 });
    buildBrows(b, C, { x: 0.33, y: 0.64, z: -0.7, w: 0.52, h: 0.15, angle: 0.5 });
    buildLids(b, C, { x: 0.32, y: 0.26, z: -0.73, r: 0.32, color: C.body });
    buildCrest(b, C, { count: 3, w: 0.13, len: 0.5, spread: 0.16, y: 0.92, z: 0.16, tilt: 0.44, color: 0x2f2a1c, back: 0.12 });
    buildTail(b, C, { count: 3, w: 0.15, len: 0.58, spread: 0.18, y: -0.02, z: 0.9, tilt: 1.3, color: 0x2f2a1c });
    buildWings(b, C, { x: 0.78, y: 0.1, z: 0.06, w: 0.2, h: 0.52, d: 0.36, color: 0xe0ad12, tilt: 0.12 });
    buildFeet(b, C, { x: 0.25, y: -0.94, size: 0.22, z: -0.04 });
  },

  bomb(b) {
    const C = BIRD_COLORS.bomb;
    add(b, 'body', sph(1, 18, 13), C.body, [0, 0, 0], null, [1, 0.99, 1.02]);
    add(b, 'body', sph(0.74, 14, 10), C.belly, [0, -0.4, -0.5], null, [0.94, 0.78, 0.56]);
    buildEyes(b, C, { x: 0.33, y: 0.26, z: -0.84, r: 0.32, pupilScale: 0.4 });
    buildBeak(b, C, { w: 0.32, h: 0.22, len: 0.58, y: -0.1, z: -0.92 });
    buildBrows(b, C, { x: 0.34, y: 0.64, z: -0.8, w: 0.56, h: 0.17, angle: 0.52, color: C.dark });
    buildLids(b, C, { x: 0.33, y: 0.26, z: -0.85, r: 0.32, color: C.body });
    // grey head patch
    add(b, 'extra', sph(0.5, 12, 9), 0x7d8794, [0, 0.78, 0.14], null, [0.9, 0.42, 0.8]);
    // fuse
    add(b, 'extra', cyl(0.07, 0.08, 0.46, 6), 0xb98a4c, [0, 1.16, 0.06], [0.18, 0, 0.14]);
    add(b, 'extra', sph(0.13, 8, 6), 0xffd23f, [0.05, 1.4, 0.14], null, [1, 1.2, 1]);
    buildTail(b, C, { count: 3, w: 0.16, len: 0.5, spread: 0.18, y: 0.0, z: 0.96, tilt: 1.3, color: 0x1b1e23 });
    buildWings(b, C, { x: 0.86, y: 0.12, z: 0.08, w: 0.24, h: 0.56, d: 0.4, color: 0x22262c, tilt: 0.14 });
    buildFeet(b, C, { x: 0.28, y: -0.98, size: 0.24, z: -0.06 });
  },

  blues(b) {
    const C = BIRD_COLORS.blues;
    add(b, 'body', sph(1, 16, 12), C.body, [0, 0, 0], null, [1, 1.0, 1.04]);
    add(b, 'body', sph(0.78, 12, 9), C.belly, [0, -0.36, -0.48], null, [0.94, 0.82, 0.58]);
    buildEyes(b, C, { x: 0.33, y: 0.26, z: -0.82, r: 0.35, pupilScale: 0.4 });
    buildBeak(b, C, { w: 0.24, h: 0.16, len: 0.46, y: -0.1, z: -0.9 });
    buildBrows(b, C, { x: 0.34, y: 0.66, z: -0.78, w: 0.44, h: 0.12, angle: 0.4 });
    buildLids(b, C, { x: 0.33, y: 0.26, z: -0.83, r: 0.35, color: C.body });
    buildCrest(b, C, { count: 2, w: 0.13, len: 0.36, spread: 0.14, y: 0.96, z: 0.06, tilt: 0.3, color: 0x2f8fd0 });
    buildTail(b, C, { count: 3, w: 0.14, len: 0.48, spread: 0.16, y: 0.0, z: 0.94, tilt: 1.28, color: 0x2f8fd0 });
    buildWings(b, C, { x: 0.84, y: 0.12, z: 0.06, w: 0.2, h: 0.5, d: 0.36, color: 0x3aa0dd, tilt: 0.14 });
    buildFeet(b, C, { x: 0.24, y: -0.96, size: 0.2, z: -0.05 });
  },

  silver(b) {
    const C = BIRD_COLORS.silver;
    add(b, 'body', sph(1, 18, 13), C.body, [0, 0, 0], null, [1, 1.03, 1.06]);
    add(b, 'body', sph(0.8, 14, 10), C.belly, [0, -0.36, -0.5], null, [0.92, 0.84, 0.58]);
    // grey head cap
    add(b, 'body', sph(0.94, 16, 10), C.dark, [0, 0.3, 0.12], null, [1, 0.72, 0.98]);
    buildEyes(b, C, { x: 0.31, y: 0.24, z: -0.84, r: 0.31, lashes: true });
    buildBeak(b, C, { w: 0.27, h: 0.18, len: 0.54, y: -0.1, z: -0.92 });
    buildBrows(b, C, { x: 0.32, y: 0.62, z: -0.82, w: 0.44, h: 0.12, angle: 0.34 });
    buildLids(b, C, { x: 0.31, y: 0.24, z: -0.85, r: 0.31, color: C.dark });
    buildCrest(b, C, { count: 3, w: 0.13, len: 0.44, spread: 0.16, y: 0.96, z: 0.14, tilt: 0.42, color: 0x6f7b88, back: 0.12 });
    buildTail(b, C, { count: 3, w: 0.16, len: 0.56, spread: 0.18, y: 0.0, z: 1.0, tilt: 1.26, color: 0x8b97a4 });
    buildWings(b, C, { x: 0.86, y: 0.12, z: 0.08, w: 0.24, h: 0.6, d: 0.42, color: 0xa7b3bf, tilt: 0.14 });
    buildFeet(b, C, { x: 0.27, y: -1.0, size: 0.23, z: -0.06 });
  },

  matilda(b) {
    const C = BIRD_COLORS.matilda;
    add(b, 'body', sph(1, 18, 13), C.body, [0, 0, 0], null, [1, 1.06, 1.06]);
    add(b, 'body', sph(0.82, 14, 10), C.belly, [0, -0.36, -0.5], null, [0.95, 0.86, 0.6]);
    buildEyes(b, C, { x: 0.3, y: 0.3, z: -0.86, r: 0.3, lashes: true, pupilScale: 0.42 });
    buildBeak(b, C, { w: 0.28, h: 0.2, len: 0.62, y: -0.06, z: -0.94 });
    // blush
    add(b, 'body', sph(0.17, 8, 6), C.blush, [-0.56, -0.02, -0.66], null, [0.4, 1, 1]);
    add(b, 'body', sph(0.17, 8, 6), C.blush, [0.56, -0.02, -0.66], null, [0.4, 1, 1]);
    buildBrows(b, C, { x: 0.31, y: 0.66, z: -0.84, w: 0.42, h: 0.11, angle: 0.28, color: 0xb9a893 });
    buildLids(b, C, { x: 0.3, y: 0.3, z: -0.87, r: 0.3, color: C.body });
    buildCrest(b, C, { count: 3, w: 0.12, len: 0.4, spread: 0.14, y: 1.02, z: 0.0, tilt: -0.06, color: 0x2f2a24, back: 0.06 });
    buildTail(b, C, { count: 3, w: 0.16, len: 0.54, spread: 0.18, y: 0.02, z: 1.0, tilt: 1.24, color: 0x2f2a24 });
    buildWings(b, C, { x: 0.86, y: 0.14, z: 0.08, w: 0.26, h: 0.62, d: 0.42, color: 0xece5d8, tilt: 0.14 });
    buildFeet(b, C, { x: 0.27, y: -1.04, size: 0.24, z: -0.06 });
  },

  terence(b) {
    const C = BIRD_COLORS.terence;
    add(b, 'body', sph(1, 18, 14), C.body, [0, 0, 0], null, [1, 1.04, 1.0]);
    add(b, 'body', sph(0.86, 14, 10), C.belly, [0, -0.34, -0.46], null, [0.95, 0.8, 0.56]);
    buildEyes(b, C, { x: 0.21, y: 0.34, z: -0.9, r: 0.22, pupilScale: 0.42 });
    buildBeak(b, C, { w: 0.4, h: 0.26, len: 0.72, y: -0.1, z: -0.9 });
    buildBrows(b, C, { x: 0.24, y: 0.6, z: -0.88, w: 0.42, h: 0.14, angle: 0.36 });
    buildLids(b, C, { x: 0.21, y: 0.34, z: -0.91, r: 0.22, color: C.body });
    buildTail(b, C, { count: 3, w: 0.18, len: 0.5, spread: 0.2, y: 0.04, z: 0.94, tilt: 1.3, color: 0x5f1613 });
    buildWings(b, C, { x: 0.88, y: 0.1, z: 0.06, w: 0.22, h: 0.46, d: 0.34, color: 0x7d211c, tilt: 0.16 });
    buildFeet(b, C, { x: 0.3, y: -1.0, size: 0.28, z: -0.06 });
  },
};

/* ------------------------------------------------------------------ */
/* Geometry cache (built once per species, shared by every instance)   */
/* ------------------------------------------------------------------ */

const PIVOTS = {
  face: [0, 0, 0],
  beakLow: [0, -0.08, -0.9],
  wingL: [-0.85, 0.13, 0.07],
  wingR: [0.85, 0.13, 0.07],
  tail: [0, -0.02, 0.7],
  crest: [0, 0.86, 0.06],
  extra: [0, 0.9, 0.1],
};

const geoCache = {};

function bucketGeos(id, detail) {
  const key = id + ':' + detail;
  if (geoCache[key]) return geoCache[key];

  const b = newBuilder();
  (BUILDERS[id] || BUILDERS.red)(b);

  // In simple mode everything non-facial is merged into the body.
  if (detail === 'simple') {
    const into = ['wingL', 'wingR', 'tail', 'crest', 'extra', 'beakLow'];
    for (let i = 0; i < into.length; i++) {
      const list = b[into[i]];
      for (let j = 0; j < list.length; j++) b.body.push(list[j]);
      b[into[i]] = [];
    }
  }

  const out = {};
  for (let i = 0; i < BUCKETS.length; i++) {
    const name = BUCKETS[i];
    const list = b[name];
    if (!list.length) { out[name] = null; continue; }
    const piv = PIVOTS[name];
    if (piv && name !== 'body') {
      for (let j = 0; j < list.length; j++) list[j].translate(-piv[0], -piv[1], -piv[2]);
    }
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!merged) { console.warn('[birds] merge failed for', id, name); out[name] = list[0] || null; continue; }
    merged.computeBoundingSphere();
    out[name] = merged;
    // free the intermediates
    for (let j = 0; j < list.length; j++) if (list[j] !== merged) list[j].dispose();
  }
  geoCache[key] = out;
  return out;
}

/* ------------------------------------------------------------------ */
/* Instance creation                                                   */
/* ------------------------------------------------------------------ */

export const BIRD_STATES = { IDLE: 'idle', HELD: 'held', FLIGHT: 'flight', IMPACT: 'impact', CHEER: 'cheer', GONE: 'gone' };

export function createBird(id, detail = 'full') {
  const def = birdDef(id);
  const geos = bucketGeos(id, detail);
  const mat = toonVertexColor();

  // group      -> owned by the caller / physics (position + orientation)
  // root       -> owned by the animator (scale, squash, idle bob, tilt)
  const group = new THREE.Group();
  group.name = 'bird_' + id;
  const root = new THREE.Group();
  root.name = 'root';
  root.scale.setScalar(def.radius);
  group.add(root);

  const parts = {};
  for (const name in geos) {
    const g = geos[name];
    if (!g) continue;
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = (name === 'body');
    mesh.receiveShadow = false;
    mesh.name = name;
    const piv = PIVOTS[name];
    if (piv && name !== 'body') mesh.position.set(piv[0], piv[1], piv[2]);
    root.add(mesh);
    parts[name] = mesh;
  }

  const ctrl = new BirdController(group, root, parts, def, detail);
  group.userData.bird = ctrl;
  group.userData.birdId = id;
  return { group: group, root: root, ctrl: ctrl, def: def, parts: parts };
}

/* ------------------------------------------------------------------ */
/* Animation                                                           */
/* ------------------------------------------------------------------ */

export class BirdController {
  constructor(group, root, parts, def, detail) {
    this.group = group;
    this.root = root;
    this.parts = parts;
    this.def = def;
    this.detail = detail;
    this.state = BIRD_STATES.IDLE;
    this.t = rand(0, 20);
    this.blinkT = rand(1.2, 4.5);
    this.blink = 0;          // 0 open .. 1 closed
    this.browTarget = 0;     // 0 calm .. 1 furious
    this.brow = 0;
    this.mouth = 0;
    this.mouthTarget = 0;
    this.squash = 0;
    this.flap = 0;
    this.flapSpeed = 0;
    this.spin = 0;
    this.cheer = 0;
    this.phase = rand(0, TAU);
    this._prevState = null;
  }

  setState(s) {
    if (this.state === s) return;
    this._prevState = this.state;
    this.state = s;
    if (s === BIRD_STATES.FLIGHT) { this.mouthTarget = 0.7; this.browTarget = 1; this.spin = 0; }
    if (s === BIRD_STATES.HELD) { this.mouthTarget = 0.08; this.browTarget = 0.85; }
    if (s === BIRD_STATES.IDLE) { this.mouthTarget = 0; this.browTarget = 0.15; }
    if (s === BIRD_STATES.CHEER) { this.mouthTarget = 0.55; this.browTarget = 0; this.cheer = 1; }
    if (s === BIRD_STATES.IMPACT) { this.squash = 1; this.mouthTarget = 1; }
  }

  doBlink() { this.blinkT = 0.09; }

  /** Quick squash & stretch kick (used on landing / collisions). */
  punch(k = 1) { this.squash = Math.min(1.4, this.squash + k); }

  update(dt, extra) {
    this.t += dt;
    const t = this.t;
    const p = this.parts;

    // blinking
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      if (this.blink <= 0.01) {
        this.blink = 1;
        this.blinkT = 0.085 + rand(0, 0.04);
      } else {
        this.blink = 0;
        this.blinkT = rand(1.6, 5.2);
      }
    }
    this.brow = damp(this.brow, this.browTarget, 9, dt);
    this.mouth = damp(this.mouth, this.mouthTarget, 12, dt);

    // face rig: lids + brows move together on one axis
    if (p.face) {
      const lid = this.blink * 0.56;
      p.face.position.y = PIVOTS.face[1] - lid - this.brow * 0.1;
      p.face.position.z = PIVOTS.face[2] + this.brow * 0.02;
    }
    if (p.beakLow) {
      p.beakLow.rotation.x = this.mouth * 0.62;
      p.beakLow.position.y = PIVOTS.beakLow[1] - this.mouth * 0.03;
    }

    const st = this.state;
    let bob = 0, tilt = 0, roll = 0, flapTarget = 0, flapSpeed = 4;

    if (st === BIRD_STATES.IDLE) {
      bob = Math.sin(t * 2.0 + this.phase) * 0.035;
      tilt = Math.sin(t * 1.1 + this.phase) * 0.05;
      roll = Math.sin(t * 0.7 + this.phase * 1.3) * 0.06;
      flapTarget = 0;
      if (this.cheer > 0) this.cheer = Math.max(0, this.cheer - dt);
    } else if (st === BIRD_STATES.HELD) {
      bob = Math.sin(t * 9) * 0.012;
      tilt = -0.08;
      flapTarget = -0.22;
    } else if (st === BIRD_STATES.FLIGHT) {
      this.spin += dt * 7.5;
      roll = Math.sin(this.spin) * 0.12;
      tilt = -0.16;
      flapTarget = -0.5;
    } else if (st === BIRD_STATES.CHEER) {
      bob = Math.abs(Math.sin(t * 7.5)) * 0.22;
      flapTarget = Math.sin(t * 12) * 0.9;
      flapSpeed = 12;
      tilt = -0.1;
    } else if (st === BIRD_STATES.IMPACT) {
      flapTarget = 0.4;
    }

    this.flap = damp(this.flap, flapTarget, flapSpeed, dt);

    if (p.wingL) {
      p.wingL.rotation.z = 0.14 + this.flap * 0.9 + Math.sin(t * 3 + this.phase) * 0.03;
      p.wingL.rotation.x = Math.sin(t * 2.2 + this.phase) * 0.08 + (st === BIRD_STATES.FLIGHT ? 0.5 : 0);
      p.wingL.position.set(PIVOTS.wingL[0], PIVOTS.wingL[1], PIVOTS.wingL[2]);
    }
    if (p.wingR) {
      p.wingR.rotation.z = -0.14 - this.flap * 0.9 - Math.sin(t * 3 + this.phase) * 0.03;
      p.wingR.rotation.x = Math.sin(t * 2.2 + this.phase) * 0.08 + (st === BIRD_STATES.FLIGHT ? 0.5 : 0);
      p.wingR.position.set(PIVOTS.wingR[0], PIVOTS.wingR[1], PIVOTS.wingR[2]);
    }
    if (p.tail) {
      p.tail.rotation.x = Math.sin(t * 1.8 + this.phase) * 0.1 + (st === BIRD_STATES.FLIGHT ? -0.24 : 0);
      p.tail.rotation.z = Math.sin(t * 1.3 + this.phase) * 0.06;
    }
    if (p.crest) {
      p.crest.rotation.x = Math.sin(t * 2.4 + this.phase) * 0.12 - this.brow * 0.16;
      p.crest.rotation.z = Math.sin(t * 1.6 + this.phase) * 0.08;
    }
    if (p.extra && this.def.id === 'bomb') {
      // fuse flickers while airborne
      p.extra.scale.setScalar(1 + (st === BIRD_STATES.FLIGHT ? Math.sin(t * 30) * 0.03 : 0));
    }

    // squash & stretch on the whole body
    this.squash = damp(this.squash, 0, 7.5, dt);
    const sq = clamp(this.squash, -0.6, 1.4);
    const R = this.def.radius;
    this.root.scale.set(R * (1 - sq * 0.22), R * (1 + sq * 0.28), R * (1 - sq * 0.2));
    this.root.position.y = bob * R;
    this.root.rotation.x = tilt + (st === BIRD_STATES.FLIGHT ? Math.sin(this.spin * 0.5) * 0.06 : 0);
    this.root.rotation.z = roll;

    if (extra && extra.onUpdate) extra.onUpdate(this, dt);
  }
}

/* ------------------------------------------------------------------ */
/* 2D bird portrait — used by every menu card, HUD icon and toast      */
/* ------------------------------------------------------------------ */

export function drawBirdIcon(ctx, id, cx, cy, r, opts = {}) {
  const C = BIRD_COLORS[id] || BIRD_COLORS.red;
  const def = birdDef(id);
  ctx.save();
  ctx.translate(cx, cy);

  // drop shadow
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.ellipse(0, r * 1.02, r * 0.72, r * 0.18, 0, 0, TAU); ctx.fill();

  // tail
  ctx.fillStyle = css(C.dark);
  for (let i = -1; i <= 1; i++) {
    ctx.save();
    ctx.rotate(i * 0.28 + 0.1);
    roundTri(ctx, r * 0.62, r * 0.16, r * 0.72);
    ctx.restore();
  }

  // body
  if (id === 'chuck') {
    ctx.fillStyle = css(C.body);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.18);
    ctx.lineTo(r * 0.98, r * 0.72);
    ctx.lineTo(-r * 0.98, r * 0.72);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = r * 0.07; ctx.stroke();
  } else {
    ctx.fillStyle = css(C.body);
    ctx.beginPath(); ctx.ellipse(0, 0, r * (id === 'terence' ? 1.02 : 0.98), r, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = r * 0.07; ctx.stroke();
  }

  // belly
  ctx.fillStyle = css(C.belly);
  ctx.beginPath(); ctx.ellipse(0, r * 0.42, r * 0.6, r * 0.42, 0, 0, TAU); ctx.fill();

  // wings
  ctx.fillStyle = css(shadeHex(C.body, -0.18));
  ctx.beginPath(); ctx.ellipse(-r * 0.86, r * 0.06, r * 0.22, r * 0.46, 0.22, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.86, r * 0.06, r * 0.22, r * 0.46, -0.22, 0, TAU); ctx.fill();

  // crest
  if (id !== 'terence') {
    ctx.fillStyle = css(C.dark);
    const n = id === 'blues' ? 2 : 3;
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.translate((i - (n - 1) / 2) * r * 0.16, -r * 0.92);
      ctx.rotate((i - (n - 1) / 2) * 0.34 + 0.16);
      roundTri(ctx, r * 0.16, r * 0.5, r * 0.1);
      ctx.restore();
    }
  }

  // eyes
  const ex = r * (id === 'terence' ? 0.22 : 0.32);
  const ey = -r * (id === 'chuck' ? 0.14 : 0.2);
  const er = r * (id === 'blues' ? 0.3 : 0.26);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(-ex, ey, er * 0.88, er, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ex, ey, er * 0.88, er, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = css(C.pupil);
  ctx.beginPath(); ctx.arc(-ex + er * 0.1, ey + er * 0.06, er * 0.42, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + er * 0.1, ey + er * 0.06, er * 0.42, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.beginPath(); ctx.arc(-ex - er * 0.05, ey - er * 0.16, er * 0.14, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(ex - er * 0.05, ey - er * 0.16, er * 0.14, 0, TAU); ctx.fill();

  // brows
  if (id !== 'matilda') {
    ctx.strokeStyle = css(C.dark);
    ctx.lineWidth = r * (id === 'bomb' || id === 'red' ? 0.19 : 0.14);
    ctx.lineCap = 'round';
    const by = ey - er * (id === 'red' ? 1.12 : 0.95);
    ctx.beginPath(); ctx.moveTo(-ex - er * 0.95, by - er * 0.5); ctx.lineTo(-ex + er * 0.8, by + er * 0.34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex + er * 0.95, by - er * 0.5); ctx.lineTo(ex - er * 0.8, by + er * 0.34); ctx.stroke();
  } else {
    ctx.strokeStyle = css(0xb9a893); ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-ex - er * 0.7, ey - er * 1.15); ctx.lineTo(-ex + er * 0.7, ey - er * 1.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex + er * 0.7, ey - er * 1.15); ctx.lineTo(ex - er * 0.7, ey - er * 1.2); ctx.stroke();
  }

  // beak
  ctx.fillStyle = css(C.beak);
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, ey + er * 0.85);
  ctx.lineTo(r * 0.3, ey + er * 0.85);
  ctx.lineTo(0, ey + er * 0.85 + r * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = r * 0.05; ctx.stroke();
  ctx.fillStyle = css(C.beakLow);
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, ey + er * 1.16);
  ctx.lineTo(r * 0.2, ey + er * 1.16);
  ctx.lineTo(0, ey + er * 1.16 + r * 0.2);
  ctx.closePath(); ctx.fill();

  // bomb fuse
  if (id === 'bomb') {
    ctx.strokeStyle = css(0xb98a4c); ctx.lineWidth = r * 0.12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -r * 0.98); ctx.quadraticCurveTo(r * 0.16, -r * 1.3, r * 0.04, -r * 1.46); ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(r * 0.04, -r * 1.5, r * 0.13, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,120,0,.75)';
    ctx.beginPath(); ctx.arc(r * 0.04, -r * 1.5, r * 0.24, 0, TAU); ctx.fill();
  }

  if (opts.locked) {
    ctx.fillStyle = 'rgba(8,14,22,.62)';
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 1.15, 0, 0, TAU); ctx.fill();
  }

  ctx.restore();
}

function roundTri(ctx, halfW, halfH, len) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(halfW, len * 0.4, 0, len);
  ctx.quadraticCurveTo(-halfW, len * 0.4, 0, 0);
  ctx.closePath();
  ctx.fill();
}

function css(hex) { return '#' + ('000000' + (hex >>> 0).toString(16)).slice(-6); }
function shadeHex(hex, amt) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  const f = (v) => clamp(Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)), 0, 255);
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

export function disposeGeometryCache() {
  for (const k in geoCache) {
    const set = geoCache[k];
    for (const n in set) if (set[n]) set[n].dispose();
    delete geoCache[k];
  }
}
