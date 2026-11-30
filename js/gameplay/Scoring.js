/* ============================================================
   Scoring.js — points, combos and the three-star rating.
   ============================================================ */

import { CFG } from '../core/Config.js';
import { PIG_DEFS } from '../characters/Pigs.js';
import { clamp, formatScore } from '../core/Util.js';

export const BLOCK_SCORE = CFG.SCORE_BLOCK;

/** Combo window: hits inside this many seconds chain together. */
export const COMBO_WINDOW = 1.35;
export const COMBO_MAX = 8;

/** Bigger pieces are worth more; volume is in cubic metres. */
export function blockScore(kind, volume) {
  const base = BLOCK_SCORE[kind] === undefined ? 500 : BLOCK_SCORE[kind];
  const v = clamp(volume === undefined ? 0.05 : volume, 0.004, 4);
  return Math.round(base * (0.35 + v * 3.4));
}

export function pigScore(type) {
  const d = PIG_DEFS[type];
  return d ? d.score : 5000;
}

export function birdLeftBonus(count) {
  return Math.max(0, count | 0) * CFG.SCORE_UNUSED_BIRD;
}

/** thresholds = [one, two, three] ascending. Returns 0..3 */
export function starsForScore(score, thresholds) {
  if (!thresholds || thresholds.length < 3) return score > 0 ? 1 : 0;
  let s = 0;
  for (let i = 0; i < 3; i++) if (score >= thresholds[i]) s = i + 1;
  return s;
}

export function nextStarGap(score, thresholds) {
  if (!thresholds) return null;
  for (let i = 0; i < thresholds.length; i++) {
    if (score < thresholds[i]) return { star: i + 1, need: thresholds[i] - score, total: thresholds[i] };
  }
  return null;
}

/**
 * Accumulates score for one stage, drives the combo multiplier and
 * pushes floating score popups into the world.
 */
export class ScoreTracker {
  constructor(opts = {}) {
    this.thresholds = opts.thresholds || [10000, 20000, 30000];
    this.effects = opts.effects || null;
    this.reset();
  }

  reset() {
    this.total = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.bestCombo = 0;
    this.blocksBroken = 0;
    this.pigsPopped = 0;
    this.shots = 0;
    this.damageDealt = 0;
    this.events = [];
  }

  setThresholds(t) { if (t && t.length === 3) this.thresholds = t.slice(); }

  get multiplier() { return 1 + Math.min(this.combo, COMBO_MAX) * 0.25; }

  get stars() { return starsForScore(this.total, this.thresholds); }

  /**
   * @param {number} base raw points before the combo multiplier
   * @param {object} o {x,y,z,label,color,size,combo,silent}
   */
  add(base, o = {}) {
    const useCombo = o.combo !== false;
    if (useCombo) {
      this.combo = Math.min(this.combo + 1, COMBO_MAX + 4);
      this.comboTimer = COMBO_WINDOW;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    }
    const mult = useCombo ? this.multiplier : 1;
    const pts = Math.max(0, Math.round(base * mult));
    this.total += pts;

    if (pts > 0 && o.x !== undefined && this.effects) {
      let label = o.label === undefined ? formatScore(pts) : o.label;
      if (useCombo && this.combo >= 3) label += ' x' + (Math.round(mult * 100) / 100);
      this.effects.popup(o.x, o.y, o.z, label, o.color === undefined ? 0xffd23f : o.color,
        o.size === undefined ? 0.34 : o.size);
    }
    if (!o.silent) this.events.push({ pts: pts, label: o.label || null, t: this.comboTimer });
    return pts;
  }

  addBlock(kind, volume, x, y, z, color) {
    this.blocksBroken++;
    return this.add(blockScore(kind, volume), { x: x, y: y, z: z, color: color === undefined ? 0xffffff : color, size: 0.28 });
  }

  addPig(type, x, y, z) {
    this.pigsPopped++;
    const d = PIG_DEFS[type];
    return this.add(pigScore(type), {
      x: x, y: y, z: z, color: 0x8ef05a, size: type === 'king' ? 0.52 : 0.42,
      label: formatScore(pigScore(type)) + (d ? ' ' + d.name : ''),
    });
  }

  addDamage(amount) { this.damageDealt += amount; }

  noteShot() { this.shots++; }

  finish(unusedBirds) {
    const bonus = birdLeftBonus(unusedBirds);
    if (bonus > 0) {
      this.total += bonus;
      this.birdBonus = bonus;
    } else {
      this.birdBonus = 0;
    }
    this.finalStars = this.stars;
    return {
      score: this.total,
      stars: this.finalStars,
      bonus: bonus,
      bestCombo: this.bestCombo,
      blocks: this.blocksBroken,
      pigs: this.pigsPopped,
      shots: this.shots,
    };
  }

  update(dt) {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) { this.comboTimer = 0; this.combo = 0; }
    }
    if (this.events.length > 24) this.events.splice(0, this.events.length - 24);
  }

  clearEvents() { this.events.length = 0; }
}
