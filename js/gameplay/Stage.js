/* ============================================================
   Stage.js — one playable stage.

   Owns the built structure, the bird queue, the slingshot, the
   aim/charge/fire loop, all damage + destruction resolution and
   the win / lose judgement.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { CFG } from '../core/Config.js';
import { clamp, lerp, rand, formatScore } from '../core/Util.js';
import { Audio } from '../core/Audio.js';
import { StageBuilder } from '../levels/Builder.js';
import { Slingshot } from '../world/Slingshot.js';
import { Trajectory } from './Trajectory.js';
import { ScoreTracker, starsForScore } from './Scoring.js';
import { BirdActor, EggProjectile, ABILITY, BIRD_PHASE, radialImpulse } from './Bird.js';
import { damageBlock, impactDamage, collapseDamage, BLOCK_MATERIALS } from '../world/Blocks.js';
import { birdDef } from '../characters/Birds.js';
import { PIG_STATES } from '../characters/Pigs.js';

export const STAGE_STATE = {
  INTRO: 'intro',
  READY: 'ready',
  AIMING: 'aiming',
  FLIGHT: 'flight',
  SETTLING: 'settling',
  WON: 'won',
  LOST: 'lost',
};

const MAX_IMPACT_FX_PER_FRAME = 7;
const INTRO_TIME = 1.5;
const PIG_DEATH_TIME = 0.55;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _aimPoint = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _ray = new THREE.Raycaster();
const _up = new THREE.Vector3(0, 1, 0);
const _dirLocal = new THREE.Vector3();

export class Stage {
  /**
   * @param {object} app provides renderer, input, scene, physics, effects,
   *                     audio, quality, groundHeight(x,z), setPlayer(pos,yaw),
   *                     onStageEnd(result), toast(text)
   */
  constructor(app, level, stageIndex) {
    this.app = app;
    this.renderer = app.renderer;
    this.input = app.input;
    this.scene = app.scene;
    this.physics = app.physics;
    this.effects = app.effects;
    this.audio = app.audio === undefined ? Audio : app.audio;
    this.level = level;
    this.stageIndex = stageIndex;
    this.def = level.stages[stageIndex];

    this.state = STAGE_STATE.INTRO;
    this.stateTime = 0;
    this.elapsed = 0;
    this.shotClock = 0;
    this.settleClock = 0;
    this.paused = false;
    this.disposed = false;
    this.result = null;
    this.shotsFired = 0;
    this.shotKills = 0;
    this.lastShotKills = 0;

    this.score = new ScoreTracker({ thresholds: this.def.stars, effects: this.effects });

    this.flying = [];
    this.eggs = [];
    this.blastQueue = [];
    this.queue = [];
    this.cheerers = [];
    this.current = null;
    this.charge = 0;
    this.power = 0;
    this.hoveredBird = null;

    this.playerPos = new THREE.Vector3();
    this.playerYaw = 0;
    this.slingPos = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
    this.right = new THREE.Vector3(1, 0, 0);

    this._sfxClock = 0;
    this._pigLookClock = 0;
    this._shakeClock = 0;

    this.built = false;
  }

  get stageCount() { return this.level.stages.length; }
  get isLastStage() { return this.stageIndex >= this.level.stages.length - 1; }
  get pigsTotal() { return this.pigs ? this.pigs.length : 0; }

  pigsAlive() {
    let n = 0;
    if (!this.pigs) return 0;
    for (let i = 0; i < this.pigs.length; i++) if (this.pigs[i].alive) n++;
    return n;
  }

  birdsLeft() { return this.queue.length + (this.current ? 1 : 0); }

  /* ------------------------------------------------------------------ */
  /* Build                                                              */
  /* ------------------------------------------------------------------ */

  build() {
    if (this.built) return this;
    const app = this.app;
    const seed = (this.level.globalIndex + 1) * 7919 + this.stageIndex * 104729;

    this.builder = new StageBuilder(this.physics, this.scene, {
      seed: seed,
      theme: app.theme || 'pigcity',
      ground: app.groundHeight ? (x, z) => app.groundHeight(x, z) : null,
    });

    this.def.build(this.builder);
    this.data = this.builder.finish();

    this.blocks = this.data.blocks;
    this.pigs = this.data.pigs;
    this.statics = this.data.statics;
    this.contentGroup = this.data.group;

    /* ---- player + slingshot placement ---- */
    const gh = app.groundHeight ? (x, z) => app.groundHeight(x, z) : () => 0;
    const sp = this.data.spawn;
    this.playerYaw = sp.yaw || 0;
    this.playerPos.set(sp.x || 0, gh(sp.x || 0, sp.z || 0), sp.z || 0);

    this.forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    this.right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));

    if (this.data.slingExplicit) {
      this.slingPos.set(this.data.sling.x, gh(this.data.sling.x, this.data.sling.z), this.data.sling.z);
    } else {
      this.slingPos.copy(this.playerPos).addScaledVector(this.forward, 1.32);
      this.slingPos.y = gh(this.slingPos.x, this.slingPos.z);
    }

    if (app.setPlayer) app.setPlayer(this.playerPos, this.playerYaw);

    this.sling = new Slingshot(this.scene);
    this.sling.group.position.copy(this.slingPos);
    this.sling.group.rotation.y = this.playerYaw;
    this.slingAnchorWorld = new THREE.Vector3();
    this.sling.worldAnchor(this.slingAnchorWorld);

    this.trajectory = new Trajectory(this.scene, CFG.TRAJECTORY_DOTS);
    this.trajectory.setGravity(-CFG.GRAVITY);
    this.trajectory.hide();

    /* ---- bird context handed to every actor ---- */
    this.ctx = {
      scene: this.scene,
      physics: this.physics,
      effects: this.effects,
      audio: this.audio,
      stage: this,
    };

    /* ---- queue ---- */
    const ids = (this.data.birds || this.def.birds || ['red']).slice();
    const detail = app.quality === 'low' ? 'low' : 'full';
    for (let i = 0; i < ids.length; i++) {
      this.queue.push(new BirdActor(this.ctx, ids[i], { detail: detail }));
    }
    this.birdIds = ids;

    /* ---- impact routing ---- */
    this._impactHandler = (list) => this._onImpacts(list);
    this.physics.onImpacts(this._impactHandler);

    this._layoutQueue();
    this._loadNext(true);

    // pigs start minding their own business
    for (let i = 0; i < this.pigs.length; i++) this.pigs[i].ctrl.setState(PIG_STATES.IDLE);

    this.built = true;
    this.state = STAGE_STATE.INTRO;
    this.stateTime = 0;
    return this;
  }

  _layoutQueue() {
    const n = this.queue.length;
    for (let i = 0; i < n; i++) {
      const b = this.queue[i];
      const side = 0.52 + i * 0.3;
      _v1.copy(this.playerPos)
        .addScaledVector(this.right, side)
        .addScaledVector(this.forward, 0.18 - i * 0.05);
      _v1.y = this.app.groundHeight ? this.app.groundHeight(_v1.x, _v1.z) : 0;
      b.queue(_v1.x, _v1.y, _v1.z, this.playerYaw + Math.PI * 0.86);
    }
  }

  _loadNext(instant) {
    if (!this.queue.length) { this.current = null; this.sling.setLoaded(false); return false; }
    this.current = this.queue.shift();
    this._layoutQueue();
    this.charge = 0;
    this.power = 0;
    this.sling.setLoaded(true);
    this._placeHeld();
    if (!instant && this.audio) this.audio.grabBird();
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Aiming                                                             */
  /* ------------------------------------------------------------------ */

  _pouchWorld(out) {
    return this.sling.group.localToWorld(out.copy(this.sling.pouchPos));
  }

  _anchorWorld(out) {
    return this.sling.group.localToWorld(out.copy(this.sling.restPouch));
  }

  _aimDirection(out) {
    const s = this.input.state;
    if (s.hasHit) {
      _aimPoint.copy(s.hitPoint);
    } else {
      _aimPoint.copy(s.ray.origin).addScaledVector(s.ray.direction, 42);
    }
    this._anchorWorld(this.slingAnchorWorld);
    out.copy(_aimPoint).sub(this.slingAnchorWorld);
    if (out.lengthSq() < 0.0001) out.set(0, 0.25, -1);
    out.normalize();
    // keep shots sane: no firing into the floor, no firing behind you
    if (out.y < -0.34) out.y = -0.34;
    const back = out.x * -this.forward.x + out.z * -this.forward.z;   // dot with backward
    if (back > 0.42) {
      out.addScaledVector(this.forward, (back - 0.42) * 1.6);
      if (out.y < -0.34) out.y = -0.34;
    }
    out.normalize();
    return out;
  }

  _placeHeld() {
    if (!this.current) return;
    this._aimDirection(_dir);
    const pull = this.state === STAGE_STATE.AIMING
      ? CFG.MIN_PULL + (CFG.MAX_PULL - CFG.MIN_PULL) * this.power
      : 0;

    _dirLocal.copy(_dir).applyAxisAngle(_up, -this.sling.group.rotation.y);
    _v2.copy(this.sling.restPouch).addScaledVector(_dirLocal, -pull);
    this.sling.setPouch(_v2, this.power);

    this._pouchWorld(_v3);
    this.current.hold(_v3.x, _v3.y, _v3.z, _dir, this.power);

    if (this.state === STAGE_STATE.AIMING && this.trajectory) {
      const speed = lerp(CFG.SPEED_MIN, CFG.SPEED_MAX, this.power);
      _v1.copy(_dir).multiplyScalar(speed);
      this._anchorWorld(this.slingAnchorWorld);
      this.trajectory.show(this.slingAnchorWorld, _v1, { color: 0xffffff, size: 0.13 });
      this.trajectory.setReveal(0.35 + this.power * 0.65);
    }
  }

  _beginAim() {
    if (this.state !== STAGE_STATE.READY || !this.current) return;
    this.state = STAGE_STATE.AIMING;
    this.stateTime = 0;
    this.charge = 0;
    if (this.audio) { this.audio.stretchStart(); this.audio.grabBird(); }
    this._placeHeld();
  }

  _updateAim(dt) {
    this.charge = clamp(this.charge + dt / CFG.CHARGE_TIME, 0, 1);
    this.power = clamp(0.1 + this.charge * 0.9, 0, 1);
    if (this.audio) this.audio.stretchUpdate(this.power);
    this._placeHeld();

    // pigs watch where you are aiming — small thing, big personality win
    this._pigLookClock -= dt;
    if (this._pigLookClock <= 0) {
      this._pigLookClock = 0.16;
      const s = this.input.state;
      const px = s.hasHit ? s.hitPoint.x : this.playerPos.x;
      const py = s.hasHit ? s.hitPoint.y : this.playerPos.y + 1;
      const pz = s.hasHit ? s.hitPoint.z : this.playerPos.z - 20;
      for (let i = 0; i < this.pigs.length; i++) {
        const p = this.pigs[i];
        if (p.alive) p.ctrl.lookAtPoint(px, py, pz);
      }
    }
  }

  _fire() {
    if (!this.current) { this.state = STAGE_STATE.READY; return; }
    this._aimDirection(_dir);
    const power = clamp(0.12 + this.charge * 0.88, 0.12, 1);
    const speed = lerp(CFG.SPEED_MIN, CFG.SPEED_MAX, power);

    this._anchorWorld(this.slingAnchorWorld);
    const o = this.slingAnchorWorld;
    const bird = this.current;
    this.current = null;
    this.flying.push(bird);
    bird.launch(o.x, o.y, o.z, _dir.x * speed, _dir.y * speed, _dir.z * speed);

    this.sling.setPouch(this.sling.restPouch, 0);
    this.sling.setLoaded(false);
    this.trajectory.hide();
    if (this.audio) this.audio.stopStretch();

    this.state = STAGE_STATE.FLIGHT;
    this.stateTime = 0;
    this.shotClock = 0;
    this.shotsFired++;
    this.score.noteShot();
    this.shotKills = 0;
    this.lastShotKills = 0;
    for (let i = 0; i < this.pigs.length; i++) {
      const p = this.pigs[i];
      if (p.alive) p.ctrl.setState(PIG_STATES.ALERT);
    }
  }

  _cancelAim() {
    if (this.state !== STAGE_STATE.AIMING) return;
    this.state = STAGE_STATE.READY;
    this.charge = 0;
    this.power = 0;
    this.sling.setPouch(this.sling.restPouch, 0);
    this.trajectory.hide();
    if (this.audio) this.audio.stopStretch();
    this._placeHeld();
  }

  /** Try to trigger the in-flight ability. Returns true if one fired. */
  useAbility() {
    let fired = false;
    for (let i = 0; i < this.flying.length; i++) {
      if (this.flying[i].activate()) { fired = true; break; }
    }
    return fired;
  }

  abilityReady() {
    for (let i = 0; i < this.flying.length; i++) if (this.flying[i].canUseAbility) return this.flying[i];
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Bird selection (swap the next bird by pointing at the queue)       */
  /* ------------------------------------------------------------------ */

  updateBirdHover() {
    if (this.state !== STAGE_STATE.READY && this.state !== STAGE_STATE.AIMING) {
      this.hoveredBird = null;
      return null;
    }
    if (!this.queue.length) { this.hoveredBird = null; return null; }
    const s = this.input.state;
    _ray.set(s.ray.origin, s.ray.direction);
    _ray.far = 8;
    const groups = [];
    for (let i = 0; i < this.queue.length; i++) groups.push(this.queue[i].group);
    const hits = _ray.intersectObjects(groups, true);
    let found = null;
    if (hits.length) {
      let o = hits[0].object;
      while (o && !o.userData.bird) o = o.parent;
      if (o) found = o.userData.bird;
    }
    if (found !== this.hoveredBird) {
      this.hoveredBird = found;
      if (this.audio && found) this.audio.hover();
    }
    return found;
  }

  /** Promote a queued bird to the front of the line. */
  swapBird(actor) {
    const i = this.queue.indexOf(actor);
    if (i < 0) return false;
    this.queue.splice(i, 1);
    this.queue.unshift(actor);
    this._layoutQueue();
    if (this.audio) this.audio.click();
    if (this.app.toast) this.app.toast(birdDef(actor.id).name + ' up next');
    return true;
  }

  cycleBird(dirn) {
    if (this.queue.length < 2) return false;
    if (dirn > 0) this.queue.push(this.queue.shift());
    else this.queue.unshift(this.queue.pop());
    this._layoutQueue();
    if (this.audio) this.audio.click();
    if (this.app.toast) this.app.toast(birdDef(this.queue[0].id).name + ' up next');
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Abilities that need stage knowledge                                */
  /* ------------------------------------------------------------------ */

  areaEffect(x, y, z, radius, damage, impulse, opts = {}) {
    radialImpulse(this.physics, x, y, z, radius, impulse || 0);
    this.physics.wakeNear(x, y, z, radius + 1.5);

    const r2 = radius * radius;
    // blocks
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      if (b.dead) continue;
      const p = b.body.position;
      const dx = p.x - x, dy = p.y - y, dz = p.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2) continue;
      const fall = 1 - Math.sqrt(d2) / radius;
      this._damageBlock(b, damage * (0.35 + fall * 0.9), p.x, p.y, p.z, 6 + fall * 14);
    }
    // pigs
    for (let i = 0; i < this.pigs.length; i++) {
      const p = this.pigs[i];
      if (!p.alive) continue;
      const bp = p.body ? p.body.position : p.mesh.position;
      const dx = bp.x - x, dy = bp.y - y, dz = bp.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2) continue;
      const fall = 1 - Math.sqrt(d2) / radius;
      this.damagePig(p, damage * (0.45 + fall * 0.85), bp.x, bp.y, bp.z);
    }
    if (opts.explosive && this.effects) this.effects.addShake(0.5);
    return true;
  }

  splitBird(actor, angles, info) {
    const b = actor.body;
    if (!b) return;
    const p = b.position, v = b.velocity;
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const ca = Math.cos(a), sa = Math.sin(a);
      const vx = v.x * ca - v.z * sa;
      const vz = v.x * sa + v.z * ca;
      const clone = new BirdActor(this.ctx, actor.id, {
        scale: info.scale,
        damageMult: info.damage,
        isClone: true,
        detail: this.app.quality === 'low' ? 'low' : 'full',
      });
      clone.abilityId = null;
      clone.launch(
        p.x + vx * 0.01, p.y - 0.05 + i * 0.06, p.z + vz * 0.01,
        vx * info.speed, v.y * info.speed + (i % 2 ? 0.9 : -0.9), vz * info.speed
      );
      this.flying.push(clone);
    }
    if (this.effects) this.effects.feathers(p.x, p.y, p.z, 6, actor.colors.body);
  }

  spawnEgg(x, y, z, vx, vy, vz, params) {
    const egg = new EggProjectile(this.ctx, x, y, z, vx, vy, vz, params);
    this.eggs.push(egg);
    return egg;
  }

  /* ------------------------------------------------------------------ */
  /* Damage & destruction                                               */
  /* ------------------------------------------------------------------ */

  _damageBlock(data, amount, x, y, z, speed) {
    if (!data || data.dead || amount <= 0) return;
    const broke = damageBlock(data, amount);
    this.score.addDamage(amount);
    if (broke) {
      this.destroyBlock(data, x, y, z, speed);
    } else if (this.effects && amount > data.maxHp * 0.12) {
      const md = data.matDef;
      this.effects.dustPuff(x, y, z, 2, md.dust, 0.5);
    }
  }

  destroyBlock(data, x, y, z, speed) {
    if (!data || data.dead) return;
    data.dead = true;
    data.hp = 0;

    const md = data.matDef || BLOCK_MATERIALS[data.kind] || BLOCK_MATERIALS.wood;
    const fx = this.effects;
    const size = data.volume;

    if (fx) {
      if (md.shards) fx.shards(x, y, z, 9, md.debris, 1.1);
      else fx.chunks(x, y, z, 5, md.debris, 1.0, 0.05, 0.14);
      fx.dustPuff(x, y, z, 6, md.dust, 0.9);
      fx.impact(x, y, z, data.kind, md.debris, clamp((speed || 6) / 18, 0.25, 1));
      if (size > 0.35) fx.addShake(0.12);
    }
    if (this.audio && this._sfxClock <= 0) {
      this.audio.breakBlock(md.sound, clamp(size * 2.4, 0.4, 1.4));
      this._sfxClock = 0.055;
    }

    this.score.addBlock(data.kind, data.volume, x, y, z, md.debris);

    // physics + render cleanup
    this.physics.remove(data.body);
    data.body.gameData = null;
    if (data.mesh.parent) data.mesh.parent.remove(data.mesh);

    if (md.explosive) {
      const delay = 0.05 + rand(0, 0.14);
      this.blastQueue.push({
        t: delay, x: x, y: y, z: z,
        radius: md.blastRadius || 4.2,
        damage: md.blastDamage || 130,
        force: (md.blastForce || 260) / 26,
      });
    }
  }

  damagePig(pig, amount, x, y, z) {
    if (!pig || !pig.alive || amount <= 0) return;
    const killed = pig.ctrl.damage(amount);
    pig.hp = pig.ctrl.hp;
    this.score.addDamage(amount);
    if (this.effects) this.effects.impact(x, y, z, 'pig', 0x8fd96b, clamp(amount / 60, 0.2, 1));
    if (this.audio && this._sfxClock <= 0 && !killed) { this.audio.pigHurt(); this._sfxClock = 0.09; }
    if (killed) this.killPig(pig, x, y, z);
  }

  killPig(pig, x, y, z) {
    if (pig.killed) return;
    pig.killed = true;
    pig.alive = false;
    pig.deathTimer = PIG_DEATH_TIME;
    const p = pig.mesh.position;
    const px = x === undefined ? p.x : x;
    const py = y === undefined ? p.y : y;
    const pz = z === undefined ? p.z : z;

    this.lastShotKills++;
    this.shotKills++;

    if (this.effects) {
      this.effects.pigPop(px, py, pz, pig.radius, pig.def.skin);
      this.effects.starBurst(px, py + pig.radius, pz);
    }
    if (this.audio) this.audio.pigPop();
    this.score.addPig(pig.pigType, px, py + pig.radius * 1.2, pz);

    if (pig.body) {
      this.physics.remove(pig.body);
      pig.body = null;
    }
    // nudge whatever was resting on the pig
    this.physics.wakeNear(px, py, pz, 2.2);
  }

  /* ------------------------------------------------------------------ */
  /* Impacts                                                            */
  /* ------------------------------------------------------------------ */

  _onImpacts(list) {
    let fxUsed = 0;
    for (let i = 0; i < list.length; i++) {
      const imp = list[i];
      const A = imp.a, B = imp.b;
      if (!A || !B) continue;
      const speed = imp.speed;
      const ta = A.type, tb = B.type;

      if (ta === 'bird' || tb === 'bird') {
        const birdData = ta === 'bird' ? A : B;
        const other = ta === 'bird' ? B : A;
        this._birdImpact(birdData.bird, other, speed, imp, fxUsed < MAX_IMPACT_FX_PER_FRAME);
        fxUsed++;
        continue;
      }
      if (ta === 'egg' || tb === 'egg') {
        const eggData = ta === 'egg' ? A : B;
        if (eggData.egg && eggData.egg.alive) eggData.egg.explode(true);
        continue;
      }
      if (speed < 1.1) continue;
      if (fxUsed >= MAX_IMPACT_FX_PER_FRAME) continue;

      if (ta === 'block' && tb === 'block') {
        const dmg = collapseDamage(speed, A.mass, B.mass);
        if (dmg > 0.6) {
          this._damageBlock(A, dmg, imp.x, imp.y, imp.z, speed);
          this._damageBlock(B, dmg * 0.8, imp.x, imp.y, imp.z, speed);
        }
        if (this.effects && speed > 4) this.effects.dustPuff(imp.x, imp.y, imp.z, 2, A.matDef ? A.matDef.dust : 0xcccccc, 0.5);
        fxUsed++;
      } else if ((ta === 'block' && tb === 'pig') || (ta === 'pig' && tb === 'block')) {
        const blk = ta === 'block' ? A : B;
        const pigD = ta === 'pig' ? A : B;
        const dmg = collapseDamage(speed, blk.mass, pigD.def.mass) * 3.6;
        if (dmg > 1.5) this.damagePig(pigD, dmg, imp.x, imp.y, imp.z);
        this._damageBlock(blk, collapseDamage(speed, blk.mass, pigD.def.mass) * 0.7, imp.x, imp.y, imp.z, speed);
        fxUsed++;
      } else if (ta === 'pig' && tb === 'pig') {
        const dmg = collapseDamage(speed, A.def.mass, B.def.mass) * 2.2;
        if (dmg > 1.5) { this.damagePig(A, dmg, imp.x, imp.y, imp.z); this.damagePig(B, dmg, imp.x, imp.y, imp.z); }
        fxUsed++;
      } else if ((ta === 'pig' && (tb === 'static' || tb === 'ground')) || (tb === 'pig' && (ta === 'static' || ta === 'ground'))) {
        const pigD = ta === 'pig' ? A : B;
        const dmg = collapseDamage(speed, pigD.def.mass, 8) * 3.4;
        if (dmg > 2.0) this.damagePig(pigD, dmg, imp.x, imp.y, imp.z);
        if (this.effects && speed > 5) this.effects.dustPuff(imp.x, imp.y, imp.z, 3, 0xd8cbb0, 0.7);
        fxUsed++;
      } else if (ta === 'block' || tb === 'block') {
        const blk = ta === 'block' ? A : B;
        const dmg = collapseDamage(speed, blk.mass, 10) * 0.9;
        if (dmg > 1.0) this._damageBlock(blk, dmg, imp.x, imp.y, imp.z, speed);
        if (this.effects && speed > 6) {
          this.effects.impact(imp.x, imp.y, imp.z, blk.kind, blk.matDef ? blk.matDef.debris : 0xcccccc, clamp(speed / 20, 0.2, 1));
        }
        if (this.audio && speed > 5 && this._sfxClock <= 0) {
          this.audio.impact(blk.matDef ? blk.matDef.sound : 'wood', clamp(speed / 22, 0.15, 1));
          this._sfxClock = 0.07;
        }
        fxUsed++;
      }
    }
  }

  _birdImpact(bird, other, speed, imp, allowFx) {
    if (!bird || bird.phase !== BIRD_PHASE.FLYING) return;
    bird.onImpact(speed, other);

    const massB = bird.mass;
    if (other.type === 'block') {
      const dmg = impactDamage(speed, massB, other.mass, bird.damageMult) * 1.35;
      if (dmg > 0.5) this._damageBlock(other, dmg, imp.x, imp.y, imp.z, speed);
      if (allowFx && this.effects && speed > 3) {
        this.effects.impact(imp.x, imp.y, imp.z, other.kind, other.matDef ? other.matDef.debris : 0xcccccc, clamp(speed / 20, 0.3, 1));
      }
      if (this.audio && this._sfxClock <= 0) {
        this.audio.impact(other.matDef ? other.matDef.sound : 'wood', clamp(speed / 22, 0.2, 1));
        this._sfxClock = 0.06;
      }
    } else if (other.type === 'pig') {
      const dmg = impactDamage(speed, massB, other.def.mass, bird.damageMult) * 1.9 + 8;
      this.damagePig(other, dmg, imp.x, imp.y, imp.z);
    } else if (other.type === 'static' || other.type === 'ground') {
      if (allowFx && this.effects) {
        this.effects.impact(imp.x, imp.y, imp.z, 'ground', 0xd8cbb0, clamp(speed / 20, 0.3, 1));
        this.effects.dustPuff(imp.x, imp.y, imp.z, 5, 0xd8cbb0, 0.9);
      }
      if (this.audio && this._sfxClock <= 0) { this.audio.impact('stone', clamp(speed / 24, 0.2, 1)); this._sfxClock = 0.08; }
    } else if (other.type === 'bird') {
      return;
    }
    if (this.effects && speed > 12) this.effects.addShake(clamp(speed / 90, 0.05, 0.28));
  }

  /* ------------------------------------------------------------------ */
  /* Per-frame                                                          */
  /* ------------------------------------------------------------------ */

  update(dt) {
    if (this.disposed) return;
    if (this.paused) return;
    dt = Math.min(dt, 0.05);
    this.elapsed += dt;
    this.stateTime += dt;
    if (this._sfxClock > 0) this._sfxClock -= dt;
    this.score.update(dt);

    const s = this.input.state;

    /* ---------- state machine ---------- */
    switch (this.state) {
      case STAGE_STATE.INTRO:
        if (this.stateTime > INTRO_TIME) { this.state = STAGE_STATE.READY; this.stateTime = 0; }
        break;

      case STAGE_STATE.READY:
        this.updateBirdHover();
        if (s.primaryPressed) this._beginAim();
        else if (s.secondaryPressed) {
          if (this.hoveredBird) this.swapBird(this.hoveredBird);
          else this.cycleBird(1);
        }
        this._placeHeld();
        break;

      case STAGE_STATE.AIMING:
        this._updateAim(dt);
        if (s.secondaryPressed && this.hoveredBird) this.swapBird(this.hoveredBird);
        if (s.primaryReleased) this._fire();
        else if (!s.primaryDown) {
          // gaze/dwell has no physical release: charge up, then let go
          const grace = this.input.mode === 'gaze' ? 0.95 : 0.22;
          if (this.stateTime > grace) this._fire();
        }
        break;

      case STAGE_STATE.FLIGHT: {
        this.shotClock += dt;
        if (s.secondaryPressed) this.useAbility();
        break;
      }

      case STAGE_STATE.SETTLING: {
        this.shotClock += dt;
        const calm = this.physics.maxSpeed() < CFG.SETTLE_SPEED;
        if (calm) this.settleClock += dt; else this.settleClock = 0;
        if (this.settleClock > CFG.SETTLE_TIME || this.shotClock > CFG.MAX_SHOT_TIME) {
          this._judgeShot();
        }
        break;
      }

      case STAGE_STATE.WON:
      case STAGE_STATE.LOST:
        break;
    }

    /* ---------- simulation ---------- */
    this.physics.step(dt);
    this.physics.sync();

    /* ---------- birds ---------- */
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const b = this.flying[i];
      b.update(dt);
      if (b.phase === BIRD_PHASE.GONE) {
        this.flying.splice(i, 1);
        b.dispose();
      }
    }
    if (this.current) this.current.ctrl.update(dt);
    for (let i = 0; i < this.queue.length; i++) this.queue[i].ctrl.update(dt);
    if (this.cheerers) for (let i = 0; i < this.cheerers.length; i++) this.cheerers[i].ctrl.update(dt);

    /* ---------- eggs ---------- */
    for (let i = this.eggs.length - 1; i >= 0; i--) {
      const e = this.eggs[i];
      e.update(dt);
      if (!e.alive) this.eggs.splice(i, 1);
    }

    /* ---------- queued blasts (TNT chains) ---------- */
    if (this.blastQueue.length) {
      for (let i = this.blastQueue.length - 1; i >= 0; i--) {
        const b = this.blastQueue[i];
        b.t -= dt;
        if (b.t <= 0) {
          this.blastQueue.splice(i, 1);
          if (this.effects) this.effects.explosion(b.x, b.y, b.z, b.radius, 0xff9a3c);
          if (this.audio) this.audio.explosion(true);
          this.areaEffect(b.x, b.y, b.z, b.radius, b.damage, b.force, { explosive: true });
        }
      }
    }

    /* ---------- pigs ---------- */
    this._updatePigs(dt);

    /* ---------- world ---------- */
    if (this.sling) this.sling.update(dt);
    if (this.trajectory) this.trajectory.update(dt);
    if (this.effects) this.effects.update(dt);

    /* ---------- flight -> settling ---------- */
    if (this.state === STAGE_STATE.FLIGHT) {
      const noneLeft = this.flying.length === 0 && this.eggs.length === 0 && this.blastQueue.length === 0;
      if (noneLeft || this.shotClock > CFG.MAX_SHOT_TIME) {
        this.state = STAGE_STATE.SETTLING;
        this.stateTime = 0;
        this.settleClock = 0;
        this.physics.wakeNear(this.playerPos.x, this.playerPos.y + 1, this.playerPos.z - 18, 40);
      }
    }

    /* ---------- instant win ---------- */
    if ((this.state === STAGE_STATE.FLIGHT || this.state === STAGE_STATE.SETTLING || this.state === STAGE_STATE.READY || this.state === STAGE_STATE.AIMING)
        && this.pigsAlive() === 0 && this.pigsTotal > 0) {
      this._win();
    }
  }

  _updatePigs(dt) {
    const flyingBird = this.flying.length ? this.flying[0] : null;
    for (let i = 0; i < this.pigs.length; i++) {
      const p = this.pigs[i];
      if (!p.alive) {
        if (p.deathTimer === undefined) continue;
        p.deathTimer -= dt;
        p.ctrl.update(dt);
        if (p.deathTimer <= 0) {
          p.deathTimer = undefined;
          if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
        }
        continue;
      }
      p.ctrl.update(dt);

      // fell out of the world
      if (p.body && p.body.position.y < -12) { this.killPig(p); continue; }
      if (!p.body && p.mesh.position.y < -12) { this.killPig(p); continue; }

      // watch the incoming bird
      if (flyingBird && this.state === STAGE_STATE.FLIGHT) {
        const bp = flyingBird.group.position;
        const d = bp.distanceTo(p.mesh.position);
        if (d < 26) {
          p.ctrl.lookAtPoint(bp.x, bp.y, bp.z);
          if (d < 12 && p.ctrl.state !== PIG_STATES.HURT) p.ctrl.setState(PIG_STATES.ALERT);
        }
      } else if (p.ctrl.state === PIG_STATES.ALERT && this.state !== STAGE_STATE.AIMING) {
        p.ctrl.setState(PIG_STATES.IDLE);
      }

      if (p.ctrl.wantsOink(dt) && this.audio && this.state !== STAGE_STATE.INTRO) this.audio.pigOink();
    }
  }

  _judgeShot() {
    const alive = this.pigsAlive();
    if (alive === 0) { this._win(); return; }

    if (this.lastShotKills === 0 && this.audio) {
      // pigs gloat when you miss
      let n = 0;
      for (let i = 0; i < this.pigs.length && n < 2; i++) {
        const p = this.pigs[i];
        if (p.alive) { p.ctrl.setState(PIG_STATES.CHEER); n++; }
      }
      if (n && Math.random() < 0.6) this.audio.pigLaugh();
    }
    this.lastShotKills = 0;

    if (!this.queue.length && !this.current) { this._lose(); return; }

    this.state = STAGE_STATE.READY;
    this.stateTime = 0;
    if (!this.current) this._loadNext(false);
    else this._placeHeld();
  }

  _win() {
    if (this.state === STAGE_STATE.WON) return;
    this.state = STAGE_STATE.WON;
    this.stateTime = 0;
    this.trajectory.hide();
    this.sling.setLoaded(false);

    const unused = this.queue.length;
    const summary = this.score.finish(unused);
    if (this.audio) {
      this.audio.levelWin();
      if (summary.bonus > 0) this.audio.birdBonus();
    }
    // celebrate: every bird that never got fired hops for joy
    this.cheerers = [];
    for (let k = 0; k < this.queue.length; k++) {
      const b = this.queue[k];
      _v1.copy(this.playerPos).addScaledVector(this.right, 0.4 + k * 0.34).addScaledVector(this.forward, 0.9);
      _v1.y = this.app.groundHeight ? this.app.groundHeight(_v1.x, _v1.z) : 0;
      b.cheer(_v1.x, _v1.y, _v1.z);
      this.cheerers.push(b);
    }
    if (this.current) { this.current.cheer(); this.cheerers.push(this.current); this.current = null; }
    this.queue.length = 0;

    if (this.effects) {
      for (let k = 0; k < 3; k++) {
        this.effects.starBurst(this.playerPos.x + rand(-1.2, 1.2), this.playerPos.y + 2.0 + k * 0.5, this.playerPos.z - 1.6);
      }
    }

    this.result = {
      won: true,
      score: summary.score,
      stars: summary.stars,
      bonus: summary.bonus,
      bestCombo: summary.bestCombo,
      blocks: summary.blocks,
      pigs: summary.pigs,
      shots: summary.shots,
      pigsLeft: 0,
      stageIndex: this.stageIndex,
      stageCount: this.level.stages.length,
      isLastStage: this.isLastStage,
      levelId: this.level.id,
      levelName: this.level.name,
      levelGlobalIndex: this.level.globalIndex,
      worldIndex: this.level.world,
      stageName: this.def.name,
      thresholds: this.def.stars.slice(),
      unusedBirds: unused,
    };
    if (this.app.onStageEnd) this.app.onStageEnd(this.result);
  }

  _lose() {
    if (this.state === STAGE_STATE.LOST) return;
    this.state = STAGE_STATE.LOST;
    this.stateTime = 0;
    this.trajectory.hide();
    this.sling.setLoaded(false);
    const summary = this.score.finish(0);
    if (this.audio) this.audio.levelFail();
    for (let i = 0; i < this.pigs.length; i++) {
      const p = this.pigs[i];
      if (p.alive) p.ctrl.setState(PIG_STATES.CHEER);
    }
    if (this.audio) this.audio.pigLaugh();

    this.result = {
      won: false,
      score: summary.score,
      stars: 0,
      bonus: 0,
      bestCombo: summary.bestCombo,
      blocks: summary.blocks,
      pigs: summary.pigs,
      shots: summary.shots,
      pigsLeft: this.pigsAlive(),
      stageIndex: this.stageIndex,
      stageCount: this.level.stages.length,
      isLastStage: this.isLastStage,
      levelId: this.level.id,
      levelName: this.level.name,
      levelGlobalIndex: this.level.globalIndex,
      worldIndex: this.level.world,
      stageName: this.def.name,
      thresholds: this.def.stars.slice(),
      unusedBirds: 0,
    };
    if (this.app.onStageEnd) this.app.onStageEnd(this.result);
  }

  /* ------------------------------------------------------------------ */
  /* HUD snapshot                                                       */
  /* ------------------------------------------------------------------ */

  getHud() {
    const stars = starsForScore(this.score.total, this.def.stars);
    const cur = this.current ? this.current : (this.flying.length ? this.flying[0] : null);
    const ab = this.abilityReady();
    return {
      state: this.state,
      levelName: this.level.name,
      stageName: this.def.name,
      stageIndex: this.stageIndex,
      stageCount: this.level.stages.length,
      hint: this.level.hint || '',
      score: this.score.total,
      scoreText: formatScore(this.score.total),
      stars: stars,
      thresholds: this.def.stars,
      pigsLeft: this.pigsAlive(),
      pigsTotal: this.pigsTotal,
      birdsLeft: this.birdsLeft(),
      queueIds: this.queue.map((b) => b.id),
      currentBird: this.current ? this.current.id : null,
      currentBirdName: cur ? birdDef(cur.id).name : '',
      power: this.power,
      charging: this.state === STAGE_STATE.AIMING,
      abilityName: cur ? (ABILITY[cur.abilityId] ? ABILITY[cur.abilityId].label : '') : '',
      abilityReady: !!ab,
      abilityId: cur ? cur.abilityId : null,
      combo: this.score.combo,
      multiplier: this.score.multiplier,
      hoveredBird: this.hoveredBird ? this.hoveredBird.id : null,
      shots: this.shotsFired,
      elapsed: this.elapsed,
      result: this.result,
    };
  }

  /* ------------------------------------------------------------------ */

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this._impactHandler) {
      const i = this.physics.listeners.indexOf(this._impactHandler);
      if (i >= 0) this.physics.listeners.splice(i, 1);
    }
    if (this.trajectory) this.trajectory.dispose();
    if (this.sling) this.sling.dispose(this.scene);
    for (let i = 0; i < this.flying.length; i++) this.flying[i].dispose();
    for (let i = 0; i < this.eggs.length; i++) this.eggs[i].dispose();
    for (let i = 0; i < this.queue.length; i++) this.queue[i].dispose();
    if (this.cheerers) for (let i = 0; i < this.cheerers.length; i++) this.cheerers[i].dispose();
    if (this.current) this.current.dispose();
    this.flying.length = 0; this.eggs.length = 0; this.queue.length = 0;
    this.current = null;
    if (this.builder) this.builder.dispose();
    this.blocks = []; this.pigs = []; this.statics = [];
    if (this.effects) this.effects.clear();
  }
}

