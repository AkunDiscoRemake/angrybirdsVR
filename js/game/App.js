/* ============================================================
   App.js — the game shell.

   Owns the renderer, input, physics, effects, environment and UI,
   and drives the whole flow: menu → world → level → stage → result.
   ============================================================ */

import * as THREE from '../../vendor/three/three.module.js';
import * as CANNON from '../../vendor/cannon-es.js';
import { CFG, VERSION, QUALITY, QUALITY_ORDER, defaultQuality } from '../core/Config.js';
import { Save } from '../core/Save.js';
import { Audio } from '../core/Audio.js';
import { Renderer, createVRButton } from '../core/Renderer.js';
import { Input } from '../core/Input.js';
import { Physics } from '../core/Physics.js';
import { Effects } from '../gameplay/Effects.js';
import { Environment, THEMES } from '../world/Scenery.js';
import { UIManager } from '../ui/UI3D.js';
import { Screens, SCREEN, isBirdUnlocked } from '../ui/Screens.js';
import { Stage, STAGE_STATE } from '../gameplay/Stage.js';
import { Locomotion } from '../gameplay/Xr.js';
import { WORLDS, LEVELS } from '../levels/Data.js';
import { starsForScore } from '../gameplay/Scoring.js';
import { clamp, formatScore, nowMs } from '../core/Util.js';
import { BIRD_ORDER, birdDef } from '../characters/Birds.js';

const MENU_THEME = 'pigcity';

/** Aggregate three-star thresholds for a whole level. */
export function levelThresholds(level) {
  const t = [0, 0, 0];
  for (let i = 0; i < level.stages.length; i++) {
    for (let k = 0; k < 3; k++) t[k] += level.stages[i].stars[k];
  }
  return t;
}

export class App {
  constructor(dom) {
    this.dom = dom;
    this.mode = 'boot';            // boot | menu | playing | paused | result
    this.stage = null;
    this.env = null;
    this.run = null;
    this.qualityKey = defaultQuality();
    this.fps = 60;
    this._frames = 0;
    this._fpsClock = 0;
    this._perfClock = 0;
    this._last = 0;
    this._started = false;
    this._shake = new THREE.Vector3();
    this._dollyBase = new THREE.Vector3();
    this._dollyBaseYaw = 0;
    this._camPos = new THREE.Vector3();
    this._resetArmed = 0;
    this._knownBirds = {};
    this.bound = false;
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                               */
  /* ------------------------------------------------------------------ */

  async boot() {
    const step = async (v, msg) => {
      this.setProgress(v, msg);
      if (this.nextFrame) await this.nextFrame();
    };
    try {
      await step(0.08, 'Waking the birds…');
      Save.load();
      this.applySavedSettings(true);

      this.renderer = new Renderer(this.dom.canvas, {
        quality: this.qualityKey,
        onQualityChange: (k) => { this.qualityKey = k; },
        onSessionChange: (presenting) => this._onSession(presenting),
      });
      this.scene = this.renderer.scene;
      await step(0.24, 'Stringing the slingshot…');

      this.input = new Input(this.renderer, this.dom.canvas);
      this.physics = new Physics();
      this.physics.applyQuality(this.qualityKey);
      this.effects = new Effects(this.scene, this.qualityKey);

      this.ui = new UIManager(this.scene, this.renderer, this.input);
      this.locomotion = new Locomotion(this.renderer, this.input, {
        ground: (x, z) => (this.env ? this.env.groundHeight(x, z) : 0),
        radius: 8, zBack: 3.5, zForward: 18,
      });

      this.screens = new Screens(this, this._actions());
      await step(0.45, 'Painting the menus…');

      this.setTheme(MENU_THEME);
      await step(0.82, 'Building Pig City…');
      this.renderer.setPlayerPosition(0, 0, 3.2);
      this.renderer.setPlayerYaw(0);
      this.locomotion.setAnchor(0, 3.2, 0);

      this.vrButton = createVRButton(this.renderer, {
        label: 'ENTER VR',
        onState: (ok, reason) => {
          this.screens.setVRLabel(this.renderer.isXR ? 'EXIT VR' : (ok ? 'ENTER VR' : 'VR N/A'), ok || this.renderer.isXR);
          if (!ok && reason) this.vrReason = reason;
        },
      });

      this._bindDom();
      this._bindKeys();

      this.renderer.setAnimationLoop((t, frame) => this.frame(t, frame));
      this._started = true;

      this.hideLoading();
      this.gotoMenu();
      if (!Save.data.seenTutorial) {
        Save.data.seenTutorial = true;
        Save.write();
        this.screens.pushReturn(SCREEN.MAIN);
        this.screens.show(SCREEN.HELP);
      }
      return true;
    } catch (err) {
      this.fatal(err);
      return false;
    }
  }

  _actions() {
    return {
      onPlayLevel: (level) => this.playLevel(level, 0),
      onVR: () => this.toggleVR(),
      onResume: () => this.resume(),
      onPause: () => this.pause(),
      onRestartStage: () => this.restartStage(),
      onRestartLevel: () => { if (this.run) this.playLevel(this.run.level, 0); },
      onQuit: () => this.quitToMenu(),
      onNextStage: () => this.nextStage(),
      onNextLevel: () => this.nextLevel(),
      onReposition: () => this.reposition(2.6),
      onRecenter: () => this.reposition(-2.6),
      onSwapBird: () => this.swapBird(),
      onAbility: () => this.useAbility(),
      onRecalibrate: () => {
        this.renderer.recalibrateHeight();
        if (this.stage) this.locomotion.setAnchor(this.stage.playerPos.x, this.stage.playerPos.z, this.stage.playerYaw);
        this.toast('Floor height recalibrated');
      },
      onResetProgress: () => this.armReset(),
      onQuality: (k) => this.setQuality(k, true),
      onAudioSettings: () => this.applyAudio(),
      onSetting: (k, v) => this.applySetting(k, v),
      onToast: (t) => this.toast(t),
    };
  }

  applySavedSettings() {
    const s = Save.settings;
    this.qualityKey = s.autoQuality ? defaultQuality() : (s.quality || defaultQuality());
    this.applyAudio();
  }

  applyAudio() {
    const s = Save.settings;
    Audio.setMuted(!!s.muted);
    Audio.setSfxVolume(s.sfxVolume === undefined ? 0.85 : s.sfxVolume);
    Audio.setMusicVolume(s.musicVolume === undefined ? 0.4 : s.musicVolume);
    Audio.setMusicEnabled(s.musicOn !== false);
  }

  applySetting(key, value) {
    switch (key) {
      case 'snapTurn': this.input.snapTurnEnabled = !!value; break;
      case 'smoothTurn': this.input.smoothTurnEnabled = !!value; break;
      case 'smoothLocomotion': this.input.smoothLocomotion = !!value; break;
      case 'leftHanded': this.input.leftHanded = !!value; break;
      case 'showTrajectory': if (this.stage && this.stage.trajectory) this.stage.trajectory.setEnabled(!!value); break;
      case 'comfortVignette':
        this.renderer.setVignetteEnabled(!!value);
        this.locomotion.comfort = !!value;
        break;
      case 'showFps': this.dom.perf.style.display = value ? 'block' : 'none'; break;
      case 'musicOn': Audio.setMusicEnabled(!!value); break;
      default: break;
    }
  }

  syncAllSettings() {
    const s = Save.settings;
    this.input.snapTurnEnabled = s.snapTurn !== false;
    this.input.smoothTurnEnabled = !!s.smoothTurn;
    this.input.smoothLocomotion = !!s.smoothLocomotion;
    this.input.leftHanded = !!s.leftHanded;
    this.input.dwellEnabled = true;
    this.renderer.setVignetteEnabled(s.comfortVignette !== false);
    this.locomotion.comfort = s.comfortVignette !== false;
    this.dom.perf.style.display = s.showFps ? 'block' : 'none';
    if (this.stage && this.stage.trajectory) this.stage.trajectory.setEnabled(s.showTrajectory !== false);
    this.applyAudio();
  }

  setQuality(key, userChoice) {
    if (QUALITY_ORDER.indexOf(key) < 0) key = 'medium';
    this.qualityKey = key;
    Save.setSetting('quality', key);
    if (userChoice) Save.setSetting('autoQuality', false);
    this.renderer.applyQuality(key);
    this.physics.applyQuality(key);
    this.effects.setQuality(key);
    if (this.env) {
      const theme = this.env.themeId;
      const seed = this.env.seed;
      this.setTheme(theme, seed, true);
    }
    this.screens._syncSettingsButtons();
    if (this.screens.panel.settings.visible) this.screens.panel.settings.markDirty();
  }

  /* ------------------------------------------------------------------ */
  /* World / theme                                                      */
  /* ------------------------------------------------------------------ */

  setTheme(themeId, seed, force) {
    if (!THEMES[themeId]) themeId = MENU_THEME;
    if (this.env && this.env.themeId === themeId && !force) return;
    const q = QUALITY[this.qualityKey] || QUALITY.medium;
    if (this.env) this.env.dispose(this.scene);
    this.env = new Environment(themeId, {
      density: q.sceneryDensity,
      seed: seed === undefined ? 20260101 : seed,
      clouds: q.clouds,
    });
    this.env.applyTo(this.scene, this.qualityKey);
    this.locomotion.setGround((x, z) => this.env.groundHeight(x, z));
    const th = THEMES[themeId];
    Audio.startAmbience(th.ambience || 'wind');
  }

  groundHeight(x, z) { return this.env ? this.env.groundHeight(x, z) : 0; }

  /* ------------------------------------------------------------------ */
  /* Flow                                                               */
  /* ------------------------------------------------------------------ */

  gotoMenu() {
    this.clearStage();
    this.mode = 'menu';
    this.setTheme(MENU_THEME);
    this.renderer.setPlayerPosition(0, this.groundHeight(0, 3.2), 3.2);
    this.renderer.setPlayerYaw(0);
    this.locomotion.setAnchor(0, 3.2, 0);
    this.screens.hideHud();
    this.screens.show(SCREEN.MAIN);
    if (Save.settings.musicOn !== false) Audio.startMusic();
  }

  playLevel(level, stageIndex) {
    if (!level) return;
    const w = WORLDS[level.world];
    this.setTheme(w.theme, 20260101 + level.globalIndex * 137);
    this.run = {
      level: level,
      score: 0,
      stages: [],
      index: stageIndex || 0,
    };
    for (let i = 0; i < BIRD_ORDER.length; i++) this._knownBirds[BIRD_ORDER[i]] = isBirdUnlocked(BIRD_ORDER[i]);
    this.startStage(level, stageIndex || 0);
  }

  startStage(level, stageIndex) {
    this.clearStage();
    this.physics.clear();
    this._addGround();
    this.effects.clear();

    const self = this;
    this.stage = new Stage({
      renderer: this.renderer,
      input: this.input,
      scene: this.scene,
      physics: this.physics,
      effects: this.effects,
      audio: Audio,
      quality: this.qualityKey,
      theme: WORLDS[level.world].theme,
      groundHeight: (x, z) => self.groundHeight(x, z),
      setPlayer: (pos, yaw) => {
        self.renderer.setPlayerPosition(pos.x, pos.y, pos.z);
        self.renderer.setPlayerYaw(yaw);
        self.locomotion.setAnchor(pos.x, pos.z, yaw);
      },
      onStageEnd: (result) => self.onStageEnd(result),
      toast: (t) => self.toast(t),
    }, level, stageIndex);

    this.stage.build();
    if (this.stage.trajectory) this.stage.trajectory.setEnabled(Save.settings.showTrajectory !== false);
    this.mode = 'playing';
    this.stage.paused = false;
    this.screens.showHud();
    this.screens.hudWanted = true;
    Audio.startAmbience((THEMES[WORLDS[level.world].theme] || {}).ambience || 'wind');
    this.toast(level.name + ' — ' + this.stage.def.name);
  }

  _addGround() {
    const body = new CANNON.Body({
      mass: 0,
      material: this.physics.mat.ground,
      position: new CANNON.Vec3(0, 0, 0),
    });
    body.addShape(new CANNON.Plane());
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    body.gameData = { type: 'ground', kind: 'ground', object3d: null, layer: 0 };
    this.physics.add(body, { layer: 0 });
    this.groundBody = body;
  }

  clearStage() {
    if (this.stage) {
      this.stage.dispose();
      this.stage = null;
    }
  }

  restartStage() {
    if (!this.run) return;
    this.startStage(this.run.level, this.run.index);
  }

  nextStage() {
    if (!this.run) return;
    const next = this.run.index + 1;
    if (next >= this.run.level.stages.length) { this.nextLevel(); return; }
    this.run.index = next;
    this.startStage(this.run.level, next);
  }

  nextLevel() {
    if (!this.run) { this.gotoMenu(); return; }
    const next = LEVELS[this.run.level.globalIndex + 1];
    if (next) { this.playLevel(next, 0); return; }
    this.screens.selectedWorld = this.run.level.world;
    this.gotoMenu();
    this.screens.show(SCREEN.WORLDS);
  }

  quitToMenu() {
    this.run = null;
    this.gotoMenu();
  }

  pause() {
    if (this.mode !== 'playing' || !this.stage) return;
    this.mode = 'paused';
    this.stage.paused = true;
    this.screens.hudWanted = true;
    this.screens.show(SCREEN.PAUSE);
    Audio.stopStretch && Audio.stopStretch();
  }

  resume() {
    if (this.mode !== 'paused' || !this.stage) return;
    this.mode = 'playing';
    this.stage.paused = false;
    this.screens.showHud();
  }

  onStageEnd(result) {
    this.mode = 'result';
    if (this.stage) this.stage.paused = true;
    if (!this.run) return;

    if (result.won) {
      this.run.score += result.score;
      this.run.stages.push(result);
      if (result.isLastStage) {
        const th = levelThresholds(this.run.level);
        const stars = starsForScore(this.run.score, th);
        Save.recordLevel(this.run.level.id, stars, this.run.score);

        let unlockedBird = null;
        for (let i = 0; i < BIRD_ORDER.length; i++) {
          const id = BIRD_ORDER[i];
          if (!this._knownBirds[id] && isBirdUnlocked(id)) { unlockedBird = id; break; }
        }
        if (unlockedBird) { Audio.unlock(); this.toast(birdDef(unlockedBird).name + ' joined the flock!'); }

        this.screens.lastResult = {
          won: true,
          score: this.run.score,
          stars: stars,
          levelName: this.run.level.name,
          levelGlobalIndex: this.run.level.globalIndex,
          worldIndex: this.run.level.world,
          unlockedBird: unlockedBird,
          stages: this.run.stages.length,
        };
        this.run.index = this.run.level.stages.length - 1;
        this.screens.show(SCREEN.LEVEL_CLEAR);
        return;
      }
      this.screens.lastResult = result;
      this.screens.show(SCREEN.STAGE_CLEAR);
      return;
    }

    this.screens.lastResult = result;
    this.screens.show(SCREEN.FAILED);
  }

  /* ------------------------------------------------------------------ */
  /* In-game helpers                                                    */
  /* ------------------------------------------------------------------ */

  reposition(delta) {
    if (!this.stage) return;
    this.locomotion.advance(delta);
    Audio.click();
  }

  swapBird() {
    if (!this.stage) return;
    if (this.stage.hoveredBird) this.stage.swapBird(this.stage.hoveredBird);
    else this.stage.cycleBird(1);
  }

  useAbility() {
    if (!this.stage) return;
    if (!this.stage.useAbility()) {
      const b = this.stage.flying.length ? this.stage.flying[0] : null;
      if (b && !b.abilityId) this.toast(birdDef(b.id).name + ' has no ability — pure mass');
    }
  }

  toggleVR() {
    if (this.renderer.isXR) { this.renderer.exitVR(); return; }
    this.renderer.enterVR().catch((e) => {
      console.warn('[xr]', e);
      this.toast('Could not start VR: ' + (e && e.message ? e.message : 'unsupported'));
    });
  }

  armReset() {
    const t = nowMs();
    if (t - this._resetArmed < 4000 && this._resetArmed > 0) {
      this._resetArmed = 0;
      Save.reset();
      this.applySavedSettings();
      this.syncAllSettings();
      this.setQuality(defaultQuality(), false);
      this.toast('Progress erased');
      this.screens.show(SCREEN.MAIN);
      Audio.error();
      return;
    }
    this._resetArmed = t;
    this.toast('Press RESET PROGRESS again to erase everything');
  }

  toast(text, kind) {
    if (this.screens) this.screens.toast(text);
    const wrap = this.dom.toastWrap;
    if (!wrap || this.renderer.isXR) return;
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    wrap.appendChild(el);
    while (wrap.children.length > 4) wrap.removeChild(wrap.firstChild);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 400);
    }, 2400);
  }

  /* ------------------------------------------------------------------ */
  /* Frame                                                              */
  /* ------------------------------------------------------------------ */

  frame(time, xrFrame) {
    const t = (time === undefined ? nowMs() : time) / 1000;
    let dt = this._last ? t - this._last : 0.016;
    this._last = t;
    dt = clamp(dt, 0.0005, 0.05);

    void xrFrame;
    this.renderer.calibrateHeight();
    this.input.update(dt);

    // UI first: it may swallow the trigger press on a button
    this.ui.update(dt);

    const worldActive = !this.ui.blockWorldInteraction;
    if (this.stage && worldActive && this.mode === 'playing') {
      this.stage.update(dt);
    } else if (this.effects) {
      // keep particles alive behind menus / results
      this.effects.update(dt);
    }

    if (this.env) {
      this.renderer.headPosition(this._camPos);
      this.env.update(dt, this._camPos);
    }
    this.locomotion.update(dt);

    const hud = this.stage ? this.stage.getHud() : null;
    this.screens.update(dt, hud);

    this._updatePerf(dt);
    this._autoQuality(dt);

    this.input.endFrame();

    // camera shake (applied around the render so nothing accumulates)
    let shaken = false;
    if (this.effects && this.effects.shake > 0.001) {
      this.effects.getShakeOffset(this._shake);
      this._dollyBase.copy(this.renderer.dolly.position);
      this._dollyBaseYaw = this.renderer.dolly.rotation.y;
      this.renderer.dolly.position.add(this._shake);
      this.renderer.dolly.rotation.y += this._shake.x * 0.06;
      shaken = true;
    }

    this.renderer.render();

    if (shaken) {
      this.renderer.dolly.position.copy(this._dollyBase);
      this.renderer.dolly.rotation.y = this._dollyBaseYaw;
    }
  }

  _updatePerf(dt) {
    this._frames++;
    this._fpsClock += dt;
    if (this._fpsClock >= 0.5) {
      this.fps = this._frames / this._fpsClock;
      this._frames = 0;
      this._fpsClock = 0;
    }
    this._perfClock += dt;
    if (this._perfClock > 0.25) {
      this._perfClock = 0;
      if (Save.settings.showFps) {
        if (this.dom.perfFps) {
          this.dom.perfFps.textContent = Math.round(this.fps) + ' fps · ' + (this.renderer.triangles / 1000).toFixed(1) + 'k tris';
        }
        if (this.dom.perfCalls) {
          this.dom.perfCalls.textContent = this.renderer.drawCalls + ' draws · ' +
            (this.physics ? this.physics.dynBodies : 0) + ' bodies · ' + QUALITY[this.qualityKey].label;
        }
      }
      // desktop crosshair only while actually playing
      if (this.dom.crosshair) {
        const on = !this.renderer.isXR && this.mode === 'playing' && this.input.mode !== 'controller';
        if (on !== this._crossOn) { this._crossOn = on; this.dom.crosshair.classList.toggle('on', on); }
      }
    }
  }

  _autoQuality(dt) {
    if (!Save.settings.autoQuality) return;
    this._aqClock = (this._aqClock || 0) + dt;
    if (this._aqClock < 4) return;
    this._aqClock = 0;
    if (this.fps < 44 && this.qualityKey !== 'low') {
      const i = QUALITY_ORDER.indexOf(this.qualityKey);
      const next = QUALITY_ORDER[Math.max(0, i - 1)];
      if (next !== this.qualityKey) {
        this.setQuality(next, false);
        this.toast('Graphics set to ' + QUALITY[next].label + ' for smoother play');
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* DOM / keys                                                         */
  /* ------------------------------------------------------------------ */

  _bindDom() {
    if (this.bound) return;
    this.bound = true;
    const firstGesture = () => {
      Audio.resume();
      if (Save.settings.musicOn !== false && this.mode !== 'boot') Audio.startMusic();
      window.removeEventListener('pointerdown', firstGesture);
      window.removeEventListener('keydown', firstGesture);
      window.removeEventListener('touchstart', firstGesture);
    };
    window.addEventListener('pointerdown', firstGesture);
    window.addEventListener('keydown', firstGesture);
    window.addEventListener('touchstart', firstGesture);
    // Inside a headset there is no pointerdown/keydown: Input fires this hook
    // from the controller's first select, which is what unlocks the audio ctx.
    this.input.onFirstGesture = firstGesture;

    if (this.dom.controlsHelp) {
      this.dom.controlsHelp.innerHTML =
        '<b>Drag</b> hold to charge · release to fire &nbsp; <b>Space</b> ability &nbsp; ' +
        '<b>Esc</b> pause &nbsp; <b>R</b> restart &nbsp; <b>WASD</b> look &nbsp; <b>Q/E</b> turn';
    }
  }

  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (code === 'Escape') {
        if (this.mode === 'playing') this.pause();
        else if (this.mode === 'paused') this.resume();
        return;
      }
      if (code === 'KeyR' && this.mode === 'playing') { this.restartStage(); return; }
      if (code === 'KeyM') {
        Save.setSetting('muted', !Save.settings.muted);
        this.applyAudio();
        this.toast(Save.settings.muted ? 'Sound off' : 'Sound on');
        return;
      }
      if (code === 'KeyF') {
        Save.setSetting('showFps', !Save.settings.showFps);
        this.dom.perf.style.display = Save.settings.showFps ? 'block' : 'none';
        return;
      }
      if (this.mode === 'playing' && this.stage) {
        if (code === 'Digit1') this.stage.cycleBird(-1);
        if (code === 'Digit2') this.stage.cycleBird(1);
      }
    });
  }

  _onSession(presenting) {
    if (presenting) {
      this.renderer.calibrated = false;
      Audio.resume();
      this.toast('Look around, then hold the trigger to shoot');
    } else {
      this.renderer.setPlayerPosition(this.locomotion.dolly.position.x, this.groundHeight(this.locomotion.dolly.position.x, this.locomotion.dolly.position.z), this.locomotion.dolly.position.z);
    }
    this.screens.setVRLabel(presenting ? 'EXIT VR' : (this.renderer.vrSupported ? 'ENTER VR' : 'VR N/A'), presenting || this.renderer.vrSupported);
    if (this.stage) this.stage._placeHeld && this.stage._placeHeld();
    for (const k in this.screens.panel) {
      const p = this.screens.panel[k];
      if (p.visible) this.screens.placeFront(p, p.worldW > 1.6 ? 2.55 : 1.9, p.worldH > 1.5 ? 0.05 : -0.05);
    }
  }

  setProgress(v, msg) {
    if (this.dom.loadFill) this.dom.loadFill.style.width = Math.round(clamp(v, 0, 1) * 100) + '%';
    if (msg && this.dom.loadMsg) this.dom.loadMsg.textContent = msg;
  }

  hideLoading() {
    this.setProgress(1, 'Ready!');
    const el = this.dom.loading;
    if (el) {
      el.classList.add('done');
      setTimeout(() => { el.classList.add('hidden'); }, 700);
    }
    if (this.dom.hud) this.dom.hud.classList.remove('hud-hidden');
    if (this.dom.perf) this.dom.perf.style.display = Save.settings.showFps ? 'block' : 'none';
  }

  fatal(err) {
    console.error(err);
    const msg = (err && err.message) ? err.message : String(err || 'Unknown error');
    if (this.dom.fatalMsg) {
      this.dom.fatalMsg.textContent = msg + ' — Angry Birds 2 VR needs WebGL and ES modules. Try a recent Chrome, Edge, Firefox or the Oculus Browser.';
    }
    if (this.dom.fatal) this.dom.fatal.classList.remove('hidden');
    if (this.dom.loading) this.dom.loading.classList.add('hidden');
  }

  get version() { return VERSION; }
  get levels() { return LEVELS; }
  get worlds() { return WORLDS; }
}

export { STAGE_STATE, SCREEN, formatScore, CFG };
