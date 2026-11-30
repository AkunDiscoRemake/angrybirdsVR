/* ============================================================
   main.js — entry point. No build step, no CDN, no backend:
   everything is static and GitHub-Pages friendly.
   ============================================================ */

import { App } from './game/App.js';
import { VERSION } from './core/Config.js';

const TIPS = [
  'TIP · Hold the trigger longer to pull the band back further.',
  'TIP · Aim above the pigs — gravity pulls the bird down fast.',
  'TIP · TNT chains score more than hitting pigs one by one.',
  'TIP · Tap the ability the moment the bird is inside the fort.',
  'TIP · Glass shatters easily. Stone needs a heavy bird.',
  'TIP · Unused birds are worth 10,000 points each.',
  'TIP · Point at a waiting bird and press SWAP to reorder the flock.',
  'TIP · Terence has no ability. He does not need one.',
  'TIP · Swipe the touchpad left or right to snap turn.',
  'TIP · Recalibrate the floor height in Settings if you play seated.',
];

function ready(fn) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
  else fn();
}

function nextFrame() {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
  });
}

ready(async () => {
  const $ = (id) => document.getElementById(id);
  const dom = {
    canvas: $('scene'),
    loading: $('loading'),
    loadFill: $('load-fill'),
    loadMsg: $('load-msg'),
    loadTip: $('load-tip'),
    hud: $('hud'),
    vrButton: $('vr-button'),
    perf: $('perf'),
    perfFps: $('perf-fps'),
    perfCalls: $('perf-calls'),
    crosshair: $('crosshair'),
    toastWrap: $('toast-wrap'),
    controlsHelp: $('controls-help'),
    fatal: $('fatal'),
    fatalMsg: $('fatal-msg'),
    fatalReload: $('fatal-reload'),
  };

  if (dom.loadTip) dom.loadTip.textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  if (dom.fatalReload) dom.fatalReload.addEventListener('click', () => window.location.reload());

  const app = new App(dom);
  app.nextFrame = nextFrame;
  window.AB2VR = app;

  // Surface any hard failure instead of leaving a black screen.
  let reported = false;
  const report = (err) => {
    if (reported) return;
    reported = true;
    app.fatal(err && (err.error || err.reason || err));
  };
  window.addEventListener('error', (e) => { if (e && e.error) report(e.error); });
  window.addEventListener('unhandledrejection', (e) => report(e));

  try {
    await app.boot();
    console.log('%cAngry Birds 2 VR ' + VERSION, 'color:#ffd23f;font-weight:bold');
  } catch (err) {
    report(err);
  }
});
