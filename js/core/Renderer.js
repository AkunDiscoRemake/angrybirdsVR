/* ============================================================
   Renderer.js — three.js renderer, XR session management, the
   player rig (dolly + camera) and the comfort vignette.

   Reference space is deliberately 'local' rather than
   'local-floor': 'local' is the only space every immersive-vr
   device must support, which keeps Oculus Go (3DoF) working.
   The rig height is then auto-calibrated on the first frame so
   the player always ends up standing on the ground plane.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { CFG, QUALITY, defaultQuality } from './Config.js';
import { matVignette } from './Materials.js';
import { clamp, nowMs } from './Util.js';

export class Renderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.qualityKey = opts.quality || defaultQuality();
    this.onQualityChange = opts.onQualityChange || null;
    this.onSessionChange = opts.onSessionChange || null;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: QUALITY[this.qualityKey].antialias,
        alpha: false,
        stencil: false,
        depth: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: false,
      });
    } catch (e) {
      throw new Error('WebGL is not available on this device/browser. ' + (e && e.message ? e.message : ''));
    }
    this.renderer = renderer;
    this.isWebGL2 = renderer.capabilities.isWebGL2;
    renderer.setClearColor(0x87ceeb, 1);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = true;
    renderer.sortObjects = true;
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    renderer.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.scene.name = 'scene';

    // dolly (locomotion) -> camera (head)
    this.dolly = new THREE.Group();
    this.dolly.name = 'dolly';
    this.scene.add(this.dolly);

    this.camera = new THREE.PerspectiveCamera(70, 1, 0.05, 600);
    this.camera.name = 'camera';
    this.camera.position.set(0, CFG.EYE_HEIGHT, 0);
    this.dolly.add(this.camera);

    this.isXR = false;
    this.session = null;
    this.vrSupported = false;
    this.calibrated = false;
    this.heightOffset = 0;
    this.floorY = 0;
    this.vignetteEnabled = true;
    this.sessionListeners = [];
    this.qualityListeners = [];

    this._buildVignette();
    this.applyQuality(this.qualityKey, true);

    this._tmpV = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();

    this._bindResize();
    this.resize();
  }

  /* ---------------- comfort vignette ---------------- */

  _buildVignette() {
    const geo = new THREE.PlaneGeometry(4.6, 4.6);
    this.vignette = new THREE.Mesh(geo, matVignette());
    this.vignette.position.set(0, 0, -1.6);
    this.vignette.renderOrder = 999;
    this.vignette.frustumCulled = false;
    this.vignette.visible = false;
    this.vignette.name = 'comfortVignette';
    this.camera.add(this.vignette);
    this.vignetteLevel = 0;
  }

  setVignette(level) {
    const l = clamp(level, 0, 1);
    this.vignetteLevel = l;
    const on = l > 0.01 && this.vignetteEnabled !== false;
    this.vignette.visible = on;
    if (on) this.vignette.material.opacity = l * 0.92;
  }

  setVignetteEnabled(on) {
    this.vignetteEnabled = !!on;
    if (!on) { this.vignette.visible = false; }
  }

  /* ---------------- quality ---------------- */

  applyQuality(key, initial) {
    if (!QUALITY[key]) key = 'medium';
    this.qualityKey = key;
    const q = QUALITY[key];
    const r = this.renderer;

    r.shadowMap.enabled = q.shadows;
    r.shadowMap.type = key === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    r.shadowMap.needsUpdate = true;

    if (!this.isXR) {
      r.setPixelRatio(Math.min(q.pixelRatio, window.devicePixelRatio || 1));
    } else {
      r.setPixelRatio(1);
    }
    // applied to the *next* XR session (the framebuffer is created at session start)
    try { r.xr.setFramebufferScaleFactor(q.xrFramebufferScale); } catch (e) { /* already presenting */ }

    this.scene.traverse((o) => {
      if (!o.isLight || !o.shadow) return;
      const want = q.shadowMapSize || 512;
      if (o.shadow.mapSize.x !== want) {
        o.shadow.mapSize.set(want, want);
        if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
      }
      // only lights that opt in ever cast shadows (the fill light never does)
      if (o.userData.canShadow) o.castShadow = q.shadows;
    });

    if (!initial) {
      for (let i = 0; i < this.qualityListeners.length; i++) this.qualityListeners[i](key);
      if (this.onQualityChange) this.onQualityChange(key);
    }
    this.resize();
  }

  /* ---------------- resize ---------------- */

  _bindResize() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize, false);
    window.addEventListener('orientationchange', this._onResize, false);
  }

  resize() {
    if (this.isXR) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const q = QUALITY[this.qualityKey];
    this.renderer.setPixelRatio(Math.min(q.pixelRatio, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // a slightly wider desktop FOV makes the mouse-drag aiming feel right
    this.camera.fov = w > h ? 62 : 74;
    this.camera.updateProjectionMatrix();
  }

  /* ---------------- XR ---------------- */

  async checkVRSupport() {
    if (!navigator.xr || !navigator.xr.isSessionSupported) {
      this.vrSupported = false;
      this.vrReason = 'This browser has no WebXR support. Try the Oculus Browser, or play in desktop mode.';
      return false;
    }
    try {
      this.vrSupported = await navigator.xr.isSessionSupported('immersive-vr');
      if (!this.vrSupported) {
        this.vrReason = 'No VR headset was detected. Desktop mode is fully playable.';
      }
    } catch (e) {
      this.vrSupported = false;
      this.vrReason = 'WebXR reported an error: ' + (e && e.message ? e.message : e);
    }
    return this.vrSupported;
  }

  async enterVR() {
    if (this.isXR) { this.exitVR(); return false; }
    if (!navigator.xr) throw new Error('WebXR unavailable');
    const q = QUALITY[this.qualityKey];
    try { this.renderer.xr.setFramebufferScaleFactor(q.xrFramebufferScale); } catch (e) { /* ignore */ }

    const sessionInit = {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'],
    };
    const session = await navigator.xr.requestSession('immersive-vr', sessionInit);
    this.session = session;
    this.renderer.xr.setSession(session);

    this.isXR = true;
    this.calibrated = false;
    document.body.classList.add('in-xr');

    // 'local' puts the origin at the head, so lift the rig to eye height
    this.camera.position.set(0, 0, 0);
    this.renderer.setPixelRatio(1);
    this._applyFloor();

    session.addEventListener('end', () => this._onSessionEnd());
    this._notifySession(true, session);
    return true;
  }

  exitVR() {
    if (this.session) {
      const s = this.session;
      this.session = null;
      if (s.end) s.end().catch(() => {});
    }
  }

  _onSessionEnd() {
    this.isXR = false;
    this.session = null;
    this.calibrated = false;
    document.body.classList.remove('in-xr');
    this.camera.position.set(0, CFG.EYE_HEIGHT, 0);
    this.camera.rotation.set(0, 0, 0);
    this._applyFloor();
    this.setVignette(0);
    this.applyQuality(this.qualityKey, true);
    this.resize();
    this._notifySession(false, null);
  }

  addSessionListener(fn) { this.sessionListeners.push(fn); }
  addQualityListener(fn) { this.qualityListeners.push(fn); }

  _notifySession(presenting, session) {
    for (let i = 0; i < this.sessionListeners.length; i++) this.sessionListeners[i](presenting, session);
    if (this.onSessionChange) this.onSessionChange(presenting, session);
  }

  /** Called once per frame; locks the floor height on the first XR frame. */
  calibrateHeight() {
    if (!this.isXR || this.calibrated) return;
    const xr = this.renderer.xr;
    if (!xr.isPresenting) return;
    const cam = xr.getCamera();
    if (!cam || !cam.matrixWorld) return;
    this._tmpV.setFromMatrixPosition(cam.matrixWorld);
    const poseY = this._tmpV.y - this.dolly.position.y;
    if (isFinite(poseY) && Math.abs(poseY) < 3) this.heightOffset = poseY;
    this._applyFloor();
    this.calibrated = true;
  }

  recalibrateHeight() {
    this.calibrated = false;
    this.heightOffset = 0;
    this._applyFloor();
    this.calibrateHeight();
  }

  /* ---------------- player placement ---------------- */

  /**
   * Height of the floor the player stands on. The rig keeps the eyes at
   * floorY + EYE_HEIGHT on desktop and honours the calibrated head pose
   * offset in XR (Oculus Go reports 'local', i.e. head-relative, space).
   */
  _applyFloor() {
    this.dolly.position.y = this.isXR
      ? this.floorY + CFG.EYE_HEIGHT - this.heightOffset
      : this.floorY;
  }

  setFloor(y) {
    this.floorY = y || 0;
    this._applyFloor();
  }

  setPlayerPosition(x, y, z) {
    this.dolly.position.x = x || 0;
    this.dolly.position.z = z || 0;
    this.setFloor(y || 0);
  }

  setPlayerYaw(yaw) { this.dolly.rotation.y = yaw || 0; }

  get playerYaw() { return this.dolly.rotation.y; }

  /* ---------------- frame helpers ---------------- */

  /** World-space position of the viewer's head. */
  headPosition(out) {
    const o = out || this._tmpV2;
    if (this.isXR) {
      const cam = this.renderer.xr.getCamera();
      if (cam && cam.matrixWorld) return o.setFromMatrixPosition(cam.matrixWorld);
    }
    return this.camera.getWorldPosition(o);
  }

  /** World-space forward direction of the viewer. */
  headDirection(out) {
    const o = out || this._tmpV2;
    if (this.isXR) {
      const cam = this.renderer.xr.getCamera();
      if (cam) return cam.getWorldDirection(o);
    }
    return this.camera.getWorldDirection(o);
  }

  render() {
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
  }

  setAnimationLoop(fn) { this.renderer.setAnimationLoop(fn); }

  get drawCalls() { return this.renderer.info.render.calls; }
  get triangles() { return this.renderer.info.render.triangles; }

  /**
   * The underlying three.js WebXRManager. Consumers (Input, Xr) talk to the
   * facade, not to the WebGLRenderer, so `xr` has to be reachable through it —
   * `renderer.xr.getController(i)` is how the controllers get parented.
   */
  get xr() { return this.renderer.xr; }
  get domElement() { return this.renderer.domElement; }
  get info() { return this.renderer.info; }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.renderer.setAnimationLoop(null);
    if (this.vignette) { this.vignette.geometry.dispose(); }
    this.renderer.dispose();
  }
}

/* ------------------------------------------------------------------ */
/* DOM "Enter VR" button                                               */
/* ------------------------------------------------------------------ */

export function createVRButton(renderer, opts = {}) {
  const el = document.getElementById('vr-button');
  if (!el) return null;
  const label = opts.label || 'ENTER VR';

  function setState(mode, text) {
    el.textContent = text;
    el.classList.remove('exit');
    el.disabled = false;
    if (mode === 'exit') el.classList.add('exit');
    if (mode === 'off') el.disabled = true;
  }

  async function refresh() {
    const ok = await renderer.checkVRSupport();
    if (ok) setState('enter', label);
    else setState('off', 'VR NOT AVAILABLE');
    if (opts.onState) opts.onState(ok, renderer.vrReason);
  }

  el.addEventListener('click', async () => {
    if (renderer.isXR) { renderer.exitVR(); return; }
    setState('wait', 'STARTING…');
    try {
      await renderer.enterVR();
      setState('exit', 'EXIT VR');
    } catch (e) {
      console.warn('[xr] session failed', e);
      setState('enter', label);
      if (opts.onError) opts.onError(e);
    }
  });

  renderer.addSessionListener((presenting) => {
    setState(presenting ? 'exit' : 'enter', presenting ? 'EXIT VR' : label);
  });

  refresh();
  return { el: el, refresh: refresh, setState: setState };
}

export { nowMs };
