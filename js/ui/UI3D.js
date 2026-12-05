/* ============================================================
   UI3D.js — the whole interface lives in the 3D world.

   Every screen is a canvas-textured quad. Buttons are rectangles
   in canvas space, so one mesh can hold a whole menu and a single
   raycast resolves the hover/click target. The exact same code
   path drives a VR controller laser, a gaze reticle and the
   desktop mouse cursor, which is why menus feel identical in a
   headset and in a browser tab.

   Canvas sizes are always powers of two so mipmapping works on
   WebGL1 (Oculus Go).
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import { makeCanvas, rrPath, drawText, fitText, UI_FONT, clamp, clamp01, lerp, damp, easeOutBack, easeOutCubic, cssColor, TAU } from '../core/Util.js';
import { drawStar } from '../core/Textures.js';

/* ------------------------------------------------------------------ */
/* Palette                                                             */
/* ------------------------------------------------------------------ */

export const UI = {
  ink: '#16222e',
  ink2: '#22384c',
  panel: '#1d2f3f',
  panelTop: '#2a4358',
  panelEdge: '#0e1a24',
  paper: '#fdf6e3',
  text: '#ffffff',
  muted: 'rgba(255,255,255,.62)',
  gold: '#ffd23f',
  goldDark: '#c78f10',
  green: '#3ddc84',
  greenDark: '#1c8a4e',
  red: '#ff5a4d',
  redDark: '#b32d22',
  blue: '#4aa8ee',
  blueDark: '#22689c',
  purple: '#9b6ad8',
};

export const BTN_STYLE = {
  primary: { top: '#5ce89a', bot: '#22a75f', edge: '#12663a', text: '#08240f', shadow: '#0c4d29' },
  danger:  { top: '#ff8177', bot: '#d63a2c', edge: '#8f2016', text: '#2b0a06', shadow: '#6d170f' },
  gold:    { top: '#ffe585', bot: '#f5a623', edge: '#a86c07', text: '#3a2402', shadow: '#7d5106' },
  blue:    { top: '#7cc6f7', bot: '#2f80c8', edge: '#1b4f7e', text: '#06202f', shadow: '#173f63' },
  purple:  { top: '#c39bf0', bot: '#7a4fc0', edge: '#4c2c7d', text: '#1a0b2e', shadow: '#3d2264' },
  ghost:   { top: 'rgba(255,255,255,.14)', bot: 'rgba(255,255,255,.05)', edge: 'rgba(255,255,255,.26)', text: '#ffffff', shadow: 'rgba(0,0,0,.4)' },
  dark:    { top: '#3c5165', bot: '#22384c', edge: '#101c26', text: '#eaf4ff', shadow: '#0b141c' },
  disabled:{ top: '#4a5560', bot: '#39434d', edge: '#262d34', text: 'rgba(255,255,255,.4)', shadow: '#1d2329' },
};

/* ------------------------------------------------------------------ */
/* Widget painters                                                     */
/* ------------------------------------------------------------------ */

export function panelBg(ctx, W, H, opts = {}) {
  const r = opts.radius === undefined ? 46 : opts.radius;
  const pad = opts.pad || 0;
  ctx.clearRect(0, 0, W, H);

  // outer shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.5)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  rrPath(ctx, pad + 6, pad + 6, W - pad * 2 - 12, H - pad * 2 - 12, r);
  ctx.fillStyle = UI.panelEdge;
  ctx.fill();
  ctx.restore();

  // body gradient
  const g = ctx.createLinearGradient(0, pad, 0, H - pad);
  g.addColorStop(0, opts.top || UI.panelTop);
  g.addColorStop(1, opts.bottom || UI.panel);
  rrPath(ctx, pad + 6, pad + 6, W - pad * 2 - 12, H - pad * 2 - 12, r);
  ctx.fillStyle = g;
  ctx.fill();

  // top gloss
  ctx.save();
  rrPath(ctx, pad + 6, pad + 6, W - pad * 2 - 12, H - pad * 2 - 12, r);
  ctx.clip();
  const gg = ctx.createLinearGradient(0, pad, 0, H * 0.55);
  gg.addColorStop(0, 'rgba(255,255,255,.17)');
  gg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gg;
  ctx.fillRect(pad, pad, W - pad * 2, H * 0.6);
  if (opts.tint) {
    ctx.globalAlpha = opts.tintAlpha === undefined ? 0.16 : opts.tintAlpha;
    ctx.fillStyle = opts.tint;
    ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // border
  rrPath(ctx, pad + 6, pad + 6, W - pad * 2 - 12, H - pad * 2 - 12, r);
  ctx.strokeStyle = opts.border || 'rgba(255,255,255,.2)';
  ctx.lineWidth = opts.borderWidth || 5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 2;
  rrPath(ctx, pad + 11, pad + 11, W - pad * 2 - 22, H - pad * 2 - 22, r - 5);
  ctx.stroke();
}

export function header(ctx, W, text, opts = {}) {
  const y = opts.y === undefined ? 74 : opts.y;
  const size = opts.size || 56;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = '900 ' + size + 'px ' + UI_FONT;
  ctx.strokeStyle = 'rgba(0,0,0,.55)';
  ctx.lineWidth = size * 0.16;
  ctx.strokeText(text, W / 2, y);
  const g = ctx.createLinearGradient(0, y - size * 0.6, 0, y + size * 0.6);
  g.addColorStop(0, opts.top || '#ffffff');
  g.addColorStop(1, opts.bottom || UI.gold);
  ctx.fillStyle = g;
  ctx.fillText(text, W / 2, y);
}

export function button(ctx, b, state) {
  const st = BTN_STYLE[b.enabled === false ? 'disabled' : (b.style || 'primary')] || BTN_STYLE.primary;
  const x = b.x, y = b.y, w = b.w, h = b.h;
  const r = b.radius === undefined ? Math.min(h * 0.4, 30) : b.radius;
  const hover = !!state.hover;
  const press = !!state.pressed;
  const lift = press ? 0 : hover ? 3 : 5;

  ctx.save();
  if (b.alpha !== undefined) ctx.globalAlpha = b.alpha;

  // drop shadow / 3D edge
  rrPath(ctx, x, y + lift, w, h, r);
  ctx.fillStyle = st.shadow;
  ctx.fill();

  // face
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, hover ? lighten(st.top, 0.12) : st.top);
  g.addColorStop(1, hover ? lighten(st.bot, 0.12) : st.bot);
  rrPath(ctx, x, y + (press ? lift : 0), w, h, r);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = st.edge;
  ctx.lineWidth = b.borderWidth || 3;
  ctx.stroke();

  // gloss
  ctx.save();
  rrPath(ctx, x, y + (press ? lift : 0), w, h, r);
  ctx.clip();
  const gg = ctx.createLinearGradient(0, y, 0, y + h * 0.55);
  gg.addColorStop(0, 'rgba(255,255,255,.34)');
  gg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gg;
  ctx.fillRect(x, y, w, h * 0.55);
  ctx.restore();

  // label
  if (b.label) {
    const size = fitText(ctx, b.label, w - (b.padX === undefined ? 26 : b.padX) * 2, b.size || Math.round(h * 0.42), b.weight || 900);
    const tx = x + w / 2 + (b.iconShift || 0);
    const ty = y + h / 2 + (press ? lift : 0) + (b.sub ? -h * 0.12 : 0);
    drawText(ctx, b.label, tx, ty, {
      size: size, fill: st.text, outline: 'rgba(0,0,0,.28)', outlineWidth: Math.max(2, size * 0.09),
      weight: b.weight || 900,
    });
    if (b.sub) {
      drawText(ctx, b.sub, tx, ty + h * 0.28, {
        size: Math.round(h * 0.19), fill: 'rgba(0,0,0,.5)', weight: 700,
      });
    }
  }

  if (hover && b.enabled !== false) {
    rrPath(ctx, x - 3, y - 3 + (press ? lift : 0), w + 6, h + 6, r + 3);
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}

export function chip(ctx, x, y, w, h, text, opts = {}) {
  const r = h / 2;
  rrPath(ctx, x, y, w, h, r);
  ctx.fillStyle = opts.fill || 'rgba(0,0,0,.32)';
  ctx.fill();
  if (opts.edge) { ctx.strokeStyle = opts.edge; ctx.lineWidth = 2.5; ctx.stroke(); }
  drawText(ctx, text, x + w / 2, y + h / 2 + 1, {
    size: opts.size || Math.round(h * 0.52), fill: opts.color || '#fff', weight: 900,
  });
}

export function progressBar(ctx, x, y, w, h, value, opts = {}) {
  const r = h / 2;
  rrPath(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.22)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const v = clamp01(value);
  if (v > 0.001) {
    ctx.save();
    rrPath(ctx, x, y, w, h, r);
    ctx.clip();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, opts.top || '#ffe585');
    g.addColorStop(1, opts.bottom || '#f5a623');
    ctx.fillStyle = g;
    ctx.fillRect(x + 2, y + 2, Math.max(h, w * v) - 4, h - 4);
    ctx.restore();
  }
  if (opts.ticks) {
    for (let i = 0; i < opts.ticks.length; i++) {
      const tx = x + w * clamp01(opts.ticks[i]);
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.fillRect(tx - 1.5, y - 3, 3, h + 6);
    }
  }
}

export function starRow(ctx, cx, cy, size, earned, total, opts = {}) {
  const gap = size * 2.35;
  const startX = cx - ((total - 1) * gap) / 2;
  for (let i = 0; i < total; i++) {
    const x = startX + i * gap;
    let s = size;
    if (opts.anim !== undefined && i < opts.anim) {
      const k = clamp01((opts.anim - i) * 2.2);
      s = size * (0.4 + easeOutBack(k) * 0.6);
    }
    const on = i < earned;
    if (on) {
      ctx.save();
      ctx.shadowColor = 'rgba(255,210,63,.85)';
      ctx.shadowBlur = size * 0.7;
      drawStar(ctx, x, cy, s, '#ffd23f', '#a8760a', s * 0.18);
      ctx.restore();
      drawStar(ctx, x, cy, s, '#ffe585', '#c78f10', s * 0.16);
      // highlight
      ctx.save();
      ctx.globalAlpha = 0.55;
      drawStar(ctx, x - s * 0.16, cy - s * 0.18, s * 0.42, '#fff8d0', null);
      ctx.restore();
    } else {
      drawStar(ctx, x, cy, s, 'rgba(255,255,255,.1)', 'rgba(255,255,255,.34)', s * 0.15);
    }
  }
}

export function sectionTitle(ctx, x, y, text, opts = {}) {
  drawText(ctx, text.toUpperCase(), x, y, {
    size: opts.size || 22, fill: opts.color || UI.gold, weight: 900,
    align: opts.align || 'left', outline: 'rgba(0,0,0,.4)', outlineWidth: 3,
  });
  if (opts.rule !== false) {
    const w = opts.width || 200;
    const x0 = opts.align === 'center' ? x - w / 2 : x;
    const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, 'rgba(255,210,63,.55)');
    g.addColorStop(1, 'rgba(255,210,63,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y + (opts.size || 22) * 0.75, w, 3);
  }
}

export function lighten(css, amt) {
  // accepts #rrggbb
  const m = /^#?([0-9a-f]{6})$/i.exec(css);
  if (!m) return css;
  const v = parseInt(m[1], 16);
  const r = clamp(Math.round(((v >> 16) & 255) + 255 * amt), 0, 255);
  const g = clamp(Math.round(((v >> 8) & 255) + 255 * amt), 0, 255);
  const b2 = clamp(Math.round((v & 255) + 255 * amt), 0, 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b2).toString(16).slice(1);
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

let _panelSeq = 0;

export class Panel {
  constructor(opts) {
    this.id = opts.id || ('panel' + (++_panelSeq));
    this.canvasW = opts.canvas[0];
    this.canvasH = opts.canvas[1];
    this.worldW = opts.world ? opts.world[0] : this.canvasW / 460;
    this.worldH = opts.world ? opts.world[1] : this.worldW * (this.canvasH / this.canvasW);

    this.canvas = makeCanvas(this.canvasW, this.canvasH);
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.needsUpdate = true;

    this.material = new THREE.MeshBasicMaterial({
      map: this.texture, transparent: true, depthWrite: false, depthTest: opts.depthTest === undefined ? true : opts.depthTest,
      side: THREE.FrontSide, toneMapped: false, opacity: 1, fog: false,
    });
    this.geometry = new THREE.PlaneGeometry(this.worldW, this.worldH);
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = this.id;
    this.mesh.renderOrder = opts.renderOrder === undefined ? 60 : opts.renderOrder;
    this.mesh.userData.panel = this;
    this.mesh.frustumCulled = false;

    this.position = new THREE.Vector3(opts.x || 0, opts.y || 0, opts.z || -2);
    this.mesh.position.copy(this.position);
    if (opts.rx || opts.ry || opts.rz) this.mesh.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);

    this.buttons = [];
    this.hoverButton = null;
    this.visible = false;
    this.interactive = true;
    this.dirty = true;
    this.anim = 0;            // 0..1 entrance animation
    this.animTarget = 0;
    this.billboard = !!opts.billboard;
    this.draw = opts.draw || null;
    this.state = opts.state || {};
    this.flash = 0;
    this.flashButton = null;
    this.group = null;
  }

  setButtons(list) {
    this.buttons = list || [];
    this.dirty = true;
  }

  buttonAt(cx, cy) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (b.enabled === false || b.hidden) continue;
      if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) return b;
    }
    return null;
  }

  show() {
    if (this.visible) return;
    this.visible = true;
    this.mesh.visible = true;
    this.animTarget = 1;
    this.dirty = true;
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.animTarget = 0;
    this.hoverButton = null;
  }

  markDirty() { this.dirty = true; }

  redraw() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvasW, this.canvasH);
    if (this.draw) this.draw(ctx, this.canvasW, this.canvasH, this);
    for (let i = 0; i < this.buttons.length; i++) {
      const b = this.buttons[i];
      if (b.hidden || b.noDraw) continue;
      button(ctx, b, { hover: this.hoverButton === b, pressed: this.flashButton === b && this.flash > 0 });
    }
    this.texture.needsUpdate = true;
    this.dirty = false;
  }

  update(dt, headPos) {
    if (this.flash > 0) { this.flash -= dt * 6; if (this.flash <= 0) { this.flash = 0; this.flashButton = null; this.dirty = true; } }
    const before = this.anim;
    this.anim = damp(this.anim, this.animTarget, 13, dt);
    if (!this.visible && this.anim < 0.01) { this.mesh.visible = false; this.anim = 0; }
    else this.mesh.visible = true;

    if (Math.abs(this.anim - before) > 0.0002 || this.anim < 0.999) {
      const k = clamp01(this.anim);
      const s = this.animTarget === 1 ? (0.84 + 0.16 * easeOutBack(k)) : (0.9 + 0.1 * k);
      this.mesh.scale.setScalar(s);
      this.material.opacity = clamp01(k * 1.35);
      this.mesh.position.y = this.position.y + (1 - easeOutCubic(k)) * -0.07;
    } else {
      this.mesh.position.y = this.position.y;
      this.mesh.scale.setScalar(1);
      this.material.opacity = 1;
    }
    if (this.billboard && headPos) {
      this.mesh.lookAt(headPos.x, this.mesh.position.y, headPos.z);
    }
    if (this.dirty && this.visible) this.redraw();
  }

  /** uv (0..1) from the raycaster -> canvas pixels */
  uvToCanvas(uv, out) {
    out.x = uv.x * this.canvasW;
    out.y = (1 - uv.y) * this.canvasH;
    return out;
  }

  dispose() {
    if (this.group) this.group.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

/* ------------------------------------------------------------------ */
/* Manager                                                             */
/* ------------------------------------------------------------------ */

export class UIManager {
  constructor(scene, renderer, input) {
    this.scene = scene;
    this.renderer = renderer;
    this.input = input;
    this.group = new THREE.Group();
    this.group.name = 'ui';
    scene.add(this.group);

    this.panels = [];
    this.stack = [];
    this.current = null;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 60;
    this._uv = { x: 0, y: 0 };
    this._targets = [];
    this._headPos = new THREE.Vector3();
    this.onActivate = null;
    this.onBack = null;
    this.onHoverChange = null;
    this.blockWorldInteraction = false;
    this.enabled = true;
  }

  add(panel) {
    panel.group = this.group;
    this.group.add(panel.mesh);
    this.panels.push(panel);
    return panel;
  }

  remove(panel) {
    const i = this.panels.indexOf(panel);
    if (i >= 0) this.panels.splice(i, 1);
    panel.dispose();
  }

  /** Show one panel (optionally as a modal on top of the stack). */
  show(panel, opts = {}) {
    if (opts.exclusive !== false) this.hideAll();
    panel.show();
    this.current = panel;
    if (this.stack.indexOf(panel) < 0) this.stack.push(panel);
    this.blockWorldInteraction = !!panel.visible;
    return panel;
  }

  hide(panel) {
    panel.hide();
    const i = this.stack.indexOf(panel);
    if (i >= 0) this.stack.splice(i, 1);
    this.current = this.stack.length ? this.stack[this.stack.length - 1] : null;
    this.blockWorldInteraction = this.stack.length > 0;
  }

  hideAll() {
    for (let i = 0; i < this.panels.length; i++) this.panels[i].hide();
    this.stack.length = 0;
    this.current = null;
    this.blockWorldInteraction = false;
    this.input.setHover(null);
  }

  anyVisible() {
    for (let i = 0; i < this.panels.length; i++) if (this.panels[i].visible) return true;
    return false;
  }

  update(dt) {
    // billboard targets need a true world-space head position, which the XR
    // ArrayCamera does not expose through .position — go via the renderer.
    const camPos = this.renderer.headPosition(this._headPos);
    for (let i = 0; i < this.panels.length; i++) this.panels[i].update(dt, camPos);

    if (!this.enabled) { this.input.setHover(null); return null; }

    // gather visible + interactive panels
    this._targets.length = 0;
    for (let i = 0; i < this.panels.length; i++) {
      const p = this.panels[i];
      if (p.mesh.visible && p.interactive && p.anim > 0.55) this._targets.push(p.mesh);
    }

    const st = this.input.state;
    let hitButton = null, hitPanel = null;

    if (this._targets.length) {
      this.raycaster.set(st.ray.origin, st.ray.direction);
      const hits = this.raycaster.intersectObjects(this._targets, false);
      if (hits.length) {
        const h = hits[0];
        const panel = h.object.userData.panel;
        if (panel && h.uv) {
          panel.uvToCanvas(h.uv, this._uv);
          hitButton = panel.buttonAt(this._uv.x, this._uv.y);
          hitPanel = panel;
          this.input.setHit(h.point, true);
        }
      }
    }

    // hover bookkeeping
    for (let i = 0; i < this.panels.length; i++) {
      const p = this.panels[i];
      const b = p === hitPanel ? hitButton : null;
      if (p.hoverButton !== b) {
        p.hoverButton = b;
        p.dirty = true;
        if (b && this.onHoverChange) this.onHoverChange(b, p);
      }
    }
    this.input.setHover(hitButton);
    // activation
    if (hitButton && st.primaryPressed) {
      hitPanel.flash = 1;
      hitPanel.flashButton = hitButton;
      hitPanel.dirty = true;
      if (this.onActivate) this.onActivate(hitButton, hitPanel);
      st.primaryPressed = false;
      st.primaryDown = false;
      return hitButton;
    }
    if (st.secondaryPressed && this.onBack && this.stack.length) {
      this.onBack(this.current);
      st.secondaryPressed = false;
    }
    return null;
  }

  /** Yaw the player should face to look at a panel. */
  facingYawFor(panel) {
    const p = panel.mesh.position;
    return Math.atan2(p.x, p.z) + Math.PI;
  }

  dispose() {
    for (let i = 0; i < this.panels.length; i++) this.panels[i].dispose();
    this.panels.length = 0;
    this.scene.remove(this.group);
  }
}
