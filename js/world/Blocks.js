/* ============================================================
   Blocks.js — destructible building pieces (wood / stone / glass
   / ice / TNT / crate / metal) with matching physics bodies.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import * as CANNON from '../../vendor/cannon-es.js';
import { LAYER } from '../core/Physics.js';
import {
  matWood, matWoodDark, matWoodRed, matStone, matStoneDark, matStoneWarm,
  matGlass, matIce, matTnt, matCrate, matMetal,
} from '../core/Materials.js';
import { clamp } from '../core/Util.js';

/* ------------------------------ materials ------------------------------ */

/**
 * `density` is a gameplay number, not real kg/m^3 — it is tuned so a
 * bird at launch speed demolishes wood, dents stone and shatters glass.
 */
export const BLOCK_MATERIALS = {
  wood: {
    label: 'Wood', density: 11, hp: 58, sound: 'wood',
    debris: 0xc98b45, dust: 0xd8b183, shards: false,
    mat: () => matWood(), matAlt: [() => matWood(), () => matWoodDark(), () => matWoodRed()],
  },
  stone: {
    label: 'Stone', density: 26, hp: 155, sound: 'stone',
    debris: 0x9aa4ad, dust: 0xbcc3c9, shards: false,
    mat: () => matStone(), matAlt: [() => matStone(), () => matStoneDark(), () => matStoneWarm()],
  },
  glass: {
    label: 'Glass', density: 8, hp: 20, sound: 'glass',
    debris: 0xbfeaff, dust: 0xe6f9ff, shards: true,
    mat: () => matGlass(), matAlt: [() => matGlass()],
  },
  ice: {
    label: 'Ice', density: 6, hp: 26, sound: 'ice',
    debris: 0xdff6ff, dust: 0xf2fdff, shards: true,
    mat: () => matIce(), matAlt: [() => matIce()],
  },
  tnt: {
    label: 'TNT', density: 9, hp: 14, sound: 'tnt',
    debris: 0xd8402f, dust: 0xffb066, shards: false, explosive: true,
    blastRadius: 4.2, blastForce: 260, blastDamage: 130,
    mat: () => matTnt(), matAlt: [() => matTnt()],
  },
  crate: {
    label: 'Crate', density: 8, hp: 44, sound: 'wood',
    debris: 0xb5793c, dust: 0xd9b489, shards: false,
    mat: () => matCrate(), matAlt: [() => matCrate()],
  },
  metal: {
    label: 'Metal', density: 42, hp: 320, sound: 'metal',
    debris: 0x98a2ab, dust: 0xcfd6dc, shards: false,
    mat: () => matMetal(), matAlt: [() => matMetal()],
  },
};

export function blockMat(kind) {
  const m = BLOCK_MATERIALS[kind] || BLOCK_MATERIALS.wood;
  return m;
}

/* ------------------------------ presets ------------------------------ */

/*
 * Preset names are axis-explicit: `_x` is long across the shooting line,
 * `_y` is tall, `_z` is deep. That makes stages readable at a glance
 * because the player always fires down -Z.
 */
export const BLOCK_PRESETS = {
  /* ---- wood ---- */
  plank_x:      { kind: 'wood',  shape: 'box',      size: [1.60, 0.19, 0.21] },
  plank_y:      { kind: 'wood',  shape: 'box',      size: [0.19, 1.60, 0.21] },
  plank_z:      { kind: 'wood',  shape: 'box',      size: [0.21, 0.19, 1.60] },
  plank_x_s:    { kind: 'wood',  shape: 'box',      size: [1.00, 0.19, 0.21] },
  beam_x:       { kind: 'wood',  shape: 'box',      size: [1.45, 0.36, 0.36] },
  beam_y:       { kind: 'wood',  shape: 'box',      size: [0.36, 1.45, 0.36] },
  wood_box:     { kind: 'wood',  shape: 'box',      size: [0.50, 0.50, 0.50] },
  wood_panel:   { kind: 'wood',  shape: 'box',      size: [1.30, 0.86, 0.14] },
  wood_column:  { kind: 'wood',  shape: 'cylinder', size: [0.21, 0.21, 1.65, 9] },
  barrel:       { kind: 'wood',  shape: 'cylinder', size: [0.33, 0.33, 0.80, 10] },
  wheel:        { kind: 'wood',  shape: 'cylinder', size: [0.46, 0.46, 0.17, 12] },
  ball_wood:    { kind: 'wood',  shape: 'sphere',   size: [0.33] },

  /* ---- stone ---- */
  stone_box:    { kind: 'stone', shape: 'box',      size: [0.56, 0.56, 0.56] },
  stone_slab_x: { kind: 'stone', shape: 'box',      size: [1.50, 0.30, 0.62] },
  stone_brick:  { kind: 'stone', shape: 'box',      size: [0.86, 0.38, 0.46] },
  stone_pillar: { kind: 'stone', shape: 'cylinder', size: [0.28, 0.28, 1.75, 10] },
  stone_wedge:  { kind: 'stone', shape: 'box',      size: [0.62, 0.62, 0.62] },
  ball:         { kind: 'stone', shape: 'sphere',   size: [0.37] },

  /* ---- glass ---- */
  glass_pane:   { kind: 'glass', shape: 'box',      size: [1.15, 1.15, 0.10] },
  glass_pane_x: { kind: 'glass', shape: 'box',      size: [1.50, 0.95, 0.10] },
  glass_box:    { kind: 'glass', shape: 'box',      size: [0.46, 0.46, 0.46] },
  glass_pillar: { kind: 'glass', shape: 'cylinder', size: [0.21, 0.21, 1.55, 8] },

  /* ---- ice ---- */
  ice_box:      { kind: 'ice',   shape: 'box',      size: [0.48, 0.48, 0.48] },
  ice_pillar:   { kind: 'ice',   shape: 'cylinder', size: [0.24, 0.24, 1.55, 8] },
  ice_slab_x:   { kind: 'ice',   shape: 'box',      size: [1.40, 0.27, 0.62] },

  /* ---- tnt / crates ---- */
  tnt:          { kind: 'tnt',   shape: 'box',      size: [0.50, 0.50, 0.50] },
  tnt_small:    { kind: 'tnt',   shape: 'box',      size: [0.36, 0.36, 0.36] },
  crate:        { kind: 'crate', shape: 'box',      size: [0.58, 0.58, 0.58] },
  crate_small:  { kind: 'crate', shape: 'box',      size: [0.40, 0.40, 0.40] },

  /* ---- metal ---- */
  metal_plate_x:{ kind: 'metal', shape: 'box',      size: [1.55, 0.16, 0.72] },
  metal_barrel: { kind: 'metal', shape: 'cylinder', size: [0.34, 0.34, 0.82, 10] },
  metal_beam_x: { kind: 'metal', shape: 'box',      size: [1.90, 0.24, 0.24] },
  metal_beam_y: { kind: 'metal', shape: 'box',      size: [0.24, 1.90, 0.24] },
};

export function resolvePreset(name, overrides) {
  const p = BLOCK_PRESETS[name];
  const base = p ? Object.assign({}, p) : { kind: 'wood', shape: 'box', size: [0.5, 0.5, 0.5] };
  if (overrides) {
    if (overrides.kind) base.kind = overrides.kind;
    if (overrides.shape) base.shape = overrides.shape;
    if (overrides.size) base.size = overrides.size;
    if (overrides.hpMult !== undefined) base.hpMult = overrides.hpMult;
    if (overrides.variant !== undefined) base.variant = overrides.variant;
  }
  return base;
}

/* ------------------------------ geometry cache ------------------------------ */

const geoCache = new Map();

function shapeGeometry(shape, size) {
  const key = shape + ':' + size.join(',');
  let g = geoCache.get(key);
  if (g) return g;
  if (shape === 'sphere') g = new THREE.SphereGeometry(size[0], 14, 10);
  else if (shape === 'cylinder') g = new THREE.CylinderGeometry(size[0], size[1], size[2], size[3] || 10);
  else g = new THREE.BoxGeometry(size[0], size[1], size[2]);
  geoCache.set(key, g);
  return g;
}

function shapeVolume(shape, size) {
  if (shape === 'sphere') return (4 / 3) * Math.PI * size[0] * size[0] * size[0];
  if (shape === 'cylinder') return Math.PI * size[0] * size[1] * size[2];
  return size[0] * size[1] * size[2];
}

function cannonShape(shape, size) {
  if (shape === 'sphere') return new CANNON.Sphere(size[0]);
  if (shape === 'cylinder') return new CANNON.Cylinder(size[0], size[1], size[2], size[3] || 10);
  return new CANNON.Box(new CANNON.Vec3(size[0] / 2, size[1] / 2, size[2] / 2));
}

/** Half-extents used for debris sizing + blast occlusion. */
export function blockExtents(shape, size) {
  if (shape === 'sphere') return [size[0], size[0], size[0]];
  if (shape === 'cylinder') return [size[0], size[2] / 2, size[0]];
  return [size[0] / 2, size[1] / 2, size[2] / 2];
}

/* ------------------------------ damaged material variants ------------------ */

const damagedCache = new WeakMap();

export function damagedMaterial(mat) {
  let d = damagedCache.get(mat);
  if (!d) {
    d = mat.clone();
    d.color = mat.color.clone().multiplyScalar(0.72);
    if (d.map) d.map = mat.map;               // share the texture, never re-upload
    d.transparent = mat.transparent;
    d.opacity = mat.opacity * 0.96;
    damagedCache.set(mat, d);
  }
  return d;
}

/* ------------------------------ factory ------------------------------ */

/**
 * @param {string} presetName  key of BLOCK_PRESETS
 * @param {object} opts        { x,y,z, rx,ry,rz, kind, size, hpMult, variant, physicsLayer }
 */
export function createBlock(presetName, opts = {}) {
  const spec = resolvePreset(presetName, opts);
  const matDef = blockMat(spec.kind);
  const shape = spec.shape;
  const size = spec.size;

  const geo = shapeGeometry(shape, size);
  const variant = spec.variant === undefined ? 0 : spec.variant;
  // matAlt holds *factories* (they return cached shared materials), so the
  // selected entry has to be invoked — never used as the material itself.
  const alts = matDef.matAlt || [matDef.mat];
  const factory = alts[variant % alts.length] || matDef.mat;
  const baseMat = factory();

  const mesh = new THREE.Mesh(geo, baseMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
  if (opts.rx || opts.ry || opts.rz) mesh.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
  if (opts.scale) mesh.scale.setScalar(opts.scale);

  const vol = shapeVolume(shape, size) * (opts.scale ? Math.pow(opts.scale, 3) : 1);
  const mass = Math.max(0.06, vol * matDef.density * (opts.massMult === undefined ? 1 : opts.massMult));
  const hp = matDef.hp * (spec.hpMult || 1) * (opts.hpMult || 1) * clamp(Math.pow(vol / 0.12, 0.35), 0.55, 3.2);

  const body = new CANNON.Body({
    mass: mass,
    position: new CANNON.Vec3(opts.x || 0, opts.y || 0, opts.z || 0),
    linearDamping: 0.03,
    angularDamping: 0.22,
    allowSleep: true,
    sleepSpeedLimit: 0.3,
    sleepTimeLimit: 0.55,
  });
  body.addShape(cannonShape(shape, size.map((v) => v * (opts.scale || 1))));
  if (opts.rx || opts.ry || opts.rz) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(opts.rx || 0, opts.ry || 0, opts.rz || 0, 'XYZ'));
    body.quaternion.set(q.x, q.y, q.z, q.w);
  }

  const data = {
    type: 'block',
    kind: spec.kind,
    shape: shape,
    size: size.slice(),
    extents: blockExtents(shape, size),
    mesh: mesh,
    body: body,
    object3d: mesh,
    hp: hp,
    maxHp: hp,
    mass: mass,
    volume: vol,
    matDef: matDef,
    baseMaterial: baseMat,
    damaged: false,
    dead: false,
    explosive: !!matDef.explosive,
    layer: LAYER.BLOCK,
    score: opts.score === undefined ? (spec.kind === 'stone' || spec.kind === 'metal' ? 1000 : 500) : opts.score,
  };
  body.gameData = data;
  mesh.userData.block = data;
  return data;
}

/** Convenience for a plain box of any size/kind. */
export function createBox(kind, w, h, d, opts = {}) {
  return createBlock('__custom__', Object.assign({}, opts, { kind: kind, shape: 'box', size: [w, h, d] }));
}

export function createSphereBlock(kind, r, opts = {}) {
  return createBlock('__custom__', Object.assign({}, opts, { kind: kind, shape: 'sphere', size: [r] }));
}

export function createCylinderBlock(kind, rt, rb, h, seg, opts = {}) {
  return createBlock('__custom__', Object.assign({}, opts, { kind: kind, shape: 'cylinder', size: [rt, rb, h, seg || 10] }));
}

/* ------------------------------ damage ------------------------------ */

export function damageBlock(data, amount) {
  if (data.dead) return false;
  data.hp -= amount;
  if (!data.damaged && data.hp < data.maxHp * 0.55) {
    data.damaged = true;
    data.mesh.material = damagedMaterial(data.baseMaterial);
  }
  if (data.hp <= 0) { data.hp = 0; return true; }
  return false;
}

/** Impact energy -> damage. `mult` folds in the bird's damage rating. */
export function impactDamage(speed, massA, massB, mult) {
  const reduced = (massA * massB) / Math.max(0.0001, massA + massB);
  const energy = 0.5 * reduced * speed * speed;
  return energy * 0.42 * (mult || 1);
}

export function collapseDamage(speed, massA, massB) {
  const reduced = (massA * massB) / Math.max(0.0001, massA + massB);
  const energy = 0.5 * reduced * speed * speed;
  return energy * 0.11;
}

/** Which Cannon contact material a block should use. */
export function blockPhysicsMaterial(physics, kind) {
  if (kind === 'glass' || kind === 'ice') return physics.mat.glass;
  return physics.mat.block;
}

export function disposeGeometryCache() {
  geoCache.forEach((g) => g.dispose());
  geoCache.clear();
}
