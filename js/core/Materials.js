/* ============================================================
   Materials.js — the single shared material library.
   Reusing a handful of materials across every mesh keeps shader
   programs and render-state changes to a minimum, which is the
   biggest win on an Adreno 530.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import {
  toonGradient, woodTexture, stoneTexture, glassTexture, iceTexture, tntTexture,
  grassTexture, sandTexture, rockTexture, barkTexture, leafTexture, crateTexture,
  metalTexture, particleDot, particleSmoke, particleFeather, particleSpark,
  shockRing, cloudPuff, vignetteTexture, skyTexture,
} from './Textures.js';

const M = {};

/** Toon material with vertex colours — one program serves every character. */
export function toonVertexColor() {
  if (!M.toonVC) {
    M.toonVC = new THREE.MeshToonMaterial({
      vertexColors: true,
      gradientMap: toonGradient(5),
    });
  }
  return M.toonVC;
}

export function toon(color, opts = {}) {
  const key = 'toon_' + color + '_' + JSON.stringify(opts);
  if (!M[key]) {
    M[key] = new THREE.MeshToonMaterial(Object.assign({
      color: color,
      gradientMap: toonGradient(opts.steps || 5),
    }, opts.extra || {}));
  }
  return M[key];
}

export function lambert(color, opts = {}) {
  const key = 'lam_' + color + '_' + JSON.stringify(opts);
  if (!M[key]) M[key] = new THREE.MeshLambertMaterial(Object.assign({ color: color }, opts));
  return M[key];
}

export function basic(color, opts = {}) {
  const key = 'bas_' + color + '_' + JSON.stringify(opts);
  if (!M[key]) M[key] = new THREE.MeshBasicMaterial(Object.assign({ color: color }, opts));
  return M[key];
}

function textured(key, factory) {
  if (!M[key]) M[key] = factory();
  return M[key];
}

/* -------- destructible block materials -------- */
export const matWood = () => textured('wood', () => new THREE.MeshToonMaterial({ map: woodTexture(0xc98b45), gradientMap: toonGradient(5) }));
export const matWoodDark = () => textured('woodD', () => new THREE.MeshToonMaterial({ map: woodTexture(0x9a6534), gradientMap: toonGradient(5) }));
export const matWoodRed = () => textured('woodR', () => new THREE.MeshToonMaterial({ map: woodTexture(0xb4553c), gradientMap: toonGradient(5) }));
export const matStone = () => textured('stone', () => new THREE.MeshToonMaterial({ map: stoneTexture(0x9aa4ad), gradientMap: toonGradient(5) }));
export const matStoneDark = () => textured('stoneD', () => new THREE.MeshToonMaterial({ map: stoneTexture(0x77808a), gradientMap: toonGradient(5) }));
export const matStoneWarm = () => textured('stoneW', () => new THREE.MeshToonMaterial({ map: stoneTexture(0xb9a68c), gradientMap: toonGradient(5) }));
export const matGlass = () => textured('glass', () => new THREE.MeshToonMaterial({
  map: glassTexture(), color: 0xbfeeff, transparent: true, opacity: 0.62,
  gradientMap: toonGradient(4), depthWrite: false, side: THREE.DoubleSide,
}));
export const matIce = () => textured('ice', () => new THREE.MeshToonMaterial({
  map: iceTexture(), color: 0xdff6ff, transparent: true, opacity: 0.78,
  gradientMap: toonGradient(4),
}));
export const matTnt = () => textured('tnt', () => new THREE.MeshToonMaterial({ map: tntTexture(), gradientMap: toonGradient(5) }));
export const matCrate = () => textured('crate', () => new THREE.MeshToonMaterial({ map: crateTexture(), gradientMap: toonGradient(5) }));
export const matMetal = () => textured('metal', () => new THREE.MeshToonMaterial({ map: metalTexture(), gradientMap: toonGradient(5) }));

/* -------- scenery materials -------- */
export const matGrass = (hex) => textured('grass' + (hex || 0), () => new THREE.MeshToonMaterial({
  map: grassTexture(hex || 0x63c74d), gradientMap: toonGradient(4),
}));
export const matSand = (hex) => textured('sand' + (hex || 0), () => new THREE.MeshToonMaterial({
  map: sandTexture(hex || 0xf0d9a4), gradientMap: toonGradient(4),
}));
export const matRock = (hex) => textured('rock' + (hex || 0), () => new THREE.MeshToonMaterial({
  map: rockTexture(hex || 0x8c8577), gradientMap: toonGradient(4),
}));
export const matBark = () => textured('bark', () => new THREE.MeshToonMaterial({ map: barkTexture(), gradientMap: toonGradient(4) }));
export const matLeaf = () => textured('leaf', () => new THREE.MeshLambertMaterial({
  map: leafTexture(), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide,
}));

/* -------- unlit / fx -------- */
export const matParticle = (mapKey, opts = {}) => {
  const key = 'part_' + mapKey + JSON.stringify(opts);
  const mapFn = {
    dot: particleDot, smoke: particleSmoke, feather: particleFeather,
    spark: particleSpark, ring: shockRing, cloud: cloudPuff,
  }[mapKey] || particleDot;
  return textured(key, () => new THREE.PointsMaterial(Object.assign({
    map: mapFn(), size: 0.3, sizeAttenuation: true, transparent: true,
    depthWrite: false, blending: THREE.NormalBlending, vertexColors: true,
  }, opts)));
};

export const matSprite = (mapKey, opts = {}) => {
  const key = 'spr_' + mapKey + JSON.stringify(opts);
  const mapFn = { dot: particleDot, smoke: particleSmoke, spark: particleSpark, ring: shockRing, cloud: cloudPuff }[mapKey] || particleDot;
  return textured(key, () => new THREE.SpriteMaterial(Object.assign({
    map: mapFn(), transparent: true, depthWrite: false,
  }, opts)));
};

export const matVignette = () => textured('vig', () => new THREE.MeshBasicMaterial({
  map: vignetteTexture(), transparent: true, opacity: 0, depthWrite: false, depthTest: false,
  blending: THREE.MultiplyBlending, side: THREE.DoubleSide, toneMapped: false,
}));

export const matSky = (top, mid, bottom, sunY) => {
  const key = 'sky_' + top + mid + bottom + sunY;
  return textured(key, () => new THREE.MeshBasicMaterial({
    map: skyTexture(top, mid, bottom, sunY), side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false,
  }));
};

export const matWater = (hex) => textured('water' + hex, () => new THREE.MeshToonMaterial({
  color: hex || 0x2f9fe0, gradientMap: toonGradient(3), transparent: true, opacity: 0.92,
}));

export const matUI = (canvasTexture) => new THREE.MeshBasicMaterial({
  map: canvasTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
});

export function allMaterials() { return M; }

export function disposeAll() {
  for (const k in M) {
    const m = M[k];
    if (!m || !m.dispose) continue;
    if (m.map && m.map.dispose) m.map.dispose();
    if (m.gradientMap && m.gradientMap.dispose) m.gradientMap.dispose();
    m.dispose();
  }
  for (const k in M) delete M[k];
}

/**
 * Paint a vertex-colour attribute onto a geometry. Colours go through
 * THREE.Color so they land in the renderer's working colour space.
 */
const _col = new THREE.Color();
export function colorize(geo, hex) {
  _col.setHex(hex);
  let g = geo;
  if (geo.index) {
    g = geo.toNonIndexed();
    geo.dispose();               // the caller handed us ownership
  }
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _col.r; arr[i * 3 + 1] = _col.g; arr[i * 3 + 2] = _col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  g.clearGroups();
  return g;
}

/** Per-vertex colour variation so merged scenery isn't flat. */
export function colorizeVaried(geo, hex, amount, rng) {
  const g = colorize(geo, hex);
  const attr = g.attributes.color;
  const n = attr.count;
  for (let i = 0; i < n; i++) {
    const v = 1 + (rng() * 2 - 1) * amount;
    attr.setXYZ(i, attr.getX(i) * v, attr.getY(i) * v, attr.getZ(i) * v);
  }
  attr.needsUpdate = true;
  return g;
}
