/* ============================================================
   Config.js — global tuning + quality presets
   Everything gameplay-feel related lives here so it can be
   balanced in one place.
   ============================================================ */

export const VERSION = '1.0.0';

/* ---------- World / physics scale ---------- */
export const CFG = {
  // one world unit == one metre. Human scale keeps VR comfortable.
  EYE_HEIGHT: 1.6,

  // Gravity is exaggerated vs. real life for a punchier, readable arc
  // (the same trick the 2D games use).
  GRAVITY: 22.0,

  // Slingshot geometry (world space, metres)
  SLING_POS: { x: 0, y: 0, z: -1.15 },   // base of the slingshot, on the ground
  FORK_HEIGHT: 1.34,                       // height of the pouch anchor
  MAX_PULL: 0.62,                          // max pouch travel from the fork
  MIN_PULL: 0.08,
  FORK_SPREAD: 0.19,                       // half distance between the two prongs

  // Launch
  SPEED_MIN: 9.0,
  SPEED_MAX: 27.0,
  CHARGE_TIME: 1.15,                       // seconds for the VR power gauge to fill

  // Structure / bird scale
  BLOCK_UNIT: 0.42,                        // base size of a "small" block
  BIRD_SCALE: 1.0,

  // Simulation
  FIXED_STEP: 1 / 60,
  MAX_SUBSTEPS: 4,
  SOLVER_ITERATIONS: 7,
  SETTLE_SPEED: 0.28,                      // below this the stage counts as calm
  SETTLE_TIME: 1.15,                       // seconds calm before we judge the shot
  MAX_SHOT_TIME: 13,                       // hard cap before judging a shot

  // Scoring
  SCORE_BLOCK: { wood: 500, glass: 500, ice: 500, stone: 1000, tnt: 1000, crate: 500 },
  SCORE_PIG: { small: 5000, medium: 7500, large: 10000, king: 15000, foreman: 12000, minipig: 3000 },
  SCORE_UNUSED_BIRD: 10000,

  // Gameplay feel
  TRAJECTORY_DOTS: 26,
  TRAJECTORY_SECONDS: 1.35,
  TRAJECTORY_FRACTION: 0.62,               // only the first part of the arc is shown

  // Debris & particles
  MAX_PARTICLES: 700,
  MAX_DEBRIS: 46,
  MAX_POPUPS: 12,

  // Camera / comfort
  COMFORT_FADE_SPEED: 3.2,
};

/* ---------- Quality presets (snapdragon 821 / adreno 530 friendly) ---------- */
export const QUALITY = {
  low: {
    label: 'LOW',
    shadows: false,
    shadowMapSize: 0,
    pixelRatio: 0.75,
    xrFramebufferScale: 0.8,
    particles: 0.45,
    debris: 0.5,
    sceneryDensity: 0.45,
    antialias: false,
    fogFar: 190,
    maxBodies: 150,
    clouds: 4,
    distantIslands: 4,
  },
  medium: {
    label: 'MEDIUM',
    shadows: true,
    shadowMapSize: 1024,
    pixelRatio: 1.0,
    xrFramebufferScale: 1.0,
    particles: 0.75,
    debris: 0.8,
    sceneryDensity: 0.75,
    antialias: false,
    fogFar: 260,
    maxBodies: 220,
    clouds: 7,
    distantIslands: 7,
  },
  high: {
    label: 'HIGH',
    shadows: true,
    shadowMapSize: 2048,
    pixelRatio: 1.5,
    xrFramebufferScale: 1.0,
    particles: 1.0,
    debris: 1.0,
    sceneryDensity: 1.0,
    antialias: true,
    fogFar: 340,
    maxBodies: 300,
    clouds: 10,
    distantIslands: 10,
  },
};

export const QUALITY_ORDER = ['low', 'medium', 'high'];

/* Which quality do we start on before the user picks one? */
export function defaultQuality() {
  if (typeof navigator === 'undefined') return 'medium';
  const ua = (navigator.userAgent || '').toLowerCase();
  // Oculus Go / mobile class hardware
  if (/oculus|quest|android|mobile/.test(ua)) return 'low';
  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 4) return 'medium';
  return 'high';
}

/* ---------- Colour palette (modern AB2 look) ---------- */
export const PAL = {
  red:        0xd8232a,
  redDark:    0x8f1219,
  redBelly:   0xf2d3a9,
  yellow:     0xf7c81c,
  yellowDark: 0xc8960c,
  blue:       0x2f9fe0,
  blueDark:   0x1a6ba3,
  black:      0x2c2f36,
  blackDark:  0x14161a,
  silver:     0xc7d2dc,
  silverDark: 0x8d99a6,
  white:      0xf4f7fa,
  green:      0x59b64a,
  greenDark:  0x2f7a2c,
  pigSkin:    0x6cc24a,
  pigSkinDk:  0x3f8c2b,
  pigSnout:   0x8fd96b,
  wood:       0xc98b45,
  woodDark:   0x8f5c26,
  stone:      0x9aa4ad,
  stoneDark:  0x666f78,
  glass:      0x9fe4ff,
  ice:        0xbfeaff,
  tnt:        0xd8402f,
  gold:       0xffd23f,
  grass:      0x63c74d,
  grassDark:  0x3e9b3a,
  dirt:       0x9c6b3f,
  sky:        0x79c8f5,
};
