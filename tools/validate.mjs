/* ============================================================
   tools/validate.mjs — offline build check for the whole project.

   Runs in plain Node (no browser needed):

     1. `node --check` on every JS file in the repo.
     2. A scan for syntax that Oculus Go's Chrome 70/71 cannot parse.
     3. Stubs just enough DOM/canvas to import the game modules, then
        actually BUILDS every stage of every level and asserts the
        result is sane (finite positions, valid ids, ascending star
        thresholds, body budget, clear spawn corridor…).

   Usage:  node tools/validate.mjs [--quiet]
   ============================================================ */

import { readdirSync, statSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QUIET = process.argv.indexOf('--quiet') >= 0;

const problems = [];
const warnings = [];
let checks = 0;

function log(...a) { if (!QUIET) console.log(...a); }
function fail(msg) { problems.push(msg); console.error('  ✗ ' + msg); }
function warn(msg) { warnings.push(msg); if (!QUIET) console.warn('  ! ' + msg); }
function ok(msg) { checks++; log('  ✓ ' + msg); }

/* ------------------------------------------------------------------ */
/* 1. collect files                                                    */
/* ------------------------------------------------------------------ */

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules' || name === 'vendor') continue;
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (name.endsWith('.js') || name.endsWith('.mjs')) out.push(p);
  }
  return out;
}

const files = walk(path.join(ROOT, 'js')).concat(walk(path.join(ROOT, 'tools')));
log('\n[1/4] Syntax check — ' + files.length + ' files');

const tmp = path.join(os.tmpdir(), 'ab2vr_check_' + process.pid + '.mjs');
let syntaxFails = 0;
for (const f of files) {
  writeFileSync(tmp, readFileSync(f));
  try {
    execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
    checks++;
  } catch (e) {
    syntaxFails++;
    fail('syntax: ' + path.relative(ROOT, f) + '\n' + String(e.stderr || e.message).split('\n').slice(0, 6).join('\n'));
  }
}
try { unlinkSync(tmp); } catch (e) { /* ignore */ }
if (!syntaxFails) ok('all files parse');

/* ------------------------------------------------------------------ */
/* 2. Oculus Go (Chrome 70/71) compatibility scan                      */
/* ------------------------------------------------------------------ */

log('\n[2/4] ES2017 compatibility scan (Oculus Go)');

const FORBIDDEN = [
  { re: /\?\?=?/, name: 'nullish coalescing / assignment (??, ??=)' },
  { re: /[a-zA-Z0-9_\)\]]\?\.[a-zA-Z0-9_\(\[]/, name: 'optional chaining (?.)' },
  { re: /(\|\|=|&&=)/, name: 'logical assignment (||=, &&=)' },
  { re: /Object\.hasOwn\s*\(/, name: 'Object.hasOwn' },
  { re: /\.at\s*\(\s*-?\d/, name: 'Array/String.prototype.at' },
  { re: /(^|[^'"`\w])static\s*\{/, name: 'class static block' },
  { re: /this\.#\w+/, name: 'private class field' },
  { re: /^\s*#\w+\s*[;=(]/, name: 'private class field declaration' },
  { re: /structuredClone\s*\(/, name: 'structuredClone' },
  { re: /globalThis\.\w+\s*\?\?=/, name: 'nullish assignment' },
  { re: /\.replaceAll\s*\(/, name: 'String.prototype.replaceAll' },
  { re: /new WeakRef|\.deref\(\)/, name: 'WeakRef' },
  { re: /Array\.prototype\.flat|\.flatMap\s*\(/, name: 'Array.prototype.flat/flatMap' },
  { re: /Object\.fromEntries/, name: 'Object.fromEntries' },
  { re: /import\s*\(/, name: 'dynamic import()' },
  { re: /export\s*\*\s*as\s/, name: 'export * as ns' },
];

let compatFails = 0;
for (const f of files) {
  const rel = path.relative(ROOT, f);
  if (rel.indexOf('tools' + path.sep) === 0) continue;   // this file is Node-only
  const src = readFileSync(f, 'utf8');
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.indexOf('//') === 0 || trimmed.indexOf('*') === 0) continue;
    for (const rule of FORBIDDEN) {
      if (rule.re.test(line)) {
        // allow ** only inside comments/strings is hard; exponent operator is
        // ES2016 and fine on Chrome 70, so it is intentionally not in the list.
        compatFails++;
        fail('ES-compat: ' + rel + ':' + (i + 1) + ' ' + rule.name + '  →  ' + trimmed.slice(0, 110));
      }
    }
  }
}
if (!compatFails) ok('no post-ES2017 syntax in game code');

/* ------------------------------------------------------------------ */
/* 3. DOM stubs, then import the real modules                          */
/* ------------------------------------------------------------------ */

log('\n[3/4] Importing game modules with DOM stubs');

function makeCtx(canvas) {
  const grad = { addColorStop() {} };
  const base = {
    canvas: canvas,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createConicGradient: () => grad,
    createPattern: () => null,
    measureText: (t) => ({ width: String(t).length * 9, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w | 0, height: h | 0 }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w | 0, height: h | 0 }),
    putImageData() {},
    getLineDash: () => [],
    setLineDash() {},
    save() {}, restore() {},
  };
  return new Proxy(base, {
    get(t, k) {
      if (k in t) return t[k];
      if (typeof k === 'symbol') return undefined;
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
    has() { return true; },
  });
}

function makeCanvas(w, h) {
  const c = {
    width: w || 300, height: h || 150,
    style: {}, nodeName: 'CANVAS',
    clientWidth: w || 300, clientHeight: h || 150,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w || 300, height: h || 150, right: w || 300, bottom: h || 150 }),
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute: () => null,
    toDataURL: () => 'data:,',
    getContext: () => makeCtx(c),
  };
  return c;
}

const listeners = {};
globalThis.window = {
  devicePixelRatio: 1,
  innerWidth: 1280, innerHeight: 720,
  addEventListener(k, fn) { (listeners[k] = listeners[k] || []).push(fn); },
  removeEventListener() {},
  requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 0),
  matchMedia: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }),
  localStorage: {
    _d: {},
    getItem(k) { return Object.prototype.hasOwnProperty.call(this._d, k) ? this._d[k] : null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
  },
  navigator: { userAgent: 'node', xr: undefined, getGamepads: () => [] },
  performance: { now: () => Date.now() },
  location: { href: 'http://localhost/', reload() {} },
};
function defGlobal(name, value) {
  try { Object.defineProperty(globalThis, name, { value: value, writable: true, configurable: true }); }
  catch (e) { try { globalThis[name] = value; } catch (e2) { /* node exposes some as getters */ } }
}
defGlobal('navigator', globalThis.window.navigator);
defGlobal('performance', { now: () => Date.now() });
globalThis.document = {
  readyState: 'complete',
  createElement: (tag) => (tag === 'canvas' ? makeCanvas(1, 1) : { style: {}, addEventListener() {}, appendChild() {} }),
  createElementNS: (ns, tag) => (tag === 'canvas' ? makeCanvas(1, 1) : { style: {}, addEventListener() {} }),
  getElementById: () => null,
  addEventListener() {}, removeEventListener() {},
  body: { classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, style: {} },
  documentElement: { style: {} },
};
defGlobal('self', globalThis.window);
defGlobal('localStorage', globalThis.window.localStorage);
defGlobal('requestAnimationFrame', globalThis.window.requestAnimationFrame);
defGlobal('matchMedia', globalThis.window.matchMedia);
defGlobal('HTMLCanvasElement', function HTMLCanvasElement() {});
defGlobal('Image', function Image() { this.addEventListener = () => {}; });
defGlobal('OffscreenCanvas', function OffscreenCanvas(w, h) { return makeCanvas(w, h); });

const consoleErrors = [];
const realError = console.error;
const realWarn = console.warn;
console.error = (...a) => { consoleErrors.push(a.join(' ')); };
console.warn = (...a) => { consoleErrors.push(a.join(' ')); };

const j = (p) => pathToFileURL(path.join(ROOT, p)).href;

let THREE, CANNON, Data, Builder, Physics, Birds, Pigs, Blocks, Scenery, Scoring;
try {
  THREE = await import(j('vendor/three/three.module.js'));
  CANNON = await import(j('vendor/cannon-es.js'));
  Data = await import(j('js/levels/Data.js'));
  Builder = await import(j('js/levels/Builder.js'));
  Physics = await import(j('js/core/Physics.js'));
  Birds = await import(j('js/characters/Birds.js'));
  Pigs = await import(j('js/characters/Pigs.js'));
  Blocks = await import(j('js/world/Blocks.js'));
  Scenery = await import(j('js/world/Scenery.js'));
  Scoring = await import(j('js/gameplay/Scoring.js'));
  ok('all modules imported');
} catch (e) {
  console.error = realError;
  fail('module import: ' + (e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n') : e));
  summary();
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* 4. build every stage                                                */
/* ------------------------------------------------------------------ */

log('\n[4/4] Building every stage');

const MAX_BODIES = 210;
const stageIds = {};
const levelIds = {};
let totalStages = 0, totalBlocks = 0, totalPigs = 0, maxBodiesSeen = 0;

for (const level of Data.LEVELS) {
  if (levelIds[level.id]) fail('duplicate level id ' + level.id);
  levelIds[level.id] = true;

  if (!Data.WORLDS[level.world]) { fail(level.id + ': bad world index'); continue; }
  if (!Scenery.THEMES[Data.WORLDS[level.world].theme]) fail(level.id + ': unknown theme ' + Data.WORLDS[level.world].theme);
  if (!level.name || !level.stages || !level.stages.length) { fail(level.id + ': missing name/stages'); continue; }

  for (let si = 0; si < level.stages.length; si++) {
    const stage = level.stages[si];
    const tag = level.id + '/s' + (si + 1) + ' (' + stage.id + ')';
    if (stageIds[stage.id]) fail('duplicate stage id ' + stage.id);
    stageIds[stage.id] = true;
    totalStages++;

    // ---- static data checks ----
    if (!Array.isArray(stage.birds) || stage.birds.length < 2 || stage.birds.length > 7) fail(tag + ': birds must be 2..7');
    const seenBird = {};
    for (const b of stage.birds || []) {
      if (!Birds.BIRD_DEFS[b]) fail(tag + ': unknown bird id "' + b + '"');
      if (seenBird[b]) fail(tag + ': duplicate bird "' + b + '"');
      seenBird[b] = true;
    }
    if (!Array.isArray(stage.stars) || stage.stars.length !== 3) fail(tag + ': needs exactly 3 star thresholds');
    else if (!(stage.stars[0] < stage.stars[1] && stage.stars[1] < stage.stars[2])) fail(tag + ': star thresholds must ascend');
    if (typeof stage.build !== 'function') { fail(tag + ': missing build()'); continue; }

    // ---- actually build it ----
    const physics = new Physics.Physics();
    const scene = new THREE.Scene();
    const theme = Data.WORLDS[level.world].theme;
    const seed = 20260101 + level.globalIndex * 137;
    const sb = new Builder.StageBuilder(physics, scene, {
      seed: seed,
      theme: theme,
      ground: (x, z) => Scenery.terrainHeight(Scenery.THEMES[theme], seed, x, z),
    });
    // the game's ground plane (App._addGround) — stages are built on top of it
    const ground = new CANNON.Body({ mass: 0, material: physics.mat.ground, position: new CANNON.Vec3(0, 0, 0) });
    ground.addShape(new CANNON.Plane());
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    ground.gameData = { type: 'ground', kind: 'ground', object3d: null, layer: 0 };
    physics.add(ground, { layer: 0 });

    let data = null;
    try {
      stage.build(sb);
      data = sb.finish();
    } catch (e) {
      fail(tag + ': build threw — ' + (e && e.message ? e.message : e));
      continue;
    }

    const blocks = data.blocks, pigs = data.pigs;
    totalBlocks += blocks.length;
    totalPigs += pigs.length;

    if (pigs.length < 1) fail(tag + ': no pigs');
    if (blocks.length < 4) fail(tag + ': only ' + blocks.length + ' blocks');

    const dyn = blocks.length + pigs.length;
    maxBodiesSeen = Math.max(maxBodiesSeen, dyn);
    if (dyn > MAX_BODIES) fail(tag + ': ' + dyn + ' dynamic bodies (budget ' + MAX_BODIES + ')');

    // spawn corridor must be clear
    const sp = data.spawn;
    for (const b of blocks) {
      const p = b.mesh.position;
      if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z)) { fail(tag + ': non-finite block position'); break; }
      if (p.y < -0.6) warn(tag + ': block below ground at y=' + p.y.toFixed(2));
      if (Math.abs(p.x) > 46 || p.z > 14 || p.z < -72) fail(tag + ': block out of bounds ' + p.x.toFixed(1) + ',' + p.z.toFixed(1));
      const dx = p.x - sp.x, dz = p.z - (sp.z + 0.6);
      if (Math.abs(dx) < 1.1 && Math.abs(dz) < 1.1 && p.y < 2.2) fail(tag + ': block blocks the player spawn');
    }
    for (const p of pigs) {
      const q = p.mesh.position;
      if (!isFinite(q.x) || !isFinite(q.y) || !isFinite(q.z)) { fail(tag + ': non-finite pig position'); break; }
      if (!Pigs.PIG_DEFS[p.pigType]) fail(tag + ': unknown pig type ' + p.pigType);
      if (q.y < -0.5) warn(tag + ': pig below ground y=' + q.y.toFixed(2));
    }

    // every dynamic body registered with physics and tagged
    let untagged = 0;
    for (const b of physics.world.bodies) if (b.mass > 0 && !b.gameData) untagged++;
    if (untagged) fail(tag + ': ' + untagged + ' dynamic bodies without gameData');

    // merged deco meshes must have produced geometry (attribute mismatches return null)
    if (sb.decoSolid.length && !sb.decoMesh) warn(tag + ': solid deco merge produced no mesh');

    // settle the physics for a moment: nothing should explode or tunnel
    let maxSpeed = 0;
    for (let f = 0; f < 90; f++) {
      physics.step(1 / 60);
      physics.sync();
      maxSpeed = Math.max(maxSpeed, physics.maxSpeed());
    }
    if (maxSpeed > 26) warn(tag + ': structure is unstable at spawn (peak speed ' + maxSpeed.toFixed(1) + ' m/s)');

    // after settling, pigs must still be alive and above the void
    let fell = 0;
    for (const p of pigs) if (p.body && p.body.position.y < -3) fell++;
    if (fell) fail(tag + ': ' + fell + ' pigs fell through the world while settling');

    // scoring sanity
    if (Scoring.starsForScore(stage.stars[2], stage.stars) !== 3) fail(tag + ': starsForScore broken');
    if (Scoring.starsForScore(stage.stars[0] - 1, stage.stars) !== 0) fail(tag + ': starsForScore broken (low)');

    // tear down
    sb.dispose();
    physics.dispose();
    scene.clear();
  }
}

console.error = realError;
console.warn = realWarn;

if (consoleErrors.length) {
  const uniq = Array.from(new Set(consoleErrors)).slice(0, 12);
  for (const e of uniq) warn('three/cannon reported: ' + e.slice(0, 200));
}

ok(Data.WORLDS.length + ' worlds, ' + Data.LEVELS.length + ' levels, ' + totalStages + ' stages built');
ok(totalBlocks + ' blocks, ' + totalPigs + ' pigs, peak ' + maxBodiesSeen + ' dynamic bodies');

/* ------------------------------------------------------------------ */

function summary() {
  console.log('\n──────────────────────────────────────────');
  console.log('checks passed : ' + checks);
  console.log('warnings      : ' + warnings.length);
  console.log('problems      : ' + problems.length);
  console.log('──────────────────────────────────────────');
  if (problems.length) {
    console.log('\nPROBLEMS:');
    for (const p of problems) console.log(' • ' + p);
  }
}

summary();
process.exit(problems.length ? 1 : 0);
