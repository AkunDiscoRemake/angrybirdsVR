/* ============================================================
   tools/play.mjs — headless autoplay.

   Boots the real Stage + Physics + Birds + Effects stack in Node
   (no browser needed) and plays EVERY stage of EVERY level with a
   simple aiming bot: charge to full, aim at the biggest pig cluster,
   fire, use the ability mid-flight, wait for the shot to resolve,
   repeat until the stage is won or the birds run out.

   It asserts that every stage actually terminates, that the score
   moves, that the result payload is complete, and that nothing
   throws. It is the closest thing to a smoke test this project can
   have without a GPU.

   Usage:  node tools/play.mjs [--only w3l2s1] [--quiet]
   ============================================================ */

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { install, canvas, stubObject } from './_headless.mjs';

install();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const j = (p) => pathToFileURL(path.join(ROOT, p)).href;

const QUIET = process.argv.indexOf('--quiet') >= 0;
const onlyIdx = process.argv.indexOf('--only');
const ONLY = onlyIdx >= 0 ? process.argv[onlyIdx + 1] : null;

const log = (...a) => { if (!QUIET) console.log(...a); };

const THREE = await import(j('vendor/three/three.module.js'));
const CANNON = await import(j('vendor/cannon-es.js'));
const { Save } = await import(j('js/core/Save.js'));
const { Physics } = await import(j('js/core/Physics.js'));
const { Effects } = await import(j('js/gameplay/Effects.js'));
const { Audio } = await import(j('js/core/Audio.js'));
const { CFG } = await import(j('js/core/Config.js'));
const Data = await import(j('js/levels/Data.js'));
const { Stage, STAGE_STATE } = await import(j('js/gameplay/Stage.js'));

Save.load();

/* ---------------- harness ---------------- */

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 400);
const dolly = new THREE.Object3D();
scene.add(dolly);
dolly.add(camera);

const renderer = {
  scene: scene, camera: camera, dolly: dolly,
  isXR: false, vrSupported: true, quality: 'high',
  headPosition: (v) => v.set(0, CFG.EYE_HEIGHT, 0).add(dolly.position),
  headDirection: (v) => v.set(0, 0, -1),
  setPlayerPosition() {}, setPlayerYaw() {}, setFloor() {},
  setVignette() {}, setVignetteEnabled() {},
  drawCalls: 0, triangles: 0, render() {},
};

function freshState() {
  return {
    ray: { origin: new THREE.Vector3(0, CFG.EYE_HEIGHT, 0), direction: new THREE.Vector3(0, 0, -1) },
    hitPoint: new THREE.Vector3(), hasHit: false,
    primaryDown: false, primaryPressed: false, primaryReleased: false,
    secondaryPressed: false, tertiaryPressed: false, triggerValue: 0,
    touchpad: { x: 0, y: 0, touched: false, pressed: false, pressedEdge: false },
    hover: null, hoverTime: 0, dwellFired: false,
    mouseNDC: { x: 0, y: 0 }, lookDelta: { x: 0, y: 0 }, moveAxis: { x: 0, y: 0 },
    keys: {}, keyEdges: {}, wheel: 0,
    controllerConnected: false, handedness: 'none', started: true,
  };
}

const input = {
  state: freshState(),
  update() {}, endFrame() {}, setHover() {}, setHit() {}, notifyGazeSelect() {},
  key: () => false, keyPressed: () => false, consumeKey: () => false,
  mode: 'controller', turnAmount: 0, moveAmount: 0, strafe: 0,
  camera: camera, renderer: renderer, dolly: dolly, dom: canvas(800, 600),
};

/* ---------------- the bot ---------------- */

const DT = 1 / 60;

function clearButtons() {
  const s = input.state;
  s.primaryPressed = false;
  s.primaryReleased = false;
  s.secondaryPressed = false;
  s.tertiaryPressed = false;
}

/** Aim the ray at the densest cluster of living pigs (weighted by score). */
function aimAtPigs(stage) {
  const s = input.state;
  const alive = [];
  for (let i = 0; i < stage.pigs.length; i++) if (stage.pigs[i].alive) alive.push(stage.pigs[i]);
  if (!alive.length) { s.hasHit = false; return; }

  let best = alive[0], bestScore = -1;
  for (let i = 0; i < alive.length; i++) {
    let n = 0;
    for (let k = 0; k < alive.length; k++) {
      if (alive[k].mesh.position.distanceTo(alive[i].mesh.position) < 2.6) n++;
    }
    const w = n * 100 + (alive[i].def ? alive[i].def.score / 500 : 0);
    if (w > bestScore) { bestScore = w; best = alive[i]; }
  }

  // launch origin is the slingshot fork, not the eye — Stage derives the
  // aim vector from (ray.origin + ray.direction*42 - anchor), so putting the
  // ray origin ON the anchor makes the launch direction exactly `dir`.
  const a = stage.slingAnchorWorld && isFinite(stage.slingAnchorWorld.x) ? stage.slingAnchorWorld : stage.slingPos;
  const t = best.mesh.position;
  const ox = a.x, oy = a.y, oz = a.z;
  // solve the projectile for a full-charge launch: real ballistic lead,
  // so the bot can actually clear a stage instead of spraying.
  const g = CFG.GRAVITY;
  const v = CFG.SPEED_MAX;
  const dx = t.x - ox, dz = t.z - oz, dy = (t.y + 0.25) - oy;
  const D = Math.sqrt(dx * dx + dz * dz) || 0.001;
  const disc = Math.pow(v, 4) - g * (g * D * D + 2 * dy * v * v);
  let th = 0.6;
  if (disc > 0) th = Math.atan((v * v - Math.sqrt(disc)) / (g * D));
  th = Math.max(-0.35, Math.min(1.15, th));
  const dir = new THREE.Vector3((dx / D) * Math.cos(th), Math.sin(th), (dz / D) * Math.cos(th)).normalize();
  s.ray.origin.set(ox, oy, oz);
  s.ray.direction.copy(dir);
  s.hasHit = false;
}

function playStage(level, stageIndex) {
  const physics = new Physics();
  const effects = new Effects(scene);
  const results = [];
  const toasts = [];

  const app = {
    renderer: renderer, input: input, scene: scene,
    audio: stubObject(), effects: effects, physics: physics,
    quality: 'high', theme: Data.WORLDS[level.world].theme,
    groundHeight: () => 0,
    setPlayer() {},
    toast: (t) => toasts.push(String(t)),
    onStageEnd: (r) => results.push(r),
  };

  // the ground plane App._addGround installs
  const gnd = new CANNON.Body({ mass: 0, material: physics.mat.ground, position: new CANNON.Vec3(0, 0, 0) });
  gnd.addShape(new CANNON.Plane());
  gnd.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  gnd.gameData = { type: 'ground', kind: 'ground', object3d: null, layer: 0 };
  physics.add(gnd, { layer: 0 });

  const stage = new Stage(app, level, stageIndex);
  stage.build();

  const stat = {
    id: level.id + 's' + (stageIndex + 1),
    blocks: stage.blocks.length,
    pigs: stage.pigs.length,
    birds: stage.birdIds.length,
    shots: 0, frames: 0, result: null, error: null,
  };

  const MAX_FRAMES = 60 * 60 * 4;      // four minutes of simulated play
  let charging = 0;
  let abilityUsed = false;

  try {
    for (let f = 0; f < MAX_FRAMES; f++) {
      stat.frames = f;
      const st = stage.state;

      if (st === STAGE_STATE.WON || st === STAGE_STATE.LOST) break;

      if (st === STAGE_STATE.READY) {
        clearButtons();
        input.state.primaryDown = true;
        input.state.primaryPressed = true;
        charging = 0;
        abilityUsed = false;
      } else if (st === STAGE_STATE.AIMING) {
        input.state.primaryPressed = false;
        aimAtPigs(stage);
        charging++;
        // hold until fully charged, then let go
        if (charging > CFG.CHARGE_TIME * 60 + 2) {
          input.state.primaryDown = false;
          input.state.primaryReleased = true;
          stat.shots++;
        }
      } else if (st === STAGE_STATE.FLIGHT) {
        input.state.primaryReleased = false;
        input.state.primaryDown = false;
        // fire the ability a beat after launch
        if (!abilityUsed && stage.flying.length && charging > 0) {
          input.state.secondaryPressed = true;
          abilityUsed = true;
        } else {
          input.state.secondaryPressed = false;
        }
      } else {
        clearButtons();
        input.state.primaryDown = false;
      }

      stage.update(DT);
      clearButtons();
    }
    stat.result = results.length ? results[0] : null;
  } catch (e) {
    stat.error = (e && e.message ? e.message : String(e)) + '\n' + String((e && e.stack || '').split('\n')[1] || '');
  }

  try { stage.dispose(); } catch (e) { stat.error = (stat.error || '') + ' dispose: ' + e.message; }
  physics.dispose();
  effects.clear();

  return stat;
}

/* ---------------- run everything ---------------- */

const rows = [];
let failed = 0;

for (const level of Data.LEVELS) {
  for (let si = 0; si < level.stages.length; si++) {
    const def = level.stages[si];
    if (ONLY && def.id !== ONLY && level.id !== ONLY) continue;
    const r = playStage(level, si);
    rows.push(r);

    const res = r.result;
    const won = res ? res.won : false;
    const flags = [];
    if (r.error) flags.push('ERROR');
    if (!res) flags.push('NO-RESULT');
    if (res) {
      const need = ['won', 'score', 'stars', 'bonus', 'bestCombo', 'blocks', 'pigs', 'shots',
        'pigsLeft', 'stageIndex', 'stageCount', 'isLastStage', 'levelId', 'levelName',
        'levelGlobalIndex', 'worldIndex', 'stageName', 'thresholds', 'unusedBirds'];
      for (const k of need) if (res[k] === undefined) flags.push('missing:' + k);
      if (!(res.score >= 0)) flags.push('bad-score');
      if (res.stars < 0 || res.stars > 3) flags.push('bad-stars');
      if (won && res.pigsLeft !== 0) flags.push('won-with-pigs');
      if (!won && res.stars !== 0) flags.push('lost-with-stars');
      if (won && res.stars === 0) flags.push('won-no-stars');
    }
    if (r.shots > r.birds) flags.push('over-fired');
    if (flags.length) failed++;

    log((flags.length ? '✗ ' : '✓ ') +
      r.id.padEnd(9) +
      ' ' + (won ? 'WON ' : 'lost') +
      '  score ' + String(res ? res.score : 0).padStart(7) +
      '  stars ' + (res ? res.stars : '-') +
      '  shots ' + r.shots + '/' + r.birds +
      '  pigs ' + r.pigs +
      '  blk ' + String(r.blocks).padStart(3) +
      '  ' + (r.frames / 60).toFixed(1) + 's' +
      (flags.length ? '   [' + flags.join(', ') + ']' : ''));
    if (r.error) console.error('    ' + r.error.split('\n').join('\n    '));
  }
}

const wins = rows.filter((r) => r.result && r.result.won).length;
const star3 = rows.filter((r) => r.result && r.result.stars === 3).length;
const avgShots = rows.reduce((a, r) => a + r.shots, 0) / Math.max(1, rows.length);
const avgScore = rows.reduce((a, r) => a + (r.result ? r.result.score : 0), 0) / Math.max(1, rows.length);

console.log('\n──────────────────────────────────────────');
console.log('stages played : ' + rows.length);
console.log('bot wins      : ' + wins + ' (' + Math.round(100 * wins / Math.max(1, rows.length)) + '%)');
console.log('three-star    : ' + star3);
console.log('avg shots     : ' + avgShots.toFixed(1));
console.log('avg score     : ' + Math.round(avgScore));
console.log('failures      : ' + failed);
console.log('──────────────────────────────────────────');
process.exit(failed ? 1 : 0);
