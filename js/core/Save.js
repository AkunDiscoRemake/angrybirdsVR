/* ============================================================
   Save.js — localStorage persistence (no backend, no accounts)
   Falls back to an in-memory store when storage is blocked
   (e.g. some privacy modes) so the game never hard-fails.
   ============================================================ */

import { defaultQuality } from './Config.js';

const KEY = 'ab2vr_save_v1';

const memory = { data: null };

function hasLS() {
  try {
    const t = '__ab2vr__';
    window.localStorage.setItem(t, '1');
    window.localStorage.removeItem(t);
    return true;
  } catch (e) {
    return false;
  }
}

export const DEFAULT_SETTINGS = {
  quality: defaultQuality(),
  sfxVolume: 0.85,
  musicVolume: 0.4,
  muted: false,
  musicOn: true,
  snapTurn: true,
  smoothTurn: false,
  smoothLocomotion: false,
  showTrajectory: true,
  comfortVignette: true,
  showFps: false,
  leftHanded: false,
  autoQuality: true,
};

export function blankSave() {
  return {
    v: 1,
    settings: Object.assign({}, DEFAULT_SETTINGS),
    levels: {},          // levelId -> { stars, score, cleared }
    seenTutorial: false,
    totalPlays: 0,
    lastLevel: null,
  };
}

export const Save = {
  data: null,
  useLS: false,

  load() {
    this.useLS = hasLS();
    let raw = null;
    if (this.useLS) {
      try { raw = window.localStorage.getItem(KEY); } catch (e) { raw = null; }
    } else if (memory.data) {
      raw = memory.data;
    }
    let data = null;
    if (raw) {
      try { data = JSON.parse(raw); } catch (e) { data = null; }
    }
    if (!data || typeof data !== 'object') data = blankSave();
    // merge in any settings this version added
    data.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
    data.levels = data.levels || {};
    this.data = data;
    return data;
  },

  write() {
    if (!this.data) return;
    const raw = JSON.stringify(this.data);
    if (this.useLS) {
      try { window.localStorage.setItem(KEY, raw); } catch (e) { memory.data = raw; }
    } else {
      memory.data = raw;
    }
  },

  get settings() { return this.data.settings; },

  setSetting(key, value) {
    this.data.settings[key] = value;
    this.write();
  },

  level(id) { return this.data.levels[id] || null; },

  levelStars(id) {
    const l = this.data.levels[id];
    return l ? (l.stars || 0) : 0;
  },

  levelScore(id) {
    const l = this.data.levels[id];
    return l ? (l.score || 0) : 0;
  },

  levelCleared(id) {
    const l = this.data.levels[id];
    return !!(l && l.cleared);
  },

  /** Record a completed level attempt; keeps the best score/stars. */
  recordLevel(id, stars, score) {
    const cur = this.data.levels[id] || { stars: 0, score: 0, cleared: false, plays: 0 };
    cur.stars = Math.max(cur.stars || 0, stars);
    cur.score = Math.max(cur.score || 0, score);
    cur.cleared = cur.cleared || stars > 0;
    cur.plays = (cur.plays || 0) + 1;
    this.data.levels[id] = cur;
    this.data.lastLevel = id;
    this.data.totalPlays++;
    this.write();
    return cur;
  },

  totalStars() {
    let n = 0;
    for (const k in this.data.levels) n += this.data.levels[k].stars || 0;
    return n;
  },

  clearedCount() {
    let n = 0;
    for (const k in this.data.levels) if (this.data.levels[k].cleared) n++;
    return n;
  },

  reset() {
    this.data = blankSave();
    this.write();
  },

  exportString() {
    try { return btoa(JSON.stringify(this.data)); } catch (e) { return ''; }
  },
};
