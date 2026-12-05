/* ============================================================
   Effects.js — particles, debris, shockwaves, score popups and
   camera shake.

   Particles are instanced camera-facing quads drawn with one
   custom shader per layer, so a whole explosion costs a single
   draw call and works identically in stereo XR (billboarding is
   done in view space, per eye).
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import {
  particleDot, particleSmoke, particleFeather, particleSpark, shockRing, glyphAtlas, glyphIndex,
} from '../core/Textures.js';
import { toonVertexColor } from '../core/Materials.js';
import { TAU, clamp, rand, damp } from '../core/Util.js';

/* ---------------- colour helper (raw sRGB floats) ---------------- */

function srgb(hex, out) {
  out[0] = ((hex >> 16) & 255) / 255;
  out[1] = ((hex >> 8) & 255) / 255;
  out[2] = (hex & 255) / 255;
  return out;
}

function rawClone(t) {
  const c = t.clone();
  c.colorSpace = THREE.NoColorSpace;
  c.needsUpdate = true;
  return c;
}

/* ---------------- sprite layer ---------------- */

const VERT = [
  'attribute vec3 aOffset;',
  'attribute vec3 aColor;',
  'attribute vec2 aLocal;',
  'attribute float aSize;',
  'attribute float aAlpha;',
  'attribute float aRot;',
  'attribute vec2 aUvScale;',
  'attribute vec2 aUvOffset;',
  'varying vec3 vColor;',
  'varying float vAlpha;',
  'varying vec2 vUv;',
  'void main() {',
  '  vColor = aColor;',
  '  vAlpha = aAlpha;',
  '  vUv = uv * aUvScale + aUvOffset;',
  '  vec4 mv = modelViewMatrix * vec4(aOffset, 1.0);',
  '  float c = cos(aRot), s = sin(aRot);',
  '  vec2 p = position.xy * aSize;',
  '  mv.xy += vec2(p.x * c - p.y * s, p.x * s + p.y * c) + aLocal;',
  '  gl_Position = projectionMatrix * mv;',
  '}',
].join('\n');

const FRAG = [
  'uniform sampler2D uMap;',
  'varying vec3 vColor;',
  'varying float vAlpha;',
  'varying vec2 vUv;',
  'void main() {',
  '  vec4 t = texture2D(uMap, vUv);',
  '  float a = t.a * vAlpha;',
  '  if (a < 0.006) discard;',
  '  gl_FragColor = vec4(vColor * t.rgb, a);',
  '}',
].join('\n');

class SpriteLayer {
  constructor(scene, opts) {
    this.max = opts.max;
    this.live = 0;
    this.pool = [];
    for (let i = 0; i < this.max; i++) {
      this.pool.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        size: 0.2, size0: 0.2, size1: 0.2,
        r: 1, g: 1, b: 1,
        alpha: 1, alpha0: 1, fade: 'linear',
        life: 1, t: 0, gravity: 0, drag: 0.6,
        rot: 0, rotV: 0, lx: 0, ly: 0,
        us: 1, vs: 1, uo: 0, vo: 0,
        bounce: 0, floor: -999, grow: 0,
      });
    }

    const plane = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plane.index;
    geo.setAttribute('position', plane.attributes.position);
    geo.setAttribute('uv', plane.attributes.uv);
    // NOTE: plane is intentionally not disposed — its attribute buffers are
    // shared with the InstancedBufferGeometry above.

    this.aOffset = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    this.aColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    this.aLocal = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2);
    this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1);
    this.aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1);
    this.aRot = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1);
    this.aUvScale = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2);
    this.aUvOffset = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 2), 2);

    for (let i = 0; i < this.max; i++) {
      this.aUvScale.setXY(i, 1, 1);
      this.aUvOffset.setXY(i, 0, 0);
    }

    const setDyn = (a) => { a.setUsage(THREE.DynamicDrawUsage); return a; };
    geo.setAttribute('aOffset', setDyn(this.aOffset));
    geo.setAttribute('aColor', setDyn(this.aColor));
    geo.setAttribute('aLocal', setDyn(this.aLocal));
    geo.setAttribute('aSize', setDyn(this.aSize));
    geo.setAttribute('aAlpha', setDyn(this.aAlpha));
    geo.setAttribute('aRot', setDyn(this.aRot));
    geo.setAttribute('aUvScale', setDyn(this.aUvScale));
    geo.setAttribute('aUvOffset', setDyn(this.aUvOffset));
    geo.instanceCount = 0;
    this.geo = geo;

    this.map = opts.rawTexture ? rawClone(opts.map) : opts.map;
    this.ownsMap = !!opts.rawTexture;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.map } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: !!opts.depthWrite,
      depthTest: opts.depthTest === undefined ? true : opts.depthTest,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = opts.renderOrder === undefined ? 6 : opts.renderOrder;
    this.mesh.name = 'fx_' + (opts.name || 'layer');
    this.scene = scene;
    scene.add(this.mesh);
  }

  get count() { return this.live; }

  spawn(o) {
    if (this.live >= this.max) {
      // recycle the oldest
      this._kill(0);
    }
    const p = this.pool[this.live];
    p.x = o.x || 0; p.y = o.y || 0; p.z = o.z || 0;
    p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.size0 = o.size === undefined ? 0.2 : o.size;
    p.size1 = o.sizeEnd === undefined ? p.size0 : o.sizeEnd;
    p.size = p.size0;
    const col = o.color === undefined ? 0xffffff : o.color;
    p.r = ((col >> 16) & 255) / 255;
    p.g = ((col >> 8) & 255) / 255;
    p.b = (col & 255) / 255;
    if (o.colorJitter) {
      const j = 1 + (Math.random() * 2 - 1) * o.colorJitter;
      p.r = clamp(p.r * j, 0, 1); p.g = clamp(p.g * j, 0, 1); p.b = clamp(p.b * j, 0, 1);
    }
    p.alpha0 = o.alpha === undefined ? 1 : o.alpha;
    p.alpha = p.alpha0;
    p.fade = o.fade || 'linear';
    p.life = Math.max(0.05, o.life === undefined ? 1 : o.life);
    p.t = 0;
    p.gravity = o.gravity === undefined ? 0 : o.gravity;
    p.drag = o.drag === undefined ? 0.7 : o.drag;
    p.rot = o.rot === undefined ? rand(0, TAU) : o.rot;
    p.rotV = o.rotV === undefined ? 0 : o.rotV;
    p.lx = o.lx || 0; p.ly = o.ly || 0;
    p.us = o.us === undefined ? 1 : o.us;
    p.vs = o.vs === undefined ? 1 : o.vs;
    p.uo = o.uo || 0; p.vo = o.vo || 0;
    p.bounce = o.bounce || 0;
    p.floor = o.floor === undefined ? -999 : o.floor;
    this.live++;
    return p;
  }

  _kill(i) {
    const last = this.live - 1;
    if (i !== last) {
      const t = this.pool[i];
      this.pool[i] = this.pool[last];
      this.pool[last] = t;
    }
    this.live = last;
  }

  update(dt) {
    const n = this.live;
    if (!n) { this.geo.instanceCount = 0; return; }
    let i = 0;
    while (i < this.live) {
      const p = this.pool[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { this._kill(i); continue; }

      p.vy -= p.gravity * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.bounce > 0 && p.y < p.floor) {
        p.y = p.floor;
        p.vy = Math.abs(p.vy) * p.bounce;
        p.vx *= 0.7; p.vz *= 0.7;
      }
      p.rot += p.rotV * dt;

      let a;
      if (p.fade === 'hold') a = k < 0.65 ? p.alpha0 : p.alpha0 * (1 - (k - 0.65) / 0.35);
      else if (p.fade === 'inout') a = p.alpha0 * Math.sin(Math.PI * clamp(k, 0, 1));
      else a = p.alpha0 * (1 - k);

      this.aOffset.setXYZ(i, p.x, p.y, p.z);
      this.aColor.setXYZ(i, p.r, p.g, p.b);
      this.aLocal.setXY(i, p.lx, p.ly);
      this.aSize.setX(i, p.size0 + (p.size1 - p.size0) * (p.fade === 'pop' ? Math.min(1, k * 6) : k));
      this.aAlpha.setX(i, clamp(a, 0, 1));
      this.aRot.setX(i, p.rot);
      this.aUvScale.setXY(i, p.us, p.vs);
      this.aUvOffset.setXY(i, p.uo, p.vo);
      i++;
    }
    this.geo.instanceCount = this.live;
    this.aOffset.needsUpdate = true;
    this.aColor.needsUpdate = true;
    this.aLocal.needsUpdate = true;
    this.aSize.needsUpdate = true;
    this.aAlpha.needsUpdate = true;
    this.aRot.needsUpdate = true;
    this.aUvScale.needsUpdate = true;
    this.aUvOffset.needsUpdate = true;
  }

  clear() { this.live = 0; this.geo.instanceCount = 0; }

  dispose() {
    if (this.scene) this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
    if (this.ownsMap && this.map) this.map.dispose();
  }
}

/* ---------------- debris ---------------- */

class DebrisSystem {
  constructor(scene, max) {
    this.max = max;
    this.live = 0;
    this.items = [];
    for (let i = 0; i < max; i++) {
      this.items.push({
        pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(), spin: new THREE.Vector3(),
        scale: 0.1, life: 1, t: 0, color: new THREE.Color(0xffffff), bounce: 0.3,
      });
    }
    this.geo = new THREE.IcosahedronGeometry(0.5, 0);
    this.mat = toonVertexColor();
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.count = 0;
    this.mesh.name = 'fx_debris';
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, new THREE.Color(0xffffff));
    if (this.mesh.instanceColor) this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.scene = scene;
    scene.add(this.mesh);
    this._m = new THREE.Matrix4();
    this._s = new THREE.Vector3();
    this._e = new THREE.Euler();
  }

  spawn(o) {
    let idx;
    if (this.live >= this.max) idx = 0;          // recycle the oldest slot
    else { idx = this.live; this.live++; }
    const it = this.items[idx];
    it.pos.set(o.x, o.y, o.z);
    it.vel.set(o.vx, o.vy, o.vz);
    it.scale = o.size === undefined ? 0.12 : o.size;
    it.scaleX = o.scaleX === undefined ? 1 : o.scaleX;
    it.scaleY = o.scaleY === undefined ? 1 : o.scaleY;
    it.scaleZ = o.scaleZ === undefined ? 1 : o.scaleZ;
    it.life = o.life === undefined ? 2.4 : o.life;
    it.t = 0;
    it.spin.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
    it.quat.setFromEuler(this._e.set(rand(0, 3), rand(0, 3), rand(0, 3)));
    it.color.setHex(o.color === undefined ? 0xffffff : o.color);
    it.bounce = o.bounce === undefined ? 0.34 : o.bounce;
    it.gravity = o.gravity === undefined ? 20 : o.gravity;
    it.floor = o.floor === undefined ? 0.02 : o.floor;
    this.mesh.setColorAt(idx, it.color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return it;
  }

  update(dt) {
    let i = 0;
    while (i < this.live) {
      const it = this.items[i];
      it.t += dt;
      if (it.t >= it.life) {
        const last = this.live - 1;
        if (i !== last) {
          const tmp = this.items[i]; this.items[i] = this.items[last]; this.items[last] = tmp;
          this.mesh.setColorAt(i, this.items[i].color);
        }
        this.live = last;
        continue;
      }
      it.vel.y -= it.gravity * dt;
      it.pos.addScaledVector(it.vel, dt);
      if (it.pos.y < it.floor) {
        it.pos.y = it.floor;
        it.vel.y = Math.abs(it.vel.y) * it.bounce;
        it.vel.x *= 0.72; it.vel.z *= 0.72;
        it.spin.multiplyScalar(0.6);
      }
      this._e.set(it.spin.x * it.t, it.spin.y * it.t, it.spin.z * it.t);
      it.quat.setFromEuler(this._e);
      const fade = it.t > it.life * 0.72 ? 1 - (it.t - it.life * 0.72) / (it.life * 0.28) : 1;
      const s = it.scale * clamp(fade, 0, 1);
      this._s.set(s * it.scaleX, s * it.scaleY, s * it.scaleZ);
      this._m.compose(it.pos, it.quat, this._s);
      this.mesh.setMatrixAt(i, this._m);
      i++;
    }
    this.mesh.count = this.live;
    if (this.live) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  clear() { this.live = 0; this.mesh.count = 0; }

  dispose() {
    if (this.scene) this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mesh.dispose();
  }
}

/* ---------------- the facade ---------------- */

export class Effects {
  constructor(scene, quality) {
    this.scene = scene;
    this.scale = quality === 'low' ? 0.45 : quality === 'high' ? 1 : 0.75;
    this.shake = 0;
    this.shakeOffset = new THREE.Vector3();
    this.time = 0;

    this.smoke = new SpriteLayer(scene, { name: 'smoke', map: particleSmoke(), max: Math.round(150 * this.scale), rawTexture: true, renderOrder: 7 });
    this.dust = new SpriteLayer(scene, { name: 'dust', map: particleDot(), max: Math.round(320 * this.scale), rawTexture: true, renderOrder: 5 });
    this.spark = new SpriteLayer(scene, { name: 'spark', map: particleSpark(), max: Math.round(240 * this.scale), rawTexture: true, additive: true, renderOrder: 8 });
    this.feather = new SpriteLayer(scene, { name: 'feather', map: particleFeather(), max: Math.round(110 * this.scale), rawTexture: true, renderOrder: 5 });
    this.ring = new SpriteLayer(scene, { name: 'ring', map: shockRing(), max: 24, rawTexture: true, additive: true, renderOrder: 9 });
    this.popups = new SpriteLayer(scene, { name: 'popups', map: glyphAtlas(), max: 120, rawTexture: true, renderOrder: 12, depthTest: true });

    this.debris = new DebrisSystem(scene, Math.round(48 * this.scale) + 8);
  }

  setQuality(quality) {
    // pool sizes are fixed at construction; only spawn counts react
    this.scale = quality === 'low' ? 0.45 : quality === 'high' ? 1 : 0.75;
  }

  n(base) { return Math.max(1, Math.round(base * this.scale)); }

  clear() {
    this.smoke.clear(); this.dust.clear(); this.spark.clear();
    this.feather.clear(); this.ring.clear(); this.popups.clear();
    this.debris.clear();
    this.shake = 0;
  }

  /* ---------------- primitives ---------------- */

  dustPuff(x, y, z, count, color, power) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), el = rand(-0.2, 1.1);
      const sp = rand(0.4, 2.6) * (power || 1);
      this.dust.spawn({
        x: x + rand(-0.1, 0.1), y: y + rand(-0.05, 0.15), z: z + rand(-0.1, 0.1),
        vx: Math.cos(a) * sp * Math.cos(el), vy: Math.sin(el) * sp * 0.75, vz: Math.sin(a) * sp * Math.cos(el),
        size: rand(0.14, 0.4), sizeEnd: rand(0.5, 1.0),
        color: color === undefined ? 0xd8c9a8 : color, colorJitter: 0.12,
        alpha: rand(0.4, 0.8), life: rand(0.5, 1.25), drag: 2.4, gravity: 1.2,
      });
    }
  }

  smokePuff(x, y, z, count, color) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      this.smoke.spawn({
        x: x + rand(-0.25, 0.25), y: y + rand(-0.15, 0.35), z: z + rand(-0.25, 0.25),
        vx: rand(-0.9, 0.9), vy: rand(0.7, 2.4), vz: rand(-0.9, 0.9),
        size: rand(0.4, 0.9), sizeEnd: rand(1.6, 3.0),
        color: color === undefined ? 0xbfbfbf : color, colorJitter: 0.2,
        alpha: rand(0.3, 0.62), life: rand(0.9, 2.1), drag: 1.3, gravity: -0.4,
      });
    }
  }

  sparks(x, y, z, count, color, power) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), el = rand(-0.6, 1.2);
      const sp = rand(2, 9) * (power || 1);
      this.spark.spawn({
        x: x, y: y, z: z,
        vx: Math.cos(a) * sp * Math.cos(el), vy: Math.sin(el) * sp, vz: Math.sin(a) * sp * Math.cos(el),
        size: rand(0.08, 0.26), sizeEnd: 0.02,
        color: color === undefined ? 0xffd07a : color, colorJitter: 0.2,
        alpha: 1, life: rand(0.22, 0.6), drag: 1.6, gravity: 12, fade: 'linear',
      });
    }
  }

  feathers(x, y, z, count, color) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      this.feather.spawn({
        x: x, y: y, z: z,
        vx: Math.cos(a) * rand(0.6, 3), vy: rand(0.8, 3.4), vz: Math.sin(a) * rand(0.6, 3),
        size: rand(0.09, 0.2), sizeEnd: rand(0.07, 0.14),
        color: color === undefined ? 0xffffff : color, colorJitter: 0.06,
        alpha: 1, life: rand(1.2, 2.6), drag: 1.9, gravity: 3.2,
        rotV: rand(-6, 6), fade: 'hold',
      });
    }
  }

  shards(x, y, z, count, color, power) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), el = rand(-0.2, 1.2);
      const sp = rand(1.5, 7) * (power || 1);
      this.debris.spawn({
        x: x + rand(-0.1, 0.1), y: y + rand(-0.1, 0.1), z: z + rand(-0.1, 0.1),
        vx: Math.cos(a) * sp * Math.cos(el), vy: Math.sin(el) * sp, vz: Math.sin(a) * sp * Math.cos(el),
        size: rand(0.05, 0.13), scaleX: rand(0.5, 1.4), scaleY: rand(0.3, 0.8), scaleZ: rand(0.8, 1.8),
        color: color === undefined ? 0xbfeaff : color,
        life: rand(1.4, 2.6), gravity: 22, bounce: 0.36,
      });
    }
  }

  chunks(x, y, z, count, color, power, sizeMin, sizeMax) {
    const n = this.n(count);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), el = rand(-0.15, 1.25);
      const sp = rand(1.2, 6.5) * (power || 1);
      this.debris.spawn({
        x: x + rand(-0.15, 0.15), y: y + rand(-0.15, 0.15), z: z + rand(-0.15, 0.15),
        vx: Math.cos(a) * sp * Math.cos(el), vy: Math.sin(el) * sp, vz: Math.sin(a) * sp * Math.cos(el),
        size: rand(sizeMin === undefined ? 0.08 : sizeMin, sizeMax === undefined ? 0.22 : sizeMax),
        scaleX: rand(0.6, 1.6), scaleY: rand(0.4, 1.1), scaleZ: rand(0.6, 1.6),
        color: color === undefined ? 0xc98b45 : color,
        life: rand(1.8, 3.2), gravity: 21, bounce: 0.3,
      });
    }
  }

  ringWave(x, y, z, size, color, life) {
    this.ring.spawn({
      x: x, y: y, z: z, size: size * 0.16, sizeEnd: size,
      color: color === undefined ? 0xffffff : color,
      alpha: 0.95, life: life || 0.42, drag: 0, gravity: 0, rot: 0, fade: 'linear',
    });
  }

  /* ---------------- composites ---------------- */

  impact(x, y, z, kind, color, power) {
    const p = clamp(power === undefined ? 1 : power, 0.2, 3);
    if (kind === 'glass' || kind === 'ice') {
      this.shards(x, y, z, Math.round(12 * p), color === undefined ? 0xcfeeff : color, p);
      this.sparks(x, y, z, Math.round(6 * p), 0xe8fbff, 0.7 * p);
      this.dustPuff(x, y, z, Math.round(5 * p), 0xe8fbff, 0.6 * p);
    } else if (kind === 'stone') {
      this.dustPuff(x, y, z, Math.round(14 * p), 0xc6ccc9, 1.1 * p);
      this.chunks(x, y, z, Math.round(7 * p), color === undefined ? 0x9aa4ad : color, 0.9 * p, 0.07, 0.2);
    } else if (kind === 'metal') {
      this.sparks(x, y, z, Math.round(18 * p), 0xffd07a, 1.2 * p);
      this.smokePuff(x, y, z, Math.round(3 * p), 0x9aa0a6);
    } else if (kind === 'pig') {
      this.dustPuff(x, y, z, Math.round(8 * p), color === undefined ? 0x6cc24a : color, 0.8 * p);
      this.chunks(x, y, z, Math.round(5 * p), color === undefined ? 0x6cc24a : color, 0.8 * p, 0.06, 0.16);
    } else if (kind === 'ground') {
      this.dustPuff(x, y, z, Math.round(10 * p), 0xd8c9a8, 0.7 * p);
    } else {
      this.dustPuff(x, y, z, Math.round(10 * p), 0xd8b183, 0.9 * p);
      this.chunks(x, y, z, Math.round(7 * p), color === undefined ? 0xc98b45 : color, 0.85 * p, 0.06, 0.18);
    }
  }

  explosion(x, y, z, radius, color) {
    const p = clamp(radius / 4, 0.5, 2.4);
    this.spark.spawn({ x: x, y: y, z: z, size: radius * 0.4, sizeEnd: radius * 2.6, color: 0xfff2c0, alpha: 1, life: 0.16, drag: 0, gravity: 0, fade: 'linear' });
    this.ringWave(x, y, z, radius * 2.4, 0xffd08a, 0.5);
    this.ringWave(x, y + 0.1, z, radius * 1.5, 0xffffff, 0.34);
    this.sparks(x, y, z, Math.round(34 * p), 0xffb347, 1.7 * p);
    this.sparks(x, y, z, Math.round(16 * p), 0xfff0b0, 1.1 * p);
    this.smokePuff(x, y, z, Math.round(20 * p), 0x6b6259);
    this.smokePuff(x, y, z, Math.round(12 * p), 0xb08a5a);
    this.dustPuff(x, y, z, Math.round(22 * p), 0xd8b183, 1.7 * p);
    this.chunks(x, y, z, Math.round(12 * p), color === undefined ? 0x8f3a24 : color, 1.5 * p, 0.07, 0.22);
    this.addShake(0.55 * p);
  }

  pigPop(x, y, z, radius, color) {
    this.dustPuff(x, y, z, 16, color === undefined ? 0x6cc24a : color, 1.1);
    this.chunks(x, y, z, 9, color === undefined ? 0x6cc24a : color, 1.2, 0.06, 0.18);
    this.feathers(x, y, z, 3, 0xdff7c8);
    this.ring.spawn({ x: x, y: y, z: z, size: 0.3, sizeEnd: radius * 1.5, color: 0xffffff, alpha: 0.6, life: 0.28, drag: 0, gravity: 0 });
    this.sparks(x, y, z, 8, 0xd6ffb0, 0.8);
    this.addShake(0.18);
  }

  birdPoof(x, y, z, color) {
    this.feathers(x, y, z, 12, color === undefined ? 0xffffff : color);
    this.dustPuff(x, y, z, 8, color === undefined ? 0xffffff : color, 0.6);
  }

  abilityBurst(x, y, z, color, radius) {
    this.ringWave(x, y, z, radius * 2.2, color === undefined ? 0xffffff : color, 0.42);
    this.sparks(x, y, z, 22, color === undefined ? 0xbfe0ff : color, 1.3);
    this.dustPuff(x, y, z, 12, 0xffffff, 1.1);
  }

  speedLines(x, y, z, dirX, dirY, dirZ, color) {
    for (let i = 0; i < this.n(10); i++) {
      this.spark.spawn({
        x: x + rand(-0.25, 0.25), y: y + rand(-0.25, 0.25), z: z + rand(-0.25, 0.25),
        vx: -dirX * rand(4, 12), vy: -dirY * rand(4, 12), vz: -dirZ * rand(4, 12),
        size: rand(0.06, 0.14), sizeEnd: 0.01,
        color: color === undefined ? 0xfff0a0 : color, alpha: 0.95,
        life: rand(0.18, 0.4), drag: 2.2, gravity: 0,
      });
    }
  }

  eggTrail(x, y, z) {
    this.smoke.spawn({
      x: x, y: y, z: z, vx: rand(-0.2, 0.2), vy: rand(-0.1, 0.3), vz: rand(-0.2, 0.2),
      size: 0.12, sizeEnd: 0.42, color: 0xfff4d0, alpha: 0.5, life: 0.4, drag: 2.6, gravity: 0,
    });
  }

  starBurst(x, y, z) {
    this.sparks(x, y, z, 26, 0xffd23f, 1.2);
    this.ringWave(x, y, z, 2.2, 0xffe98a, 0.5);
    for (let i = 0; i < 6; i++) {
      const a = rand(0, TAU);
      this.popups.spawn({
        x: x, y: y, z: z, vx: Math.cos(a) * 1.2, vy: rand(1.5, 2.8), vz: Math.sin(a) * 1.2,
        size: 0.22, sizeEnd: 0.05, color: 0xffd23f, alpha: 1, life: 0.8,
        drag: 1.4, gravity: 3, us: 0.25, vs: 0.25, uo: 2 * 0.25, vo: 0.75 - 3 * 0.25,
      });
    }
  }

  /** Floating in-world score text. */
  popup(x, y, z, text, color, size) {
    const s = text === undefined ? '' : String(text);
    const sz = size === undefined ? 0.26 : size;
    const col = color === undefined ? 0xffffff : color;
    const rise = rand(1.1, 1.7);
    const life = 1.15;
    const total = s.length;
    const width = sz * 0.72;
    for (let i = 0; i < total; i++) {
      const gi = glyphIndex(s[i]);
      const colI = gi % 4, rowI = Math.floor(gi / 4);
      this.popups.spawn({
        x: x, y: y, z: z,
        vx: rand(-0.12, 0.12), vy: rise, vz: rand(-0.12, 0.12),
        lx: (i - (total - 1) / 2) * width, ly: 0,
        size: sz, sizeEnd: sz * 1.05,
        color: col, alpha: 1, life: life, drag: 1.0, gravity: 1.1,
        rot: 0, rotV: 0, fade: 'hold',
        us: 0.25, vs: 0.25, uo: colI * 0.25, vo: 0.75 - rowI * 0.25,
      });
    }
  }

  /* ---------------- shake ---------------- */

  addShake(a) { this.shake = Math.min(1.6, this.shake + a); }

  getShakeOffset(out) {
    const s = this.shake;
    if (s < 0.001) { out.set(0, 0, 0); return out; }
    const t = this.time * 46;
    out.set(
      Math.sin(t * 1.7) * s * 0.055,
      Math.sin(t * 2.3 + 1.1) * s * 0.05,
      Math.sin(t * 1.3 + 2.4) * s * 0.03
    );
    return out;
  }

  update(dt) {
    this.time += dt;
    this.shake = damp(this.shake, 0, 6.5, dt);
    this.smoke.update(dt);
    this.dust.update(dt);
    this.spark.update(dt);
    this.feather.update(dt);
    this.ring.update(dt);
    this.popups.update(dt);
    this.debris.update(dt);
  }

  dispose() {
    this.smoke.dispose(); this.dust.dispose(); this.spark.dispose();
    this.feather.dispose(); this.ring.dispose(); this.popups.dispose();
    this.debris.dispose();
  }
}

export { SpriteLayer, DebrisSystem };
