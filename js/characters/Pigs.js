/* ============================================================
   Pigs.js — the pig roster.
   Same construction trick as the birds: one merged vertex-colour
   body plus a couple of animated parts (brows/lids, snout,
   bruises). Three to four draw calls per pig.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { colorize, toonVertexColor } from '../core/Materials.js';
import { TAU, clamp, rand, damp } from '../core/Util.js';

export const PIG_DEFS = {
  minipig: {
    id: 'minipig', name: 'Piglet', radius: 0.17, mass: 0.5, hp: 22,
    score: 3000, skin: 0x77c94f, dark: 0x4a9c31, snout: 0x96dc6d,
  },
  small: {
    id: 'small', name: 'Pig', radius: 0.25, mass: 1.0, hp: 40,
    score: 5000, skin: 0x6cc24a, dark: 0x3f8c2b, snout: 0x8fd96b,
  },
  medium: {
    id: 'medium', name: 'Tough Pig', radius: 0.31, mass: 1.7, hp: 66,
    score: 7500, skin: 0x66bd45, dark: 0x3a8527, snout: 0x8ad465, accessory: 'none',
  },
  large: {
    id: 'large', name: 'Big Pig', radius: 0.39, mass: 2.8, hp: 100,
    score: 10000, skin: 0x5fb541, dark: 0x357c23, snout: 0x84cd5f, accessory: 'none',
  },
  foreman: {
    id: 'foreman', name: 'Foreman', radius: 0.31, mass: 2.1, hp: 120,
    score: 12000, skin: 0x62b843, dark: 0x377f25, snout: 0x86cf61, accessory: 'helmet',
  },
  king: {
    id: 'king', name: 'King Pig', radius: 0.47, mass: 4.0, hp: 180,
    score: 15000, skin: 0x6cc24a, dark: 0x3f8c2b, snout: 0x8fd96b, accessory: 'crown',
  },
};

export const PIG_ORDER = ['minipig', 'small', 'medium', 'large', 'foreman', 'king'];
export function pigDef(id) { return PIG_DEFS[id] || PIG_DEFS.small; }

/* ---------------- geometry helpers (mirrors Birds.js) ---------------- */

const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();
const _e = new THREE.Euler(), _m = new THREE.Matrix4();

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
const torus = (r, t, rs, ts, arc) => new THREE.TorusGeometry(r, t, rs || 6, ts || 12, arc === undefined ? TAU : arc);

const BUCKETS = ['body', 'face', 'snout', 'bruise'];
const PIVOTS = { face: [0, 0, 0], snout: [0, -0.06, -0.86], bruise: [0, 0, 0] };

function newBuilder() {
  const b = {};
  for (let i = 0; i < BUCKETS.length; i++) b[BUCKETS[i]] = [];
  return b;
}
function add(b, bucket, geo, color, p, r, s) {
  place(geo, p, r, s);
  b[bucket].push(colorize(geo, color));
}

function buildPig(def) {
  const b = newBuilder();
  const C = def;
  const big = def.radius >= 0.36;
  const tiny = def.radius <= 0.19;

  // head/body — pigs are essentially one big head
  add(b, 'body', sph(1, big ? 18 : 16, big ? 14 : 12), C.skin, [0, 0, 0], null, [1, tiny ? 1.0 : 0.98, 0.98]);
  // cheeks / jowls
  add(b, 'body', sph(0.34, 10, 8), C.snout, [-0.5, -0.34, -0.6], null, [0.8, 0.9, 0.7]);
  add(b, 'body', sph(0.34, 10, 8), C.snout, [0.5, -0.34, -0.6], null, [0.8, 0.9, 0.7]);

  // ears
  const earY = 0.86, earX = 0.42;
  add(b, 'body', sph(0.24, 10, 8), C.skin, [-earX, earY, 0.06], [0, 0, 0.5], [0.5, 1.0, 0.85]);
  add(b, 'body', sph(0.24, 10, 8), C.skin, [earX, earY, 0.06], [0, 0, -0.5], [0.5, 1.0, 0.85]);
  add(b, 'body', sph(0.15, 8, 6), C.dark, [-earX, earY + 0.02, 0.02], [0, 0, 0.5], [0.4, 0.9, 0.7]);
  add(b, 'body', sph(0.15, 8, 6), C.dark, [earX, earY + 0.02, 0.02], [0, 0, -0.5], [0.4, 0.9, 0.7]);

  // eyes
  const ex = tiny ? 0.3 : 0.34, ey = 0.22, er = tiny ? 0.3 : 0.28;
  add(b, 'body', sph(er, 12, 9), 0xffffff, [-ex, ey, -0.82], null, [0.95, 1.1, 0.5]);
  add(b, 'body', sph(er, 12, 9), 0xffffff, [ex, ey, -0.82], null, [0.95, 1.1, 0.5]);
  const pr = er * (big ? 0.38 : 0.42);
  add(b, 'body', sph(pr, 10, 8), 0x1d2a17, [-ex, ey - 0.01, -0.95], null, [1, 1.1, 0.6]);
  add(b, 'body', sph(pr, 10, 8), 0x1d2a17, [ex, ey - 0.01, -0.95], null, [1, 1.1, 0.6]);
  add(b, 'body', sph(pr * 0.34, 6, 5), 0xffffff, [-ex - pr * 0.28, ey + pr * 0.36, -1.0], null, [1, 1, 0.6]);
  add(b, 'body', sph(pr * 0.34, 6, 5), 0xffffff, [ex - pr * 0.28, ey + pr * 0.36, -1.0], null, [1, 1, 0.6]);

  // brows (merged with lids on the "face" rig)
  const bw = er * 1.5, bh = big ? 0.13 : 0.1;
  add(b, 'face', box(bw, bh, bw * 0.34), C.dark, [-ex, ey + er * 1.28, -0.78], [0, 0, 0.24]);
  add(b, 'face', box(bw, bh, bw * 0.34), C.dark, [ex, ey + er * 1.28, -0.78], [0, 0, -0.24]);
  add(b, 'face', sph(er * 1.05, 10, 8), C.skin, [-ex, ey + er * 1.75, -0.8], null, [1, 0.62, 0.54]);
  add(b, 'face', sph(er * 1.05, 10, 8), C.skin, [ex, ey + er * 1.75, -0.8], null, [1, 0.62, 0.54]);

  // snout (its own mesh so it can wiggle)
  const sr = tiny ? 0.3 : 0.36;
  add(b, 'snout', sph(sr, 14, 10), C.snout, [0, -0.12, -0.94], null, [1.12, 0.86, 0.62]);
  add(b, 'snout', sph(sr * 0.2, 8, 6), C.dark, [-sr * 0.42, -0.12, -1.14], null, [1, 1.25, 0.6]);
  add(b, 'snout', sph(sr * 0.2, 8, 6), C.dark, [sr * 0.42, -0.12, -1.14], null, [1, 1.25, 0.6]);
  // little smile under the snout
  add(b, 'snout', torus(sr * 0.62, sr * 0.085, 4, 10, Math.PI), C.dark, [0, -0.5, -0.82], [0, 0, Math.PI], [1, 1, 0.55]);

  // arms
  const ay = -0.62, ax = 0.86;
  add(b, 'body', sph(0.2, 8, 6), C.skin, [-ax, ay, -0.06], [0, 0, 0.6], [0.7, 1.2, 0.8]);
  add(b, 'body', sph(0.2, 8, 6), C.skin, [ax, ay, -0.06], [0, 0, -0.6], [0.7, 1.2, 0.8]);
  // feet
  add(b, 'body', sph(0.2, 8, 6), C.dark, [-0.34, -0.94, -0.14], null, [1.1, 0.5, 1.3]);
  add(b, 'body', sph(0.2, 8, 6), C.dark, [0.34, -0.94, -0.14], null, [1.1, 0.5, 1.3]);

  // accessories
  if (def.accessory === 'helmet') {
    add(b, 'body', sph(1.04, 16, 10), 0xf2c230, [0, 0.16, 0], null, [1, 0.78, 1]);
    add(b, 'body', cyl(1.1, 1.14, 0.1, 16), 0xd8a417, [0, 0.16, 0]);
    add(b, 'body', box(0.16, 0.2, 1.5), 0xffd84d, [0, 0.72, 0]);
  } else if (def.accessory === 'crown') {
    add(b, 'body', cyl(0.62, 0.7, 0.3, 12), 0xffc93c, [0, 1.02, 0.02]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      add(b, 'body', cone(0.13, 0.3, 4), 0xffd84d,
        [Math.sin(a) * 0.6, 1.26, Math.cos(a) * 0.6 + 0.02]);
    }
    add(b, 'body', sph(0.11, 8, 6), 0xe8384f, [0, 1.06, -0.66]);
    add(b, 'body', sph(0.09, 8, 6), 0x3fb0e8, [-0.5, 1.06, 0.4]);
    add(b, 'body', sph(0.09, 8, 6), 0x3fb0e8, [0.5, 1.06, 0.4]);
  }

  // bruises (hidden until the pig is damaged)
  add(b, 'bruise', sph(0.2, 8, 6), 0x6b4a8f, [-0.52, 0.02, -0.66], null, [0.34, 1, 1]);
  add(b, 'bruise', sph(0.14, 8, 6), 0x6b4a8f, [0.6, -0.1, -0.56], null, [0.34, 1, 1]);
  add(b, 'bruise', sph(0.11, 6, 5), 0x8b5fb0, [0.1, 0.52, -0.78], null, [1, 1, 0.34]);

  return b;
}

const geoCache = {};

function pigGeos(id) {
  if (geoCache[id]) return geoCache[id];
  const def = pigDef(id);
  const b = buildPig(def);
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
    if (!merged) { out[name] = list[0] || null; continue; }
    merged.computeBoundingSphere();
    out[name] = merged;
    for (let j = 0; j < list.length; j++) if (list[j] !== merged) list[j].dispose();
  }
  geoCache[id] = out;
  return out;
}

/* ------------------------------------------------------------------ */

export const PIG_STATES = { IDLE: 'idle', ALERT: 'alert', HURT: 'hurt', CHEER: 'cheer', DYING: 'dying' };

export function createPig(id) {
  const def = pigDef(id);
  const geos = pigGeos(id);
  const mat = toonVertexColor();

  const group = new THREE.Group();
  group.name = 'pig_' + id;
  const root = new THREE.Group();
  root.scale.setScalar(def.radius);
  group.add(root);

  const parts = {};
  for (const name in geos) {
    const g = geos[name];
    if (!g) continue;
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = (name === 'body');
    mesh.name = name;
    const piv = PIVOTS[name];
    if (piv && name !== 'body') mesh.position.set(piv[0], piv[1], piv[2]);
    if (name === 'bruise') mesh.visible = false;
    root.add(mesh);
    parts[name] = mesh;
  }

  const ctrl = new PigController(group, root, parts, def);
  group.userData.pig = ctrl;
  group.userData.pigId = id;
  return { group: group, root: root, ctrl: ctrl, def: def, parts: parts };
}

export class PigController {
  constructor(group, root, parts, def) {
    this.group = group;
    this.root = root;
    this.parts = parts;
    this.def = def;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.alive = true;
    this.state = PIG_STATES.IDLE;
    this.t = rand(0, 30);
    this.phase = rand(0, TAU);
    this.blinkT = rand(1, 5);
    this.blink = 0;
    this.brow = 0;
    this.browTarget = 0;
    this.squash = 0;
    this.wiggle = 0;
    this.alert = 0;
    this.headYaw = 0;
    this.headYawTarget = 0;
    this.deathT = 0;
    this.nextOink = rand(3, 11);
  }

  get hpRatio() { return clamp(this.hp / this.maxHp, 0, 1); }

  setState(s) {
    if (this.state === s) return;
    this.state = s;
    if (s === PIG_STATES.ALERT) { this.browTarget = 0.7; this.alert = 1; }
    if (s === PIG_STATES.HURT) { this.squash = 1; this.browTarget = 1; this.wiggle = 1; }
    if (s === PIG_STATES.CHEER) { this.browTarget = 0; this.wiggle = 1.4; }
    if (s === PIG_STATES.DYING) { this.deathT = 0; }
    if (s === PIG_STATES.IDLE) { this.browTarget = 0.1; this.alert = 0; }
  }

  damage(amount) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.squash = Math.min(1.5, this.squash + clamp(amount / (this.maxHp * 0.5), 0.15, 1));
    this.wiggle = 1;
    if (this.hpRatio < 0.66 && this.parts.bruise) this.parts.bruise.visible = true;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; this.setState(PIG_STATES.DYING); return true; }
    this.setState(PIG_STATES.HURT);
    return false;
  }

  heal() { this.hp = this.maxHp; this.alive = true; this.setState(PIG_STATES.IDLE); if (this.parts.bruise) this.parts.bruise.visible = false; }

  /** Turn the pig's head toward a world-space point (they watch you aim). */
  lookAtPoint(wx, wy, wz) {
    if (!this.alive) return;
    const p = this.group.position;
    const dx = wx - p.x, dz = wz - p.z;
    const yaw = Math.atan2(dx, dz);
    let d = ((yaw - this.headYawTarget + Math.PI) % TAU) - Math.PI;
    if (d < -Math.PI) d += TAU;
    this.headYawTarget += clamp(d, -1.1, 1.1);
    if (Math.abs(this.headYawTarget) > 0.12) this.setState(PIG_STATES.ALERT);
  }

  update(dt) {
    this.t += dt;
    const t = this.t;
    const p = this.parts;

    if (!this.alive) {
      // pop animation handled by the stage; just shrink + spin
      this.deathT += dt * 5.2;
      const k = clamp(1 - this.deathT, 0, 1);
      this.root.scale.setScalar(this.def.radius * (0.4 + k * 0.9));
      this.root.rotation.y += dt * 9;
      this.root.rotation.z = Math.sin(this.deathT * 8) * 0.5;
      return;
    }

    // blink
    this.blinkT -= dt;
    if (this.blinkT <= 0) {
      if (this.blink <= 0.01) { this.blink = 1; this.blinkT = 0.09; }
      else { this.blink = 0; this.blinkT = rand(1.4, 5.5); }
    }
    this.brow = damp(this.brow, this.browTarget, 7, dt);
    this.wiggle = damp(this.wiggle, 0, 4.5, dt);
    this.squash = damp(this.squash, 0, 7, dt);
    this.alert = damp(this.alert, this.state === PIG_STATES.ALERT ? 1 : 0, 4, dt);
    this.headYaw = damp(this.headYaw, this.headYawTarget, 5, dt);
    this.nextOink -= dt;

    if (p.face) p.face.position.y = -this.blink * 0.5 - this.brow * 0.08;
    if (p.snout) {
      const w = this.wiggle;
      p.snout.rotation.y = Math.sin(t * (5 + w * 14) + this.phase) * (0.05 + w * 0.3);
      p.snout.rotation.x = Math.sin(t * 2.1 + this.phase) * 0.04 - w * 0.1;
      p.snout.scale.setScalar(1 + Math.sin(t * 3.4 + this.phase) * 0.03 + w * 0.08);
    }

    const sq = clamp(this.squash, -0.6, 1.5);
    const breathe = 1 + Math.sin(t * (2.2 + this.alert * 3) + this.phase) * (0.022 + this.alert * 0.02);
    const R = this.def.radius;
    this.root.scale.set(R * (1 + sq * 0.24) * breathe, R * (1 - sq * 0.26) / breathe, R * (1 + sq * 0.2) * breathe);
    this.root.position.y = Math.abs(Math.sin(t * 1.7 + this.phase)) * 0.015 * R + (this.wiggle * Math.sin(t * 22) * 0.02 * R);
    this.root.rotation.y = this.headYaw * 0.6 + Math.sin(t * 0.9 + this.phase) * 0.05;
    this.root.rotation.z = Math.sin(t * 1.2 + this.phase) * 0.03 + this.wiggle * Math.sin(t * 18) * 0.08;
    this.root.rotation.x = -this.alert * 0.06 + Math.sin(t * 1.5 + this.phase) * 0.02;
  }

  /** Called by the stage every second or so; returns true when it wants to oink. */
  wantsOink(dt) {
    this.nextOink -= dt;
    if (this.nextOink <= 0) { this.nextOink = rand(4, 14); return this.alive; }
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* 2D pig portrait for menus and HUD                                   */
/* ------------------------------------------------------------------ */

export function drawPigIcon(ctx, id, cx, cy, r) {
  const d = pigDef(id);
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(0, r * 1.0, r * 0.7, r * 0.17, 0, 0, TAU); ctx.fill();

  // ears
  ctx.fillStyle = css(d.skin);
  ctx.beginPath(); ctx.ellipse(-r * 0.62, -r * 0.72, r * 0.2, r * 0.34, -0.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.62, -r * 0.72, r * 0.2, r * 0.34, 0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = css(d.dark);
  ctx.beginPath(); ctx.ellipse(-r * 0.62, -r * 0.7, r * 0.11, r * 0.2, -0.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.62, -r * 0.7, r * 0.11, r * 0.2, 0.5, 0, TAU); ctx.fill();

  // head
  ctx.fillStyle = css(d.skin);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = r * 0.07; ctx.stroke();

  // accessory
  if (d.accessory === 'crown') {
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.92); ctx.lineTo(-r * 0.55, -r * 1.24);
    ctx.lineTo(-r * 0.28, -r * 1.02); ctx.lineTo(0, -r * 1.42);
    ctx.lineTo(r * 0.28, -r * 1.02); ctx.lineTo(r * 0.55, -r * 1.24);
    ctx.lineTo(r * 0.55, -r * 0.92); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c78f10'; ctx.lineWidth = r * 0.07; ctx.stroke();
  } else if (d.accessory === 'helmet') {
    ctx.fillStyle = '#f2c230';
    ctx.beginPath(); ctx.arc(0, -r * 0.16, r * 1.02, Math.PI, TAU); ctx.fill();
    ctx.fillRect(-r * 1.12, -r * 0.22, r * 2.24, r * 0.16);
    ctx.fillStyle = '#ffd84d';
    ctx.fillRect(-r * 0.12, -r * 1.14, r * 0.24, r * 0.9);
  }

  // eyes
  const ex = r * 0.36, ey = -r * 0.16, er = r * 0.28;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(-ex, ey, er * 0.9, er, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(ex, ey, er * 0.9, er, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1d2a17';
  ctx.beginPath(); ctx.arc(-ex + er * 0.08, ey + er * 0.05, er * 0.44, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + er * 0.08, ey + er * 0.05, er * 0.44, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.arc(-ex - er * 0.1, ey - er * 0.2, er * 0.15, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(ex - er * 0.1, ey - er * 0.2, er * 0.15, 0, TAU); ctx.fill();

  // brows
  ctx.strokeStyle = css(d.dark); ctx.lineWidth = r * 0.12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-ex - er * 0.85, ey - er * 1.5); ctx.lineTo(-ex + er * 0.8, ey - er * 1.15); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ex + er * 0.85, ey - er * 1.5); ctx.lineTo(ex - er * 0.8, ey - er * 1.15); ctx.stroke();

  // snout
  ctx.fillStyle = css(d.snout);
  ctx.beginPath(); ctx.ellipse(0, r * 0.28, r * 0.44, r * 0.33, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.14)'; ctx.lineWidth = r * 0.05; ctx.stroke();
  ctx.fillStyle = css(d.dark);
  ctx.beginPath(); ctx.ellipse(-r * 0.17, r * 0.28, r * 0.08, r * 0.11, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.17, r * 0.28, r * 0.08, r * 0.11, 0, 0, TAU); ctx.fill();

  ctx.restore();
}

function css(hex) { return '#' + ('000000' + (hex >>> 0).toString(16)).slice(-6); }

export function disposeGeometryCache() {
  for (const k in geoCache) {
    const set = geoCache[k];
    for (const n in set) if (set[n]) set[n].dispose();
    delete geoCache[k];
  }
}
