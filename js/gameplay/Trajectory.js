/* ============================================================
   Trajectory.js — the dotted aim-preview arc.

   Purely analytic (p0 + v*t + ½g t²), so it costs nothing on a
   mobile GPU: one THREE.Points draw call, no per-frame raycasts.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { CFG } from '../core/Config.js';
import { particleDot } from '../core/Textures.js';
import { clamp } from '../core/Util.js';

const DEFAULT_DOTS = CFG.TRAJECTORY_DOTS;

export class Trajectory {
  constructor(scene, capacity) {
    this.capacity = capacity || DEFAULT_DOTS;
    this.count = 0;
    this.visibleCount = 0;
    this.time = 0;
    this.enabled = true;

    const n = this.capacity;
    this.positions = new Float32Array(n * 3);
    this.colors = new Float32Array(n * 3);

    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.colors, 3);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('color', this.colAttr);
    geo.setDrawRange(0, 0);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -20), 200);
    this.geometry = geo;

    const map = particleDot();
    this.map = map;
    this.material = new THREE.PointsMaterial({
      size: 0.135,
      sizeAttenuation: true,
      map: map,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      fog: false,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.name = 'trajectory';
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    this.points.visible = false;
    scene.add(this.points);

    this._color = new THREE.Color(0xffffff);
    this._gravity = -CFG.GRAVITY;   // signed: Config stores the magnitude
  }

  setGravity(g) { this._gravity = g; }

  setEnabled(v) {
    this.enabled = !!v;
    if (!this.enabled) this.hide();
  }

  /**
   * Draw the predicted arc for a launch.
   * @param {THREE.Vector3} origin  launch point (world)
   * @param {THREE.Vector3} velocity launch velocity (world, m/s)
   * @param {object} opts {seconds, fraction, color, size}
   */
  show(origin, velocity, opts = {}) {
    if (!this.enabled) { this.hide(); return; }
    const total = opts.seconds === undefined ? CFG.TRAJECTORY_SECONDS : opts.seconds;
    const frac = opts.fraction === undefined ? CFG.TRAJECTORY_FRACTION : opts.fraction;
    const span = total * frac;
    const n = this.capacity;
    const g = this._gravity;
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const vx = velocity.x, vy = velocity.y, vz = velocity.z;

    this._color.set(opts.color === undefined ? 0xffffff : opts.color);
    const cr = this._color.r, cg = this._color.g, cb = this._color.b;

    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * span;
      const j = i * 3;
      this.positions[j] = ox + vx * t;
      this.positions[j + 1] = oy + vy * t + 0.5 * g * t * t;
      this.positions[j + 2] = oz + vz * t;
      // fade toward the end of the arc
      const f = 1 - i / (n - 1);
      const a = clamp(f * f * 1.25, 0.06, 1);
      this.colors[j] = cr * a;
      this.colors[j + 1] = cg * a;
      this.colors[j + 2] = cb * a;
    }
    this.count = n;
    this.visibleCount = n;
    this.geometry.setDrawRange(0, n);
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.points.visible = true;
    this.material.size = opts.size === undefined ? 0.135 : opts.size;
  }

  /** Reveal the arc progressively while the player charges the pull. */
  setReveal(fraction01) {
    const f = clamp(fraction01, 0, 1);
    this.visibleCount = Math.max(0, Math.round(this.count * f));
    this.geometry.setDrawRange(0, this.visibleCount);
  }

  hide() {
    this.count = 0;
    this.visibleCount = 0;
    this.geometry.setDrawRange(0, 0);
    this.points.visible = false;
  }

  update(dt) {
    this.time += dt;
    if (!this.points.visible) return;
    // gentle breathing so the arc reads as "live" without extra geometry
    const p = 0.9 + 0.1 * Math.sin(this.time * 5.2);
    this.material.opacity = 0.95 * p;
  }

  dispose() {
    if (this.points.parent) this.points.parent.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}
