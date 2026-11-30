/* ============================================================
   Xr.js — comfort locomotion for the player rig.

   Oculus Go is 3DoF, so there is no room-scale walking. Everything
   here is deliberately gentle: snap turn by default, optional smooth
   turn/strafe, ground following with damping, a hard play-volume
   clamp, and a comfort vignette that tracks how fast the world is
   moving past the player.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { CFG } from '../core/Config.js';
import { clamp, damp, TAU } from '../core/Util.js';

/** Shortest signed angle from a to b. */
function angleDelta(a, b) {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return d;
}

const WALK_SPEED = 2.1;          // m/s for smooth locomotion
const REPOSITION_SPEED = 3.4;    // m/s when the game moves you
const MAX_VIGNETTE = 0.85;

export class Locomotion {
  constructor(renderer, input, opts = {}) {
    this.renderer = renderer;
    this.input = input;
    this.dolly = renderer.dolly;

    this.groundFn = opts.ground || null;
    this.radius = opts.radius === undefined ? 9 : opts.radius;
    this.zBack = opts.zBack === undefined ? 4 : opts.zBack;      // how far behind the anchor
    this.zForward = opts.zForward === undefined ? 16 : opts.zForward; // how far toward the action
    this.comfort = opts.comfort !== false;

    this.anchor = new THREE.Vector3();
    this.anchorYaw = 0;
    this.target = new THREE.Vector3();
    this.targetYaw = 0;
    this.targetFloor = 0;
    this.moving = false;
    this.moveSpeed = 0;
    this.vignette = 0;
    this._v = new THREE.Vector3();
    this._f = new THREE.Vector3();
    this._r = new THREE.Vector3();
  }

  setGround(fn) { this.groundFn = fn || null; return this; }

  groundAt(x, z) { return this.groundFn ? this.groundFn(x, z) : 0; }

  /** The stage's default standing spot. */
  setAnchor(x, z, yaw) {
    this.anchor.set(x, this.groundAt(x, z), z);
    this.anchorYaw = yaw || 0;
    this.snapTo(x, this.groundAt(x, z), z, this.anchorYaw);
    return this;
  }

  snapTo(x, y, z, yaw) {
    this.dolly.position.set(x, 0, z);
    this.dolly.rotation.y = yaw || 0;
    this.renderer.setFloor(y);
    this.target.set(x, y, z);
    this.targetYaw = yaw || 0;
    this.targetFloor = y;
    this.moving = false;
    this.moveSpeed = 0;
    return this;
  }

  /** Glide to a spot and face a point of interest. */
  focusOn(x, z, lookX, lookY, lookZ, instant) {
    const y = this.groundAt(x, z);
    this.target.set(x, y, z);
    this.targetFloor = y;
    this.targetYaw = Math.atan2(-(lookX - x), -(lookZ - z));
    if (instant) this.snapTo(x, y, z, this.targetYaw);
    else this.moving = true;
    return this;
  }

  /**
   * The "reposition" comfort button: step toward (or back to) the action
   * so the player can see the structure without walking anywhere.
   */
  advance(metres) {
    const yaw = this.dolly.rotation.y;
    this._f.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    const p = this.dolly.position;
    const nx = p.x + this._f.x * metres;
    const nz = p.z + this._f.z * metres;
    const c = this._clamped(nx, nz);
    return this.focusOn(c.x, c.z, c.x + this._f.x * 10, p.y + 1.2, c.z + this._f.z * 10, false);
  }

  reset() {
    return this.focusOn(this.anchor.x, this.anchor.z, 
      this.anchor.x - Math.sin(this.anchorYaw) * 10, this.anchor.y + 1.4,
      this.anchor.z - Math.cos(this.anchorYaw) * 10, false);
  }

  /** Keep the player inside a comfortable volume around the anchor. */
  _clamped(x, z) {
    const ax = this.anchor.x, az = this.anchor.z;
    const yaw = this.anchorYaw;
    // forward / right in anchor space
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let dx = x - ax, dz = z - az;
    let f = dx * fx + dz * fz;
    let r = dx * rx + dz * rz;
    f = clamp(f, -this.zBack, this.zForward);
    r = clamp(r, -this.radius, this.radius);
    this._v.set(ax + fx * f + rx * r, 0, az + fz * f + rz * r);
    return this._v;
  }

  update(dt) {
    const inp = this.input;
    const s = inp ? inp.state : null;
    const dolly = this.dolly;
    let speed = 0;

    /* ---- turning ---- */
    if (s && s.turnAmount) {
      dolly.rotation.y += s.turnAmount;
      this.targetYaw = dolly.rotation.y;
      speed += Math.abs(s.turnAmount) * 3.4;
    }
    if (s && s.keyEdges) {
      if (s.keyEdges['KeyQ']) dolly.rotation.y += Math.PI / 6;
      if (s.keyEdges['KeyE']) dolly.rotation.y -= Math.PI / 6;
      this.targetYaw = dolly.rotation.y;
    }
    if (dolly.rotation.y > Math.PI) dolly.rotation.y -= Math.PI * 2;
    if (dolly.rotation.y < -Math.PI) dolly.rotation.y += Math.PI * 2;

    /* ---- manual movement ---- */
    if (s && s.moveAmount && inp.smoothLocomotion) {
      const yaw = dolly.rotation.y;
      this._f.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      const amt = s.moveAmount * WALK_SPEED * dt;
      const c = this._clamped(dolly.position.x + this._f.x * amt, dolly.position.z + this._f.z * amt);
      dolly.position.x = c.x;
      dolly.position.z = c.z;
      this.target.x = c.x; this.target.z = c.z;
      this.targetFloor = this.groundAt(c.x, c.z);
      speed += Math.abs(s.moveAmount) * WALK_SPEED;
      this.moving = false;
    }
    if (s && inp && inp.strafe) {
      const yaw = dolly.rotation.y;
      this._r.set(Math.cos(yaw), 0, -Math.sin(yaw));
      const amt = inp.strafe * WALK_SPEED * dt;
      const c = this._clamped(dolly.position.x + this._r.x * amt, dolly.position.z + this._r.z * amt);
      dolly.position.x = c.x;
      dolly.position.z = c.z;
      this.target.x = c.x; this.target.z = c.z;
      this.targetFloor = this.groundAt(c.x, c.z);
      speed += Math.abs(inp.strafe) * WALK_SPEED;
    }

    /* ---- scripted repositioning ---- */
    if (this.moving) {
      const dx = this.target.x - dolly.position.x;
      const dz = this.target.z - dolly.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 0.03) {
        dolly.position.x = this.target.x;
        dolly.position.z = this.target.z;
        this.moving = false;
      } else {
        const step = Math.min(dist, REPOSITION_SPEED * dt);
        dolly.position.x += (dx / dist) * step;
        dolly.position.z += (dz / dist) * step;
        speed += REPOSITION_SPEED * (step / Math.max(0.0001, dist)) * 0.9;
      }
    }

    /* ---- yaw glide ---- */
    const yawDiff = angleDelta(dolly.rotation.y, this.targetYaw);
    if (Math.abs(yawDiff) > 0.0015 && (this.moving || speed > 0.01)) {
      dolly.rotation.y += clamp(yawDiff, -3.2 * dt, 3.2 * dt);
      speed += Math.abs(yawDiff) * 1.4;
    }

    /* ---- ground following (damped so hills never jolt the player) ---- */
    const wantFloor = this.moving ? this.targetFloor : this.groundAt(dolly.position.x, dolly.position.z);
    const cur = this.renderer.floorY;
    const nf = damp(cur, wantFloor, 6.5, dt);
    if (Math.abs(nf - cur) > 0.0005) this.renderer.setFloor(nf);
    speed += Math.abs(nf - cur) * 2.0;

    this.moveSpeed = speed;

    /* ---- comfort vignette ---- */
    if (this.comfort && this.renderer.vignetteEnabled) {
      const want = clamp(speed * 0.42, 0, MAX_VIGNETTE);
      this.vignette = damp(this.vignette, want, CFG.COMFORT_FADE_SPEED, dt);
      if (this.vignette < 0.012) this.vignette = 0;
      this.renderer.setVignette(this.vignette);
    } else if (this.vignette !== 0) {
      this.vignette = 0;
      this.renderer.setVignette(0);
    }
  }

  get position() { return this.dolly.position; }
  get yaw() { return this.dolly.rotation.y; }

  headPosition(out) { return this.renderer.headPosition(out); }
}

export { WALK_SPEED, REPOSITION_SPEED, CFG };
