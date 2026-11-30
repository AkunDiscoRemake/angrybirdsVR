/* ============================================================
   Input.js — one unified pointer for three very different setups

   1. WebXR controller (Oculus Go / 3DoF and Quest / 6DoF).
      * trigger  -> select  (grab / pull / fire / activate UI)
      * touchpad -> squeeze (snap turn, ability, back)
      * the raw XRGamepad is polled too, because "touched" (as
        opposed to "pressed") is what makes swipe-turn work.
   2. Gaze + dwell, for headsets with no controller at all.
   3. Desktop mouse + keyboard, the testing/development mode.

   Everything downstream reads the same `state` object.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';
import { colorize, toonVertexColor, basic } from './Materials.js';
import { CFG } from './Config.js';
import { TAU, clamp, nowMs } from './Util.js';

const SWIPE_THRESHOLD = 0.55;
const DWELL_TIME = 1.5;

/* ------------------------------------------------------------------ */
/* A tiny low-poly 3DoF controller built from primitives               */
/* ------------------------------------------------------------------ */

let controllerGeo = null;

function buildControllerGeometry() {
  if (controllerGeo) return controllerGeo;
  const list = [];
  const A = (geo, color, p, r, s) => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0, 'XYZ'));
    m.compose(new THREE.Vector3(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0), q,
      new THREE.Vector3(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1));
    geo.applyMatrix4(m);
    list.push(colorize(geo, color));
  };
  // handle, angled like the Go controller
  A(new THREE.CylinderGeometry(0.021, 0.026, 0.115, 10), 0x2b2f36, [0, -0.02, 0.055], [0.62, 0, 0]);
  A(new THREE.SphereGeometry(0.028, 10, 8), 0x2b2f36, [0, 0.014, 0.012]);
  // head / touchpad housing
  A(new THREE.SphereGeometry(0.033, 12, 9), 0x343a42, [0, 0.028, -0.006], null, [1, 0.72, 1.16]);
  A(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 12), 0x1b1e23, [0, 0.045, -0.006]);
  A(new THREE.TorusGeometry(0.019, 0.0025, 4, 14), 0x545b64, [0, 0.048, -0.006], [Math.PI / 2, 0, 0]);
  // trigger
  A(new THREE.BoxGeometry(0.017, 0.03, 0.012), 0x4a5158, [0, 0.004, -0.032], [0.3, 0, 0]);
  // back button
  A(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), 0x545b64, [0, 0.036, 0.026], [0.4, 0, 0]);
  controllerGeo = mergeGeometries(list, false);
  controllerGeo.computeBoundingSphere();
  for (let i = 0; i < list.length; i++) if (list[i] !== controllerGeo) list[i].dispose();
  return controllerGeo;
}

/* ------------------------------------------------------------------ */

export class Input {
  constructor(renderer, dom) {
    this.renderer = renderer;
    this.dom = dom || renderer.canvas;
    this.dolly = renderer.dolly;
    this.camera = renderer.camera;

    this.mode = 'mouse';           // 'controller' | 'gaze' | 'mouse'
    this.leftHanded = false;
    this.snapTurnEnabled = true;
    this.smoothTurnEnabled = false;
    this.smoothLocomotion = false;
    this.turnAmount = 0;           // radians the game should apply this frame
    this.moveAmount = 0;           // -1..1 forward locomotion request
    this.dwellEnabled = true;

    this.state = {
      ray: { origin: new THREE.Vector3(), direction: new THREE.Vector3(0, 0, -1) },
      hitPoint: new THREE.Vector3(),
      hasHit: false,
      primaryDown: false,
      primaryPressed: false,
      primaryReleased: false,
      secondaryPressed: false,
      secondaryReleased: false,
      tertiaryPressed: false,
      triggerValue: 0,
      touchpad: { x: 0, y: 0, touched: false, pressed: false, pressedEdge: false, releasedEdge: false },
      hover: null,
      hoverTime: 0,
      dwellFired: false,
      mouseNDC: new THREE.Vector2(0, 0),
      mouseInside: false,
      lookDelta: { x: 0, y: 0 },
      moveAxis: { x: 0, y: 0 },
      keys: {},
      keyEdges: {},
      wheel: 0,
      controllerConnected: false,
      handedness: 'none',
      started: false,
    };

    this.controllers = [];
    this._setupXR();
    this._setupDesktop();

    this._tmpM = new THREE.Matrix4();
    this._tmpV = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();
    this._tmpQ = new THREE.Quaternion();
    this._plane = new THREE.Plane();

    this._swipeLatch = false;
    this._touchStart = { x: 0, y: 0 };
    this._snapCooldown = 0;
    this._gazeRay = { origin: new THREE.Vector3(), direction: new THREE.Vector3() };
  }

  /* ------------------------------ XR ------------------------------ */

  _setupXR() {
    for (let i = 0; i < 2; i++) {
      const grip = this.renderer.xr.getController(i);
      grip.name = 'xrController' + i;
      this.dolly.add(grip);

      const rec = {
        index: i,
        object: grip,
        connected: false,
        handedness: 'none',
        targetRayMode: 'none',
        gamepad: null,
        inputSource: null,
        trigger: 0,
        triggerWas: false,
        combinedWas: false,
        selectDown: false,
        touchpadWas: false,
        axes: { x: 0, y: 0 },
        touched: false,
        padPressed: false,
        line: null,
        model: null,
      };

      // laser
      const lg = new THREE.BoxGeometry(0.004, 0.004, 1);
      lg.translate(0, 0, -0.5);
      const line = new THREE.Mesh(lg, basic(0x9fe8ff, { transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
      line.scale.z = 5;
      line.visible = false;
      line.renderOrder = 20;
      line.name = 'laser';
      grip.add(line);
      rec.line = line;

      // controller body
      const model = new THREE.Mesh(buildControllerGeometry(), toonVertexColor());
      model.visible = false;
      model.name = 'controllerModel';
      grip.add(model);
      rec.model = model;

      grip.addEventListener('connected', (e) => {
        rec.connected = true;
        rec.inputSource = e.data;
        rec.handedness = e.data.handedness || 'none';
        rec.targetRayMode = e.data.targetRayMode || 'none';
        rec.gamepad = e.data.gamepad || null;
        rec.line.visible = true;
        // 3DoF devices report the ray from the head; showing a hand model
        // floating at the eye is worse than showing nothing at all.
        rec.model.visible = rec.targetRayMode === 'tracked-pointer' && !!e.data.gripSpace;
        this._refreshMode();
      });
      grip.addEventListener('selectstart', () => { rec.selectDown = true; });
      grip.addEventListener('selectend', () => { rec.selectDown = false; });
      grip.addEventListener('select', () => { rec.selectFired = true; });

      grip.addEventListener('disconnected', () => {
        rec.selectDown = false;
        rec.connected = false;
        rec.inputSource = null;
        rec.gamepad = null;
        rec.line.visible = false;
        rec.model.visible = false;
        this._refreshMode();
      });

      this.controllers.push(rec);
    }

    // gaze reticle used when there is no controller at all
    const ringGeo = new THREE.RingGeometry(0.012, 0.02, 18);
    this.gazeReticle = new THREE.Mesh(ringGeo, basic(0xffffff, { transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    this.gazeReticle.renderOrder = 30;
    this.gazeReticle.visible = false;
    this.gazeReticle.frustumCulled = false;
    this.renderer.scene.add(this.gazeReticle);

    const progGeo = new THREE.RingGeometry(0.024, 0.032, 24, 1, -Math.PI / 2, 0.0001);
    this.gazeProgress = new THREE.Mesh(progGeo, basic(0xffd23f, { transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    this.gazeProgress.renderOrder = 31;
    this.gazeProgress.visible = false;
    this.gazeProgress.frustumCulled = false;
    this.renderer.scene.add(this.gazeProgress);
    this._progLast = -1;
  }

  _refreshMode() {
    const c = this.activeController();
    if (c) this.mode = 'controller';
    else if (this.renderer.isXR) this.mode = 'gaze';
    else this.mode = 'mouse';
    this.gazeReticle.visible = this.mode === 'gaze';
    this.state.controllerConnected = !!c;
    this.state.handedness = c ? c.handedness : 'none';
  }

  activeController() {
    if (!this.renderer.isXR) return null;
    let a = null, b = null;
    for (let i = 0; i < this.controllers.length; i++) {
      const c = this.controllers[i];
      if (!c.connected) continue;
      if (!a) a = c; else if (!b) b = c;
    }
    if (!a) return null;
    if (!b) return a;
    // respect the handedness preference
    const want = this.leftHanded ? 'left' : 'right';
    if (a.handedness === want) return a;
    if (b.handedness === want) return b;
    return a;
  }

  /* ------------------------------ desktop ------------------------------ */

  _setupDesktop() {
    const dom = this.dom;

    const setNDC = (ev) => {
      const r = dom.getBoundingClientRect();
      this.state.mouseNDC.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
      this.state.mouseNDC.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
      this.state.mouseInside = true;
    };

    dom.addEventListener('pointermove', (ev) => {
      setNDC(ev);
      if (this._lookDrag) {
        this.state.lookDelta.x += ev.movementX || 0;
        this.state.lookDelta.y += ev.movementY || 0;
      }
    }, false);

    dom.addEventListener('pointerdown', (ev) => {
      setNDC(ev);
      if (!this.state.started) { this.state.started = true; }
      if (this.onFirstGesture) this.onFirstGesture();
      if (ev.button === 2 || ev.button === 1) {
        this._lookDrag = true;
        this._lookButton = ev.button;
        if (dom.setPointerCapture) dom.setPointerCapture(ev.pointerId);
        ev.preventDefault();
        return;
      }
      if (ev.button === 0) {
        this._primaryDown = true;
        this._primaryEdge = true;
        if (dom.setPointerCapture) dom.setPointerCapture(ev.pointerId);
      }
    }, false);

    const up = (ev) => {
      if (ev.button === 2 || ev.button === 1) {
        this._lookDrag = false;
        return;
      }
      if (ev.button === 0) {
        if (this._primaryDown) this._primaryUpEdge = true;
        this._primaryDown = false;
      }
    };
    dom.addEventListener('pointerup', up, false);
    dom.addEventListener('pointercancel', up, false);
    window.addEventListener('blur', () => {
      this._primaryDown = false;
      this._lookDrag = false;
      this.state.keys = {};
    }, false);

    dom.addEventListener('contextmenu', (ev) => ev.preventDefault(), false);
    dom.addEventListener('wheel', (ev) => {
      this.state.wheel += ev.deltaY;
      ev.preventDefault();
    }, { passive: false });

    window.addEventListener('keydown', (ev) => {
      if (ev.repeat) { this.state.keys[ev.code] = true; return; }
      this.state.keys[ev.code] = true;
      this.state.keyEdges[ev.code] = true;
      if (this.onFirstGesture) this.onFirstGesture();
      if (ev.code === 'Space' || ev.code === 'ArrowUp' || ev.code === 'ArrowDown') ev.preventDefault();
    }, false);
    window.addEventListener('keyup', (ev) => { this.state.keys[ev.code] = false; }, false);
  }

  key(code) { return !!this.state.keys[code]; }
  keyPressed(code) { return !!this.state.keyEdges[code]; }
  consumeKey(code) { const v = !!this.state.keyEdges[code]; this.state.keyEdges[code] = false; return v; }

  /* ------------------------------ per-frame ------------------------------ */

  update(dt) {
    const s = this.state;
    s.primaryPressed = false;
    s.primaryReleased = false;
    s.secondaryPressed = false;
    s.secondaryReleased = false;
    s.tertiaryPressed = false;
    this.turnAmount = 0;
    this.moveAmount = 0;
    this._snapCooldown = Math.max(0, this._snapCooldown - dt);

    if (this.renderer.isXR) this._updateXR(dt);
    else this._updateMouse(dt);

    // clear one-frame key edges at the very end of the frame
    this._pendingKeyClear = true;
    return s;
  }

  endFrame() {
    for (const k in this.state.keyEdges) this.state.keyEdges[k] = false;
    this.state.lookDelta.x = 0;
    this.state.lookDelta.y = 0;
    this.state.wheel = 0;
  }

  _updateXR(dt) {
    const s = this.state;
    const c = this.activeController();

    if (c) {
      s.mode = this.mode = 'controller';
      c.object.updateMatrixWorld();
      s.ray.origin.setFromMatrixPosition(c.object.matrixWorld);
      s.ray.direction.set(0, 0, -1).applyQuaternion(c.object.getWorldQuaternion(this._tmpQ)).normalize();

      // --- raw gamepad polling (gives us "touched" as well as "pressed") ---
      const gp = c.inputSource && c.inputSource.gamepad ? c.inputSource.gamepad : c.gamepad;
      let padTouched = false, padPressed = false, padX = 0, padY = 0, trig = 0, trigPressed = false, extra = false;
      if (gp) {
        const b = gp.buttons;
        if (b[0]) { padPressed = !!(b[0].pressed || b[0].value > 0.5); padTouched = padPressed || !!b[0].touched || b[0].value > 0.05; }
        if (b[1]) { trig = b[1].value === undefined ? (b[1].pressed ? 1 : 0) : b[1].value; trigPressed = !!b[1].pressed || trig > 0.5; }
        if (b[2]) extra = !!b[2].pressed || b[2].value > 0.5;
        const ax = gp.axes || [];
        if (ax.length >= 2) { padX = ax[0]; padY = ax[1]; }
        else if (ax.length === 1) { padX = ax[0]; }
        if (Math.abs(padX) < 0.06) padX = 0;
        if (Math.abs(padY) < 0.06) padY = 0;
      }

      s.triggerValue = trig;
      s.touchpad.x = padX; s.touchpad.y = padY;
      s.touchpad.touched = padTouched;
      s.touchpad.pressed = padPressed;
      s.touchpad.pressedEdge = padPressed && !c.touchpadWas;
      s.touchpad.releasedEdge = !padPressed && c.touchpadWas;
      c.touchpadWas = padPressed;
      c.triggerWas = trigPressed;

      // the XR "select" action covers screen-tap devices that have no
      // gamepad buttons at all; the trigger covers Go / Quest / Vive.
      const combined = trigPressed || !!c.selectDown;
      s.primaryDown = combined;
      if (combined && !c.combinedWas) s.primaryPressed = true;
      if (!combined && c.combinedWas) s.primaryReleased = true;
      c.combinedWas = combined;

      // touchpad press doubles as "secondary" (ability / back)
      if (s.touchpad.pressedEdge) s.secondaryPressed = true;
      if (s.touchpad.releasedEdge) s.secondaryReleased = true;
      if (extra) s.tertiaryPressed = true;

      this._handleTouchpadTurn(dt, padTouched, padX, padY);

      // laser length follows the UI hit
      if (c.line) {
        const len = s.hasHit ? clamp(s.hitPoint.distanceTo(s.ray.origin), 0.15, 12) : 5;
        c.line.scale.z = len;
        c.line.material.opacity = s.primaryDown ? 0.95 : 0.6;
      }
    } else {
      // -------- gaze --------
      s.mode = this.mode = 'gaze';
      this.renderer.headPosition(s.ray.origin);
      this.renderer.headDirection(s.ray.direction);
      s.triggerValue = 0;
      s.touchpad.touched = false; s.touchpad.pressed = false;
      s.touchpad.pressedEdge = false; s.touchpad.releasedEdge = false;

      // A screen-tap input source (targetRayMode 'screen') still fires select
      if (this._gazeSelectEdge) { s.primaryPressed = true; this._gazeSelectEdge = false; }
      if (this._gazeSelectDown) s.primaryDown = true;
      else if (s.primaryDown && !s.primaryPressed) { s.primaryReleased = true; s.primaryDown = false; }

      // dwell activation
      if (this.dwellEnabled && s.hover) {
        s.hoverTime += dt;
        if (s.hoverTime >= DWELL_TIME && !s.dwellFired) {
          s.dwellFired = true;
          s.primaryPressed = true;
          s.primaryDown = true;
          s.primaryReleased = true;
          s.primaryDown = false;
          if (this.onDwellFire) this.onDwellFire(s.hover);
        }
      } else {
        s.hoverTime = 0;
        s.dwellFired = false;
      }

      if (this.gazeReticle) {
        this.gazeReticle.visible = true;
        const d = s.hasHit ? clamp(s.hitPoint.distanceTo(s.ray.origin), 0.4, 40) : 3;
        this.gazeReticle.position.copy(s.ray.origin).addScaledVector(s.ray.direction, d);
        this.gazeReticle.lookAt(s.ray.origin);
        const sc = d * 0.9;
        this.gazeReticle.scale.setScalar(sc);
        const showProg = this.dwellEnabled && s.hover && s.hoverTime > 0.05;
        this.gazeProgress.visible = showProg;
        if (showProg) {
          this.gazeProgress.position.copy(this.gazeReticle.position);
          this.gazeProgress.quaternion.copy(this.gazeReticle.quaternion);
          this.gazeProgress.scale.setScalar(sc);
          const k = clamp(s.hoverTime / DWELL_TIME, 0, 1);
          if (Math.abs(k - this._progLast) > 0.02) {
            this._progLast = k;
            this.gazeProgress.geometry.dispose();
            this.gazeProgress.geometry = new THREE.RingGeometry(0.024, 0.032, 24, 1, -Math.PI / 2, Math.max(0.0001, k * TAU));
          }
        }
      }
    }

    if (!c && this.gazeReticle) this.gazeReticle.visible = this.mode === 'gaze';
    if (c && this.gazeReticle) { this.gazeReticle.visible = false; this.gazeProgress.visible = false; }
  }

  _handleTouchpadTurn(dt, touched, x, y) {
    // smooth forward locomotion (off by default — comfort)
    if (this.smoothLocomotion && touched && Math.abs(y) > 0.25) {
      this.moveAmount = -y;
    }
    if (this.smoothTurnEnabled && touched && Math.abs(x) > 0.25) {
      this.turnAmount = -x * 1.9 * dt;
      this._swipeLatch = true;
      return;
    }
    if (!this.snapTurnEnabled) return;

    if (!touched) { this._swipeLatch = false; return; }
    if (!this._touchLatchWas) {
      this._touchStart.x = x; this._touchStart.y = y;
      this._touchLatchWas = true;
      this._swipeLatch = false;
    }
    if (this._swipeLatch || this._snapCooldown > 0) return;
    const dx = x - this._touchStart.x;
    const dy = y - this._touchStart.y;
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
      this.turnAmount = dx < 0 ? Math.PI / 6 : -Math.PI / 6;   // swipe left -> turn left
      this._snapCooldown = 0.28;
      this._swipeLatch = true;
      this._touchStart.x = x; this._touchStart.y = y;
    } else if (dy > SWIPE_THRESHOLD * 1.1 && Math.abs(dy) > Math.abs(dx)) {
      // swipe forward on the pad = small hop forward (optional locomotion)
      if (this.smoothLocomotion) { this.moveAmount = 0.6; this._snapCooldown = 0.3; this._swipeLatch = true; }
    }
  }

  _updateMouse(dt) {
    const s = this.state;
    s.mode = this.mode = 'mouse';

    // ray from the camera through the cursor
    this.camera.updateMatrixWorld();
    s.ray.origin.setFromMatrixPosition(this.camera.matrixWorld);
    this._tmpV2.set(s.mouseNDC.x, s.mouseNDC.y, 0.5).unproject(this.camera).sub(s.ray.origin).normalize();
    s.ray.direction.copy(this._tmpV2);

    s.primaryDown = !!this._primaryDown;
    if (this._primaryEdge) { s.primaryPressed = true; this._primaryEdge = false; }
    if (this._primaryUpEdge) { s.primaryReleased = true; this._primaryUpEdge = false; }

    // keyboard look (WASD looks, Shift+WASD walks — the two never fight)
    const k = s.keys;
    const shifting = !!(k['ShiftLeft'] || k['ShiftRight']);
    let lx = 0, ly = 0, mx = 0, my = 0;
    if (k['KeyA'] || k['ArrowLeft']) { if (shifting) mx -= 1; else lx -= 1; }
    if (k['KeyD'] || k['ArrowRight']) { if (shifting) mx += 1; else lx += 1; }
    if (k['KeyW'] || k['ArrowUp']) { if (shifting) my -= 1; else ly -= 1; }
    if (k['KeyS'] || k['ArrowDown']) { if (shifting) my += 1; else ly += 1; }
    if (k['KeyQ']) lx -= 1.6;
    if (k['KeyE']) lx += 1.6;
    if (!this._lookDrag) {
      s.lookDelta.x += lx * 135 * dt;
      s.lookDelta.y += ly * 95 * dt;
    }
    this.moveAmount = my;
    this._strafe = mx;

    // Space is the ability key on desktop, never a click
    if (k['Space'] && !s._spaceWas) s.secondaryPressed = true;
    s._spaceWas = !!k['Space'];
    if (k['Escape'] && !s._escWas) s.tertiaryPressed = true;
    s._escWas = !!k['Escape'];

    s.triggerValue = s.primaryDown ? 1 : 0;
    s.touchpad.touched = false; s.touchpad.pressed = false;
    s.touchpad.pressedEdge = false; s.touchpad.releasedEdge = false;
  }

  get strafe() { return this._strafe || 0; }

  /* ------------------------------ helpers ------------------------------ */

  /** Set by the UI layer every frame so gaze/trigger know what is targeted. */
  setHover(obj) {
    const s = this.state;
    if (obj !== s.hover) {
      s.hover = obj;
      s.hoverTime = 0;
      s.dwellFired = false;
      if (obj && this.onHover) this.onHover(obj);
    }
  }

  setHit(point, has) {
    this.state.hasHit = !!has;
    if (has) this.state.hitPoint.copy(point);
  }

  notifyGazeSelect(down) {
    if (down && !this._gazeSelectDown) this._gazeSelectEdge = true;
    this._gazeSelectDown = down;
  }

  dispose() {
    for (let i = 0; i < this.controllers.length; i++) {
      const c = this.controllers[i];
      this.dolly.remove(c.object);
    }
    if (this.gazeReticle) { this.gazeReticle.geometry.dispose(); this.renderer.scene.remove(this.gazeReticle); }
    if (this.gazeProgress) { this.gazeProgress.geometry.dispose(); this.renderer.scene.remove(this.gazeProgress); }
  }
}

export function disposeControllerGeometry() {
  if (controllerGeo) { controllerGeo.dispose(); controllerGeo = null; }
}

export { DWELL_TIME, SWIPE_THRESHOLD, nowMs };
