/* ============================================================
   Screens.js — every menu, panel and the in-world HUD.

   All screens are UI3D panels: one canvas-textured quad each, with
   buttons in canvas space. The same panels work with a VR controller
   laser, a gaze reticle and the desktop mouse.
   ============================================================ */

import { CFG, VERSION, QUALITY_ORDER } from '../core/Config.js';
import { Save } from '../core/Save.js';
import { clamp, clamp01, formatScore, drawText, UI_FONT } from '../core/Util.js';
import { abLogoTexture } from '../core/Textures.js';
import { Panel, panelBg, header, chip, progressBar, starRow, sectionTitle } from './UI3D.js';
import { drawBirdIcon, birdDef, BIRD_ORDER } from '../characters/Birds.js';
import { drawPigIcon, PIG_ORDER } from '../characters/Pigs.js';
import { WORLDS, LEVELS, levelsInWorld } from '../levels/Data.js';

export const SCREEN = {
  NONE: 'none',
  MAIN: 'main',
  WORLDS: 'worlds',
  LEVELS: 'levels',
  BIRDS: 'birds',
  SETTINGS: 'settings',
  HELP: 'help',
  PAUSE: 'pause',
  STAGE_CLEAR: 'stageClear',
  LEVEL_CLEAR: 'levelClear',
  FAILED: 'failed',
};

/* ------------------------------------------------------------------ */
/* Progression helpers                                                 */
/* ------------------------------------------------------------------ */

export function isLevelUnlocked(level) {
  if (level.globalIndex === 0) return true;
  const prev = LEVELS[level.globalIndex - 1];
  return Save.levelCleared(prev.id);
}

export function isWorldUnlocked(worldIdx) {
  const w = WORLDS[worldIdx];
  if (!w) return false;
  return Save.clearedCount() >= w.unlockAt;
}

export function isBirdUnlocked(id) {
  const d = birdDef(id);
  if (!d.unlock) return true;
  const list = levelsInWorld(d.unlock.world);
  const lv = list[d.unlock.level];
  return lv ? (isLevelUnlocked(lv) || Save.levelCleared(lv.id)) : true;
}

export function worldStars(worldIdx) {
  const list = levelsInWorld(worldIdx);
  let n = 0;
  for (let i = 0; i < list.length; i++) n += Save.levelStars(list[i].id);
  return n;
}

export function worldMaxStars(worldIdx) { return levelsInWorld(worldIdx).length * 3; }

export function nextUnplayedLevel() {
  for (let i = 0; i < LEVELS.length; i++) {
    if (!isLevelUnlocked(LEVELS[i])) return LEVELS[Math.max(0, i - 1)];
    if (!Save.levelCleared(LEVELS[i])) return LEVELS[i];
  }
  return LEVELS[LEVELS.length - 1];
}

/* ------------------------------------------------------------------ */

const THEME_TINT = {
  pigcity: ['#7fd0ff', '#2f7fb8'],
  islands: ['#a8ecff', '#3f9fd8'],
  jungle: ['#8ee86a', '#2c7a34'],
  mountain: ['#e6f6ff', '#7fa8c8'],
  fortress: ['#ffc27a', '#a8542a'],
  fantasy: ['#d9b3ff', '#6a3fb0'],
};

export class Screens {
  constructor(app, actions) {
    this.app = app;
    this.renderer = app.renderer;
    this.ui = app.ui;
    this.actions = actions || {};
    this.screen = SCREEN.NONE;
    this.panel = {};
    this.selectedWorld = 0;
    this.starsAnim = 0;
    this.starsEarned = 0;
    this.lastResult = null;
    this.hud = null;
    this.hudVisible = false;
    this._lastPower = -1;
    this._lastScore = -1;
    this._lastBirds = '';
    this._lastPigs = -1;
    this._lastState = '';

    this._build();
  }

  /* ---------------------------------------------------------------- */
  /* Construction                                                      */
  /* ---------------------------------------------------------------- */

  _mk(id, canvas, world, draw, opts = {}) {
    const p = new Panel(Object.assign({
      id: id,
      canvas: canvas,
      world: world,
      x: 0, y: CFG.EYE_HEIGHT, z: -2.4,
      billboard: true,
      renderOrder: 70,
      draw: (ctx, W, H, panel) => draw.call(this, ctx, W, H, panel),
    }, opts));
    this.ui.add(p);
    this.panel[id] = p;
    return p;
  }

  _build() {
    /* ---------- main menu ---------- */
    this._mk('main', [1024, 512], [2.5, 1.25], this._drawMain, { renderOrder: 80 });
    this.panel.main.setButtons([
      { id: 'play', x: 292, y: 286, w: 440, h: 100, label: 'PLAY', sub: '', style: 'primary', size: 52 },
      { id: 'scr:worlds', x: 48, y: 408, w: 176, h: 72, label: 'WORLDS', style: 'gold', size: 26 },
      { id: 'scr:birds', x: 236, y: 408, w: 176, h: 72, label: 'BIRDS', style: 'blue', size: 26 },
      { id: 'scr:settings', x: 424, y: 408, w: 176, h: 72, label: 'SETTINGS', style: 'dark', size: 24 },
      { id: 'scr:help', x: 612, y: 408, w: 176, h: 72, label: 'HOW TO PLAY', style: 'dark', size: 21 },
      { id: 'vr', x: 800, y: 408, w: 176, h: 72, label: 'ENTER VR', style: 'purple', size: 24 },
    ]);

    /* ---------- world select ---------- */
    this._mk('worlds', [1024, 512], [2.5, 1.25], this._drawWorlds);
    {
      const btns = [{ id: 'scr:main', x: 30, y: 22, w: 140, h: 52, label: 'BACK', style: 'ghost', size: 22 }];
      for (let i = 0; i < WORLDS.length; i++) {
        const col = i % 3, row = (i / 3) | 0;
        const x = 46 + col * 316, y = 92 + row * 196;
        btns.push({
          id: 'world:' + i, x: x, y: y + 92, w: 296, h: 74,
          label: 'PLAY', style: 'primary', size: 26,
        });
      }
      this.panel.worlds.setButtons(btns);
    }

    /* ---------- level select ---------- */
    this._mk('levels', [1024, 512], [2.4, 1.2], this._drawLevels);
    {
      const btns = [
        { id: 'scr:worlds', x: 30, y: 22, w: 140, h: 52, label: 'BACK', style: 'ghost', size: 22 },
        { id: 'wprev', x: 760, y: 22, w: 110, h: 52, label: '<', style: 'dark', size: 26 },
        { id: 'wnext', x: 884, y: 22, w: 110, h: 52, label: '>', style: 'dark', size: 26 },
      ];
      for (let i = 0; i < 3; i++) {
        const x = 52 + i * 320;
        btns.push({ id: 'level:' + i, x: x, y: 372, w: 288, h: 84, label: 'PLAY', style: 'primary', size: 30 });
      }
      this.panel.levels.setButtons(btns);
    }

    /* ---------- bird codex ---------- */
    this._mk('birds', [1024, 1024], [2.05, 2.05], this._drawBirds);
    {
      const btns = [{ id: 'scr:main', x: 30, y: 22, w: 150, h: 54, label: 'BACK', style: 'ghost', size: 22 }];
      for (let i = 0; i < BIRD_ORDER.length; i++) {
        const col = i % 4, row = (i / 4) | 0;
        const x = 34 + col * 244, y = 108 + row * 448;
        btns.push({ id: 'birdcard:' + i, x: x, y: y + 356, w: 224, h: 62, label: 'SELECT', style: 'blue', size: 22, noDraw: false });
      }
      btns.push({ id: 'birdtip', x: 34 + 3 * 244, y: 108 + 448 + 356, w: 224, h: 62, label: 'TIPS', style: 'dark', size: 22 });
      this.panel.birds.setButtons(btns);
    }
    this.birdCardIndex = 0;

    /* ---------- settings ---------- */
    this._mk('settings', [1024, 1024], [2.0, 2.0], this._drawSettings);
    this.panel.settings.setButtons(this._settingsButtons());

    /* ---------- help ---------- */
    this._mk('help', [1024, 1024], [2.15, 2.15], this._drawHelp);
    this.panel.help.setButtons([
      { id: 'back', x: 30, y: 22, w: 150, h: 54, label: 'BACK', style: 'ghost', size: 22 },
      { id: 'scr:settings', x: 844, y: 22, w: 150, h: 54, label: 'SETTINGS', style: 'dark', size: 20 },
    ]);

    /* ---------- pause ---------- */
    this._mk('pause', [512, 512], [1.12, 1.12], this._drawPause);
    this.panel.pause.setButtons([
      { id: 'resume', x: 76, y: 118, w: 360, h: 72, label: 'RESUME', style: 'primary', size: 30 },
      { id: 'restartStage', x: 76, y: 200, w: 360, h: 62, label: 'RESTART STAGE', style: 'gold', size: 22 },
      { id: 'restartLevel', x: 76, y: 270, w: 360, h: 62, label: 'RESTART LEVEL', style: 'dark', size: 22 },
      { id: 'reposition', x: 76, y: 340, w: 174, h: 62, label: 'REPOSITION', style: 'blue', size: 19 },
      { id: 'scr:settings', x: 262, y: 340, w: 174, h: 62, label: 'SETTINGS', style: 'dark', size: 20 },
      { id: 'quit', x: 76, y: 412, w: 360, h: 62, label: 'QUIT TO MENU', style: 'danger', size: 22 },
    ]);

    /* ---------- stage clear ---------- */
    this._mk('stageClear', [1024, 512], [2.25, 1.12], this._drawStageClear);
    this.panel.stageClear.setButtons([
      { id: 'nextStage', x: 372, y: 380, w: 300, h: 84, label: 'NEXT STAGE', style: 'primary', size: 28 },
      { id: 'retryStage', x: 60, y: 388, w: 280, h: 70, label: 'RETRY', style: 'gold', size: 26 },
      { id: 'scr:levels', x: 684, y: 388, w: 280, h: 70, label: 'LEVELS', style: 'dark', size: 26 },
    ]);

    /* ---------- level clear ---------- */
    this._mk('levelClear', [1024, 512], [2.25, 1.12], this._drawLevelClear);
    this.panel.levelClear.setButtons([
      { id: 'nextLevel', x: 372, y: 380, w: 300, h: 84, label: 'NEXT LEVEL', style: 'primary', size: 28 },
      { id: 'replayLevel', x: 60, y: 388, w: 280, h: 70, label: 'REPLAY', style: 'gold', size: 26 },
      { id: 'scr:levels', x: 684, y: 388, w: 280, h: 70, label: 'LEVELS', style: 'dark', size: 26 },
    ]);

    /* ---------- failed ---------- */
    this._mk('failed', [1024, 512], [2.2, 1.1], this._drawFailed);
    this.panel.failed.setButtons([
      { id: 'retryStage', x: 362, y: 356, w: 300, h: 88, label: 'TRY AGAIN', style: 'primary', size: 30 },
      { id: 'scr:birds', x: 60, y: 366, w: 270, h: 70, label: 'BIRDS', style: 'blue', size: 26 },
      { id: 'scr:levels', x: 694, y: 366, w: 270, h: 70, label: 'LEVELS', style: 'dark', size: 26 },
    ]);

    /* ---------- HUD (body-locked, never blocks world input) ---------- */
    this._mk('hudTop', [512, 256], [0.64, 0.32], this._drawHudTop, { billboard: false, renderOrder: 90, depthTest: false });
    this.panel.hudTop.interactive = false;

    this._mk('hudBirds', [512, 256], [0.68, 0.34], this._drawHudBirds, { billboard: false, renderOrder: 90, depthTest: false });
    this.panel.hudBirds.setButtons([
      { id: 'swap', x: 336, y: 176, w: 158, h: 62, label: 'SWAP', sub: 'bird', style: 'blue', size: 24 },
      { id: 'ability', x: 18, y: 176, w: 300, h: 62, label: 'ABILITY', style: 'gold', size: 22, hidden: true },
    ]);
    this.panel.hudBirds.interactive = true;

    this._mk('hudButtons', [512, 256], [0.40, 0.20], this._drawHudButtons, { billboard: false, renderOrder: 90, depthTest: false });
    this.panel.hudButtons.setButtons([
      { id: 'pause', x: 22, y: 30, w: 220, h: 90, label: 'PAUSE', style: 'dark', size: 30 },
      { id: 'recenter', x: 22, y: 136, w: 220, h: 90, label: 'MOVE UP', style: 'ghost', size: 24 },
      { id: 'vr', x: 268, y: 30, w: 220, h: 90, label: 'VR', style: 'purple', size: 30 },
      { id: 'reposition', x: 268, y: 136, w: 220, h: 90, label: 'BACK', style: 'ghost', size: 24 },
    ]);

    /* ---------- in-world toast (works in VR, where the DOM is hidden) ---------- */
    this._mk('toast', [512, 128], [0.66, 0.165], this._drawToast, { billboard: false, renderOrder: 96, depthTest: false });
    this.panel.toast.interactive = false;
    this._toastText = '';
    this._toastT = 0;
    this.hudWanted = false;

    this.ui.onActivate = (btn, panel) => this._onActivate(btn, panel);
    this.ui.onBack = (current) => this._onBack(current);
    this.ui.onHoverChange = () => { if (this.app.audio) this.app.audio.hover(); };
  }

  _settingsButtons() {
    const b = [{ id: 'back', x: 30, y: 22, w: 150, h: 54, label: 'BACK', style: 'ghost', size: 22 }];
    const rows = this._settingsRows();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const y = 108 + i * 58;
      if (r.type === 'tri') {
        for (let k = 0; k < 3; k++) {
          b.push({ id: r.id + ':' + k, x: 620 + k * 128, y: y, w: 118, h: 46, label: r.options[k], style: 'dark', size: 18 });
        }
      } else if (r.type === 'step') {
        b.push({ id: r.id + ':-1', x: 620, y: y, w: 66, h: 46, label: '−', style: 'dark', size: 26 });
        b.push({ id: r.id + ':0', x: 694, y: y, w: 158, h: 46, label: '', style: 'ghost', size: 20, noDraw: true });
        b.push({ id: r.id + ':1', x: 860, y: y, w: 66, h: 46, label: '+', style: 'dark', size: 26 });
      } else if (r.type === 'act') {
        b.push({ id: r.id, x: 620, y: y, w: 306, h: 46, label: r.label2 || 'DO IT', style: r.style || 'blue', size: 19 });
      } else {
        b.push({ id: r.id, x: 800, y: y, w: 126, h: 46, label: 'ON', style: 'primary', size: 20 });
      }
    }
    return b;
  }

  _settingsRows() {
    return [
      { id: 'quality', label: 'GRAPHICS QUALITY', type: 'tri', options: ['LOW', 'MEDIUM', 'HIGH'] },
      { id: 'sfxVolume', label: 'SOUND EFFECTS', type: 'step' },
      { id: 'musicVolume', label: 'MUSIC', type: 'step' },
      { id: 'muted', label: 'MUTE EVERYTHING', type: 'toggle' },
      { id: 'snapTurn', label: 'SNAP TURN (SWIPE)', type: 'toggle' },
      { id: 'smoothTurn', label: 'SMOOTH TURN', type: 'toggle' },
      { id: 'smoothLocomotion', label: 'SMOOTH WALKING', type: 'toggle' },
      { id: 'leftHanded', label: 'LEFT-HANDED CONTROLLER', type: 'toggle' },
      { id: 'dwell', label: 'GAZE DWELL SELECT', type: 'toggle' },
      { id: 'showTrajectory', label: 'TRAJECTORY PREVIEW', type: 'toggle' },
      { id: 'comfortVignette', label: 'COMFORT VIGNETTE', type: 'toggle' },
      { id: 'showFps', label: 'SHOW PERFORMANCE', type: 'toggle' },
      { id: 'recalibrate', label: 'FLOOR HEIGHT', type: 'act', label2: 'RECALIBRATE', style: 'blue' },
      { id: 'resetProgress', label: 'SAVE DATA', type: 'act', label2: 'RESET PROGRESS', style: 'danger' },
    ];
  }

  /* ---------------------------------------------------------------- */
  /* Placement                                                         */
  /* ---------------------------------------------------------------- */

  headY() { return this.renderer.floorY + CFG.EYE_HEIGHT; }

  placeFront(panel, dist, dy) {
    const d = this.renderer.dolly;
    const yaw = d.rotation.y;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    panel.position.set(d.position.x + fx * dist, this.headY() + (dy || 0), d.position.z + fz * dist);
    panel.billboard = true;
  }

  placeHUD(panel, right, up, dist) {
    const d = this.renderer.dolly;
    const yaw = d.rotation.y;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    panel.position.set(
      d.position.x + fx * dist + rx * right,
      this.headY() + up,
      d.position.z + fz * dist + rz * right
    );
    panel.mesh.rotation.set(0, yaw, 0);
    panel.billboard = false;
  }

  /* ---------------------------------------------------------------- */
  /* Show / hide                                                       */
  /* ---------------------------------------------------------------- */

  show(name, opts = {}) {
    const p = this.panel[name];
    if (!p) return;
    this.screen = name;
    if (name === SCREEN.STAGE_CLEAR || name === SCREEN.LEVEL_CLEAR) {
      this.starsAnim = 0;
      this.starsEarned = this.lastResult ? this.lastResult.stars : 0;
    }
    if (name === SCREEN.LEVELS && opts.world !== undefined) this.selectedWorld = opts.world;
    if (name === SCREEN.WORLDS && opts.world !== undefined) this.selectedWorld = opts.world;
    this.hideHud();
    this._syncSettingsButtons();
    this._syncDynamic(name);
    p.markDirty();
    const dist = (p.worldW > 1.6 ? 2.55 : 1.9);
    this.placeFront(p, dist, p.worldH > 1.5 ? 0.05 : -0.05);
    this.ui.show(p);
    if (this.app.audio) this.app.audio.click();
  }

  hideAll() {
    this.ui.hideAll();
    this.screen = SCREEN.NONE;
  }

  showHud() {
    this.ui.hideAll();
    this.screen = SCREEN.NONE;
    this._returnTo = null;
    this.hudWanted = true;
    this.hudVisible = true;
    this.panel.hudTop.show();
    this.panel.hudBirds.show();
    this.panel.hudButtons.show();
    this._lastPower = -1; this._lastScore = -1; this._lastBirds = ''; this._lastPigs = -1; this._lastState = '';
  }

  hideHud() {
    this.hudVisible = false;
    this.hudWanted = false;
    this.panel.hudTop.hide();
    this.panel.hudBirds.hide();
    this.panel.hudButtons.hide();
  }

  _syncDynamic(name) {
    if (name === SCREEN.MAIN) {
      const lv = nextUnplayedLevel();
      const w = WORLDS[lv.world];
      const b = this.panel.main.buttons[0];
      b.sub = w.name + ' · ' + lv.name;
      const vb = this.panel.main.buttons[5];
      vb.enabled = this.renderer.vrSupported !== false;
      vb.label = this.renderer.isXR ? 'EXIT VR' : (this.renderer.vrSupported ? 'ENTER VR' : 'VR N/A');
      vb.style = this.renderer.vrSupported ? 'purple' : 'disabled';
    }
    if (name === SCREEN.STAGE_CLEAR || name === SCREEN.LEVEL_CLEAR || name === SCREEN.FAILED) {
      const r = this.lastResult;
      if (r) {
        const nb = this.panel[name === SCREEN.FAILED ? 'failed' : name].buttons[0];
        if (name === SCREEN.STAGE_CLEAR) {
          nb.label = r.isLastStage ? 'FINISH LEVEL' : 'NEXT STAGE';
        } else if (name === SCREEN.LEVEL_CLEAR) {
          const nxt = LEVELS[r.levelGlobalIndex + 1];
          nb.label = nxt ? 'NEXT LEVEL' : 'BACK TO WORLDS';
        }
      }
    }
  }

  _syncSettingsButtons() {
    const s = Save.settings;
    const btns = this.panel.settings.buttons;
    const rows = this._settingsRows();
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      if (!b.id || b.id === 'back') continue;
      const parts = b.id.split(':');
      const key = parts[0];
      const row = rows.filter((r) => r.id === key)[0];
      if (!row) continue;
      if (row.type === 'tri') {
        const idx = QUALITY_ORDER.indexOf(s[key]);
        b.style = (parseInt(parts[1], 10) === idx) ? 'primary' : 'dark';
      } else if (row.type === 'step') {
        if (parts[1] === '0') { b.label = Math.round((s[key] || 0) * 100) + '%'; }
      } else if (row.type === 'toggle') {
        const on = key === 'dwell' ? this.app.input.dwellEnabled : !!s[key];
        b.label = on ? 'ON' : 'OFF';
        b.style = on ? 'primary' : 'dark';
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */

  _onActivate(btn, panel) {
    const id = btn.id;
    if (!id) return;
    const A = this.actions;
    const parts = id.split(':');

    if (parts[0] === 'scr') {
      if (parts[1] === 'settings' || parts[1] === 'help') this._returnTo = this.screen;
      if (parts[1] === 'levels') { this.show(SCREEN.LEVELS, { world: this.selectedWorld }); return; }
      this.show(parts[1]);
      return;
    }
    switch (id) {
      case 'back':
        this._onBack(panel);
        return;
      case 'birdtip':
        if (A.onToast) A.onToast('Tip: hold the trigger longer for a stronger shot');
        return;
      case 'play': {
        const lv = nextUnplayedLevel();
        this.selectedWorld = lv.world;
        if (A.onPlayLevel) A.onPlayLevel(lv);
        return;
      }
      case 'vr':
        if (A.onVR) A.onVR();
        return;
      case 'world:0': case 'world:1': case 'world:2':
      case 'world:3': case 'world:4': case 'world:5': {
        const i = parseInt(parts[1], 10);
        if (!isWorldUnlocked(i)) { if (A.onToast) A.onToast('Clear ' + WORLDS[i].unlockAt + ' levels to unlock'); if (this.app.audio) this.app.audio.error(); return; }
        this.selectedWorld = i;
        this.show(SCREEN.LEVELS, { world: i });
        return;
      }
      case 'wprev': this.selectedWorld = (this.selectedWorld + WORLDS.length - 1) % WORLDS.length; this.show(SCREEN.LEVELS, { world: this.selectedWorld }); return;
      case 'wnext': this.selectedWorld = (this.selectedWorld + 1) % WORLDS.length; this.show(SCREEN.LEVELS, { world: this.selectedWorld }); return;
      case 'level:0': case 'level:1': case 'level:2': {
        const i = parseInt(parts[1], 10);
        const list = levelsInWorld(this.selectedWorld);
        const lv = list[i];
        if (!lv) return;
        if (!isLevelUnlocked(lv)) { if (A.onToast) A.onToast('Finish the previous level first'); if (this.app.audio) this.app.audio.error(); return; }
        if (A.onPlayLevel) A.onPlayLevel(lv);
        return;
      }
      case 'resume': if (A.onResume) A.onResume(); return;
      case 'restartStage': if (A.onRestartStage) A.onRestartStage(); return;
      case 'restartLevel': if (A.onRestartLevel) A.onRestartLevel(); return;
      case 'replayLevel': if (A.onRestartLevel) A.onRestartLevel(); return;
      case 'quit': if (A.onQuit) A.onQuit(); return;
      case 'reposition': if (A.onReposition) A.onReposition(); return;
      case 'recenter': if (A.onRecenter) A.onRecenter(); return;
      case 'pause': if (A.onPause) A.onPause(); return;
      case 'swap': if (A.onSwapBird) A.onSwapBird(); return;
      case 'ability': if (A.onAbility) A.onAbility(); return;
      case 'nextStage': if (A.onNextStage) A.onNextStage(); return;
      case 'nextLevel': if (A.onNextLevel) A.onNextLevel(); return;
      case 'retryStage': if (A.onRestartStage) A.onRestartStage(); return;
      case 'recalibrate': if (A.onRecalibrate) A.onRecalibrate(); return;
      case 'resetProgress':
        if (A.onResetProgress) A.onResetProgress();
        return;
      default: break;
    }

    if (parts[0] === 'birdcard') {
      const i = parseInt(parts[1], 10);
      this.birdCardIndex = i;
      const id2 = BIRD_ORDER[i];
      if (!isBirdUnlocked(id2)) {
        const d = birdDef(id2);
        const w = WORLDS[d.unlock.world];
        if (A.onToast) A.onToast(d.name + ' unlocks in ' + w.name);
        if (this.app.audio) this.app.audio.error();
        return;
      }
      if (A.onToast) A.onToast(birdDef(id2).name + ': ' + birdDef(id2).tagline);
      return;
    }

    if (parts[0] === 'set') return;

    // settings rows
    const rows = this._settingsRows();
    const row = rows.filter((r) => r.id === parts[0])[0];
    if (row) { this._applySetting(row, parts[1]); return; }
  }

  _applySetting(row, arg) {
    const s = Save.settings;
    const A = this.actions;
    let changed = true;
    if (row.type === 'tri') {
      const k = parseInt(arg, 10);
      Save.setSetting(row.id, QUALITY_ORDER[k]);
      s.autoQuality = false;
      Save.write();
      if (A.onQuality) A.onQuality(QUALITY_ORDER[k]);
    } else if (row.type === 'step') {
      const d = parseInt(arg, 10);
      const v = clamp(Math.round(((s[row.id] || 0) + d * 0.1) * 10) / 10, 0, 1);
      Save.setSetting(row.id, v);
      if (A.onAudioSettings) A.onAudioSettings();
    } else if (row.type === 'toggle') {
      if (row.id === 'dwell') {
        this.app.input.dwellEnabled = !this.app.input.dwellEnabled;
        changed = this.app.input.dwellEnabled;
      } else {
        Save.setSetting(row.id, !s[row.id]);
        changed = !!s[row.id];
        if (A.onSetting) A.onSetting(row.id, s[row.id]);
      }
    } else if (row.type === 'act') {
      if (row.id === 'recalibrate' && A.onRecalibrate) A.onRecalibrate();
      if (row.id === 'resetProgress' && A.onResetProgress) A.onResetProgress();
      changed = false;
    }
    if (changed && this.app.audio) this.app.audio.click();
    this._syncSettingsButtons();
    this.panel.settings.markDirty();
  }

  _onBack(current) {
    const id = current ? current.id : null;
    const A = this.actions;
    if (id === 'settings' || id === 'help') {
      if (this._returnTo) { this.show(this._returnTo); this._returnTo = null; }
      else if (this.hudWanted) { this.showHud(); }
      else this.show(SCREEN.MAIN);
      return;
    }
    if (id === 'levels') { this.show(SCREEN.WORLDS); return; }
    if (id === 'worlds' || id === 'birds') { this.show(SCREEN.MAIN); return; }
    if (id === 'pause') { if (A.onResume) A.onResume(); return; }
    if (id === 'stageClear' || id === 'levelClear' || id === 'failed') {
      if (A.onQuit) A.onQuit();
      return;
    }
    if (id === 'main') { /* nowhere to go */ return; }
    if (this.hudVisible) { if (A.onPause) A.onPause(); }
  }

  /** Remember where a sub-screen should return to. */
  pushReturn(name) { this._returnTo = name; }

  /* ---------------------------------------------------------------- */
  /* Per-frame                                                         */
  /* ---------------------------------------------------------------- */

  update(dt, hud) {
    this.hud = hud || null;
    if (this.screen === SCREEN.STAGE_CLEAR || this.screen === SCREEN.LEVEL_CLEAR) {
      if (this.starsAnim < this.starsEarned + 0.999) {
        const before = Math.floor(this.starsAnim);
        this.starsAnim = Math.min(this.starsEarned + 0.999, this.starsAnim + dt * 1.5);
        const after = Math.floor(this.starsAnim);
        if (after !== before && this.app.audio && after <= this.starsEarned) this.app.audio.star(after - 1);
        const p = this.panel[this.screen];
        if (p) p.markDirty();
      }
    }
    if (this.hudVisible && hud) this._updateHud(hud);

    if (this._toastT > 0) {
      this._toastT -= dt;
      const p = this.panel.toast;
      if (this._toastT <= 0) {
        this._toastT = 0;
        this._toastText = '';
        p.hide();
      } else {
        this.placeHUD(p, 0, -0.62, 1.2);
        if (this._toastLast === undefined || Math.abs(this._toastT - this._toastLast) > 0.1 || this._toastT < 0.4) {
          this._toastLast = this._toastT;
          p.markDirty();
        }
      }
    }
  }

  _updateHud(hud) {
    const top = this.panel.hudTop;
    const birds = this.panel.hudBirds;
    const btns = this.panel.hudButtons;

    this.placeHUD(top, -0.40, 0.30, 1.15);
    this.placeHUD(birds, 0.42, -0.36, 1.15);
    this.placeHUD(btns, -0.48, -0.38, 1.10);

    if (hud.score !== this._lastScore || hud.pigsLeft !== this._lastPigs || hud.state !== this._lastState) {
      this._lastScore = hud.score; this._lastPigs = hud.pigsLeft; this._lastState = hud.state;
      top.markDirty();
    }
    const q = hud.queueIds.join(',');
    if (q !== this._lastBirds || hud.currentBird !== this._lastCur) {
      this._lastBirds = q; this._lastCur = hud.currentBird;
      birds.markDirty();
    }
    if (Math.abs(hud.power - this._lastPower) > 0.02 || hud.abilityReady !== this._lastAb) {
      this._lastPower = hud.power; this._lastAb = hud.abilityReady;
      birds.markDirty();
    }
    const ab = birds.buttons[1];
    ab.hidden = !(hud.state === 'flight' && hud.abilityId);
    ab.enabled = !!hud.abilityReady;
    ab.label = hud.abilityReady ? (hud.abilityName || 'ABILITY') : (hud.abilityId ? 'USED' : '');
    ab.style = hud.abilityReady ? 'gold' : 'dark';
    const swap = birds.buttons[0];
    swap.enabled = hud.state === 'ready' || hud.state === 'aiming';
  }

  setVRLabel(text, enabled) {
    const b = this.panel.main.buttons[5];
    b.label = text;
    b.style = enabled ? 'purple' : 'disabled';
    b.enabled = enabled !== false;
    const hb = this.panel.hudButtons.buttons[2];
    hb.label = text === 'EXIT VR' ? 'EXIT' : 'VR';
    this.panel.main.markDirty();
  }

  /* ---------------------------------------------------------------- */
  /* Drawing                                                           */
  /* ---------------------------------------------------------------- */

  _drawMain(ctx, W, H) {
    panelBg(ctx, W, H, { radius: 44, tint: '#0d2233', tintAlpha: 0.55 });
    const logo = abLogoTexture().image;
    ctx.drawImage(logo, W / 2 - 250, 18, 500, 250);

    const stars = Save.totalStars();
    const max = LEVELS.length * 3;
    const cleared = Save.clearedCount();
    chip(ctx, 40, 300, 236, 56, '★ ' + stars + ' / ' + max, { fill: 'rgba(0,0,0,.4)', edge: 'rgba(255,210,63,.5)', color: '#ffd23f', size: 26 });
    chip(ctx, 40, 366, 236, 56, cleared + ' / ' + LEVELS.length + ' LEVELS', { fill: 'rgba(0,0,0,.4)', edge: 'rgba(255,255,255,.2)', size: 20 });
    chip(ctx, 748, 300, 236, 56, 'v' + VERSION, { fill: 'rgba(0,0,0,.4)', edge: 'rgba(255,255,255,.2)', size: 20 });

    ctx.save();
    for (let i = 0; i < 4; i++) {
      const id = BIRD_ORDER[i];
      drawBirdIcon(ctx, id, 800 + i * 52, 386, 22);
    }
    ctx.restore();

    drawText(ctx, 'A WebXR remake — no install, no account, just birds.', W / 2, H - 16, {
      size: 19, fill: 'rgba(255,255,255,.5)', weight: 700, align: 'center',
    });
  }

  _drawWorlds(ctx, W, H) {
    panelBg(ctx, W, H, { radius: 40, tint: '#0d2233', tintAlpha: 0.6 });
    header(ctx, W, 'CHOOSE A WORLD', { y: 52, size: 42 });
    for (let i = 0; i < WORLDS.length; i++) {
      const w = WORLDS[i];
      const col = i % 3, row = (i / 3) | 0;
      const x = 46 + col * 316, y = 92 + row * 196;
      const unlocked = isWorldUnlocked(i);
      const tint = THEME_TINT[w.theme] || THEME_TINT.pigcity;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, 296, 86);
      ctx.clip();
      const g = ctx.createLinearGradient(0, y, 0, y + 86);
      g.addColorStop(0, unlocked ? tint[0] : '#5a636d');
      g.addColorStop(1, unlocked ? tint[1] : '#39414a');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 296, 86);
      // silhouette hills
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.beginPath();
      ctx.moveTo(x, y + 86);
      for (let k = 0; k <= 8; k++) {
        const px = x + (k / 8) * 296;
        const py = y + 60 - Math.sin(k * 1.3 + i) * 16;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(x + 296, y + 86);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = unlocked ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.2)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, 293, 83);

      drawText(ctx, w.name, x + 16, y + 32, { size: 27, fill: '#ffffff', weight: 900, align: 'left', outline: 'rgba(0,0,0,.45)', outlineWidth: 4 });
      drawText(ctx, w.tag, x + 16, y + 62, { size: 17, fill: 'rgba(255,255,255,.85)', weight: 700, align: 'left' });

      if (unlocked) {
        const s = worldStars(i), ms = worldMaxStars(i);
        drawText(ctx, '★ ' + s + '/' + ms, x + 280, y + 32, { size: 20, fill: '#fff3b0', weight: 900, align: 'right', outline: 'rgba(0,0,0,.4)', outlineWidth: 3 });
      } else {
        drawText(ctx, '🔒', x + 268, y + 40, { size: 30, fill: '#ffffff', align: 'right' });
      }
      const btn = this.panel.worlds.buttons[1 + i];
      if (btn) {
        if (!unlocked) { btn.label = 'LOCKED'; btn.style = 'disabled'; btn.enabled = false; btn.sub = 'clear ' + w.unlockAt + ' levels'; }
        else {
          btn.label = 'PLAY';
          btn.style = i === this.selectedWorld ? 'gold' : 'primary';
          btn.enabled = true;
          const list = levelsInWorld(i);
          const done = list.filter((l) => Save.levelCleared(l.id)).length;
          btn.sub = done + ' / ' + list.length + ' cleared';
        }
      }
    }
    drawText(ctx, 'Total stars: ' + Save.totalStars(), W / 2, H - 14, { size: 18, fill: 'rgba(255,255,255,.5)', align: 'center', weight: 700 });
  }

  _drawLevels(ctx, W, H) {
    const wi = clamp(this.selectedWorld, 0, WORLDS.length - 1);
    const w = WORLDS[wi];
    const tint = THEME_TINT[w.theme] || THEME_TINT.pigcity;
    panelBg(ctx, W, H, { radius: 40, tint: tint[1], tintAlpha: 0.35 });
    header(ctx, W, w.name.toUpperCase(), { y: 52, size: 44, top: '#ffffff', bottom: tint[0] });

    const list = levelsInWorld(wi);
    for (let i = 0; i < 3; i++) {
      const lv = list[i];
      const x = 52 + i * 320, y = 96;
      if (!lv) continue;
      const unlocked = isLevelUnlocked(lv);
      const stars = Save.levelStars(lv.id);
      const best = Save.levelScore(lv.id);

      ctx.save();
      ctx.globalAlpha = unlocked ? 1 : 0.55;

      // card
      const cw = 288, ch = 262;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
      roundRect(ctx, x, y, cw, ch, 26);
      const g = ctx.createLinearGradient(0, y, 0, y + ch);
      g.addColorStop(0, unlocked ? '#2c4a63' : '#333c45');
      g.addColorStop(1, unlocked ? '#16283a' : '#232a31');
      ctx.fillStyle = g; ctx.fill();
      ctx.restore();
      ctx.strokeStyle = unlocked ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.12)';
      ctx.lineWidth = 3;
      roundRect(ctx, x, y, cw, ch, 26); ctx.stroke();

      // big number badge
      ctx.save();
      ctx.beginPath(); ctx.arc(x + 56, y + 56, 38, 0, Math.PI * 2);
      ctx.fillStyle = unlocked ? tint[0] : '#5a636d'; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.restore();
      drawText(ctx, String(i + 1), x + 56, y + 58, { size: 42, fill: '#16222e', weight: 900, align: 'center' });

      drawText(ctx, lv.name, x + 106, y + 44, { size: 25, fill: '#ffffff', weight: 900, align: 'left', outline: 'rgba(0,0,0,.4)', outlineWidth: 3 });
      drawText(ctx, lv.stages.length + ' STAGES', x + 106, y + 72, { size: 16, fill: 'rgba(255,255,255,.6)', weight: 700, align: 'left' });

      starRow(ctx, x + cw / 2, y + 128, 26, stars, 3);

      sectionTitle(ctx, x + 24, y + 176, 'best score', { size: 15, width: 120, color: 'rgba(255,255,255,.55)' });
      drawText(ctx, best > 0 ? formatScore(best) : '—', x + 24, y + 208, { size: 28, fill: '#ffd23f', weight: 900, align: 'left' });

      if (!unlocked) drawText(ctx, 'LOCKED', x + cw - 24, y + 208, { size: 22, fill: 'rgba(255,255,255,.5)', weight: 900, align: 'right' });
      ctx.restore();

      const btn = this.panel.levels.buttons[3 + i];
      if (btn) {
        btn.enabled = unlocked;
        btn.style = !unlocked ? 'disabled' : (stars >= 3 ? 'gold' : 'primary');
        btn.label = !unlocked ? 'LOCKED' : (Save.levelCleared(lv.id) ? 'REPLAY' : 'PLAY');
        btn.sub = unlocked ? lv.hint : '';
      }
    }
    drawText(ctx, 'World ' + (wi + 1) + ' of ' + WORLDS.length + '   ·   ★ ' + worldStars(wi) + '/' + worldMaxStars(wi),
      W / 2, H - 18, { size: 18, fill: 'rgba(255,255,255,.55)', align: 'center', weight: 700 });
  }

  _drawBirds(ctx, W, H) {
    panelBg(ctx, W, H, { radius: 44, tint: '#0d2233', tintAlpha: 0.6 });
    header(ctx, W, 'THE FLOCK', { y: 54, size: 46 });
    drawText(ctx, 'Every bird has a real ability — trigger it mid-flight with the touchpad (or Space).',
      W / 2, 92, { size: 18, fill: 'rgba(255,255,255,.62)', align: 'center', weight: 700 });

    for (let i = 0; i < 8; i++) {
      const col = i % 4, row = (i / 4) | 0;
      const x = 34 + col * 244, y = 108 + row * 448;
      const cw = 224, ch = 424;

      if (i >= BIRD_ORDER.length) {
        // tips card
        roundRect(ctx, x, y, cw, ch, 24);
        ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 3; ctx.stroke();
        sectionTitle(ctx, x + 20, y + 34, 'field tips', { size: 17, width: 120 });
        const tips = [
          'Hold the trigger to charge, release to fire.',
          'Aim above the target — gravity is strong.',
          'TNT chains are worth more than direct hits.',
          'Point at a queued bird and press SWAP.',
          'Unused birds are 10,000 points each.',
        ];
        for (let k = 0; k < tips.length; k++) {
          wrapText(ctx, '• ' + tips[k], x + 20, y + 74 + k * 62, cw - 40, 17, 22);
        }
        continue;
      }

      const id = BIRD_ORDER[i];
      const d = birdDef(id);
      const unlocked = isBirdUnlocked(id);

      ctx.save();
      if (!unlocked) ctx.globalAlpha = 0.6;
      roundRect(ctx, x, y, cw, ch, 24);
      const g = ctx.createLinearGradient(0, y, 0, y + ch);
      g.addColorStop(0, '#2b4a63'); g.addColorStop(1, '#152738');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = i === this.birdCardIndex ? 'rgba(255,210,63,.9)' : 'rgba(255,255,255,.2)';
      ctx.lineWidth = i === this.birdCardIndex ? 5 : 3;
      ctx.stroke();

      // portrait disc
      ctx.beginPath(); ctx.arc(x + cw / 2, y + 92, 62, 0, Math.PI * 2);
      const rg = ctx.createRadialGradient(x + cw / 2, y + 76, 8, x + cw / 2, y + 92, 66);
      rg.addColorStop(0, 'rgba(255,255,255,.28)'); rg.addColorStop(1, 'rgba(255,255,255,.04)');
      ctx.fillStyle = rg; ctx.fill();
      drawBirdIcon(ctx, id, x + cw / 2, y + 92, 52, { locked: !unlocked });

      drawText(ctx, d.name, x + cw / 2, y + 176, { size: 27, fill: '#ffffff', weight: 900, align: 'center', outline: 'rgba(0,0,0,.4)', outlineWidth: 3 });
      drawText(ctx, d.tagline, x + cw / 2, y + 202, { size: 16, fill: 'rgba(255,255,255,.6)', weight: 700, align: 'center' });

      // stats
      const stats = [
        ['POWER', clamp01((d.damageMult - 0.5) / 2.6)],
        ['SPEED', clamp01((d.speedMult - 0.7) / 0.5)],
        ['WEIGHT', clamp01((d.mass - 0.5) / 7.2)],
      ];
      for (let k = 0; k < stats.length; k++) {
        const sy = y + 236 + k * 34;
        drawText(ctx, stats[k][0], x + 18, sy, { size: 13, fill: 'rgba(255,255,255,.55)', weight: 900, align: 'left' });
        progressBar(ctx, x + 86, sy - 9, cw - 104, 15, stats[k][1], { top: '#ffe585', bottom: '#f5a623' });
      }

      // ability
      const ab = d.ability;
      roundRect(ctx, x + 14, y + 340, cw - 28, 66, 14);
      ctx.fillStyle = ab ? 'rgba(255,210,63,.14)' : 'rgba(255,255,255,.06)';
      ctx.fill();
      drawText(ctx, ab ? ab.name.toUpperCase() : 'NO ABILITY', x + cw / 2, y + 356, { size: 15, fill: ab ? '#ffd23f' : 'rgba(255,255,255,.6)', weight: 900, align: 'center' });
      if (ab) wrapText(ctx, ab.desc, x + 24, y + 378, cw - 48, 13, 16, 'center');
      else wrapText(ctx, 'Pure mass. Nothing survives the impact.', x + 24, y + 378, cw - 48, 13, 16, 'center');

      if (!unlocked) {
        const w = WORLDS[d.unlock.world];
        drawText(ctx, 'UNLOCKS IN ' + w.name.toUpperCase(), x + cw / 2, y + ch - 18, { size: 13, fill: '#ff9b8f', weight: 900, align: 'center' });
      }
      ctx.restore();

      const btn = this.panel.birds.buttons[1 + i];
      if (btn) {
        btn.enabled = unlocked;
        btn.style = !unlocked ? 'disabled' : (i === this.birdCardIndex ? 'gold' : 'blue');
        btn.label = !unlocked ? 'LOCKED' : (i === this.birdCardIndex ? 'SELECTED' : 'SELECT');
      }
    }
  }

  _drawSettings(ctx, W, H) {
    panelBg(ctx, W, H, { radius: 44, tint: '#0d2233', tintAlpha: 0.66 });
    header(ctx, W, 'SETTINGS', { y: 52, size: 44 });
    const rows = this._settingsRows();
    const s = Save.settings;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const y = 108 + i * 58;
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,.035)';
        roundRect(ctx, 34, y - 10, W - 68, 54, 12);
        ctx.fill();
      }
      drawText(ctx, r.label, 54, y + 14, { size: 20, fill: '#eaf4ff', weight: 900, align: 'left' });
      if (r.type === 'step') {
        const v = Math.round((s[r.id] || 0) * 100);
        progressBar(ctx, 380, y + 8, 210, 14, (s[r.id] || 0), { top: '#7cc6f7', bottom: '#2f80c8' });
        drawText(ctx, v + '%', 600, y + 14, { size: 17, fill: 'rgba(255,255,255,.6)', weight: 900, align: 'right' });
      } else if (r.type === 'tri') {
        drawText(ctx, 'current: ' + String(s[r.id]).toUpperCase(), 380, y + 14, { size: 17, fill: 'rgba(255,255,255,.6)', weight: 900, align: 'left' });
      } else if (r.type === 'act') {
        drawText(ctx, r.id === 'resetProgress' ? 'erases stars and scores' : 'for seated / standing play', 380, y + 14, { size: 15, fill: 'rgba(255,255,255,.45)', weight: 700, align: 'left' });
      }
    }
    drawText(ctx, 'Progress saves automatically to this device.', W / 2, H - 20, { size: 17, fill: 'rgba(255,255,255,.45)', align: 'center', weight: 700 });
  }

  _drawHelp(ctx, W, H) {
    panelBg(ctx, W, H, { radius: 44, tint: '#0d2233', tintAlpha: 0.66 });
    header(ctx, W, 'HOW TO PLAY', { y: 54, size: 46 });

    const mode = this.app.input ? this.app.input.mode : 'mouse';
    const sections = [
      {
        title: 'shooting', lines: mode === 'controller' ? [
          'TRIGGER — hold to grab the bird and charge the shot.',
          'Point the controller where you want the bird to go.',
          'Release the trigger to fire. Longer hold = more power.',
          'Watch the dotted arc: it shows the first part of the flight.',
        ] : mode === 'gaze' ? [
          'Look at the target and dwell (or tap the screen) to charge.',
          'The shot fires automatically once the gauge is full.',
          'Move your head to steer the aim — the arc follows you.',
        ] : [
          'Hold the LEFT MOUSE BUTTON to charge the shot.',
          'Move the mouse to aim; the dotted arc previews the flight.',
          'Release to fire. Longer hold = more power.',
        ],
      },
      {
        title: 'abilities', lines: [
          'TOUCHPAD (VR) / SPACE (desktop) triggers the ability in flight.',
          'Red — Force Blast shoves everything away.',
          'Chuck — Speed Dash. Bomb — Detonate. Blues — Split in three.',
          'Silver — Loop Dive. Matilda — Egg Bomb. Terence — no ability, pure mass.',
        ],
      },
      {
        title: 'birds & scoring', lines: [
          'Point at a waiting bird and press SWAP to change the order.',
          'Destroy every pig to clear the stage.',
          'Blocks, pigs and combos all add score; unused birds are 10,000 each.',
          'Beat the three score thresholds to earn three stars.',
        ],
      },
      {
        title: 'moving around', lines: mode === 'controller' ? [
          'SWIPE the touchpad left/right to snap turn.',
          'Enable smooth walking in Settings to glide with the pad.',
          'MOVE UP / BACK step you toward or away from the action.',
          'RECALIBRATE fixes the floor height if you play seated.',
        ] : [
          'W A S D or right-drag to look, SHIFT+WASD to strafe, Q / E to turn.',
          'ESCAPE opens the pause menu.',
          'MOVE UP / BACK step you toward or away from the action.',
        ],
      },
    ];

    let y = 118;
    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      sectionTitle(ctx, 60, y, sec.title, { size: 22, width: 240 });
      y += 34;
      for (let k = 0; k < sec.lines.length; k++) {
        y = wrapText(ctx, sec.lines[k], 74, y, W - 150, 19, 27) + 3;
      }
      y += 16;
    }
  }

  _drawPause(ctx, W, H) {
    panelBg(ctx, W, H, { radius: 40, tint: '#0d2233', tintAlpha: 0.72 });
    header(ctx, W, 'PAUSED', { y: 62, size: 44 });
    const h = this.hud;
    if (h) {
      drawText(ctx, h.levelName + ' · ' + h.stageName, W / 2, 96, { size: 18, fill: 'rgba(255,255,255,.6)', align: 'center', weight: 700 });
      chip(ctx, 96, H - 42, 150, 34, 'SCORE ' + formatScore(h.score), { size: 15, fill: 'rgba(0,0,0,.4)' });
      chip(ctx, 266, H - 42, 150, 34, 'PIGS ' + h.pigsLeft, { size: 15, fill: 'rgba(0,0,0,.4)' });
    }
  }

  _drawStageClear(ctx, W, H) {
    const r = this.lastResult || {};
    panelBg(ctx, W, H, { radius: 42, tint: '#123a22', tintAlpha: 0.55 });
    header(ctx, W, 'STAGE CLEAR!', { y: 62, size: 52, top: '#ffffff', bottom: '#7dffa8' });
    starRow(ctx, W / 2, 152, 40, r.stars || 0, 3, { anim: this.starsAnim });
    drawText(ctx, formatScore(r.score || 0), W / 2, 236, { size: 58, fill: '#ffd23f', weight: 900, align: 'center', outline: 'rgba(0,0,0,.45)', outlineWidth: 6 });
    chip(ctx, 120, 292, 240, 46, 'PIGS ' + (r.pigs || 0), { size: 20, fill: 'rgba(0,0,0,.4)' });
    chip(ctx, 392, 292, 240, 46, 'BLOCKS ' + (r.blocks || 0), { size: 20, fill: 'rgba(0,0,0,.4)' });
    chip(ctx, 664, 292, 240, 46, 'SHOTS ' + (r.shots || 0), { size: 20, fill: 'rgba(0,0,0,.4)' });
    if (r.bonus > 0) drawText(ctx, '+' + formatScore(r.bonus) + ' bird bonus', W / 2, 356, { size: 22, fill: '#8ef05a', weight: 900, align: 'center' });
    else drawText(ctx, (r.stageIndex + 1) + ' of ' + r.stageCount + ' stages', W / 2, 356, { size: 20, fill: 'rgba(255,255,255,.55)', weight: 700, align: 'center' });
  }

  _drawLevelClear(ctx, W, H) {
    const r = this.lastResult || {};
    panelBg(ctx, W, H, { radius: 42, tint: '#3a2a12', tintAlpha: 0.55 });
    header(ctx, W, 'LEVEL COMPLETE!', { y: 62, size: 50, top: '#ffffff', bottom: '#ffd23f' });
    starRow(ctx, W / 2, 152, 40, r.stars || 0, 3, { anim: this.starsAnim });
    drawText(ctx, formatScore(r.score || 0) + ' TOTAL', W / 2, 236, { size: 52, fill: '#ffd23f', weight: 900, align: 'center', outline: 'rgba(0,0,0,.45)', outlineWidth: 6 });
    drawText(ctx, r.levelName || '', W / 2, 292, { size: 24, fill: 'rgba(255,255,255,.75)', weight: 900, align: 'center' });
    if (r.unlockedBird) {
      drawText(ctx, 'NEW BIRD UNLOCKED!', W / 2, 332, { size: 24, fill: '#8ef05a', weight: 900, align: 'center' });
      drawBirdIcon(ctx, r.unlockedBird, W / 2, 372, 30);
    } else {
      drawText(ctx, '★ ' + Save.totalStars() + ' stars collected', W / 2, 340, { size: 22, fill: 'rgba(255,255,255,.6)', weight: 700, align: 'center' });
    }
  }

  _drawFailed(ctx, W, H) {
    const r = this.lastResult || {};
    panelBg(ctx, W, H, { radius: 42, tint: '#3a1212', tintAlpha: 0.55 });
    header(ctx, W, 'OUT OF BIRDS', { y: 60, size: 50, top: '#ffffff', bottom: '#ff8177' });
    drawText(ctx, (r.pigsLeft || 0) + ' pig' + (r.pigsLeft === 1 ? '' : 's') + ' still standing', W / 2, 130, { size: 26, fill: 'rgba(255,255,255,.8)', weight: 900, align: 'center' });
    for (let i = 0; i < Math.min(5, r.pigsLeft || 0); i++) {
      drawPigIcon(ctx, PIG_ORDER[(i + 1) % PIG_ORDER.length], W / 2 - 120 + i * 60, 196, 24);
    }
    chip(ctx, 200, 252, 280, 50, 'SCORE ' + formatScore(r.score || 0), { size: 22, fill: 'rgba(0,0,0,.4)' });
    chip(ctx, 540, 252, 280, 50, 'BLOCKS ' + (r.blocks || 0), { size: 22, fill: 'rgba(0,0,0,.4)' });
    drawText(ctx, 'Try a different bird order — or a heavier bird.', W / 2, 330, { size: 20, fill: 'rgba(255,255,255,.55)', weight: 700, align: 'center' });
  }

  /* ---------- HUD ---------- */

  _drawHudTop(ctx, W, H) {
    const h = this.hud;
    ctx.clearRect(0, 0, W, H);
    if (!h) return;
    panelBg(ctx, W, H, { radius: 30, tint: '#0b1a26', tintAlpha: 0.72, pad: 4 });
    drawText(ctx, h.levelName, 26, 34, { size: 22, fill: '#ffffff', weight: 900, align: 'left', outline: 'rgba(0,0,0,.5)', outlineWidth: 3 });
    drawText(ctx, 'STAGE ' + (h.stageIndex + 1) + '/' + h.stageCount + ' · ' + h.stageName, 26, 60, { size: 15, fill: 'rgba(255,255,255,.6)', weight: 700, align: 'left' });

    drawText(ctx, formatScore(h.score), W - 26, 40, { size: 34, fill: '#ffd23f', weight: 900, align: 'right', outline: 'rgba(0,0,0,.5)', outlineWidth: 4 });

    // star progress
    const th = h.thresholds || [1, 2, 3];
    const prog = clamp01(h.score / th[2]);
    progressBar(ctx, 26, 84, W - 52, 20, prog, {
      top: '#ffe585', bottom: '#f5a623',
      ticks: [th[0] / th[2], th[1] / th[2], 1],
    });
    for (let i = 0; i < 3; i++) {
      const sx = 26 + (W - 52) * clamp01(th[i] / th[2]);
      drawStarSmall(ctx, sx, 94, 13, i < h.stars);
    }

    // pigs + birds
    const py = 150;
    drawText(ctx, 'PIGS', 30, py, { size: 14, fill: 'rgba(255,255,255,.55)', weight: 900, align: 'left' });
    for (let i = 0; i < Math.min(8, h.pigsLeft); i++) drawPigIcon(ctx, 'small', 54 + i * 30, py + 34, 13);
    if (h.pigsLeft > 8) drawText(ctx, '+' + (h.pigsLeft - 8), 54 + 8 * 30 + 14, py + 34, { size: 16, fill: '#fff', weight: 900, align: 'left' });
    if (h.pigsLeft === 0) drawText(ctx, 'CLEAR!', 54, py + 34, { size: 20, fill: '#8ef05a', weight: 900, align: 'left' });

    drawText(ctx, 'BIRDS ' + h.birdsLeft, W - 30, py, { size: 14, fill: 'rgba(255,255,255,.55)', weight: 900, align: 'right' });

    if (h.state === 'intro') {
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      roundRect(ctx, 60, 196, W - 120, 46, 14); ctx.fill();
      drawText(ctx, h.hint || 'Get ready…', W / 2, 220, { size: 17, fill: '#ffffff', weight: 700, align: 'center' });
    }
  }

  _drawHudBirds(ctx, W, H) {
    const h = this.hud;
    ctx.clearRect(0, 0, W, H);
    if (!h) return;
    panelBg(ctx, W, H, { radius: 30, tint: '#0b1a26', tintAlpha: 0.72, pad: 4 });

    drawText(ctx, 'NEXT UP', 24, 30, { size: 15, fill: 'rgba(255,255,255,.55)', weight: 900, align: 'left' });

    // queue icons
    const ids = h.queueIds || [];
    const n = Math.min(6, ids.length);
    for (let i = 0; i < n; i++) {
      const cx = 44 + i * 52;
      ctx.beginPath(); ctx.arc(cx, 74, 24, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? 'rgba(255,210,63,.25)' : 'rgba(255,255,255,.08)';
      ctx.fill();
      ctx.strokeStyle = i === 0 ? 'rgba(255,210,63,.9)' : 'rgba(255,255,255,.25)';
      ctx.lineWidth = i === 0 ? 3 : 2;
      ctx.stroke();
      drawBirdIcon(ctx, ids[i], cx, 74, 19);
    }
    if (ids.length > 6) drawText(ctx, '+' + (ids.length - 6), 44 + 6 * 52, 74, { size: 18, fill: '#fff', weight: 900, align: 'left' });

    // loaded bird
    if (h.currentBird) {
      ctx.beginPath(); ctx.arc(W - 66, 74, 40, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(W - 66, 60, 6, W - 66, 74, 42);
      g.addColorStop(0, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,.05)');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,63,.8)'; ctx.lineWidth = 3; ctx.stroke();
      drawBirdIcon(ctx, h.currentBird, W - 66, 74, 32);
      drawText(ctx, h.currentBirdName, W - 66, 126, { size: 15, fill: '#ffffff', weight: 900, align: 'center' });
    }

    // power meter
    drawText(ctx, 'POWER', 24, 146, { size: 14, fill: 'rgba(255,255,255,.5)', weight: 900, align: 'left' });
    progressBar(ctx, 24, 156, W - 48, 16, h.charging ? h.power : 0, {
      top: h.power > 0.85 ? '#ff9b8f' : '#8ef05a', bottom: h.power > 0.85 ? '#d63a2c' : '#22a75f',
    });

    if (h.combo >= 3) {
      chip(ctx, W - 190, 138, 166, 34, 'COMBO x' + (Math.round(h.multiplier * 100) / 100), { size: 16, fill: 'rgba(255,90,60,.55)', edge: 'rgba(255,255,255,.3)' });
    }
  }

  _drawHudButtons(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);
  }

  _drawToast(ctx, W, H) {
    ctx.clearRect(0, 0, W, H);
    if (!this._toastText) return;
    const a = clamp01(this._toastT / 0.35);
    ctx.save();
    ctx.globalAlpha = a;
    panelBg(ctx, W, H, { radius: 34, tint: '#0b1a26', tintAlpha: 0.8, pad: 6, borderWidth: 3 });
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = a;
    wrapText(ctx, this._toastText, 34, H / 2 - 14, W - 68, 22, 27, 'center');
    ctx.restore();
  }

  /** In-world + HUD toast. Auto-hides after a few seconds. */
  toast(text) {
    this._toastText = String(text || '');
    this._toastT = 2.9;
    const p = this.panel.toast;
    p.markDirty();
    p.show();
  }

  /* ---------------------------------------------------------------- */

  dispose() {
    for (const k in this.panel) this.ui.remove(this.panel[k]);
    this.panel = {};
  }
}

/* ------------------------------------------------------------------ */
/* local canvas helpers                                                */
/* ------------------------------------------------------------------ */

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawStarSmall(ctx, cx, cy, r, on) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.44;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = on ? '#ffe585' : 'rgba(255,255,255,.22)';
  ctx.fill();
  ctx.strokeStyle = on ? '#c78f10' : 'rgba(255,255,255,.3)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Draws wrapped text; returns the Y after the last line. */
function wrapText(ctx, text, x, y, maxW, size, lineH, align) {
  ctx.font = (align === 'center' ? '700 ' : '700 ') + size + 'px ' + UI_FONT;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  const words = String(text).split(' ');
  let line = '';
  let cy = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillStyle = 'rgba(255,255,255,.78)';
      ctx.fillText(line, align === 'center' ? x + maxW / 2 : x, cy + size * 0.5);
      line = words[i];
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillStyle = 'rgba(255,255,255,.78)';
    ctx.fillText(line, align === 'center' ? x + maxW / 2 : x, cy + size * 0.5);
    cy += lineH;
  }
  ctx.textAlign = 'left';
  return cy;
}

export { roundRect, wrapText, UI_FONT };
