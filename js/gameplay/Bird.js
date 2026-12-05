/* ============================================================
   Bird.js — the flying bird entity and its special ability.

   One BirdActor per bird in flight. The actor owns the visual
   group and (only while airborne) a cannon-es sphere body, so
   queued birds cost nothing in the physics world.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import * as CANNON from '../../vendor/cannon-es.js';
import { CFG } from '../core/Config.js';
import { createBird, birdDef, BIRD_STATES, BIRD_COLORS } from '../characters/Birds.js';
import { LAYER } from '../core/Physics.js';
import { clamp, TAU } from '../core/Util.js';

export const BIRD_PHASE = {
  QUEUED: 'queued',
  HELD: 'held',
  FLYING: 'flying',
  GONE: 'gone',
};

/* Ability tuning. Every value here is a real gameplay effect. */
export const ABILITY = {
  force: {
    label: 'Force Blast',
    radius: 4.6, impulse: 8.0, damage: 46,
    color: 0xffe27a,
  },
  dash: {
    label: 'Speed Dash',
    boost: 1.9, damageBoost: 1.75, duration: 1.5,
    color: 0xfff05a,
  },
  detonate: {
    label: 'Detonate',
    radius: 5.4, impulse: 13.0, damage: 215,
    color: 0xff8a3d,
  },
  split: {
    label: 'Triple Split',
    count: 2, spread: 0.21, speed: 0.9, scale: 0.64, damage: 0.72,
    color: 0x8fd8ff,
  },
  dive: {
    label: 'Power Dive',
    pitch: -1.02, boost: 1.32, damageBoost: 2.0, duration: 1.8,
    color: 0xe8f4ff,
  },
  egg: {
    label: 'Egg Bomb',
    radius: 4.2, impulse: 10.0, damage: 155, lift: 6.4, push: 2.6,
    color: 0xfff6df,
  },
};

export function abilityInfo(id) {
  const d = birdDef(id);
  const a = d.ability;
  if (!a || !a.id) return null;
  return { id: a.id, name: a.name, desc: a.desc, params: ABILITY[a.id] || null };
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _axisZ = new THREE.Vector3(0, 0, 1);
const _c1 = new CANNON.Vec3();

/* ------------------------------------------------------------------ */

export class BirdActor {
  /**
   * @param {object} ctx {scene, physics, effects, audio, stage}
   */
  constructor(ctx, id, opts = {}) {
    this.ctx = ctx;
    this.id = id;
    this.def = birdDef(id);
    this.colors = BIRD_COLORS[id] || BIRD_COLORS.red;

    const built = createBird(id, opts.detail || 'full');
    this.group = built.group;
    this.root = built.root;
    this.ctrl = built.ctrl;
    this.parts = built.parts;
    this.group.visible = false;
    this.group.userData.bird = this;
    ctx.scene.add(this.group);

    this.scale = opts.scale || 1;
    this.radius = this.def.radius * this.scale;
    this.mass = Math.max(0.25, this.def.mass * Math.pow(this.scale, 3) * (opts.massMult || 1));
    this.baseDamageMult = this.def.damageMult * (opts.damageMult || 1);
    this.damageMult = this.baseDamageMult;

    this.body = null;
    this.phase = BIRD_PHASE.QUEUED;
    this.abilityUsed = false;
    this.abilityId = this.def.ability ? this.def.ability.id : null;
    this.buffTimer = 0;
    this.flightTime = 0;
    this.restTime = 0;
    this.trailTimer = 0;
    this.speed = 0;
    this.peakSpeed = 0;
    this.hitSomething = false;
    this.retireReason = null;
    this.isClone = !!opts.isClone;
  }

  get canUseAbility() {
    return !this.abilityUsed && this.phase === BIRD_PHASE.FLYING && !!this.abilityId && this.flightTime > 0.12;
  }

  /* ---------------- placement ---------------- */

  /** Waiting in the queue behind the slingshot. */
  queue(x, y, z, faceYaw) {
    this.phase = BIRD_PHASE.QUEUED;
    this.group.visible = true;
    this.group.position.set(x, y + this.radius * 0.95, z);
    this.group.quaternion.setFromEuler(new THREE.Euler(0, faceYaw === undefined ? Math.PI : faceYaw, 0));
    this.group.scale.setScalar(this.scale);
    this.ctrl.setState(BIRD_STATES.IDLE);
  }

  /** Sitting in the pouch. `aim` is the launch direction (unit). */
  hold(x, y, z, aim, stretch) {
    this.phase = BIRD_PHASE.HELD;
    this.group.visible = true;
    this.group.position.set(x, y, z);
    this.group.scale.setScalar(this.scale * (1 - stretch * 0.06));
    if (aim) {
      _v1.set(aim.x, aim.y, aim.z).normalize();
      _v2.copy(this.group.position).sub(_v1);
      this.group.lookAt(_v2);
      this.group.rotateY(Math.PI);   // models face -Z
    }
    this.ctrl.setState(BIRD_STATES.HELD);
  }

  /* ---------------- launch ---------------- */

  launch(px, py, pz, vx, vy, vz) {
    const physics = this.ctx.physics;
    const body = new CANNON.Body({
      mass: this.mass,
      material: physics.mat.bird,
      position: new CANNON.Vec3(px, py, pz),
      linearDamping: 0.005,
      angularDamping: 0.4,
      allowSleep: false,
    });
    body.addShape(new CANNON.Sphere(this.radius));
    body.velocity.set(vx, vy, vz);
    // object3d stays null: the actor drives its own transform (look-at + roll)
    body.gameData = { type: 'bird', bird: this, object3d: null, mesh: this.group, layer: LAYER.BIRD };
    physics.add(body, { layer: LAYER.BIRD, allowSleep: false });
    this.body = body;

    this.phase = BIRD_PHASE.FLYING;
    this.group.visible = true;
    this.group.position.set(px, py, pz);
    this.ctrl.setState(BIRD_STATES.FLIGHT);
    this.ctrl.punch(0.5);
    this.flightTime = 0;
    this.restTime = 0;

    const fx = this.ctx.effects;
    if (fx) {
      fx.dustPuff(px, py, pz, 8, 0xe8dcc0, 1.1);
      fx.feathers(px, py, pz, 5, this.colors.body);
    }
    const audio = this.ctx.audio;
    if (audio) {
      audio.launch(clamp(Math.sqrt(vx * vx + vy * vy + vz * vz) / 27, 0.15, 1));
      audio.squawk(this.id);
    }
    return this;
  }

  /* ---------------- ability ---------------- */

  /** Returns true when an ability actually fired. */
  activate() {
    if (!this.canUseAbility) return false;
    const info = ABILITY[this.abilityId];
    if (!info) return false;
    this.abilityUsed = true;

    const ctx = this.ctx;
    const p = this.body.position;
    const v = this.body.velocity;
    const fx = ctx.effects;
    const audio = ctx.audio;

    switch (this.abilityId) {
      case 'force': {
        if (fx) { fx.abilityBurst(p.x, p.y, p.z, info.color, info.radius); fx.ringWave(p.x, p.y, p.z, info.radius * 1.5, info.color, 0.6); fx.addShake(0.3); }
        ctx.stage.areaEffect(p.x, p.y, p.z, info.radius, info.damage, info.impulse, { source: this });
        if (audio) audio.ability('force');
        // the blast also slows Red a little — a real trade-off
        v.scale(0.82, v);
        break;
      }
      case 'dash': {
        const sp = v.length();
        if (sp > 0.01) {
          const target = Math.max(sp * info.boost, 26);
          v.scale(target / sp, v);
        }
        this.buffTimer = info.duration;
        this.damageMult = this.baseDamageMult * info.damageBoost;
        this.body.linearDamping = 0;
        if (fx) { fx.speedLines(p.x, p.y, p.z, v.x, v.y, v.z, info.color); fx.abilityBurst(p.x, p.y, p.z, info.color, 2.2); }
        if (audio) audio.ability('dash');
        break;
      }
      case 'detonate': {
        if (fx) { fx.explosion(p.x, p.y, p.z, info.radius, info.color); fx.addShake(1.1); }
        ctx.stage.areaEffect(p.x, p.y, p.z, info.radius, info.damage, info.impulse, { source: this, explosive: true });
        if (audio) { audio.explosion(1); }
        this.retire('detonated');
        break;
      }
      case 'split': {
        const dirs = [];
        const n = info.count;
        for (let i = 0; i < n; i++) {
          const a = (i - (n - 1) / 2) * info.spread * 2;
          dirs.push(a);
        }
        if (fx) fx.abilityBurst(p.x, p.y, p.z, info.color, 2.6);
        if (audio) audio.ability('split');
        ctx.stage.splitBird(this, dirs, info);
        break;
      }
      case 'dive': {
        const sp = v.length();
        if (sp > 0.01) {
          _v1.set(v.x, 0, v.z);
          if (_v1.lengthSq() < 0.0001) _v1.set(0, 0, -1);
          _v1.normalize();
          const pitch = info.pitch;
          const horiz = Math.cos(pitch) * info.boost;
          const vert = Math.sin(pitch) * info.boost;
          const ns = Math.max(sp, 16);
          v.set(_v1.x * horiz * ns, vert * ns, _v1.z * horiz * ns);
        }
        this.buffTimer = info.duration;
        this.damageMult = this.baseDamageMult * info.damageBoost;
        if (fx) { fx.speedLines(p.x, p.y, p.z, v.x, v.y, v.z, info.color); fx.abilityBurst(p.x, p.y, p.z, info.color, 2.4); fx.ringWave(p.x, p.y, p.z, 2.6, info.color, 0.4); }
        if (audio) audio.ability('dive');
        break;
      }
      case 'egg': {
        // drop the egg, then hop upward and forward
        ctx.stage.spawnEgg(p.x, p.y - this.radius * 1.1, p.z, v.x * 0.55, -6.5, v.z * 0.55, info);
        v.y += info.lift;
        const hs = Math.sqrt(v.x * v.x + v.z * v.z) || 1;
        v.x += (v.x / hs) * info.push;
        v.z += (v.z / hs) * info.push;
        if (fx) { fx.feathers(p.x, p.y, p.z, 8, this.colors.body); fx.dustPuff(p.x, p.y - 0.3, p.z, 6, 0xfff6df, 0.9); }
        if (audio) audio.ability('egg');
        break;
      }
      default:
        this.abilityUsed = false;
        return false;
    }
    this.ctrl.punch(0.8);
    return true;
  }

  /* ---------------- per-frame ---------------- */

  update(dt) {
    this.ctrl.update(dt);

    if (this.phase === BIRD_PHASE.QUEUED || this.phase === BIRD_PHASE.HELD) return;
    if (this.phase !== BIRD_PHASE.FLYING || !this.body) return;

    const b = this.body;
    const p = b.position;
    const v = b.velocity;
    const g = this.group;
    const fx = this.ctx.effects;

    this.flightTime += dt;
    this.speed = v.length();
    if (this.speed > this.peakSpeed) this.peakSpeed = this.speed;

    g.position.set(p.x, p.y, p.z);

    // orient along the flight path and roll like a proper cartoon bird
    if (this.speed > 0.6) {
      _v1.set(p.x - v.x, p.y - v.y, p.z - v.z);
      g.lookAt(_v1);
      g.rotateOnAxis(_axisZ, this.ctrl.spin * 0.55);
    }

    if (this.buffTimer > 0) {
      this.buffTimer -= dt;
      if (this.buffTimer <= 0) {
        this.buffTimer = 0;
        this.damageMult = this.baseDamageMult;
        this.body.linearDamping = 0.005;
      }
    }

    // flight trail
    this.trailTimer -= dt;
    if (this.trailTimer <= 0 && fx) {
      this.trailTimer = this.speed > 18 ? 0.03 : 0.06;
      if (this.buffTimer > 0) {
        fx.speedLines(p.x, p.y, p.z, v.x, v.y, v.z, ABILITY[this.abilityId] ? ABILITY[this.abilityId].color : 0xfff05a);
      } else if (this.speed > 4) {
        fx.dustPuff(p.x - v.x * 0.02, p.y - v.y * 0.02, p.z - v.z * 0.02, 1, 0xffffff, 0.35);
      }
    }

    // rest / bounds / timeout
    if (this.speed < 0.8 && this.hitSomething) this.restTime += dt;
    else if (this.speed < 0.35) this.restTime += dt * 0.6;
    else this.restTime = 0;
    if (this.restTime > 0.85) { this.retire('rest'); return; }
    if (p.y < -14 || Math.abs(p.x) > 62 || p.z < -78 || p.z > 26 || p.y > 70) { this.retire('bounds'); return; }
    if (this.flightTime > 14) { this.retire('timeout'); return; }
  }

  /** Called by the stage when something hits us. */
  onImpact(speed, other) {
    this.hitSomething = true;
    this.ctrl.punch(clamp(speed * 0.06, 0.2, 1.2));
    this.restTime = 0;
    void other;
  }

  retire(reason) {
    if (this.phase === BIRD_PHASE.GONE) return;
    this.retireReason = reason || 'done';
    const p = this.group.position;
    const fx = this.ctx.effects;
    if (fx && (this.retireReason === 'rest' || this.retireReason === 'detonated' || this.retireReason === 'timeout')) {
      fx.birdPoof(p.x, p.y, p.z, this.colors.body);
    }
    if (this.body) {
      this.ctx.physics.remove(this.body);
      this.body.gameData = null;
      this.body = null;
    }
    this.phase = BIRD_PHASE.GONE;
    this.group.visible = false;
    this.ctrl.setState(BIRD_STATES.GONE);
  }

  /** Brief victory hop before the stage ends. */
  cheer(x, y, z) {
    this.group.visible = true;
    if (x !== undefined) this.group.position.set(x, y, z);
    this.group.scale.setScalar(this.scale);
    this.ctrl.setState(BIRD_STATES.CHEER);
    this.phase = BIRD_PHASE.QUEUED;
  }

  dispose() {
    if (this.body) { this.ctx.physics.remove(this.body); this.body = null; }
    if (this.group.parent) this.group.parent.remove(this.group);
    this.phase = BIRD_PHASE.GONE;
  }
}

/* ------------------------------------------------------------------ */
/* Matilda's egg — a real explosive projectile                        */
/* ------------------------------------------------------------------ */

export class EggProjectile {
  constructor(ctx, x, y, z, vx, vy, vz, params) {
    this.ctx = ctx;
    this.params = params || ABILITY.egg;
    this.alive = true;
    this.life = 0;

    const group = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.155, 11, 9);
    const mat = new THREE.MeshLambertMaterial({ color: 0xfdf6e3 });
    const shell = new THREE.Mesh(geo, mat);
    shell.scale.set(0.88, 1.14, 0.88);
    group.add(shell);
    const spotGeo = new THREE.SphereGeometry(0.036, 6, 5);
    const spotMat = new THREE.MeshBasicMaterial({ color: 0x9fd0a0, toneMapped: false });
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(spotGeo, spotMat);
      const a = (i / 4) * TAU + 0.5;
      s.position.set(Math.cos(a) * 0.11, 0.04 - (i % 2) * 0.09, Math.sin(a) * 0.11);
      group.add(s);
    }
    group.position.set(x, y, z);
    ctx.scene.add(group);
    this.group = group;
    this.geo = geo;
    this.mat = mat;
    this.spotGeo = spotGeo;
    this.spotMat = spotMat;

    const physics = ctx.physics;
    const body = new CANNON.Body({
      mass: 1.1,
      material: physics.mat.bird,
      position: new CANNON.Vec3(x, y, z),
      linearDamping: 0.01,
      angularDamping: 0.3,
      allowSleep: false,
    });
    body.addShape(new CANNON.Sphere(0.16));
    body.velocity.set(vx, vy, vz);
    body.gameData = { type: 'egg', egg: this, object3d: null, mesh: group, layer: LAYER.BIRD };
    physics.add(body, { layer: LAYER.BIRD, allowSleep: false });
    this.body = body;
    this.trailT = 0;
  }

  update(dt) {
    if (!this.alive) return;
    this.life += dt;
    const p = this.body.position;
    this.group.position.set(p.x, p.y, p.z);
    this.group.quaternion.set(this.body.quaternion.x, this.body.quaternion.y, this.body.quaternion.z, this.body.quaternion.w);

    this.trailT -= dt;
    if (this.trailT <= 0 && this.ctx.effects) {
      this.trailT = 0.045;
      this.ctx.effects.eggTrail(p.x, p.y, p.z);
    }
    if (this.life > 8 || p.y < -14) this.explode(false);
  }

  explode(withFx) {
    if (!this.alive) return;
    this.alive = false;
    const info = this.params;
    const p = this.body.position;
    const fx = this.ctx.effects;
    if (fx && withFx !== false) {
      fx.explosion(p.x, p.y, p.z, info.radius, 0xfff0c0);
      fx.feathers(p.x, p.y, p.z, 6, 0xfdf6e3);
      fx.addShake(0.55);
    }
    this.ctx.stage.areaEffect(p.x, p.y, p.z, info.radius, info.damage, info.impulse, { explosive: true, source: this });
    if (this.ctx.audio) this.ctx.audio.explosion(0.7);
    this.dispose();
  }

  dispose() {
    if (this.body) { this.ctx.physics.remove(this.body); this.body.gameData = null; this.body = null; }
    if (this.group.parent) this.group.parent.remove(this.group);
    this.geo.dispose();
    this.mat.dispose();
    this.spotGeo.dispose();
    this.spotMat.dispose();
    this.alive = false;
  }
}

/* ------------------------------------------------------------------ */
/* Shared helpers                                                     */
/* ------------------------------------------------------------------ */

/** Radial velocity kick for every dynamic body inside `radius`. */
export function radialImpulse(physics, x, y, z, radius, strength) {
  const bodies = physics.world.bodies;
  _c1.set(x, y, z);
  let touched = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.mass <= 0 || b.type !== CANNON.Body.DYNAMIC) continue;
    const dx = b.position.x - x, dy = b.position.y - y, dz = b.position.z - z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > radius) continue;
    const fall = 1 - (d / radius);
    const inv = 1 / Math.max(0.0001, d);
    b.wakeUp();
    const j = strength * fall * b.mass;
    b.velocity.x += dx * inv * j / b.mass;
    b.velocity.y += (dy * inv * j / b.mass) + fall * 2.2;
    b.velocity.z += dz * inv * j / b.mass;
    b.angularVelocity.x += (Math.random() - 0.5) * fall * 6;
    b.angularVelocity.y += (Math.random() - 0.5) * fall * 6;
    b.angularVelocity.z += (Math.random() - 0.5) * fall * 6;
    touched++;
  }
  return touched;
}

/** Convenience: aim quaternion for a model that faces -Z. */
export function faceDirection(out, dirX, dirY, dirZ) {
  _v3.set(dirX, dirY, dirZ).normalize();
  _v2.set(-_v3.x, -_v3.y, -_v3.z);
  _q1.setFromUnitVectors(_v1.set(0, 0, 1), _v2);
  return out.copy(_q1);
}

export { CFG, LAYER };
