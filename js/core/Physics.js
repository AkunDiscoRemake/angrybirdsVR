/* ============================================================
   Physics.js — thin Cannon-es wrapper tuned for mobile VR.
   * SAP broadphase + aggressive sleeping keeps a collapsed
     structure almost free once it has settled.
   * Collisions are queued during the step and handed to the
     stage afterwards, so gameplay code never runs inside a
     Cannon callback.
   ============================================================ */

import * as CANNON from '../../vendor/cannon-es.js';
import { CFG, QUALITY } from './Config.js';

export const LAYER = {
  GROUND: 'ground',
  BLOCK: 'block',
  BIRD: 'bird',
  PIG: 'pig',
  STATIC: 'static',
  DEBRIS: 'debris',
};

export class Physics {
  constructor() {
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -CFG.GRAVITY, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = CFG.SOLVER_ITERATIONS;
    this.world.solver.tolerance = 0.0015;
    this.world.defaultContactMaterial.friction = 0.4;
    this.world.defaultContactMaterial.restitution = 0.12;
    this.world.defaultContactMaterial.contactEquationStiffness = 1e8;
    this.world.defaultContactMaterial.contactEquationRelaxation = 3;

    this.acc = 0;
    this.impactQueue = [];
    this.bodies = [];
    this.dynBodies = 0;

    this._makeMaterials();
    this.listeners = [];
  }

  _makeMaterials() {
    const w = this.world;
    this.mat = {
      ground: new CANNON.Material('ground'),
      block: new CANNON.Material('block'),
      bird: new CANNON.Material('bird'),
      pig: new CANNON.Material('pig'),
      glass: new CANNON.Material('glass'),
      static: new CANNON.Material('static'),
    };
    const cm = (a, b, friction, restitution, extra) => {
      const c = new CANNON.ContactMaterial(this.mat[a], this.mat[b], Object.assign({
        friction: friction, restitution: restitution,
        contactEquationStiffness: 1e8, contactEquationRelaxation: 3,
        frictionEquationStiffness: 1e8, frictionEquationRelaxation: 3,
      }, extra || {}));
      w.addContactMaterial(c);
      return c;
    };
    cm('bird', 'block', 0.28, 0.24);
    cm('bird', 'ground', 0.45, 0.28);
    cm('bird', 'pig', 0.3, 0.2);
    cm('bird', 'glass', 0.2, 0.16);
    cm('bird', 'static', 0.4, 0.3);
    cm('block', 'block', 0.52, 0.03);
    cm('block', 'ground', 0.72, 0.02);
    cm('block', 'pig', 0.5, 0.05);
    cm('block', 'glass', 0.4, 0.02);
    cm('block', 'static', 0.7, 0.02);
    cm('glass', 'glass', 0.3, 0.02);
    cm('glass', 'ground', 0.5, 0.02);
    cm('glass', 'pig', 0.4, 0.02);
    cm('pig', 'ground', 0.6, 0.1);
    cm('pig', 'pig', 0.5, 0.08);
    cm('pig', 'static', 0.6, 0.05);
    cm('ground', 'static', 0.8, 0.0);
  }

  applyQuality(key) {
    const q = QUALITY[key] || QUALITY.medium;
    this.world.solver.iterations = q.maxBodies > 200 ? 8 : 6;
    this.maxBodies = q.maxBodies;
  }

  /* ------------------------------ bodies ------------------------------ */

  add(body, opts = {}) {
    if (opts.layer) body.gameLayer = opts.layer;
    if (opts.mass > 0) {
      body.allowSleep = opts.allowSleep === undefined ? true : opts.allowSleep;
      body.sleepSpeedLimit = opts.sleepSpeedLimit === undefined ? 0.35 : opts.sleepSpeedLimit;
      body.sleepTimeLimit = opts.sleepTimeLimit === undefined ? 0.7 : opts.sleepTimeLimit;
      body.linearDamping = opts.linearDamping === undefined ? 0.02 : opts.linearDamping;
      body.angularDamping = opts.angularDamping === undefined ? 0.14 : opts.angularDamping;
      this.dynBodies++;
    }
    body.__onCollide = (e) => this._onCollide(body, e);
    body.addEventListener('collide', body.__onCollide);
    this.world.addBody(body);
    this.bodies.push(body);
    return body;
  }

  remove(body) {
    if (!body) return;
    if (body.__onCollide) body.removeEventListener('collide', body.__onCollide);
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
    if (body.mass > 0) this.dynBodies = Math.max(0, this.dynBodies - 1);
    this.world.removeBody(body);
    body.gameData = null;
  }

  _onCollide(body, e) {
    const other = e.body;
    if (!other || !other.gameData || !body.gameData) return;
    const speed = e.contact ? Math.abs(e.contact.getImpactVelocityAlongNormal()) : 0;
    if (speed < 0.55) return;
    // world-space contact point
    const c = e.contact;
    let px = 0, py = 0, pz = 0;
    if (c) {
      px = body.position.x + c.ri.x;
      py = body.position.y + c.ri.y;
      pz = body.position.z + c.ri.z;
    }
    this.impactQueue.push({
      a: body.gameData, b: other.gameData,
      speed: speed, x: px, y: py, z: pz,
      bodyA: body, bodyB: other,
    });
  }

  onImpacts(fn) { this.listeners.push(fn); }

  /* ------------------------------ stepping ----------------------------- */

  step(dt) {
    this.acc += Math.min(dt, 0.12);
    const h = CFG.FIXED_STEP;
    let steps = 0;
    while (this.acc >= h && steps < CFG.MAX_SUBSTEPS) {
      this.world.step(h);
      this.acc -= h;
      steps++;
    }
    if (steps === CFG.MAX_SUBSTEPS) this.acc = 0; // never spiral

    if (this.impactQueue.length) {
      const q = this.impactQueue;
      this.impactQueue = [];
      for (let i = 0; i < this.listeners.length; i++) this.listeners[i](q);
    }
    return steps;
  }

  /** Copy body transforms onto their render objects. */
  sync() {
    const list = this.bodies;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const gd = b.gameData;
      if (!gd || !gd.object3d) continue;
      if (b.mass === 0) continue;                    // static, never moves
      if (b.sleepState === 2) continue;              // asleep, already in place
      const o = gd.object3d;
      o.position.set(b.position.x, b.position.y, b.position.z);
      o.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    }
  }

  wakeNear(x, y, z, radius) {
    const r2 = radius * radius;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.mass <= 0) continue;
      const dx = b.position.x - x, dy = b.position.y - y, dz = b.position.z - z;
      if (dx * dx + dy * dy + dz * dz < r2 && b.sleepState !== 0) b.wakeUp();
    }
  }

  /** Average speed of every awake dynamic body — used to detect "settled". */
  kineticEnergy() {
    let e = 0;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.mass <= 0 || b.sleepState === 2) continue;
      const v = b.velocity;
      e += v.x * v.x + v.y * v.y + v.z * v.z;
      const a = b.angularVelocity;
      e += (a.x * a.x + a.y * a.y + a.z * a.z) * 0.02;
    }
    return e;
  }

  maxSpeed() {
    let m = 0;
    for (let i = 0; i < this.bodies.length; i++) {
      const b = this.bodies[i];
      if (b.mass <= 0 || b.sleepState === 2) continue;
      const s = b.velocity.lengthSquared();
      if (s > m) m = s;
    }
    return Math.sqrt(m);
  }

  raycastClosest(from, to, result) {
    const r = result || new CANNON.RaycastResult();
    r.reset();
    this.world.raycastClosest(from, to, { skipBackfaces: true, collisionFilterMask: -1 }, r);
    return r.hasHit ? r : null;
  }

  clear() {
    const list = this.bodies.slice();
    for (let i = 0; i < list.length; i++) this.remove(list[i]);
    this.bodies.length = 0;
    this.impactQueue.length = 0;
    this.dynBodies = 0;
  }

  dispose() {
    this.clear();
    this.listeners.length = 0;
  }
}

/* ------------------------------ shape helpers ------------------------------ */

export function boxShape(hx, hy, hz) { return new CANNON.Box(new CANNON.Vec3(hx, hy, hz)); }
export function sphereShape(r) { return new CANNON.Sphere(r); }
export function cylinderShape(rt, rb, h, seg) { return new CANNON.Cylinder(rt, rb, h, seg || 8); }
export function planeShape() { return new CANNON.Plane(); }

export function makeBody(opts) {
  const b = new CANNON.Body({
    mass: opts.mass || 0,
    position: new CANNON.Vec3(opts.x || 0, opts.y || 0, opts.z || 0),
    material: opts.material || null,
    type: opts.mass > 0 ? CANNON.Body.DYNAMIC : CANNON.Body.STATIC,
    linearDamping: opts.linearDamping === undefined ? 0.02 : opts.linearDamping,
    angularDamping: opts.angularDamping === undefined ? 0.14 : opts.angularDamping,
  });
  if (opts.shape) b.addShape(opts.shape);
  if (opts.quaternion) b.quaternion.set(opts.quaternion.x, opts.quaternion.y, opts.quaternion.z, opts.quaternion.w);
  if (opts.fixedRotation) { b.fixedRotation = true; b.updateMassProperties(); }
  return b;
}

export { CANNON };
