/* ============================================================
   Builder.js — the stage authoring DSL.

   Level data calls these helpers instead of listing hundreds of
   individual blocks, which keeps every stage compact, readable
   and easy to balance.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import * as CANNON from '../../vendor/cannon-es.js';
import { createBlock, createBox, createCylinderBlock, createSphereBlock, blockPhysicsMaterial, BLOCK_PRESETS } from '../world/Blocks.js';
import { createPig, pigDef } from '../characters/Pigs.js';
import { colorize, toonVertexColor } from '../core/Materials.js';
import { LAYER } from '../core/Physics.js';
import {
  push, merge, meshOf, bx, sp, cy, cn, ico,
  bush, flower, rockPile, grassTuft, mushroom, crystalSpire, treeRound, treePine, treePalm,
} from '../world/Scenery.js';
import { TAU, makeRng } from '../core/Util.js';
import { CFG } from '../core/Config.js';

const DECO_COLORS = {
  wood: 0x9a6b3c, woodDark: 0x6f4a26, stone: 0x9aa4ad, stoneDark: 0x77808a,
  metal: 0x8a9099, cloth: 0xe8384f, gold: 0xffd23f, leaf: 0x4fae3c,
  dirt: 0x8a5f38, rope: 0xc9a66b, bone: 0xf0e6d2, egg: 0xfdf6e3,
};

export const DECO_KINDS = [
  'banner', 'bannerPole', 'barrelDeco', 'bone', 'bucket', 'bush', 'catapult', 'crate',
  'crystal', 'crystalCluster', 'crystalGlow', 'egg', 'fern', 'flag', 'floatRock', 'flower',
  'glowOrb', 'grass', 'icicle', 'icicleCluster', 'igloo', 'log', 'mushroom', 'mushroomRing',
  'nest', 'palm', 'pine', 'rack', 'rock', 'runeStone', 'runeStoneRing', 'scaffold', 'sign',
  'snowdrift', 'snowman', 'stump', 'tent', 'throne', 'torch', 'totem', 'tree', 'vine',
  'wheelDeco',
];
export const DECO_KIND_SET = DECO_KINDS.reduce((m, k) => { m[k] = true; return m; }, {});

export class StageBuilder {
  constructor(physics, scene, opts = {}) {
    this.physics = physics;
    this.scene = scene;
    this.seed = opts.seed === undefined ? 12345 : opts.seed;
    this.rng = makeRng(this.seed);
    this.theme = opts.theme || 'pigcity';
    this.groundFn = opts.ground || null;

    this.blocks = [];
    this.pigs = [];
    this.statics = [];
    this.decoSolid = [];
    this.decoGlow = [];
    this.platformParts = [];

    this.group = new THREE.Group();
    this.group.name = 'stageContent';
    scene.add(this.group);

    this.spawn = { x: 0, y: 0, z: 0, yaw: 0 };
    this.sling = { x: 0, y: 0, z: CFG.SLING_POS.z };
    this.slingExplicit = false;
    this.birds = null;
    this.stars = null;
    this.bounds = new THREE.Box3();
    this.actionZ = -20;
  }

  /* ------------------------- primitives ------------------------- */

  /** Resolve a stage Y. `0` means "on the ground", which snaps to the
      world terrain so props never float on the sky islands. */
  _abs(y, x, z) {
    if (y === undefined) y = 0;
    if (y === 0 && this.groundFn && x !== undefined && z !== undefined) return this.groundFn(x, z);
    return y;
  }

  setGround(fn) { this.groundFn = fn || null; return this; }

  /** Place a named preset block. */
  block(preset, x, y, z, opts = {}) {
    const d = createBlock(preset, Object.assign({ x: x, y: this._abs(y, x, z), z: z }, opts));
    return this._addBlock(d);
  }

  /** Place an arbitrary box. */
  box(kind, w, h, d, x, y, z, opts = {}) {
    return this._addBlock(createBox(kind, w, h, d, Object.assign({ x: x, y: this._abs(y, x, z), z: z }, opts)));
  }

  cylinder(kind, rt, rb, h, x, y, z, opts = {}) {
    return this._addBlock(createCylinderBlock(kind, rt, rb, h, opts.seg || 10, Object.assign({ x: x, y: this._abs(y, x, z), z: z }, opts)));
  }

  sphereBlock(kind, r, x, y, z, opts = {}) {
    return this._addBlock(createSphereBlock(kind, r, Object.assign({ x: x, y: this._abs(y, x, z), z: z }, opts)));
  }

  _addBlock(d) {
    d.body.material = blockPhysicsMaterial(this.physics, d.kind);
    this.physics.add(d.body, { layer: LAYER.BLOCK });
    this.group.add(d.mesh);
    this.blocks.push(d);
    this._extend(d.mesh.position, d.extents[0], d.extents[1], d.extents[2]);
    return d;
  }

  _extend(p, ex, ey, ez) {
    const b = this.bounds;                 // Box3 starts min=+Inf, max=-Inf
    if (p.x - ex < b.min.x) b.min.x = p.x - ex;
    if (p.y - ey < b.min.y) b.min.y = p.y - ey;
    if (p.z - ez < b.min.z) b.min.z = p.z - ez;
    if (p.x + ex > b.max.x) b.max.x = p.x + ex;
    if (p.y + ey > b.max.y) b.max.y = p.y + ey;
    if (p.z + ez > b.max.z) b.max.z = p.z + ez;
  }

  /* ------------------------- pigs ------------------------- */

  pig(type, x, y, z, opts = {}) {
    const def = pigDef(type);
    const built = createPig(type);
    const cy0 = this._abs(y, x, z) + def.radius + (opts.lift || 0);
    built.group.position.set(x, cy0, z);
    if (opts.yaw) built.group.rotation.y = opts.yaw;
    this.group.add(built.group);

    const body = new CANNON.Body({
      mass: def.mass * (opts.massMult || 1),
      material: this.physics.mat.pig,
      position: new CANNON.Vec3(x, cy0, z),
      linearDamping: 0.08,
      angularDamping: 0.62,
      allowSleep: true,
      sleepSpeedLimit: 0.3,
      sleepTimeLimit: 0.6,
    });
    body.addShape(new CANNON.Sphere(def.radius));

    const data = {
      type: 'pig',
      pigType: type,
      def: def,
      mesh: built.group,
      object3d: built.group,
      ctrl: built.ctrl,
      parts: built.parts,
      body: body,
      radius: def.radius,
      hp: def.hp * (opts.hpMult || 1),
      maxHp: def.hp * (opts.hpMult || 1),
      alive: true,
      score: def.score,
      layer: LAYER.PIG,
      deathTime: 0,
      celebrated: false,
    };
    built.ctrl.hp = data.hp;
    built.ctrl.maxHp = data.maxHp;
    built.ctrl.data = data;
    body.gameData = data;
    built.group.userData.pigData = data;

    this.physics.add(body, { layer: LAYER.PIG });
    this.pigs.push(data);
    this._extend(built.group.position, def.radius, def.radius, def.radius);
    return data;
  }

  /** A pig sitting safely inside a structure built around it. */
  cagedPig(type, x, y, z, o = {}) {
    const p = this.pig(type, x, y, z, o);
    return p;
  }

  /* ------------------------- statics ------------------------- */

  /** Solid platform whose top surface sits at `yTop`. */
  platform(x, yTop, z, w, d, thickness, opts = {}) {
    const t = thickness === undefined ? 1.2 : thickness;
    const yc = yTop - t / 2;
    const body = new CANNON.Body({
      mass: 0,
      material: this.physics.mat.ground,
      position: new CANNON.Vec3(x, yc, z),
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, t / 2, d / 2)));
    const data = {
      type: 'static', kind: 'platform', mesh: null, body: body, layer: LAYER.STATIC,
      extents: [w / 2, t / 2, d / 2], hx: w / 2, hy: t / 2, hz: d / 2,
    };
    body.gameData = data;
    this.physics.add(body, { layer: LAYER.STATIC });
    this.statics.push(data);

    // visual: dirt body + grass/stone cap
    const top = opts.top === undefined ? 0x5cae46 : opts.top;
    const side = opts.side === undefined ? 0x8a5f38 : opts.side;
    push(this.platformParts, bx(w, t, d), side, x, yc, z);
    push(this.platformParts, bx(w * 1.01, 0.16, d * 1.01), top, x, yTop - 0.07, z);
    if (opts.edge !== false) {
      for (let i = -1; i <= 1; i += 2) {
        push(this.platformParts, bx(0.12, 0.2, d), 0x4a8f3a, x + i * (w / 2), yTop - 0.02, z);
      }
    }
    if (opts.skirt) {
      push(this.platformParts, cn(w * 0.46, t * 2.2, 9), 0x6f4a26, x, yc - t * 1.1, z, Math.PI, 0, 0, 1, 1, d / w);
    }
    this._extend(new THREE.Vector3(x, yc, z), w / 2, t / 2, d / 2);
    return data;
  }

  /** Purely visual pillar/support that also blocks shots. */
  pillarStatic(x, yBase, z, r, h, opts = {}) {
    const body = new CANNON.Body({ mass: 0, material: this.physics.mat.static, position: new CANNON.Vec3(x, yBase + h / 2, z) });
    body.addShape(new CANNON.Cylinder(r, r, h, 10));
    const data = { type: 'static', kind: 'pillar', body: body, layer: LAYER.STATIC, hx: r, hy: h / 2, hz: r };
    body.gameData = data;
    this.physics.add(body, { layer: LAYER.STATIC });
    this.statics.push(data);
    push(this.platformParts, cy(r, r * 1.05, h, 10), opts.color === undefined ? DECO_COLORS.stone : opts.color, x, yBase + h / 2, z);
    return data;
  }

  /* ------------------------- structures ------------------------- */

  /** Vertical stack of `count` blocks. */
  column(x, y, z, preset, count, opts = {}) {
    const p = BLOCK_PRESETS[preset] || BLOCK_PRESETS.wood_box;
    const size = (opts.size || p.size);
    const h = p.shape === 'sphere' ? size[0] * 2 : p.shape === 'cylinder' ? size[2] : size[1];
    const gap = opts.gap === undefined ? 0.004 : opts.gap;
    const out = [];
    let cy0 = this._abs(y, x, z) + h / 2;
    for (let i = 0; i < count; i++) {
      out.push(this.block(preset, x, cy0, z, Object.assign({}, opts, { variant: (opts.variant === undefined ? i : opts.variant + i) })));
      cy0 += h + gap;
    }
    return { top: cy0 - gap, items: out };
  }

  /** Horizontal run of `count` blocks along X (or Z with axis:'z'). */
  row(x, y, z, preset, count, opts = {}) {
    const p = BLOCK_PRESETS[preset] || BLOCK_PRESETS.wood_box;
    const size = (opts.size || p.size);
    const axis = opts.axis || 'x';
    const step = (axis === 'z' ? size[2] : size[0]) + (opts.gap === undefined ? 0.004 : opts.gap);
    const out = [];
    for (let i = 0; i < count; i++) {
      const t = (i - (count - 1) / 2) * step;
      out.push(this.block(preset, x + (axis === 'z' ? 0 : t), this._abs(y, x, z), z + (axis === 'z' ? t : 0),
        Object.assign({}, opts, { variant: (opts.variant === undefined ? i : opts.variant + i) })));
    }
    return { items: out, span: step * count };
  }

  /**
   * The classic Angry Birds frame: two posts and a lintel.
   * Returns the y of the top surface so storeys can be stacked.
   */
  frame(x, z, o = {}) {
    const y = this._abs(o.y, x, z);
    const w = o.w === undefined ? 2.0 : o.w;
    const h = o.h === undefined ? 2.0 : o.h;
    const t = o.t === undefined ? 0.2 : o.t;
    const d = o.d === undefined ? 0.26 : o.d;
    const mat = o.mat || 'wood';
    const lintelMat = o.lintelMat || mat;
    const lintelH = o.lintelH === undefined ? 0.22 : o.lintelH;
    const hpMult = o.hpMult || 1;

    const postKind = mat === 'glass' ? 'glass' : mat === 'ice' ? 'ice' : mat;
    for (let i = -1; i <= 1; i += 2) {
      this.box(postKind, t, h, d, x + i * (w / 2 - t / 2), y + h / 2, z, { hpMult: hpMult, variant: i < 0 ? 0 : 1 });
    }
    if (o.midPost) {
      this.box(postKind, t * 0.9, h, d, x, y + h / 2, z, { hpMult: hpMult });
    }
    const topY = y + h;
    this.box(lintelMat === 'glass' ? 'glass' : lintelMat, w + (o.overhang === undefined ? 0.16 : o.overhang), lintelH, d * 1.12,
      x, topY + lintelH / 2, z, { hpMult: hpMult });
    const surface = topY + lintelH;

    if (o.pig) this.pig(o.pig, x + (o.pigX || 0), y, z + (o.pigZ || 0), { yaw: o.pigYaw });
    if (o.floor) {
      this.box(o.floor === true ? mat : o.floor, w, 0.14, d * 2.2, x, y + 0.07, z, { hpMult: hpMult });
    }
    return { top: surface, y: y, h: h, w: w };
  }

  /** A stack of frames, optionally shrinking and housing pigs. */
  tower(x, z, o = {}) {
    const storeys = o.storeys === undefined ? 3 : o.storeys;
    const w0 = o.w === undefined ? 2.1 : o.w;
    const h0 = o.h === undefined ? 1.9 : o.h;
    const mat = o.mat || 'wood';
    const pigs = o.pigs || [];
    let y = this._abs(o.y, x, z);
    const made = [];
    for (let i = 0; i < storeys; i++) {
      const shrink = o.shrink === undefined ? 0.86 : o.shrink;
      const w = w0 * Math.pow(shrink, i);
      const h = h0 * (o.hShrink === undefined ? 0.94 : Math.pow(o.hShrink, i));
      const m = Array.isArray(mat) ? mat[i % mat.length] : mat;
      const pig = pigs[i] || null;
      const f = this.frame(x, z, {
        y: y, w: w, h: h, mat: m, t: o.t, d: o.d,
        pig: pig, lintelMat: o.lintelMat || (i === storeys - 1 && o.topMat) || m,
        hpMult: o.hpMult, midPost: o.midPost && i === 0,
      });
      made.push(f);
      y = f.top;
      if (o.slabs && i < storeys - 1) {
        this.box(m === 'glass' ? 'glass' : m, w * 1.05, 0.12, (o.d || 0.26) * 1.8, x, y + 0.06, z);
        y += 0.12;
      }
    }
    if (o.crown) this.box(o.crown === true ? mat : o.crown, w0 * 0.6, 0.3, 0.3, x, y + 0.15, z);
    return { top: y, storeys: made };
  }

  /** Solid grid of blocks — the workhorse for walls. */
  wall(x, z, o = {}) {
    const cols = o.cols === undefined ? 4 : o.cols;
    const rows = o.rows === undefined ? 3 : o.rows;
    const bw = o.bw === undefined ? 0.56 : o.bw;
    const bh = o.bh === undefined ? 0.56 : o.bh;
    const d = o.d === undefined ? 0.5 : o.d;
    const kind = o.kind || 'stone';
    const y0 = this._abs(o.y, x, z);
    const axis = o.axis || 'x';
    const holes = o.holes || null;
    const out = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (holes && holes.indexOf(r * cols + c) >= 0) continue;
        const off = (c - (cols - 1) / 2) * bw;
        const px = axis === 'z' ? x : x + off;
        const pz = axis === 'z' ? z + off : z;
        out.push(this.box(kind, axis === 'z' ? d : bw * 0.98, bh * 0.98, axis === 'z' ? bw * 0.98 : d,
          px, y0 + bh / 2 + r * bh, pz, { variant: (r + c) % 3, hpMult: o.hpMult }));
      }
    }
    if (o.cap) {
      const len = cols * bw + 0.2;
      this.box(o.capKind || kind, axis === 'z' ? d * 1.2 : len, 0.2, axis === 'z' ? len : d * 1.2,
        x, y0 + rows * bh + 0.1, z, { hpMult: o.hpMult });
    }
    return { top: y0 + rows * bh, items: out };
  }

  pyramid(x, z, o = {}) {
    const rows = o.rows === undefined ? 3 : o.rows;
    const size = o.size === undefined ? 0.56 : o.size;
    const kind = o.kind || 'stone';
    const y0 = this._abs(o.y, x, z);
    for (let r = 0; r < rows; r++) {
      const n = rows - r;
      for (let c = 0; c < n; c++) {
        const off = (c - (n - 1) / 2) * size;
        this.box(kind, size * 0.96, size * 0.96, (o.d === undefined ? size : o.d) * 0.96,
          x + off, y0 + size / 2 + r * size, z + (o.stagger ? (r % 2) * 0.14 : 0), { variant: (r + c) % 3 });
      }
    }
    if (o.topPig) this.pig(o.topPig, x, y0 + rows * size, z);
    return { top: y0 + rows * size };
  }

  arch(x, z, o = {}) {
    const y0 = this._abs(o.y, x, z);
    const w = o.w === undefined ? 2.4 : o.w;
    const h = o.h === undefined ? 2.2 : o.h;
    const t = o.t === undefined ? 0.4 : o.t;
    const d = o.d === undefined ? 0.5 : o.d;
    const kind = o.kind || 'stone';
    for (let i = -1; i <= 1; i += 2) {
      this.box(kind, t, h, d, x + i * (w / 2), y0 + h / 2, z);
    }
    this.box(kind, w + t, t * 0.8, d, x, y0 + h + t * 0.4, z);
    if (o.keystone) this.box(kind, t * 0.8, t * 1.2, d, x, y0 + h + t * 1.1, z);
    if (o.pig) this.pig(o.pig, x, y0, z);
    return { top: y0 + h + t * (o.keystone ? 1.7 : 0.8) };
  }

  /** Enclosed hut: back panel, two side posts, roof slab, pig inside. */
  hut(x, z, o = {}) {
    const y0 = this._abs(o.y, x, z);
    const w = o.w === undefined ? 2.4 : o.w;
    const h = o.h === undefined ? 2.0 : o.h;
    const d = o.d === undefined ? 1.6 : o.d;
    const mat = o.mat || 'wood';
    const roofMat = o.roofMat || mat;
    const wallMat = o.wallMat || (mat === 'wood' ? 'glass' : mat);

    for (let i = -1; i <= 1; i += 2) {
      this.box(mat, 0.22, h, 0.22, x + i * (w / 2 - 0.11), y0 + h / 2, z - d / 2 + 0.11);
      this.box(mat, 0.22, h, 0.22, x + i * (w / 2 - 0.11), y0 + h / 2, z + d / 2 - 0.11);
    }
    // side walls (thin panels facing X)
    for (let i = -1; i <= 1; i += 2) {
      this.box(wallMat, 0.12, h * 0.92, d * 0.9, x + i * (w / 2 - 0.06), y0 + h * 0.46, z);
    }
    // front lintel so the opening reads as a doorway
    this.box(mat, w, 0.24, 0.24, x, y0 + h - 0.12, z - d / 2 + 0.12);
    this.box(mat, w, 0.24, 0.24, x, y0 + h - 0.12, z + d / 2 - 0.12);
    // floor
    if (o.floor !== false) this.box(mat, w, 0.16, d, x, y0 + 0.08, z);
    // roof
    const ry = y0 + h + 0.14;
    this.box(roofMat, w + 0.36, 0.26, d + 0.36, x, ry, z);
    if (o.peaked !== false) {
      this.box(roofMat, w * 0.72, 0.22, d * 0.72, x, ry + 0.24, z);
      this.box(roofMat, w * 0.4, 0.2, d * 0.4, x, ry + 0.44, z);
    }
    if (o.pig) this.pig(o.pig, x, y0 + (o.floor === false ? 0 : 0.16), z);
    if (o.extraPigs) {
      for (let i = 0; i < o.extraPigs.length; i++) {
        const e = o.extraPigs[i];
        this.pig(e[0], x + e[1], y0 + 0.16, z + e[2]);
      }
    }
    return { top: ry + (o.peaked === false ? 0.13 : 0.54) };
  }

  /** Glass/ice box with a pig sealed inside. */
  cage(x, z, o = {}) {
    const y0 = this._abs(o.y, x, z);
    const s = o.size === undefined ? 1.15 : o.size;
    const mat = o.mat || 'glass';
    this.box(mat, s, s, 0.1, x, y0 + s / 2, z - s / 2);
    this.box(mat, s, s, 0.1, x, y0 + s / 2, z + s / 2);
    this.box(mat, 0.1, s, s, x - s / 2, y0 + s / 2, z);
    this.box(mat, 0.1, s, s, x + s / 2, y0 + s / 2, z);
    this.box(mat, s, 0.1, s, x, y0 + s + 0.05, z);
    if (o.pig) this.pig(o.pig, x, y0, z);
    return { top: y0 + s + 0.1 };
  }

  ramp(x, z, o = {}) {
    const steps = o.steps === undefined ? 4 : o.steps;
    const sw = o.stepW === undefined ? 0.6 : o.stepW;
    const sh = o.stepH === undefined ? 0.34 : o.stepH;
    const kind = o.kind || 'stone';
    const dir = o.dir === undefined ? 1 : o.dir;   // +1 climbs toward -Z
    const y0 = this._abs(o.y, x, z);
    for (let i = 0; i < steps; i++) {
      const hh = sh * (i + 1);
      this.box(kind, o.width === undefined ? 1.6 : o.width, hh, sw, x, y0 + hh / 2, z + dir * (i + 0.5) * sw);
    }
    return { top: y0 + sh * steps };
  }

  /** Loose stack of crates/barrels — cheap, satisfying to smash. */
  pile(x, z, o = {}) {
    const n = o.count === undefined ? 5 : o.count;
    const kinds = o.kinds || ['crate', 'crate_small', 'barrel', 'wood_box'];
    const y0 = this._abs(o.y, x, z);
    const rng = this.rng;
    let y = y0;
    for (let i = 0; i < n; i++) {
      const k = rng.pick(kinds);
      const p = BLOCK_PRESETS[k];
      const h = p.shape === 'cylinder' ? p.size[2] : p.shape === 'sphere' ? p.size[0] * 2 : p.size[1];
      this.block(k, x + rng.range(-0.22, 0.22), y + h / 2, z + rng.range(-0.22, 0.22), { ry: rng.range(-0.3, 0.3) });
      y += h * 0.94;
    }
    if (o.pig) this.pig(o.pig, x, y, z);
    return { top: y };
  }

  /** Horizontal span resting on two supports. */
  bridge(x, z, o = {}) {
    const len = o.len === undefined ? 4 : o.len;
    const y = this._abs(o.y === undefined ? 2 : o.y, x, z);
    const mat = o.mat || 'wood';
    const segs = o.segs === undefined ? Math.max(2, Math.round(len / 0.85)) : o.segs;
    const segLen = len / segs;
    for (let i = 0; i < segs; i++) {
      this.box(mat === 'glass' ? 'glass' : mat, segLen * 0.98, o.thickness || 0.18, o.depth || 0.7,
        x - len / 2 + segLen * (i + 0.5), y, z);
    }
    if (o.supports !== false) {
      const base = o.supportBase === undefined ? this._abs(0, x, z) : o.supportBase;
      for (let i = -1; i <= 1; i += 2) {
        this.pillarStatic(x + i * (len / 2 - 0.2), base, z, 0.24, Math.max(0.2, y - base),
          { color: o.supportMat === 'ice' ? 0x9fc4dc : 0x77808a });
      }
    }
    if (o.pigs) {
      for (let i = 0; i < o.pigs.length; i++) {
        const t = o.pigs[i];
        this.pig(t[0], x + t[1], y + (o.thickness || 0.18) / 2, z + (t[2] || 0));
      }
    }
    return { top: y + (o.thickness || 0.18) / 2 };
  }

  /**
   * A walkway / roof deck that snaps onto the highest supporting surface
   * below it, so it can never intersect the towers it bridges.
   * Returns the Y of its walking surface (use it for pigs built on top).
   */
  deck(x, z, w, d, thickness, opts = {}) {
    const t = thickness || 0.3;
    const kind = opts.kind || 'metal';
    const hint = opts.y === undefined ? 4 : opts.y;
    const maxY = hint + (opts.tolerance === undefined ? 3 : opts.tolerance);
    const hw = w / 2, hd = d / 2;
    let top = this._abs(0, x, z);
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      const p = b.mesh.position, e = b.extents;
      if (Math.abs(p.x - x) > hw + e[0]) continue;
      if (Math.abs(p.z - z) > hd + e[2]) continue;
      const bt = p.y + e[1];
      if (bt > top && bt <= maxY) top = bt;
    }
    for (let i = 0; i < this.statics.length; i++) {
      const st = this.statics[i];
      const p = st.body.position;
      if (Math.abs(p.x - x) > hw + st.hx) continue;
      if (Math.abs(p.z - z) > hd + st.hz) continue;
      const bt = p.y + st.hy;
      if (bt > top && bt <= maxY) top = bt;
    }
    this.box(kind, w, t, d, x, top + t / 2 + 0.006, z, { hpMult: opts.hpMult });
    return top + t + 0.012;
  }

  /* ------------------------- decoration ------------------------- */

  deco(kind, x, y, z, o = {}) {
    const list = o.glow ? this.decoGlow : this.decoSolid;
    const rng = this.rng;
    const y0 = this._abs(y, x, z);
    const C = DECO_COLORS;
    switch (kind) {
      case 'bush': bush(list, x, y0, z, o.s || 0.8, rng, o.color || 0x4fae3c); break;
      case 'flower': flower(list, x, y0, z, o.s || 1, rng); break;
      case 'grass': grassTuft(list, x, y0, z, o.s || 1, rng, o.color || 0x5cae46); break;
      case 'rock': rockPile(list, x, y0, z, o.s || 0.7, rng, o.color || C.stone); break;
      case 'mushroom': mushroom(list, x, y0, z, o.s || 1, rng, o.color || 0xe8384f, 0xf0e6d2); break;
      case 'crystal': crystalSpire(list, x, y0, z, o.s || 1, rng, o.color || 0xbfe0ff); break;
      case 'tree': treeRound(list, x, y0, z, o.s || 1, rng, o.color || 0x4f9e3c, C.woodDark); break;
      case 'pine': treePine(list, x, y0, z, o.s || 1, rng, o.color || 0x2f6b3f, C.woodDark); break;
      case 'palm': treePalm(list, x, y0, z, o.s || 1, rng, o.color || 0x4fae3c, 0x8a5a2a); break;

      case 'log': {
        const len = o.len || 1.6, r = o.r || 0.22;
        push(list, cy(r, r, len, 9), C.wood, x, y0 + r, z, 0, 0, Math.PI / 2);
        push(list, cy(r * 0.72, r * 0.72, 0.04, 9), 0xd8b183, x - len / 2 - 0.01, y0 + r, z, 0, 0, Math.PI / 2);
        push(list, cy(r * 0.72, r * 0.72, 0.04, 9), 0xd8b183, x + len / 2 + 0.01, y0 + r, z, 0, 0, Math.PI / 2);
        break;
      }
      case 'stump': {
        const r = o.r || 0.34, h = o.h || 0.5;
        push(list, cy(r, r * 1.08, h, 10), C.wood, x, y0 + h / 2, z);
        push(list, cy(r * 0.8, r * 0.8, 0.05, 10), 0xd8b183, x, y0 + h + 0.02, z);
        break;
      }
      case 'crate': {
        const s = o.s || 0.6;
        push(list, bx(s, s, s), o.color || 0xb5793c, x, y0 + s / 2, z, 0, o.ry || 0, 0);
        push(list, bx(s * 1.02, s * 0.12, s * 0.12), C.woodDark, x, y0 + s * 0.5, z + s * 0.46, 0, o.ry || 0, 0);
        break;
      }
      case 'barrelDeco': {
        const r = o.r || 0.3, h = o.h || 0.78;
        push(list, cy(r, r * 0.92, h, 11), o.color || 0x8d5a2e, x, y0 + h / 2, z);
        push(list, cy(r * 1.04, r * 1.04, 0.07, 11), C.metal, x, y0 + h * 0.28, z);
        push(list, cy(r * 1.04, r * 1.04, 0.07, 11), C.metal, x, y0 + h * 0.72, z);
        break;
      }
      case 'flag': {
        const h = o.h || 2.6;
        push(list, cy(0.045, 0.055, h, 6), 0x8a8f96, x, y0 + h / 2, z);
        push(list, sp(0.09, 7, 5), C.gold, x, y0 + h + 0.05, z);
        push(list, bx(0.9, 0.56, 0.035), o.color || C.cloth, x + 0.47, y0 + h - 0.36, z, 0, 0, -0.05);
        push(list, bx(0.9, 0.1, 0.04), 0xffffff, x + 0.47, y0 + h - 0.62, z, 0, 0, -0.05);
        break;
      }
      case 'banner': {
        const h = o.h || 1.8, w = o.w || 0.8;
        push(list, cy(0.04, 0.04, w + 0.2, 5), C.woodDark, x, y0 + h, z, 0, 0, Math.PI / 2);
        push(list, bx(w, h * 0.78, 0.04), o.color || C.cloth, x, y0 + h - h * 0.42, z);
        push(list, cn(w * 0.5, h * 0.26, 3), o.color || C.cloth, x, y0 + h - h * 0.9, z, Math.PI, 0, 0, 1, 1, 0.14);
        break;
      }
      case 'torch': {
        const h = o.h || 1.5;
        push(list, cy(0.05, 0.07, h, 6), C.woodDark, x, y0 + h / 2, z);
        push(list, cy(0.17, 0.1, 0.22, 8), C.metal, x, y0 + h + 0.1, z);
        push(this.decoGlow, sp(0.17, 8, 6), 0xffb347, x, y0 + h + 0.28, z, 0, 0, 0, 1, 1.35, 1);
        break;
      }
      case 'nest': {
        const r = o.r || 0.44;
        push(list, cy(r, r * 0.72, r * 0.5, 12), 0xb08a4c, x, y0 + r * 0.24, z);
        push(list, new THREE.TorusGeometry(r * 0.86, r * 0.15, 5, 14), 0x8d6b34, x, y0 + r * 0.44, z, Math.PI / 2, 0, 0);
        const eggs = o.eggs === undefined ? 3 : o.eggs;
        for (let i = 0; i < eggs; i++) {
          const a = (i / Math.max(1, eggs)) * TAU + 0.4;
          push(list, sp(r * 0.3, 9, 7), C.egg, x + Math.cos(a) * r * 0.36, y0 + r * 0.5, z + Math.sin(a) * r * 0.36, 0, 0, 0, 0.86, 1.12, 0.86);
          push(list, sp(r * 0.08, 6, 5), 0x9fd0a0, x + Math.cos(a) * r * 0.36 + r * 0.1, y0 + r * 0.62, z + Math.sin(a) * r * 0.36);
        }
        break;
      }
      case 'egg': {
        const r = o.r || 0.22;
        push(list, sp(r, 10, 8), C.egg, x, y0 + r * 1.15, z, 0, 0, 0, 0.86, 1.15, 0.86);
        for (let i = 0; i < 4; i++) {
          const a = rng.range(0, TAU);
          push(list, sp(r * 0.14, 6, 5), 0x9fd0a0, x + Math.cos(a) * r * 0.6, y0 + r * (0.9 + rng.range(0, 0.7)), z + Math.sin(a) * r * 0.6);
        }
        break;
      }
      case 'sign': {
        const h = o.h || 1.5, w = o.w || 1.1;
        push(list, cy(0.06, 0.07, h, 6), C.woodDark, x, y0 + h / 2, z);
        push(list, bx(w, h * 0.44, 0.07), o.color || 0xc08a4e, x, y0 + h * 0.82, z, 0, o.ry || 0, 0);
        push(list, bx(w * 0.86, h * 0.3, 0.02), 0xf0dcb4, x, y0 + h * 0.82, z - 0.045, 0, o.ry || 0, 0);
        break;
      }
      case 'bone': {
        const s = o.s || 0.5;
        push(list, cy(s * 0.13, s * 0.13, s * 1.4, 6), C.bone, x, y0 + s * 0.14, z, 0, rng.range(0, TAU), Math.PI / 2);
        for (let i = -1; i <= 1; i += 2) {
          push(list, sp(s * 0.24, 7, 6), C.bone, x + i * s * 0.7, y0 + s * 0.16, z);
          push(list, sp(s * 0.2, 7, 6), C.bone, x + i * s * 0.7, y0 + s * 0.34, z + s * 0.12);
        }
        break;
      }
      case 'wheelDeco': {
        const r = o.r || 0.5;
        push(list, cy(r, r, 0.14, 14), C.woodDark, x, y0 + r, z, Math.PI / 2, 0, 0);
        push(list, cy(r * 0.2, r * 0.2, 0.2, 8), C.metal, x, y0 + r, z, Math.PI / 2, 0, 0);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          push(list, bx(0.07, r * 1.7, 0.09), C.wood, x, y0 + r, z, Math.PI / 2, 0, a);
        }
        break;
      }
      case 'bucket': {
        const r = o.r || 0.26, h = o.h || 0.34;
        push(list, cy(r, r * 0.8, h, 10), C.metal, x, y0 + h / 2, z);
        push(list, new THREE.TorusGeometry(r, 0.022, 4, 12), C.metal, x, y0 + h, z, 0, 0, 0);
        break;
      }
      case 'tent': {
        const s = o.s || 1.8;
        push(list, cn(s * 1.2, s * 1.7, 8), o.color || 0xe0d4b8, x, y0 + s * 0.85, z);
        push(list, bx(s * 2.1, 0.1, s * 2.1), 0x8a7a5c, x, y0 + 0.05, z);
        push(list, bx(s * 0.5, s * 0.9, 0.06), 0x5e4a34, x, y0 + s * 0.45, z - s * 0.62);
        break;
      }
      case 'scaffold': {
        const w = o.w || 3, h = o.h || 3.4;
        for (let i = -1; i <= 1; i += 2) {
          push(list, cy(0.09, 0.1, h, 6), C.wood, x + i * w / 2, y0 + h / 2, z);
          push(list, cy(0.09, 0.1, h, 6), C.wood, x + i * w / 2, y0 + h / 2, z + (o.d || 1));
        }
        for (let i = 0; i < 3; i++) {
          push(list, bx(w, 0.12, 0.12), C.woodDark, x, y0 + h * (0.3 + i * 0.32), z);
          push(list, bx(w, 0.12, 0.12), C.woodDark, x, y0 + h * (0.3 + i * 0.32), z + (o.d || 1));
        }
        push(list, bx(w + 0.2, 0.14, (o.d || 1) + 0.2), 0xa87c46, x, y0 + h, z + (o.d || 1) / 2);
        break;
      }
      case 'totem': {
        const s = o.s || 1;
        push(list, bx(0.9 * s, 0.3 * s, 0.9 * s), C.stoneDark, x, y0 + 0.15 * s, z);
        push(list, cy(0.34 * s, 0.4 * s, 1.5 * s, 8), C.stone, x, y0 + 0.9 * s, z);
        push(list, sp(0.42 * s, 11, 9), 0x6cc24a, x, y0 + 1.95 * s, z);
        push(list, sp(0.2 * s, 9, 7), 0x8fd96b, x, y0 + 1.88 * s, z - 0.36 * s, 0, 0, 0, 1.15, 0.85, 0.6);
        push(list, sp(0.07 * s, 6, 5), 0x1d2a17, x - 0.15 * s, y0 + 2.12 * s, z - 0.34 * s);
        push(list, sp(0.07 * s, 6, 5), 0x1d2a17, x + 0.15 * s, y0 + 2.12 * s, z - 0.34 * s);
        push(list, cn(0.5 * s, 0.4 * s, 4), C.gold, x, y0 + 2.5 * s, z);
        break;
      }
      case 'glowOrb': {
        push(this.decoGlow, sp(o.r || 0.22, 9, 7), o.color || 0xbfe0ff, x, y0 + (o.lift === undefined ? 1.2 : o.lift), z);
        break;
      }

      /* ---- jungle ---- */
      case 'fern': {
        const s = o.s || 1;
        const fronds = 5 + Math.floor(rng.next() * 3);
        for (let i = 0; i < fronds; i++) {
          const a = (i / fronds) * TAU + rng.range(-0.2, 0.2);
          const tilt = rng.range(0.5, 0.95);
          push(list, bx(0.09 * s, 0.05 * s, 1.5 * s), o.color || 0x57b83e,
            x + Math.sin(a) * 0.5 * s, y0 + 0.42 * s, z + Math.cos(a) * 0.5 * s,
            tilt * Math.cos(a), a, tilt * Math.sin(a));
          for (let k = 1; k <= 3; k++) {
            const t = k / 4;
            push(list, bx(0.3 * s * (1 - t * 0.5), 0.04 * s, 0.04 * s), 0x6ed44f,
              x + Math.sin(a) * 1.2 * s * t, y0 + 0.42 * s + t * 0.5 * s, z + Math.cos(a) * 1.2 * s * t,
              0, a, 0);
          }
        }
        break;
      }
      case 'vine': {
        const h = o.h || 4.4;
        push(list, cy(0.055, 0.07, h, 6), C.woodDark, x, y0 + h / 2, z);
        const leaves = 6 + Math.floor(rng.next() * 4);
        for (let i = 0; i < leaves; i++) {
          const t = (i + 0.5) / leaves;
          const a = t * TAU * 2.2 + rng.range(-0.3, 0.3);
          push(list, bx(0.42, 0.05, 0.24), i % 2 ? 0x5fbf45 : 0x4a9e36,
            x + Math.sin(a) * 0.34, y0 + h * t, z + Math.cos(a) * 0.34, rng.range(-0.2, 0.2), a, rng.range(-0.3, 0.3));
        }
        push(list, sp(0.34, 10, 8), 0x5fbf45, x, y0 + h + 0.12, z, 0, 0, 0, 1, 0.7, 1);
        break;
      }
      case 'mushroomRing': {
        const r = o.r || 1.6;
        const n = o.count === undefined ? 7 : o.count;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rng.range(-0.1, 0.1);
          const px = x + Math.cos(a) * r * rng.range(0.85, 1.1);
          const pz = z + Math.sin(a) * r * rng.range(0.85, 1.1);
          mushroom(list, px, y0, pz, rng.range(0.6, 1.3), rng, i % 2 ? 0xe8384f : 0xffa23f, 0xf3e9d6);
        }
        break;
      }

      /* ---- snow / ice ---- */
      case 'snowdrift': {
        const s = o.s || 1;
        push(list, sp(1.0, 12, 8, 0, TAU, 0, Math.PI / 2), 0xf2fbff, x, y0, z, 0, rng.range(0, TAU), 0, s * rng.range(1.2, 1.9), s * 0.5, s);
        break;
      }
      case 'icicle': {
        const s = o.s || 1;
        push(list, cn(0.16 * s, 1.3 * s, 6), o.color || 0xcfeaff, x, y0 + 0.65 * s, z, 0, 0, 0);
        push(list, cn(0.1 * s, 0.7 * s, 6), 0xe8f6ff, x + 0.2 * s, y0 + 0.35 * s, z + 0.12 * s, 0, 0, 0);
        break;
      }
      case 'icicleCluster': {
        const s = o.s || 1;
        const n = 4 + Math.floor(rng.next() * 4);
        for (let i = 0; i < n; i++) {
          const a = rng.range(0, TAU), r = rng.range(0, 0.9) * s;
          const hh = rng.range(0.7, 2.0) * s;
          push(list, cn(0.16 * s, hh, 6), i % 2 ? 0xcfeaff : 0xe8f6ff,
            x + Math.cos(a) * r, y0 + hh / 2, z + Math.sin(a) * r, 0, rng.range(-0.16, 0.16), rng.range(-0.16, 0.16));
        }
        break;
      }
      case 'snowman': {
        const s = o.s || 1;
        push(list, sp(0.62 * s, 12, 9), 0xf6fdff, x, y0 + 0.6 * s, z);
        push(list, sp(0.46 * s, 12, 9), 0xf6fdff, x, y0 + 1.42 * s, z);
        push(list, sp(0.33 * s, 11, 8), 0xfbfeff, x, y0 + 2.05 * s, z);
        push(list, sp(0.05 * s, 6, 5), 0x22303a, x - 0.12 * s, y0 + 2.14 * s, z - 0.28 * s);
        push(list, sp(0.05 * s, 6, 5), 0x22303a, x + 0.12 * s, y0 + 2.14 * s, z - 0.28 * s);
        push(list, cn(0.06 * s, 0.34 * s, 6), 0xff8a2b, x, y0 + 2.02 * s, z - 0.4 * s, Math.PI / 2, 0, 0);
        push(list, cy(0.34 * s, 0.34 * s, 0.1 * s, 12), 0x2c3a46, x, y0 + 2.36 * s, z);
        push(list, cy(0.22 * s, 0.22 * s, 0.34 * s, 12), 0x2c3a46, x, y0 + 2.52 * s, z);
        for (let i = -1; i <= 1; i += 2) {
          push(list, cy(0.035 * s, 0.045 * s, 0.9 * s, 5), C.woodDark, x + i * 0.5 * s, y0 + 1.4 * s, z, 0, 0, i * 0.7);
        }
        break;
      }
      case 'igloo': {
        const s = o.s || 1;
        push(list, sp(1.15 * s, 14, 9, 0, TAU, 0, Math.PI / 2), 0xeaf7ff, x, y0, z);
        push(list, cy(0.42 * s, 0.42 * s, 0.9 * s, 10), 0xdcecf7, x, y0 + 0.45 * s, z - 1.25 * s, Math.PI / 2, 0, 0);
        push(list, sp(0.4 * s, 10, 8, 0, TAU, 0, Math.PI / 2), 0x2c3a46, x, y0 + 0.06 * s, z - 1.62 * s, 0, 0, 0, 1, 1, 0.4);
        break;
      }
      case 'crystalGlow': {
        const s = o.s || 1;
        push(this.decoGlow, cn(0.22 * s, 1.5 * s, 6), o.color || 0x9fe0ff, x, y0 + 0.75 * s, z, 0, rng.range(-0.2, 0.2), rng.range(-0.2, 0.2));
        break;
      }
      case 'crystalCluster': {
        const s = o.s || 1;
        const n = 4 + Math.floor(rng.next() * 4);
        const col = o.color || 0x9fe0ff;
        push(list, sp(0.9 * s, 10, 7, 0, TAU, 0, Math.PI / 2), 0x6e6480, x, y0, z, 0, 0, 0, 1.2, 0.34, 1.2);
        for (let i = 0; i < n; i++) {
          const a = rng.range(0, TAU), r = rng.range(0.1, 0.75) * s;
          const hh = rng.range(0.9, 2.6) * s;
          push(this.decoGlow, cn(0.2 * s, hh, 6), i % 2 ? col : 0xd8f2ff,
            x + Math.cos(a) * r, y0 + hh / 2, z + Math.sin(a) * r,
            0, rng.range(-0.26, 0.26), rng.range(-0.26, 0.26));
        }
        break;
      }
      case 'floatRock': {
        const s = o.s || 1;
        const g = ico(1.0, 1);
        // squash into a floating chunk with a grassy top
        push(list, g, o.color || 0x8a7f96, x, y0, z, rng.range(-0.2, 0.2), rng.range(0, TAU), rng.range(-0.2, 0.2), s * 1.25, s * 0.7, s * 1.25);
        push(list, sp(0.92 * s, 12, 7, 0, TAU, 0, Math.PI / 2), 0x6cc24a, x, y0 + 0.42 * s, z, 0, 0, 0, 1.2, 0.36, 1.2);
        for (let i = 0; i < 3; i++) {
          const a = rng.range(0, TAU);
          push(this.decoGlow, cn(0.1 * s, 0.6 * s, 5), 0xbfe0ff, x + Math.cos(a) * 0.6 * s, y0 + 0.7 * s, z + Math.sin(a) * 0.6 * s, 0, 0, 0);
        }
        break;
      }

      /* ---- fortress / fantasy ---- */
      case 'bannerPole': {
        const h = o.h || 4.0;
        const col = o.color || C.cloth;
        push(list, cy(0.06, 0.09, h, 7), 0x7a6a52, x, y0 + h / 2, z);
        push(list, sp(0.12, 8, 6), C.gold, x, y0 + h + 0.08, z);
        push(list, bx(0.86, h * 0.42, 0.05), col, x + 0.46, y0 + h - h * 0.24, z, 0, 0, -0.04);
        push(list, cn(0.43, h * 0.16, 3), col, x + 0.46, y0 + h - h * 0.49, z, Math.PI, 0, 0, 1, 1, 0.1);
        push(list, sp(0.16, 9, 7), C.gold, x + 0.46, y0 + h - h * 0.3, z - 0.04, 0, 0, 0, 1, 0.7, 1);
        break;
      }
      case 'rack': {
        const w = o.w || 2.2, h = o.h || 2.0;
        for (let i = -1; i <= 1; i += 2) {
          push(list, cy(0.07, 0.09, h, 6), C.woodDark, x + i * w / 2, y0 + h / 2, z);
        }
        push(list, bx(w + 0.2, 0.1, 0.1), C.woodDark, x, y0 + h * 0.78, z);
        push(list, bx(w + 0.2, 0.1, 0.1), C.woodDark, x, y0 + h * 0.36, z);
        for (let i = 0; i < 3; i++) {
          const px = x + (i - 1) * (w * 0.32);
          push(list, cy(0.03, 0.035, h * 1.16, 5), C.wood, px, y0 + h * 0.56, z, 0, 0, 0.06 * (i - 1));
          push(list, cn(0.11, 0.34, 4), C.metal, px + 0.02, y0 + h * 1.16, z, 0, 0, 0.06 * (i - 1));
        }
        push(list, cy(0.3, 0.3, 0.07, 12), o.shield || 0xb3392f, x + w * 0.5, y0 + h * 0.56, z + 0.12, Math.PI / 2, 0, 0);
        push(list, cy(0.1, 0.1, 0.09, 10), C.gold, x + w * 0.5, y0 + h * 0.56, z + 0.17, Math.PI / 2, 0, 0);
        break;
      }
      case 'catapult': {
        const s = o.s || 1, rot = o.rot || 0;
        const cs = Math.cos(rot), sn = Math.sin(rot);
        // local -> world so the whole engine can be aimed
        const at = (geo, col, lx, ly, lz, rz) => {
          push(list, geo, col, x + (lx * cs - lz * sn) * s, y0 + ly * s, z + (lx * sn + lz * cs) * s, 0, rot, rz || 0);
        };
        at(bx(2.0, 0.24, 1.1), C.wood, 0, 0.5, 0);
        for (let i = -1; i <= 1; i += 2) {
          for (let k = -1; k <= 1; k += 2) at(cy(0.34, 0.34, 0.14, 12), C.woodDark, i * 0.72, 0.34, k * 0.52);
          at(bx(0.16, 1.5, 0.16), C.wood, i * 0.5, 1.3, 0.1);
        }
        at(cy(0.09, 0.09, 1.2, 6), C.metal, 0, 1.94, 0.1, Math.PI / 2);
        at(bx(0.14, 0.14, 3.0), C.wood, 0, 2.3, 0.1);
        at(bx(0.7, 0.42, 0.7), C.woodDark, 0, 2.34, -1.3);
        at(bx(0.66, 0.5, 0.66), C.stone, 0, 2.06, 1.4);
        at(sp(0.28, 9, 7), 0x8a8f96, 0, 2.66, -1.3);
        break;
      }
      case 'throne': {
        const s = o.s || 1;
        push(list, bx(2.6 * s, 0.14 * s, 3.6 * s), 0xb3392f, x, y0 + 0.07 * s, z);          // carpet
        push(list, bx(2.0 * s, 0.34 * s, 1.5 * s), C.gold, x, y0 + 0.5 * s, z);             // seat base
        push(list, bx(1.7 * s, 0.2 * s, 1.3 * s), 0xb3392f, x, y0 + 0.78 * s, z);           // cushion
        push(list, bx(1.7 * s, 2.2 * s, 0.26 * s), C.gold, x, y0 + 1.8 * s, z + 0.62 * s);  // back
        push(list, bx(1.9 * s, 0.3 * s, 0.4 * s), C.gold, x, y0 + 3.0 * s, z + 0.62 * s);   // crest
        for (let i = -1; i <= 1; i += 2) {
          push(list, bx(0.26 * s, 0.9 * s, 1.3 * s), C.gold, x + i * 0.86 * s, y0 + 1.1 * s, z);
          push(list, sp(0.18 * s, 8, 6), 0xffe873, x + i * 0.86 * s, y0 + 1.6 * s, z - 0.5 * s);
          push(list, cn(0.2 * s, 0.5 * s, 4), C.gold, x + i * 0.7 * s, y0 + 3.3 * s, z + 0.62 * s);
        }
        push(list, cn(0.26 * s, 0.5 * s, 4), C.gold, x, y0 + 3.44 * s, z + 0.62 * s);
        push(this.decoGlow, sp(0.2 * s, 9, 7), 0xffd23f, x, y0 + 3.24 * s, z + 0.5 * s);
        break;
      }
      case 'runeStone': {
        const s = o.s || 1;
        push(list, bx(0.9 * s, 2.1 * s, 0.34 * s), o.color || 0x8a8f96, x, y0 + 1.05 * s, z, 0, rng.range(-0.2, 0.2), rng.range(-0.05, 0.05));
        push(list, bx(1.1 * s, 0.2 * s, 0.5 * s), 0x6e767e, x, y0 + 0.1 * s, z);
        push(this.decoGlow, bx(0.5 * s, 0.1 * s, 0.06 * s), o.rune || 0x9fe0ff, x, y0 + 1.5 * s, z - 0.18 * s);
        push(this.decoGlow, bx(0.1 * s, 0.7 * s, 0.06 * s), o.rune || 0x9fe0ff, x, y0 + 1.15 * s, z - 0.18 * s);
        push(this.decoGlow, bx(0.4 * s, 0.1 * s, 0.06 * s), o.rune || 0x9fe0ff, x, y0 + 0.82 * s, z - 0.18 * s);
        break;
      }
      case 'runeStoneRing': {
        const r = o.r || 7, n = o.count === undefined ? 8 : o.count;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
          const gy = this.groundFn ? this.groundFn(px, pz) : 0;
          this.deco('runeStone', px, gy, pz, { s: o.s || 1.1, color: o.color });
        }
        break;
      }
      default:
        push(list, bx(0.4, 0.4, 0.4), 0xff00ff, x, y0 + 0.2, z);
        break;
    }
    return this;
  }

  /** Scatter decoration over an area, skipping the firing lane. */
  scatter(o = {}) {
    const rng = this.rng;
    const n = o.count === undefined ? 10 : o.count;
    const kinds = o.kinds || ['grass', 'flower', 'rock', 'bush'];
    const rMin = o.rMin === undefined ? 5 : o.rMin;
    const rMax = o.rMax === undefined ? 26 : o.rMax;
    const zMin = o.zMin === undefined ? -40 : o.zMin;
    const zMax = o.zMax === undefined ? 6 : o.zMax;
    for (let i = 0; i < n; i++) {
      let x = 0, z = 0, ok = false;
      for (let t = 0; t < 14; t++) {
        x = rng.range(-rMax, rMax);
        z = rng.range(zMin, zMax);
        const r = Math.sqrt(x * x + z * z);
        if (r < rMin) continue;
        // keep the shooting lane clear
        if (Math.abs(x) < 5.5 && z > -40 && z < 4) continue;
        // skip holes / off-island drops
        if (this.groundFn && this.groundFn(x, z) < -1.6) continue;
        ok = true; break;
      }
      if (!ok) continue;
      const gy = this.groundFn ? this.groundFn(x, z) : 0;
      const kind = rng.pick(kinds);
      const s = rng.range(0.6, 1.5);
      // scatter() accepts both decoration kinds and block presets, so a level
      // can sprinkle real destructible barrels/crates around the scenery.
      if (!DECO_KIND_SET[kind] && BLOCK_PRESETS[kind]) {
        this.block(kind, x, gy, z, { hpMult: o.hpMult, score: o.score });
      } else {
        this.deco(DECO_KIND_SET[kind] ? kind : 'rock', x, gy, z, { s: s, color: o.color });
      }
    }
    return this;
  }

  /* ------------------------- stage config ------------------------- */

  setSpawn(x, z, yaw) { this.spawn.x = x; this.spawn.z = z; this.spawn.yaw = yaw || 0; return this; }
  setSling(x, z) { this.sling.x = x; this.sling.z = z; this.slingExplicit = true; return this; }
  setBirds(list) { this.birds = list.slice(); return this; }
  setStars(list) { this.stars = list.slice(); return this; }
  setActionZ(z) { this.actionZ = z; return this; }

  /* ------------------------- finish ------------------------- */

  finish() {
    if (this.platformParts.length) {
      const m = meshOf(merge(this.platformParts), toonVertexColor(), 'platforms', true, true);
      if (m) this.group.add(m);
      this.platformMesh = m;
    }
    if (this.decoSolid.length) {
      const m = meshOf(merge(this.decoSolid), toonVertexColor(), 'deco', true, true);
      if (m) this.group.add(m);
      this.decoMesh = m;
    }
    if (this.decoGlow.length) {
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, toneMapped: false });
      const m = meshOf(merge(this.decoGlow), mat, 'decoGlow', false, false);
      if (m) this.group.add(m);
      this.decoGlowMesh = m;
      this.ownMaterials = [mat];
    }
    if (this.bounds.min.x === Infinity) this.bounds.set(new THREE.Vector3(-4, 0, -24), new THREE.Vector3(4, 4, -16));
    return {
      blocks: this.blocks,
      pigs: this.pigs,
      statics: this.statics,
      group: this.group,
      spawn: this.spawn,
      sling: this.sling,
      slingExplicit: this.slingExplicit,
      birds: this.birds,
      stars: this.stars,
      bounds: this.bounds,
      actionZ: this.actionZ,
      dynamicBodies: this.blocks.length + this.pigs.length,
    };
  }

  dispose() {
    // Block, bird and pig geometry/materials live in shared caches and must
    // NOT be disposed here — only the merged meshes this builder created.
    const own = [this.platformMesh, this.decoMesh, this.decoGlowMesh];
    for (let i = 0; i < own.length; i++) if (own[i] && own[i].geometry) own[i].geometry.dispose();
    if (this.ownMaterials) for (let i = 0; i < this.ownMaterials.length; i++) this.ownMaterials[i].dispose();
    if (this.group && this.group.parent) this.group.parent.remove(this.group);
    this.group.clear();
  }
}

export function presetSize(name) {
  const p = BLOCK_PRESETS[name];
  return p ? p.size : [0.5, 0.5, 0.5];
}

export { DECO_COLORS };
