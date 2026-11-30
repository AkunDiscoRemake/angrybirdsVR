/* ============================================================
   Slingshot.js — the player's weapon.
   A merged wooden Y-frame plus two live rubber bands and a
   leather pouch that follow the pulled bird.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { colorize, toonVertexColor, toon } from '../core/Materials.js';
import { CFG } from '../core/Config.js';
import { TAU, clamp } from '../core/Util.js';

const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();
const _e = new THREE.Euler(), _m = new THREE.Matrix4();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function place(geo, p, r, s) {
  _p.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
  _s.set(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1);
  _e.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0, 'XYZ');
  _q.setFromEuler(_e);
  _m.compose(_p, _q, _s);
  geo.applyMatrix4(_m);
  return geo;
}

const WOOD = 0xa4703c;
const WOOD_DK = 0x7a4f26;
const WOOD_LT = 0xc08a4e;
const LEATHER = 0x5e3b21;
const RUBBER = 0x3d2a1c;

let frameGeo = null;
let bandGeo = null;
let pouchGeo = null;
let moundGeo = null;

function buildFrameGeometry() {
  if (frameGeo) return frameGeo;
  const g = [];
  const A = (geo, color, p, r, s) => g.push(colorize(place(geo, p, r, s), color));

  const postH = 0.92;
  // main post — slightly tapered
  A(new THREE.CylinderGeometry(0.085, 0.115, postH, 9), WOOD, [0, postH / 2, 0]);
  // grip wrap
  A(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 9), LEATHER, [0, 0.5, 0]);
  A(new THREE.TorusGeometry(0.1, 0.018, 5, 12), WOOD_DK, [0, 0.38, 0], [Math.PI / 2, 0, 0]);
  A(new THREE.TorusGeometry(0.1, 0.018, 5, 12), WOOD_DK, [0, 0.62, 0], [Math.PI / 2, 0, 0]);

  // two prongs
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -1 : 1;
    const tipX = CFG.FORK_SPREAD, tipY = CFG.FORK_HEIGHT;
    const baseX = sx * 0.02, baseY = postH - 0.06;
    const dx = sx * tipX - baseX, dy = tipY - baseY;
    const len = Math.sqrt(dx * dx + dy * dy);
    const ang = Math.atan2(dx, dy);           // rotation about Z from vertical
    A(new THREE.CylinderGeometry(0.052, 0.075, len, 8), WOOD_LT,
      [baseX + dx / 2, baseY + dy / 2, 0], [0, 0, -ang]);
    // rounded tip
    A(new THREE.SphereGeometry(0.058, 9, 7), WOOD_DK, [sx * tipX, tipY, 0]);
    // little notch that holds the band
    A(new THREE.TorusGeometry(0.05, 0.014, 4, 10), LEATHER, [sx * tipX, tipY - 0.03, 0], [Math.PI / 2, 0, 0]);
  }

  // cross brace
  A(new THREE.CylinderGeometry(0.032, 0.032, 0.3, 7), WOOD_DK, [0, 1.06, 0], [0, 0, Math.PI / 2]);

  // feet / roots
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    A(new THREE.CylinderGeometry(0.03, 0.055, 0.3, 6), WOOD_DK,
      [Math.cos(a) * 0.11, 0.1, Math.sin(a) * 0.11], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
  }

  frameGeo = mergeGeometries(g, false);
  frameGeo.computeBoundingSphere();
  for (let i = 0; i < g.length; i++) if (g[i] !== frameGeo) g[i].dispose();
  return frameGeo;
}

function buildBandGeometry() {
  if (bandGeo) return bandGeo;
  // unit band along +Y from 0..1, thin and slightly rounded
  const g = new THREE.CylinderGeometry(0.022, 0.026, 1, 6, 1, false);
  g.translate(0, 0.5, 0);
  bandGeo = g;
  return bandGeo;
}

function buildPouchGeometry() {
  if (pouchGeo) return pouchGeo;
  const parts = [];
  const A = (geo, color, p, r, s) => parts.push(colorize(place(geo, p, r, s), color));
  A(new THREE.BoxGeometry(0.2, 0.14, 0.035), LEATHER, [0, 0, 0], null, null);
  A(new THREE.SphereGeometry(0.075, 10, 7), 0x4d3019, [0, 0, 0.012], null, [1.35, 0.95, 0.5]);
  // stitching
  A(new THREE.BoxGeometry(0.21, 0.016, 0.04), 0x8a6a44, [0, 0.058, 0]);
  A(new THREE.BoxGeometry(0.21, 0.016, 0.04), 0x8a6a44, [0, -0.058, 0]);
  pouchGeo = mergeGeometries(parts, false);
  pouchGeo.computeBoundingSphere();
  for (let i = 0; i < parts.length; i++) if (parts[i] !== pouchGeo) parts[i].dispose();
  return pouchGeo;
}

function buildMoundGeometry() {
  if (moundGeo) return moundGeo;
  const parts = [];
  const A = (geo, color, p, r, s) => parts.push(colorize(place(geo, p, r, s), color));
  A(new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2), 0x7a5334, [0, -0.02, 0], null, [0.62, 0.14, 0.62]);
  A(new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2), 0x5cae46, [0, 0.05, 0], null, [0.66, 0.09, 0.66]);
  moundGeo = mergeGeometries(parts, false);
  moundGeo.computeBoundingSphere();
  for (let i = 0; i < parts.length; i++) if (parts[i] !== moundGeo) parts[i].dispose();
  return moundGeo;
}

export class Slingshot {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'slingshot';
    this.group.position.set(CFG.SLING_POS.x, CFG.SLING_POS.y, CFG.SLING_POS.z);

    this.mound = new THREE.Mesh(buildMoundGeometry(), toonVertexColor());
    this.mound.receiveShadow = true;
    this.group.add(this.mound);

    this.frame = new THREE.Mesh(buildFrameGeometry(), toonVertexColor());
    this.frame.castShadow = true;
    this.frame.receiveShadow = true;
    this.group.add(this.frame);

    const bandMat = toon(RUBBER, { steps: 3 });
    this.bandL = new THREE.Mesh(buildBandGeometry(), bandMat);
    this.bandR = new THREE.Mesh(buildBandGeometry(), bandMat);
    this.bandL.castShadow = false;
    this.bandR.castShadow = false;
    this.group.add(this.bandL);
    this.group.add(this.bandR);

    this.pouch = new THREE.Mesh(buildPouchGeometry(), toonVertexColor());
    this.pouch.castShadow = true;
    this.group.add(this.pouch);

    // local-space anchors
    this.tipL = new THREE.Vector3(-CFG.FORK_SPREAD, CFG.FORK_HEIGHT, 0);
    this.tipR = new THREE.Vector3(CFG.FORK_SPREAD, CFG.FORK_HEIGHT, 0);
    this.restPouch = new THREE.Vector3(0, CFG.FORK_HEIGHT, 0.01);
    this.pouchPos = this.restPouch.clone();

    this.t = 0;
    this.stretch = 0;      // 0..1, drives a subtle frame flex
    this.loaded = false;

    this._tmpA = new THREE.Vector3();
    this._tmpB = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._q = new THREE.Quaternion();

    scene.add(this.group);
    this.updateBands();
  }

  /** World-space position the bird rests at when the sling is not pulled. */
  worldAnchor(out) {
    return (out || new THREE.Vector3()).copy(this.restPouch).add(this.group.position);
  }

  worldProngs(l, r) {
    l.copy(this.tipL).add(this.group.position);
    r.copy(this.tipR).add(this.group.position);
  }

  /** localPos is in slingshot-local space. */
  setPouch(localPos, stretch) {
    this.pouchPos.copy(localPos);
    this.stretch = clamp(stretch === undefined ? 0 : stretch, 0, 1);
    this.updateBands();
  }

  setLoaded(v) {
    this.loaded = !!v;
    this.pouch.visible = true;
  }

  updateBands() {
    const p = this.pouchPos;
    this._orientBand(this.bandL, this.tipL, p);
    this._orientBand(this.bandR, this.tipR, p);

    this.pouch.position.copy(p);
    // the pouch faces back along the pull direction
    this._dir.copy(p).sub(this.restPouch);
    if (this._dir.lengthSq() > 1e-5) {
      this._dir.normalize();
      const yaw = Math.atan2(this._dir.x, this._dir.z);
      const pitch = -Math.asin(clamp(this._dir.y, -1, 1));
      this.pouch.rotation.set(pitch * 0.55, yaw, 0);
    } else {
      this.pouch.rotation.set(0, 0, 0);
    }

    // frame flexes a little under load
    const f = this.stretch;
    this.frame.rotation.x = -f * 0.05;
    this.frame.scale.set(1 + f * 0.015, 1 - f * 0.02, 1 + f * 0.015);
  }

  _orientBand(mesh, from, to) {
    this._tmpA.copy(to).sub(from);
    const len = Math.max(0.02, this._tmpA.length());
    mesh.position.copy(from);
    this._tmpA.normalize();
    this._q.setFromUnitVectors(_up, this._tmpA);
    mesh.quaternion.copy(this._q);
    mesh.scale.set(1, len, 1);
  }

  update(dt) {
    this.t += dt;
    if (!this.loaded) {
      // idle: pouch hangs at rest with a tiny sway
      const sway = Math.sin(this.t * 1.6) * 0.008;
      this.pouchPos.set(sway, CFG.FORK_HEIGHT - 0.012 + Math.sin(this.t * 2.3) * 0.005, 0.012);
      this.stretch = 0;
      this.updateBands();
    }
  }

  dispose(scene) {
    if (scene) scene.remove(this.group);
    // shared geometries/materials are owned by the caches, so only unlink here
    this.group.clear();
  }
}

export function disposeSharedGeometry() {
  if (frameGeo) { frameGeo.dispose(); frameGeo = null; }
  if (bandGeo) { bandGeo.dispose(); bandGeo = null; }
  if (pouchGeo) { pouchGeo.dispose(); pouchGeo = null; }
  if (moundGeo) { moundGeo.dispose(); moundGeo = null; }
}
