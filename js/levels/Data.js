/* ============================================================
   Data.js — every world, level and stage in the game.

   A stage is a build function that drives the StageBuilder DSL,
   so layouts stay compact and readable while still being real
   physical structures (nothing is baked or faked).
   ============================================================ */

/* ------------------------------------------------------------------ */

export const WORLDS = [
  { id: 'pigcity',  name: 'Pig City',        theme: 'pigcity',  tag: 'Suburbs of Swine',   color: 0x57b8ff, unlockAt: 0  },
  { id: 'islands',  name: 'Sky Islands',     theme: 'islands',  tag: 'Up, up and away',    color: 0x7fd7ff, unlockAt: 3  },
  { id: 'jungle',   name: 'Jungle Jamboree', theme: 'jungle',   tag: 'Mind the vines',     color: 0x63d14a, unlockAt: 6  },
  { id: 'mountain', name: 'Frozen Peaks',    theme: 'mountain', tag: 'Slippery when icy',  color: 0xbfe0ff, unlockAt: 9  },
  { id: 'fortress', name: 'Pig Fortress',    theme: 'fortress', tag: 'Siege the walls',    color: 0xe8793a, unlockAt: 12 },
  { id: 'fantasy',  name: 'Magic Realm',     theme: 'fantasy',  tag: 'Wizard pigs beware', color: 0xb98bff, unlockAt: 15 },
];

export const LEVELS = [];

function level(worldIdx, index, name, hint, stages) {
  const w = WORLDS[worldIdx];
  const entry = {
    id: 'w' + (worldIdx + 1) + 'l' + index,
    world: worldIdx,
    worldId: w.id,
    index: index,
    name: name,
    hint: hint,
    stages: stages,
    globalIndex: LEVELS.length,
  };
  LEVELS.push(entry);
  return entry;
}

function stage(id, name, birds, stars, build, opts) {
  return Object.assign({
    id: id, name: name, birds: birds, stars: stars, build: build,
  }, opts || {});
}

/* ============================================================
   WORLD 1 — PIG CITY
   ============================================================ */

level(0, 1, 'First Flight', 'Pull back, aim at the pigs, and let go. Nothing fancy.', [
  stage('w1l1s1', 'Warm Up', ['red', 'chuck', 'bomb'], [16000, 34000, 52000], (SB) => {
    SB.setSpawn(0, 2.2, 0);
    SB.setActionZ(-14);
    SB.scatter({ count: 14, kinds: ['grass', 'flower', 'bush', 'rock'], rMin: 6, rMax: 24 });
    SB.deco('sign', -3.4, 0, -3.2, { ry: 0.5 });
    SB.deco('nest', 3.2, 0, -2.4);
    // one small hut with two pigs
    SB.hut(0, -12, { pig: 'small', w: 2.4, h: 2.0, mat: 'wood', roofMat: 'wood' });
    SB.pig('minipig', -2.6, 0, -11.4);
    SB.pile(3.2, -11.6, { count: 4, kinds: ['crate', 'crate_small', 'barrel'] });
    SB.pig('minipig', 3.2, 0, -13.8);
  }),

  stage('w1l1s2', 'Two Huts', ['red', 'chuck', 'bomb'], [20000, 42000, 62000], (SB) => {
    SB.setSpawn(0, 2.4, 0);
    SB.setActionZ(-16);
    SB.scatter({ count: 16, kinds: ['grass', 'flower', 'bush'], rMin: 6, rMax: 26 });
    SB.hut(-2.6, -14, { pig: 'small', w: 2.2, h: 1.9 });
    SB.hut(2.6, -14, { pig: 'medium', w: 2.4, h: 2.0 });
    const dy1 = SB.deck(0.0, -14.0, 6.6, 0.5, 0.2, { kind: 'wood', y: 3.6 });
    SB.pig('small', 0, dy1, -14);
    SB.pile(0, -10.5, { count: 3, kinds: ['crate_small', 'barrel'] });
    SB.pig('minipig', -3.4, 0, -10.2);
  }),
]);

level(0, 2, 'Block Party', 'Glass shatters, wood splinters, stone shrugs. Choose wisely.', [
  stage('w1l2s1', 'Glass House', ['red', 'chuck', 'bomb', 'blues'], [24000, 48000, 72000], (SB) => {
    SB.setSpawn(0, 2.4, 0);
    SB.setActionZ(-17);
    SB.scatter({ count: 14, kinds: ['grass', 'flower', 'rock'], rMin: 6, rMax: 26 });
    SB.deco('torch', -4.6, 0, -9.5);
    SB.deco('torch', 4.6, 0, -9.5);
    // all-glass two storey house with pigs inside
    SB.cage(0, -14, { pig: 'medium', mat: 'glass', size: 1.5 });
    SB.cage(0, -17, { pig: 'small', mat: 'glass', size: 1.5 });
    SB.frame(-3.2, -15.4, { w: 2.0, h: 2.1, mat: 'wood', pig: 'small' });
    SB.frame(3.2, -15.4, { w: 2.0, h: 2.1, mat: 'wood', pig: 'small' });
    const dy2 = SB.deck(0.0, -15.4, 9.0, 0.5, 0.22, { kind: 'wood', y: 4.01 });
    SB.pig('medium', 0, dy2, -15.4);
  }),

  stage('w1l2s2', 'Plank Tower', ['red', 'chuck', 'bomb'], [26000, 52000, 78000], (SB) => {
    SB.setSpawn(0, 2.6, 0);
    SB.setActionZ(-18);
    SB.scatter({ count: 12, kinds: ['grass', 'bush'], rMin: 7, rMax: 26 });
    SB.tower(0, -16, { storeys: 4, w: 2.3, h: 1.85, mat: 'wood', pigs: [null, 'small', null, 'medium'], crown: true, slabs: true });
    SB.frame(-3.6, -13, { w: 2.0, h: 2.0, mat: 'glass', pig: 'small' });
    SB.frame(3.6, -13, { w: 2.0, h: 2.0, mat: 'glass', pig: 'small' });
    SB.pile(-4.6, -18, { count: 5 });
    SB.pile(4.6, -18, { count: 5 });
  }),
]);

level(0, 3, 'Downtown Disaster', 'Three stages of increasingly rude architecture.', [
  stage('w1l3s1', 'Main Street', ['red', 'chuck', 'bomb', 'blues'], [32000, 62000, 92000], (SB) => {
    SB.setSpawn(0, 2.6, 0);
    SB.setActionZ(-20);
    SB.scatter({ count: 12, kinds: ['grass', 'flower'], rMin: 8, rMax: 26 });
    SB.deco('sign', -5.4, 0, -8.4, { ry: -0.4 });
    SB.deco('sign', 5.4, 0, -8.4, { ry: 0.4 });
    // a street of three buildings at different depths
    SB.hut(-4.4, -14, { pig: 'small', w: 2.6, h: 2.2, mat: 'wood' });
    SB.tower(0, -18, { storeys: 3, w: 2.4, h: 1.9, mat: ['wood', 'stone', 'wood'], pigs: [null, 'medium', 'small'], crown: true });
    SB.hut(4.4, -14, { pig: 'medium', w: 2.6, h: 2.2, mat: 'wood', roofMat: 'stone' });
    SB.pig('small', -1.8, 0, -10.6);
    SB.pig('small', 1.8, 0, -10.6);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 0.3, -11.6);
  }),

  stage('w1l3s2', 'Construction Site', ['red', 'chuck', 'bomb', 'blues', 'matilda'], [36000, 70000, 104000], (SB) => {
    SB.setSpawn(0, 2.8, 0);
    SB.setActionZ(-21);
    SB.deco('scaffold', -6.5, 0, -16, { h: 4.2, w: 3.4, d: 1.4 });
    SB.deco('scaffold', 6.5, 0, -16, { h: 4.2, w: 3.4, d: 1.4 });
    SB.deco('crate', -3.2, 0, -9.6, { s: 0.7 });
    SB.deco('barrelDeco', 3.4, 0, -9.8);
    SB.deco('wheelDeco', 5.2, 0, -8.4, { r: 0.6 });
    SB.scatter({ count: 10, kinds: ['rock', 'grass'], rMin: 8, rMax: 24 });

    SB.platform(0, 1.1, -18, 7.0, 5.0, 1.2, { top: 0x8a9099, side: 0x6a6f76 });
    SB.tower(-2.0, -18, { storeys: 2, w: 2.2, h: 1.9, mat: 'wood', pigs: [null, 'medium'] });
    SB.tower(2.0, -18, { storeys: 2, w: 2.2, h: 1.9, mat: 'metal', pigs: ['small', 'medium'] });
    const dy3 = SB.deck(0.0, -18.0, 8.4, 0.6, 0.24, { kind: 'wood', y: 3.52 });
    SB.pig('medium', 0, dy3, -18);
    SB.box('tnt', 0.5, 0.5, 0.5, -2.0, 1.35, -15.6);
    SB.pig('small', -2.4, 0, -12.4);
    SB.pig('small', 2.4, 0, -12.4);
    SB.cage(0, -24, { pig: 'large', mat: 'glass', size: 1.6 });
  }),

  stage('w1l3s3', 'City Hall', ['red', 'chuck', 'bomb', 'blues', 'matilda'], [44000, 84000, 124000], (SB) => {
    SB.setSpawn(0, 3.0, 0);
    SB.setActionZ(-24);
    SB.deco('flag', -7.0, 0, -18, { h: 4.4, color: 0x3a7bd5 });
    SB.deco('flag', 7.0, 0, -18, { h: 4.4, color: 0x3a7bd5 });
    SB.deco('banner', -3.4, 0, -10.6, { h: 2.4, color: 0xe8384f });
    SB.deco('banner', 3.4, 0, -10.6, { h: 2.4, color: 0xffd23f });
    SB.scatter({ count: 10, kinds: ['grass', 'flower'], rMin: 9, rMax: 26 });

    // wide stone base
    SB.platform(0, 0.9, -22, 12.0, 9.0, 1.4, { top: 0xa8b2bb, side: 0x7b858e });
    // columns + arches
    SB.arch(-4.0, -20, { y: 0.9, kind: 'stone', w: 2.6, h: 2.6, pig: 'small' });
    SB.arch(4.0, -20, { y: 0.9, kind: 'stone', w: 2.6, h: 2.6, pig: 'small' });
    SB.wall(0, -25.6, { y: 0.9, cols: 7, rows: 4, bw: 0.62, bh: 0.6, kind: 'stone', cap: true });
    SB.frame(-2.0, -22, { y: 0.9, w: 2.2, h: 2.2, mat: 'stone', pig: 'medium' });
    SB.frame(2.0, -22, { y: 0.9, w: 2.2, h: 2.2, mat: 'stone', pig: 'medium' });
    const dy4 = SB.deck(0.0, -22.0, 11.0, 1.0, 0.3, { kind: 'metal', y: 4.15 });
    SB.tower(0, -22, { y: dy4, storeys: 2, w: 2.6, h: 1.9, mat: ['stone', 'wood'], pigs: [null, 'medium'], crown: 'metal' });
    SB.pig('king', 0, 4.3, -19.0);
    SB.box('tnt', 0.5, 0.5, 0.5, -4.0, 1.15, -17.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 4.0, 1.15, -17.4);
    SB.pig('small', 0, 0, -13.4);
  }),
]);

/* ============================================================
   WORLD 2 — SKY ISLANDS
   ============================================================ */

level(1, 1, 'Lift Off', 'Floating islands. Miss and the bird is gone for good.', [
  stage('w2l1s1', 'First Island', ['red', 'chuck', 'blues'], [22000, 46000, 70000], (SB) => {
    SB.setSpawn(0, 3.4, 0);
    SB.setActionZ(-16);
    SB.platform(0, 2.4, -16, 8.0, 6.0, 2.2, { top: 0x5cae46, side: 0x8a5f38, skirt: true });
    SB.scatter({ count: 8, kinds: ['grass', 'flower', 'bush'], rMin: 7, rMax: 22 });
    SB.deco('crystal', -5.4, 0, -12, { s: 1.4, color: 0x9fe0ff });
    SB.tower(-1.6, -16, { y: 2.4, storeys: 3, w: 2.2, h: 1.8, mat: ['wood', 'glass', 'wood'], pigs: [null, 'small', 'medium'], crown: true });
    SB.frame(2.4, -15, { y: 2.4, w: 2.0, h: 2.0, mat: 'glass', pig: 'small' });
    SB.pig('small', 2.2, 2.4, -18.4);
  }),

  stage('w2l1s2', 'Island Hopping', ['red', 'chuck', 'blues', 'silver'], [28000, 58000, 88000], (SB) => {
    SB.setSpawn(0, 3.6, 0);
    SB.setActionZ(-20);
    SB.platform(-4.6, 2.0, -13, 5.0, 4.2, 2.0, { skirt: true });
    SB.platform(4.6, 3.2, -17, 5.4, 4.4, 2.2, { skirt: true });
    SB.platform(0, 4.4, -24, 6.4, 5.0, 2.4, { skirt: true });
    SB.scatter({ count: 8, kinds: ['grass', 'bush'], rMin: 8, rMax: 24 });
    SB.deco('crystal', 0, 0, -8, { s: 1.6, color: 0xbfe0ff });
    SB.frame(-4.6, -13, { y: 2.0, w: 2.2, h: 2.0, mat: 'wood', pig: 'small' });
    SB.pig('medium', -4.6, 4.2, -13);
    SB.hut(4.6, -17, { y: 3.2, pig: 'medium', w: 2.6, h: 2.0, mat: 'wood' });
    SB.pig('small', 3.0, 3.2, -15.4);
    SB.tower(0, -24, { y: 4.4, storeys: 2, w: 2.4, h: 1.9, mat: 'glass', pigs: ['small', 'medium'], crown: true });
    SB.box('tnt', 0.5, 0.5, 0.5, 4.6, 3.45, -19.6);
  }),
]);

level(1, 2, 'Cloud Nine', 'Bridges, balloons and long shots across the void.', [
  stage('w2l2s1', 'Sky Bridge', ['red', 'chuck', 'bomb', 'silver'], [32000, 66000, 98000], (SB) => {
    SB.setSpawn(0, 4.0, 0);
    SB.setActionZ(-21);
    SB.platform(-6.4, 2.6, -18, 4.6, 4.6, 2.2, { skirt: true });
    SB.platform(6.4, 2.6, -18, 4.6, 4.6, 2.2, { skirt: true });
    SB.bridge(0, -18, { y: 3.6, len: 10.0, mat: 'wood', pigs: [['small', -3.0], ['medium', 0], ['small', 3.0]] });
    SB.frame(-6.4, -18, { y: 2.6, w: 2.4, h: 2.2, mat: 'wood', pig: 'small' });
    SB.frame(6.4, -18, { y: 2.6, w: 2.4, h: 2.2, mat: 'wood', pig: 'small' });
    SB.platform(0, 5.4, -25, 6.0, 4.6, 2.2, { skirt: true });
    SB.hut(0, -25, { y: 5.4, pig: 'medium', w: 2.8, h: 2.1, mat: 'wood' });
    SB.scatter({ count: 6, kinds: ['grass', 'flower'], rMin: 9, rMax: 22 });
    SB.deco('glowOrb', -3.0, 2.6, -14, { lift: 2.2, color: 0xdff2ff });
    SB.deco('glowOrb', 3.0, 2.6, -14, { lift: 2.2, color: 0xdff2ff });
  }),

  stage('w2l2s2', 'Balloon Busters', ['red', 'chuck', 'blues', 'silver', 'matilda'], [36000, 72000, 108000], (SB) => {
    SB.setSpawn(0, 4.2, 0);
    SB.setActionZ(-22);
    SB.platform(0, 3.0, -20, 11.0, 7.0, 2.4, { skirt: true, top: 0x63c44a });
    SB.scatter({ count: 10, kinds: ['grass', 'flower', 'bush'], rMin: 9, rMax: 24 });
    SB.deco('crystal', -7.6, 0, -18, { s: 2.0, color: 0x9fe0ff });
    SB.deco('crystal', 7.6, 0, -18, { s: 1.6, color: 0xcbe9ff });
    // balloon-style floating crates held up by pillars
    SB.pillarStatic(-3.4, 3.0, -18.4, 0.3, 2.6, { color: 0xa8b2bb });
    SB.pillarStatic(3.4, 3.0, -18.4, 0.3, 2.6, { color: 0xa8b2bb });
    const dy5 = SB.deck(0.0, -18.4, 8.0, 1.2, 0.26, { kind: 'wood', y: 5.88 });
    SB.cage(-2.2, -18.4, { y: dy5, pig: 'small', mat: 'glass', size: 1.3 });
    SB.cage(2.2, -18.4, { y: dy5, pig: 'small', mat: 'glass', size: 1.3 });
    SB.tower(0, -22, { y: 3.0, storeys: 3, w: 2.6, h: 1.9, mat: ['glass', 'wood', 'glass'], pigs: [null, 'medium', 'medium'], crown: true });
    SB.pig('small', -4.6, 3.0, -21.4);
    SB.pig('small', 4.6, 3.0, -21.4);
    SB.box('tnt', 0.5, 0.5, 0.5, -4.6, 3.25, -19.0);
  }),
]);

level(1, 3, 'Storm Heights', 'The pigs built a castle in the clouds. Rude.', [
  stage('w2l3s1', 'Cloud Keep', ['red', 'chuck', 'bomb', 'blues', 'silver'], [42000, 84000, 126000], (SB) => {
    SB.setSpawn(0, 4.4, 0);
    SB.setActionZ(-24);
    SB.platform(0, 3.2, -22, 13.0, 9.0, 2.6, { skirt: true, top: 0x5cae46 });
    SB.scatter({ count: 8, kinds: ['grass', 'bush'], rMin: 10, rMax: 26 });
    SB.deco('flag', -6.0, 3.2, -24.6, { h: 3.6, color: 0x7fd7ff });
    SB.deco('flag', 6.0, 3.2, -24.6, { h: 3.6, color: 0x7fd7ff });
    SB.wall(-4.6, -19.4, { y: 3.2, cols: 3, rows: 4, bw: 0.6, bh: 0.6, kind: 'stone', cap: true });
    SB.wall(4.6, -19.4, { y: 3.2, cols: 3, rows: 4, bw: 0.6, bh: 0.6, kind: 'stone', cap: true });
    SB.tower(-4.6, -24.6, { y: 3.2, storeys: 3, w: 2.2, h: 1.9, mat: 'stone', pigs: ['small', null, 'medium'], crown: 'stone' });
    SB.tower(4.6, -24.6, { y: 3.2, storeys: 3, w: 2.2, h: 1.9, mat: 'stone', pigs: ['small', null, 'medium'], crown: 'stone' });
    SB.frame(0, -22, { y: 3.2, w: 2.8, h: 2.4, mat: 'stone', pig: 'medium' });
    const dy6 = SB.deck(0.0, -22.0, 11.0, 0.9, 0.3, { kind: 'metal', y: 6.55 });
    SB.pig('large', 0, dy6, -22);
    SB.cage(-2.4, -18.6, { y: 3.2, pig: 'small', mat: 'glass', size: 1.4 });
    SB.cage(2.4, -18.6, { y: 3.2, pig: 'small', mat: 'glass', size: 1.4 });
  }),

  stage('w2l3s2', 'Thunder Run', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [46000, 92000, 138000], (SB) => {
    SB.setSpawn(0, 4.6, 0);
    SB.setActionZ(-26);
    SB.platform(-5.4, 2.4, -14, 5.6, 4.6, 2.2, { skirt: true });
    SB.platform(5.4, 3.6, -20, 5.6, 4.6, 2.2, { skirt: true });
    SB.platform(0, 4.8, -27, 9.0, 6.0, 2.4, { skirt: true });
    SB.scatter({ count: 6, kinds: ['grass', 'rock'], rMin: 10, rMax: 24 });
    SB.deco('glowOrb', 0, 0, -10, { lift: 5.0, color: 0xdff2ff, r: 0.4 });
    SB.pile(-5.4, -14, { y: 2.4, count: 5, kinds: ['crate', 'barrel', 'wood_box'] });
    SB.pig('small', -5.4, 2.4, -16.4);
    SB.hut(5.4, -20, { y: 3.6, pig: 'medium', w: 2.6, h: 2.0, mat: 'wood' });
    SB.pig('small', 4.0, 3.6, -17.6);
    SB.tower(-2.4, -27, { y: 4.8, storeys: 4, w: 2.4, h: 1.85, mat: ['stone', 'wood', 'stone', 'wood'], pigs: [null, 'small', null, 'medium'], crown: true, slabs: true });
    SB.tower(2.4, -27, { y: 4.8, storeys: 3, w: 2.4, h: 1.85, mat: ['glass', 'metal', 'glass'], pigs: ['small', null, 'medium'], crown: 'metal' });
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 5.05, -24.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 5.4, 3.85, -22.6);
    SB.pig('large', 0, 4.8, -30.4);
  }),

  stage('w2l3s3', 'King of the Clouds', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [56000, 110000, 164000], (SB) => {
    SB.setSpawn(0, 5.0, 0);
    SB.setActionZ(-28);
    SB.platform(0, 3.6, -24, 16.0, 11.0, 3.0, { skirt: true, top: 0x63c44a });
    SB.deco('flag', -7.4, 3.6, -27.6, { h: 5.0, color: 0xffd23f });
    SB.deco('flag', 7.4, 3.6, -27.6, { h: 5.0, color: 0xffd23f });
    SB.deco('banner', -2.6, 3.6, -18.4, { h: 3.0, color: 0x7fd7ff });
    SB.deco('banner', 2.6, 3.6, -18.4, { h: 3.0, color: 0x7fd7ff });
    SB.scatter({ count: 10, kinds: ['grass', 'flower'], rMin: 12, rMax: 30 });

    // outer wall with a gate
    SB.wall(-6.2, -21.0, { y: 3.6, cols: 4, rows: 5, bw: 0.66, bh: 0.64, kind: 'stone', cap: true });
    SB.wall(6.2, -21.0, { y: 3.6, cols: 4, rows: 5, bw: 0.66, bh: 0.64, kind: 'stone', cap: true });
    SB.arch(0, -21.0, { y: 3.6, kind: 'stone', w: 3.4, h: 3.2, t: 0.5, keystone: true });

    // inner keep
    SB.platform(0, 5.6, -27, 9.0, 5.0, 2.0, { top: 0xa8b2bb, side: 0x7b858e });
    SB.tower(-2.8, -27, { y: 5.6, storeys: 3, w: 2.2, h: 1.9, mat: 'stone', pigs: [null, 'medium', null], crown: 'stone' });
    SB.tower(2.8, -27, { y: 5.6, storeys: 3, w: 2.2, h: 1.9, mat: 'stone', pigs: [null, 'medium', null], crown: 'stone' });
    SB.frame(0, -27, { y: 5.6, w: 3.0, h: 2.6, mat: 'metal', pig: 'large' });
    const dy7 = SB.deck(0.0, -27.0, 10.0, 1.1, 0.34, { kind: 'metal', y: 9.07 });
    SB.pig('king', 0, dy7, -27);
    SB.pig('medium', -3.4, 3.6, -23.4);
    SB.pig('medium', 3.4, 3.6, -23.4);
    SB.cage(-4.6, -19.0, { y: 3.6, pig: 'small', mat: 'glass', size: 1.4 });
    SB.cage(4.6, -19.0, { y: 3.6, pig: 'small', mat: 'glass', size: 1.4 });
    SB.box('tnt', 0.5, 0.5, 0.5, -6.2, 3.85, -24.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 6.2, 3.85, -24.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 5.85, -24.2);
  }),
]);

/* ============================================================
   WORLD 3 — JUNGLE JAMBOREE
   ============================================================ */

level(2, 1, 'Into the Green', 'Vines, totems and pigs hiding behind trunks.', [
  stage('w3l1s1', 'Totem Trouble', ['red', 'chuck', 'bomb', 'blues'], [28000, 58000, 88000], (SB) => {
    SB.setSpawn(0, 2.4, 0);
    SB.setActionZ(-18);
    SB.scatter({ count: 22, kinds: ['grass', 'flower', 'bush', 'mushroom', 'fern'], rMin: 6, rMax: 28, color: 0x4fae3c });
    SB.deco('totem', -5.2, 0, -13.4, { s: 1.3 });
    SB.deco('totem', 5.2, 0, -13.4, { s: 1.0 });
    SB.deco('log', -3.0, 0, -9.6, { len: 2.2, r: 0.28 });
    SB.deco('mushroom', 3.2, 0, -9.8, { s: 1.4 });
    SB.tower(-2.2, -16, { storeys: 3, w: 2.3, h: 1.9, mat: ['wood', 'wood', 'glass'], pigs: ['small', null, 'medium'], crown: true });
    SB.frame(2.2, -16, { w: 2.2, h: 2.2, mat: 'wood', pig: 'small' });
    SB.pig('small', 2.2, 2.4, -16);
    SB.pile(0, -12.6, { count: 4, kinds: ['crate', 'barrel'] });
  }),

  stage('w3l1s2', 'Vine Canopy', ['red', 'chuck', 'bomb', 'blues', 'silver'], [34000, 68000, 102000], (SB) => {
    SB.setSpawn(0, 2.6, 0);
    SB.setActionZ(-20);
    SB.scatter({ count: 24, kinds: ['grass', 'fern', 'bush', 'mushroom'], rMin: 7, rMax: 30 });
    SB.deco('totem', 0, 0, -9.0, { s: 0.9 });
    SB.platform(-4.2, 1.6, -17, 6.0, 5.0, 1.4, { top: 0x4fae3c, side: 0x6f4a26 });
    SB.platform(4.2, 2.8, -21, 6.0, 5.0, 1.4, { top: 0x4fae3c, side: 0x6f4a26 });
    SB.pillarStatic(-4.2, 0, -17, 0.34, 1.6, { color: 0x6f4a26 });
    SB.pillarStatic(4.2, 0, -21, 0.34, 2.8, { color: 0x6f4a26 });
    SB.hut(-4.2, -17, { y: 1.6, pig: 'medium', w: 2.6, h: 2.0, mat: 'wood', roofMat: 'glass' });
    SB.tower(4.2, -21, { y: 2.8, storeys: 2, w: 2.3, h: 1.9, mat: 'wood', pigs: ['small', 'medium'], crown: true });
    SB.pig('small', -1.4, 0, -13.4);
    SB.pig('small', 1.4, 0, -13.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 0.25, -15.4);
  }),
]);

level(2, 2, 'Ruins Rush', 'Old stone, new pigs. Watch for the weak glass.', [
  stage('w3l2s1', 'Lost Temple', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [40000, 80000, 120000], (SB) => {
    SB.setSpawn(0, 2.8, 0);
    SB.setActionZ(-22);
    SB.scatter({ count: 22, kinds: ['grass', 'fern', 'mushroom', 'rock'], rMin: 8, rMax: 30 });
    SB.deco('totem', -7.0, 0, -20, { s: 1.5 });
    SB.deco('totem', 7.0, 0, -20, { s: 1.5 });
    SB.deco('vine', -3.6, 0, -12.4, { h: 4.6 });
    SB.deco('vine', 3.6, 0, -12.4, { h: 4.6 });
    SB.platform(0, 1.2, -21, 12.0, 8.0, 1.6, { top: 0xa8b2bb, side: 0x77808a });
    SB.ramp(0, -15.6, { y: 0, steps: 4, stepW: 0.66, stepH: 0.3, kind: 'stone', width: 2.4, dir: 1 });
    SB.arch(-4.0, -19, { y: 1.2, kind: 'stone', w: 2.6, h: 2.6, pig: 'small' });
    SB.arch(4.0, -19, { y: 1.2, kind: 'stone', w: 2.6, h: 2.6, pig: 'small' });
    SB.wall(0, -24.2, { y: 1.2, cols: 8, rows: 4, bw: 0.6, bh: 0.6, kind: 'stone', holes: [9, 10, 19, 20], cap: true });
    SB.pyramid(0, -21, { y: 1.2, rows: 3, size: 0.62, kind: 'stone', topPig: 'medium' });
    SB.pig('medium', -2.4, 1.2, -17.6);
    SB.pig('medium', 2.4, 1.2, -17.6);
  }),

  stage('w3l2s2', 'Canopy Camp', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [44000, 88000, 132000], (SB) => {
    SB.setSpawn(0, 3.0, 0);
    SB.setActionZ(-23);
    SB.scatter({ count: 24, kinds: ['grass', 'fern', 'bush', 'flower'], rMin: 9, rMax: 32 });
    SB.deco('tent', -6.4, 0, -14, { s: 1.6, color: 0xe0d4b8 });
    SB.deco('tent', 6.4, 0, -14, { s: 1.4, color: 0xcbbfa4 });
    SB.deco('torch', -3.2, 0, -11.4, { h: 1.8 });
    SB.deco('torch', 3.2, 0, -11.4, { h: 1.8 });
    SB.deco('log', 0, 0, -10.4, { len: 2.6, r: 0.3 });
    SB.platform(0, 2.2, -20, 11.0, 7.0, 1.6, { top: 0x4fae3c, side: 0x6f4a26 });
    SB.pillarStatic(-4.4, 0, -20, 0.32, 2.2, { color: 0x6f4a26 });
    SB.pillarStatic(4.4, 0, -20, 0.32, 2.2, { color: 0x6f4a26 });
    SB.tower(-2.6, -20, { y: 2.2, storeys: 3, w: 2.3, h: 1.85, mat: ['wood', 'glass', 'wood'], pigs: [null, 'small', 'medium'], crown: true, slabs: true });
    SB.tower(2.6, -20, { y: 2.2, storeys: 3, w: 2.3, h: 1.85, mat: ['wood', 'glass', 'wood'], pigs: [null, 'small', 'medium'], crown: true, slabs: true });
    const dy8 = SB.deck(0.0, -20.0, 8.6, 0.9, 0.24, { kind: 'wood', y: 8.32 });
    SB.pig('large', 0, dy8, -20);
    SB.cage(-4.4, -17.0, { y: 2.2, pig: 'small', mat: 'glass', size: 1.4 });
    SB.cage(4.4, -17.0, { y: 2.2, pig: 'small', mat: 'glass', size: 1.4 });
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 2.45, -17.2);
  }),
]);

level(2, 3, 'Heart of the Jungle', 'Three stages deep in the green.', [
  stage('w3l3s1', 'Fern Gully', ['red', 'chuck', 'bomb', 'blues', 'silver'], [48000, 96000, 144000], (SB) => {
    SB.setSpawn(0, 3.0, 0);
    SB.setActionZ(-24);
    SB.scatter({ count: 26, kinds: ['fern', 'grass', 'mushroom', 'bush'], rMin: 8, rMax: 32 });
    SB.deco('totem', -6.0, 0, -18, { s: 1.4 });
    SB.deco('vine', 6.0, 0, -18, { h: 5.0 });
    SB.deco('mushroomRing', 0, 0, -9.4, { r: 1.6 });
    SB.platform(-4.6, 1.4, -16, 5.6, 4.6, 1.4, { top: 0x4fae3c, side: 0x6f4a26 });
    SB.platform(4.6, 2.6, -20, 5.6, 4.6, 1.4, { top: 0x4fae3c, side: 0x6f4a26 });
    SB.platform(0, 3.8, -27, 8.0, 5.6, 1.6, { top: 0xa8b2bb, side: 0x77808a });
    SB.hut(-4.6, -16, { y: 1.4, pig: 'medium', w: 2.4, h: 1.9, mat: 'wood' });
    SB.frame(4.6, -20, { y: 2.6, w: 2.4, h: 2.2, mat: 'glass', pig: 'small' });
    SB.pig('medium', 4.6, 4.8, -20);
    SB.tower(0, -27, { y: 3.8, storeys: 3, w: 2.6, h: 1.9, mat: ['stone', 'wood', 'glass'], pigs: [null, 'medium', 'medium'], crown: true });
    SB.box('tnt', 0.5, 0.5, 0.5, -4.6, 1.65, -18.8);
    SB.box('tnt', 0.5, 0.5, 0.5, 2.2, 4.05, -24.6);
  }),

  stage('w3l3s2', 'Ruined Gate', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [54000, 106000, 158000], (SB) => {
    SB.setSpawn(0, 3.2, 0);
    SB.setActionZ(-26);
    SB.scatter({ count: 24, kinds: ['fern', 'grass', 'rock', 'mushroom'], rMin: 9, rMax: 34 });
    SB.deco('totem', -8.0, 0, -22, { s: 1.8 });
    SB.deco('totem', 8.0, 0, -22, { s: 1.8 });
    SB.deco('vine', -4.0, 0, -13.6, { h: 5.4 });
    SB.deco('vine', 4.0, 0, -13.6, { h: 5.4 });
    SB.platform(0, 1.6, -23, 15.0, 10.0, 2.0, { top: 0x9aa49a, side: 0x6e766e });
    SB.wall(-6.0, -19.4, { y: 1.6, cols: 4, rows: 6, bw: 0.64, bh: 0.62, kind: 'stone', holes: [5, 10, 15], cap: true });
    SB.wall(6.0, -19.4, { y: 1.6, cols: 4, rows: 6, bw: 0.64, bh: 0.62, kind: 'stone', holes: [4, 11, 18], cap: true });
    SB.arch(0, -19.4, { y: 1.6, kind: 'stone', w: 3.8, h: 3.6, t: 0.56, keystone: true });
    SB.tower(-3.4, -25, { y: 1.6, storeys: 4, w: 2.3, h: 1.85, mat: ['stone', 'stone', 'wood', 'wood'], pigs: ['small', null, 'medium', null], crown: 'stone' });
    SB.tower(3.4, -25, { y: 1.6, storeys: 4, w: 2.3, h: 1.85, mat: ['stone', 'stone', 'wood', 'wood'], pigs: ['small', null, 'medium', null], crown: 'stone' });
    SB.frame(0, -25, { y: 1.6, w: 3.0, h: 2.6, mat: 'metal', pig: 'large' });
    const dy9 = SB.deck(0.0, -25.0, 9.0, 1.0, 0.32, { kind: 'metal', y: 7.36 });
    SB.pig('large', 0, dy9, -25);
    SB.pig('small', -2.4, 1.6, -16.4);
    SB.pig('small', 2.4, 1.6, -16.4);
    SB.box('tnt', 0.5, 0.5, 0.5, -6.0, 1.85, -22.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 6.0, 1.85, -22.0);
  }),

  stage('w3l3s3', 'The Green Throne', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [64000, 126000, 188000], (SB) => {
    SB.setSpawn(0, 3.4, 0);
    SB.setActionZ(-28);
    SB.scatter({ count: 26, kinds: ['fern', 'grass', 'flower', 'mushroom'], rMin: 10, rMax: 36 });
    SB.deco('totem', -9.0, 0, -24, { s: 2.0 });
    SB.deco('totem', 9.0, 0, -24, { s: 2.0 });
    SB.deco('vine', -5.0, 0, -14.6, { h: 6.0 });
    SB.deco('vine', 5.0, 0, -14.6, { h: 6.0 });
    SB.deco('mushroomRing', -2.0, 0, -10.4, { r: 1.4 });
    SB.deco('mushroomRing', 2.0, 0, -10.4, { r: 1.4 });

    SB.platform(0, 1.8, -20, 17.0, 8.0, 2.2, { top: 0x4fae3c, side: 0x6f4a26 });
    SB.platform(0, 4.4, -28, 11.0, 7.0, 2.2, { top: 0xa8b2bb, side: 0x77808a });
    SB.pillarStatic(-4.6, 1.8, -25.4, 0.36, 2.6, { color: 0x77808a });
    SB.pillarStatic(4.6, 1.8, -25.4, 0.36, 2.6, { color: 0x77808a });

    SB.wall(-7.4, -18.0, { y: 1.8, cols: 3, rows: 5, bw: 0.66, bh: 0.64, kind: 'stone', cap: true });
    SB.wall(7.4, -18.0, { y: 1.8, cols: 3, rows: 5, bw: 0.66, bh: 0.64, kind: 'stone', cap: true });
    SB.hut(-3.6, -20, { y: 1.8, pig: 'medium', w: 2.8, h: 2.2, mat: 'wood' });
    SB.hut(3.6, -20, { y: 1.8, pig: 'medium', w: 2.8, h: 2.2, mat: 'wood' });
    SB.pig('medium', 0, 1.8, -17.4);

    SB.tower(-3.0, -28, { y: 4.4, storeys: 3, w: 2.4, h: 1.9, mat: ['stone', 'wood', 'glass'], pigs: [null, 'medium', null], crown: 'stone' });
    SB.tower(3.0, -28, { y: 4.4, storeys: 3, w: 2.4, h: 1.9, mat: ['stone', 'wood', 'glass'], pigs: [null, 'medium', null], crown: 'stone' });
    SB.frame(0, -28, { y: 4.4, w: 3.2, h: 2.8, mat: 'metal', pig: 'large' });
    const dy10 = SB.deck(0.0, -28.0, 10.4, 1.2, 0.36, { kind: 'metal', y: 10.58 });
    SB.pig('king', 0, dy10, -28);
    SB.cage(-5.2, -22.0, { y: 1.8, pig: 'small', mat: 'glass', size: 1.4 });
    SB.cage(5.2, -22.0, { y: 1.8, pig: 'small', mat: 'glass', size: 1.4 });
    SB.box('tnt', 0.5, 0.5, 0.5, -7.4, 2.05, -21.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 7.4, 2.05, -21.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 4.65, -24.6);
    SB.box('tnt_small', 0.36, 0.36, 0.36, -1.2, 4.58, -25.6);
    SB.box('tnt_small', 0.36, 0.36, 0.36, 1.2, 4.58, -25.6);
  }),
]);

/* ============================================================
   WORLD 4 — FROZEN PEAKS
   ============================================================ */

level(3, 1, 'Cold Start', 'Ice is brittle. So are the pigs inside it.', [
  stage('w4l1s1', 'Ice Cubes', ['red', 'chuck', 'bomb', 'blues'], [30000, 62000, 94000], (SB) => {
    SB.setSpawn(0, 2.4, 0);
    SB.setActionZ(-18);
    SB.scatter({ count: 14, kinds: ['snowdrift', 'icicle', 'pine', 'rock'], rMin: 6, rMax: 28, color: 0xeaf6ff });
    SB.deco('snowman', -4.4, 0, -11.4, { s: 1.0 });
    SB.deco('icicleCluster', 4.6, 0, -12.6, { s: 1.2 });
    SB.cage(-2.2, -16, { pig: 'small', mat: 'ice', size: 1.5 });
    SB.cage(2.2, -16, { pig: 'small', mat: 'ice', size: 1.5 });
    SB.wall(0, -19.4, { cols: 6, rows: 4, bw: 0.56, bh: 0.54, kind: 'ice', cap: true, capKind: 'stone' });
    SB.pig('medium', 0, 2.2, -19.4);
    SB.pig('small', 0, 0, -12.6);
  }),

  stage('w4l1s2', 'Glacier Gap', ['red', 'chuck', 'bomb', 'blues', 'silver'], [36000, 72000, 108000], (SB) => {
    SB.setSpawn(0, 2.8, 0);
    SB.setActionZ(-20);
    SB.scatter({ count: 16, kinds: ['snowdrift', 'icicle', 'pine'], rMin: 7, rMax: 30 });
    SB.platform(-4.8, 1.0, -16, 6.0, 5.0, 1.8, { top: 0xe8f6ff, side: 0x9fc4dc });
    SB.platform(4.8, 2.2, -21, 6.0, 5.0, 1.8, { top: 0xe8f6ff, side: 0x9fc4dc });
    SB.pillarStatic(-4.8, -6, -16, 0.4, 7.0, { color: 0x8fb4cc });
    SB.pillarStatic(4.8, -6, -21, 0.4, 8.2, { color: 0x8fb4cc });
    SB.tower(-4.8, -16, { y: 1.0, storeys: 3, w: 2.3, h: 1.85, mat: ['ice', 'wood', 'ice'], pigs: ['small', null, 'medium'], crown: true });
    SB.hut(4.8, -21, { y: 2.2, pig: 'medium', w: 2.6, h: 2.0, mat: 'wood', roofMat: 'ice' });
    SB.pig('small', 3.0, 2.2, -18.6);
    SB.box('tnt', 0.5, 0.5, 0.5, -4.8, 1.25, -18.8);
    SB.box('tnt', 0.5, 0.5, 0.5, 4.8, 2.45, -23.6);
  }),
]);

level(3, 2, 'Summit Siege', 'Stone and metal up high. Bring the heavy birds.', [
  stage('w4l2s1', 'Frozen Fort', ['red', 'chuck', 'bomb', 'blues', 'silver', 'terence'], [44000, 88000, 132000], (SB) => {
    SB.setSpawn(0, 3.0, 0);
    SB.setActionZ(-22);
    SB.scatter({ count: 16, kinds: ['snowdrift', 'icicle', 'pine', 'rock'], rMin: 8, rMax: 32 });
    SB.deco('snowman', -6.4, 0, -14.4, { s: 1.3 });
    SB.deco('igloo', 6.6, 0, -16.4, { s: 1.2 });
    SB.platform(0, 1.4, -21, 13.0, 9.0, 2.0, { top: 0xe8f6ff, side: 0x8fb4cc });
    SB.wall(-5.4, -18.0, { y: 1.4, cols: 3, rows: 5, bw: 0.64, bh: 0.62, kind: 'stone', cap: true });
    SB.wall(5.4, -18.0, { y: 1.4, cols: 3, rows: 5, bw: 0.64, bh: 0.62, kind: 'stone', cap: true });
    SB.tower(-3.0, -23, { y: 1.4, storeys: 3, w: 2.3, h: 1.9, mat: ['stone', 'ice', 'stone'], pigs: [null, 'small', 'medium'], crown: 'stone' });
    SB.tower(3.0, -23, { y: 1.4, storeys: 3, w: 2.3, h: 1.9, mat: ['stone', 'ice', 'stone'], pigs: [null, 'small', 'medium'], crown: 'stone' });
    SB.frame(0, -21, { y: 1.4, w: 3.0, h: 2.6, mat: 'metal', pig: 'large' });
    const dy11 = SB.deck(0.0, -21.0, 9.0, 1.0, 0.3, { kind: 'metal', y: 4.55 });
    SB.pig('large', 0, dy11, -21);
    SB.box('tnt', 0.5, 0.5, 0.5, -5.4, 1.65, -21.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 5.4, 1.65, -21.0);
  }),

  stage('w4l2s2', 'Avalanche Alley', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [48000, 96000, 144000], (SB) => {
    SB.setSpawn(0, 3.2, 0);
    SB.setActionZ(-24);
    SB.scatter({ count: 18, kinds: ['snowdrift', 'icicle', 'pine'], rMin: 9, rMax: 34 });
    SB.deco('icicleCluster', -7.6, 0, -20, { s: 1.6 });
    SB.deco('icicleCluster', 7.6, 0, -20, { s: 1.6 });
    SB.platform(0, 2.0, -22, 15.0, 10.0, 2.2, { top: 0xe8f6ff, side: 0x9fc4dc });
    SB.ramp(-6.0, -17.0, { y: 2.0, steps: 5, stepW: 0.7, stepH: 0.34, kind: 'ice', width: 2.2 });
    SB.ramp(6.0, -17.0, { y: 2.0, steps: 5, stepW: 0.7, stepH: 0.34, kind: 'ice', width: 2.2, dir: 1 });
    // boulder field up the slopes — chain reaction bait
    for (let i = 0; i < 4; i++) {
      SB.sphereBlock('stone', 0.4, -6.0, 3.9 + i * 0.1, -19.6 - i * 0.72);
      SB.sphereBlock('stone', 0.4, 6.0, 3.9 + i * 0.1, -19.6 - i * 0.72);
    }
    SB.pyramid(0, -24, { y: 2.0, rows: 4, size: 0.6, kind: 'ice', topPig: 'medium' });
    SB.frame(-3.6, -22, { y: 2.0, w: 2.4, h: 2.4, mat: 'stone', pig: 'medium' });
    SB.frame(3.6, -22, { y: 2.0, w: 2.4, h: 2.4, mat: 'stone', pig: 'medium' });
    SB.pig('small', -2.0, 2.0, -18.4);
    SB.pig('small', 2.0, 2.0, -18.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 2.25, -20.4);
    SB.box('tnt', 0.5, 0.5, 0.5, -3.6, 2.25, -25.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 3.6, 2.25, -25.4);
  }),
]);

level(3, 3, 'Peak of Power', 'The highest, hardest ice in the game.', [
  stage('w4l3s1', 'Crystal Cavern', ['red', 'chuck', 'bomb', 'blues', 'silver'], [52000, 104000, 156000], (SB) => {
    SB.setSpawn(0, 3.2, 0);
    SB.setActionZ(-24);
    SB.scatter({ count: 18, kinds: ['icicle', 'snowdrift', 'crystalGlow'], rMin: 8, rMax: 32 });
    SB.deco('crystalCluster', -6.6, 0, -18, { s: 1.6 });
    SB.deco('crystalCluster', 6.6, 0, -18, { s: 1.6 });
    SB.deco('crystalCluster', 0, 0, -11.6, { s: 1.1 });
    SB.platform(0, 1.6, -22, 13.0, 9.0, 2.0, { top: 0xdff0ff, side: 0x8fb4cc });
    SB.cage(-4.0, -20, { y: 1.6, pig: 'small', mat: 'ice', size: 1.5 });
    SB.cage(4.0, -20, { y: 1.6, pig: 'small', mat: 'ice', size: 1.5 });
    SB.tower(0, -24, { y: 1.6, storeys: 4, w: 2.6, h: 1.9, mat: ['ice', 'stone', 'ice', 'metal'], pigs: [null, 'medium', null, 'large'], crown: 'metal', slabs: true });
    SB.pig('medium', -2.0, 1.6, -17.6);
    SB.pig('medium', 2.0, 1.6, -17.6);
    SB.box('tnt', 0.5, 0.5, 0.5, -4.0, 1.85, -22.6);
    SB.box('tnt', 0.5, 0.5, 0.5, 4.0, 1.85, -22.6);
  }),

  stage('w4l3s2', 'Blizzard Bridge', ['red', 'chuck', 'bomb', 'blues', 'silver', 'terence'], [58000, 116000, 174000], (SB) => {
    SB.setSpawn(0, 3.6, 0);
    SB.setActionZ(-26);
    SB.scatter({ count: 16, kinds: ['snowdrift', 'icicle', 'pine'], rMin: 10, rMax: 34 });
    SB.platform(-6.0, 1.2, -15, 5.6, 4.6, 2.0, { top: 0xe8f6ff, side: 0x9fc4dc });
    SB.platform(6.0, 2.6, -21, 5.6, 4.6, 2.0, { top: 0xe8f6ff, side: 0x9fc4dc });
    SB.platform(0, 4.0, -28, 9.0, 6.0, 2.2, { top: 0xdff0ff, side: 0x8fb4cc });
    SB.pillarStatic(-6.0, -8, -15, 0.42, 9.2, { color: 0x8fb4cc });
    SB.pillarStatic(6.0, -8, -21, 0.42, 10.6, { color: 0x8fb4cc });
    SB.bridge(0, -21, { y: 3.4, len: 11.0, mat: 'ice', pigs: [['small', -3.4], ['medium', 0], ['small', 3.4]], supportMat: 'stone' });
    SB.hut(-6.0, -15, { y: 1.2, pig: 'medium', w: 2.4, h: 1.9, mat: 'wood', roofMat: 'ice' });
    SB.frame(6.0, -21, { y: 2.6, w: 2.4, h: 2.2, mat: 'stone', pig: 'small' });
    SB.tower(-2.6, -28, { y: 4.0, storeys: 3, w: 2.4, h: 1.9, mat: ['stone', 'ice', 'stone'], pigs: [null, 'medium', null], crown: 'stone' });
    SB.tower(2.6, -28, { y: 4.0, storeys: 3, w: 2.4, h: 1.9, mat: ['stone', 'ice', 'stone'], pigs: [null, 'medium', null], crown: 'stone' });
    const dy12 = SB.deck(0.0, -28.0, 8.0, 1.0, 0.32, { kind: 'metal', y: 10.16 });
    SB.pig('large', 0, dy12, -28);
    SB.box('tnt', 0.5, 0.5, 0.5, -6.0, 1.45, -17.6);
    SB.box('tnt', 0.5, 0.5, 0.5, 6.0, 2.85, -23.6);
  }),

  stage('w4l3s3', 'The Ice Crown', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda', 'terence'], [70000, 138000, 206000], (SB) => {
    SB.setSpawn(0, 3.8, 0);
    SB.setActionZ(-30);
    SB.scatter({ count: 20, kinds: ['snowdrift', 'icicle', 'crystalGlow', 'pine'], rMin: 11, rMax: 38 });
    SB.deco('crystalCluster', -9.0, 0, -24, { s: 2.2 });
    SB.deco('crystalCluster', 9.0, 0, -24, { s: 2.2 });
    SB.deco('snowman', -5.4, 0, -13.6, { s: 1.4 });
    SB.deco('igloo', 5.4, 0, -13.6, { s: 1.4 });
    SB.deco('flag', -7.6, 2.0, -28, { h: 4.6, color: 0x7fd7ff });
    SB.deco('flag', 7.6, 2.0, -28, { h: 4.6, color: 0x7fd7ff });

    SB.platform(0, 2.0, -22, 17.0, 9.0, 2.4, { top: 0xe8f6ff, side: 0x9fc4dc });
    SB.platform(0, 5.0, -31, 12.0, 8.0, 2.4, { top: 0xdff0ff, side: 0x8fb4cc });
    SB.pillarStatic(-4.8, 2.0, -27.6, 0.4, 3.0, { color: 0x8fb4cc });
    SB.pillarStatic(4.8, 2.0, -27.6, 0.4, 3.0, { color: 0x8fb4cc });

    SB.wall(-7.4, -19.0, { y: 2.0, cols: 3, rows: 6, bw: 0.68, bh: 0.66, kind: 'stone', cap: true });
    SB.wall(7.4, -19.0, { y: 2.0, cols: 3, rows: 6, bw: 0.68, bh: 0.66, kind: 'stone', cap: true });
    SB.arch(0, -19.0, { y: 2.0, kind: 'stone', w: 4.0, h: 3.8, t: 0.6, keystone: true });
    SB.cage(-4.2, -21.0, { y: 2.0, pig: 'small', mat: 'ice', size: 1.5 });
    SB.cage(4.2, -21.0, { y: 2.0, pig: 'small', mat: 'ice', size: 1.5 });
    SB.pig('medium', -2.0, 2.0, -24.4);
    SB.pig('medium', 2.0, 2.0, -24.4);

    SB.tower(-3.6, -31, { y: 5.0, storeys: 4, w: 2.4, h: 1.9, mat: ['stone', 'ice', 'stone', 'metal'], pigs: ['small', null, 'medium', null], crown: 'metal', slabs: true });
    SB.tower(3.6, -31, { y: 5.0, storeys: 4, w: 2.4, h: 1.9, mat: ['stone', 'ice', 'stone', 'metal'], pigs: ['small', null, 'medium', null], crown: 'metal', slabs: true });
    SB.frame(0, -31, { y: 5.0, w: 3.4, h: 3.0, mat: 'metal', pig: 'large' });
    const dy13 = SB.deck(0.0, -31.0, 11.0, 1.3, 0.4, { kind: 'metal', y: 12.2 });
    SB.pig('king', 0, dy13, -31);
    SB.pig('medium', 0, 5.0, -27.6);
    SB.box('tnt', 0.5, 0.5, 0.5, -7.4, 2.25, -22.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 7.4, 2.25, -22.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 5.25, -28.0);
    SB.box('tnt', 0.5, 0.5, 0.5, -3.6, 5.25, -28.6);
    SB.box('tnt', 0.5, 0.5, 0.5, 3.6, 5.25, -28.6);
  }),
]);

/* ============================================================
   WORLD 5 — PIG FORTRESS
   ============================================================ */

level(4, 1, 'Outer Works', 'Wooden siege works and pig engineers.', [
  stage('w5l1s1', 'Siege Camp', ['red', 'chuck', 'bomb', 'blues', 'silver'], [38000, 78000, 118000], (SB) => {
    SB.setSpawn(0, 2.6, 0);
    SB.setActionZ(-20);
    SB.scatter({ count: 14, kinds: ['rock', 'grass', 'bannerPole', 'barrelDeco'], rMin: 7, rMax: 28 });
    SB.deco('tent', -6.0, 0, -13.4, { s: 1.6, color: 0xe8793a });
    SB.deco('tent', 6.0, 0, -13.4, { s: 1.6, color: 0xd4622a });
    SB.deco('bannerPole', -3.4, 0, -10.6, { h: 3.4, color: 0xe8793a });
    SB.deco('bannerPole', 3.4, 0, -10.6, { h: 3.4, color: 0xe8793a });
    SB.deco('wheelDeco', 5.0, 0, -17.6, { r: 0.9 });
    SB.deco('log', -5.0, 0, -17.6, { len: 2.8, r: 0.3 });
    SB.wall(-3.6, -16, { cols: 3, rows: 4, bw: 0.6, bh: 0.58, kind: 'wood', cap: true, capKind: 'metal' });
    SB.wall(3.6, -16, { cols: 3, rows: 4, bw: 0.6, bh: 0.58, kind: 'wood', cap: true, capKind: 'metal' });
    SB.tower(0, -18, { storeys: 3, w: 2.5, h: 1.9, mat: ['wood', 'metal', 'wood'], pigs: [null, 'foreman', 'foreman'], crown: 'metal' });
    SB.pig('small', -3.6, 2.4, -16);
    SB.pig('small', 3.6, 2.4, -16);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 0.25, -14.0);
  }),

  stage('w5l1s2', 'Gatehouse', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [44000, 88000, 132000], (SB) => {
    SB.setSpawn(0, 2.8, 0);
    SB.setActionZ(-22);
    SB.scatter({ count: 14, kinds: ['rock', 'grass', 'barrelDeco'], rMin: 8, rMax: 30 });
    SB.deco('bannerPole', -7.0, 0, -17, { h: 4.2, color: 0xe8793a });
    SB.deco('bannerPole', 7.0, 0, -17, { h: 4.2, color: 0xe8793a });
    SB.deco('scaffold', 6.4, 0, -24, { h: 4.6, w: 3.2, d: 1.4 });
    SB.platform(0, 1.2, -20, 14.0, 8.0, 1.8, { top: 0xa8927a, side: 0x7b858e });
    SB.wall(-5.6, -17.4, { y: 1.2, cols: 4, rows: 6, bw: 0.66, bh: 0.64, kind: 'stone', cap: true });
    SB.wall(5.6, -17.4, { y: 1.2, cols: 4, rows: 6, bw: 0.66, bh: 0.64, kind: 'stone', cap: true });
    SB.arch(0, -17.4, { y: 1.2, kind: 'stone', w: 4.0, h: 3.4, t: 0.6, keystone: true, pig: null });
    const dy14 = SB.deck(0.0, -17.4, 4.2, 0.2, 0.16, { kind: 'metal', y: 4.08 });
    SB.tower(-3.4, -22, { y: 1.2, storeys: 3, w: 2.3, h: 1.9, mat: ['stone', 'wood', 'metal'], pigs: ['small', null, 'foreman'], crown: 'metal' });
    SB.tower(3.4, -22, { y: 1.2, storeys: 3, w: 2.3, h: 1.9, mat: ['stone', 'wood', 'metal'], pigs: ['small', null, 'foreman'], crown: 'metal' });
    SB.frame(0, -22, { y: 1.2, w: 3.0, h: 2.6, mat: 'metal', pig: 'large' });
    SB.pig('small', -2.2, 1.2, -14.6);
    SB.pig('small', 2.2, 1.2, -14.6);
    SB.box('tnt', 0.5, 0.5, 0.5, -5.6, 1.45, -20.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 5.6, 1.45, -20.0);
  }),
]);

level(4, 2, 'Inner Bailey', 'Metal plates and stone everywhere. Terence helps.', [
  stage('w5l2s1', 'Armoury', ['red', 'chuck', 'bomb', 'silver', 'terence'], [50000, 100000, 150000], (SB) => {
    SB.setSpawn(0, 3.0, 0);
    SB.setActionZ(-23);
    SB.scatter({ count: 12, kinds: ['rock', 'bannerPole', 'barrelDeco'], rMin: 9, rMax: 32 });
    SB.deco('rack', -6.6, 0, -16, {});
    SB.deco('rack', 6.6, 0, -16, {});
    SB.deco('bannerPole', -3.0, 0, -12.4, { h: 3.8, color: 0xd4622a });
    SB.deco('bannerPole', 3.0, 0, -12.4, { h: 3.8, color: 0xd4622a });
    SB.platform(0, 1.4, -21, 14.0, 9.0, 2.0, { top: 0x9aa4ad, side: 0x6e767e });
    SB.wall(-5.8, -18.0, { y: 1.4, cols: 3, rows: 5, bw: 0.66, bh: 0.64, kind: 'stone', cap: true, capKind: 'metal' });
    SB.wall(5.8, -18.0, { y: 1.4, cols: 3, rows: 5, bw: 0.66, bh: 0.64, kind: 'stone', cap: true, capKind: 'metal' });
    SB.cage(-3.0, -21, { y: 1.4, pig: 'foreman', mat: 'metal', size: 1.6 });
    SB.cage(3.0, -21, { y: 1.4, pig: 'foreman', mat: 'metal', size: 1.6 });
    SB.frame(0, -24, { y: 1.4, w: 3.2, h: 2.8, mat: 'metal', pig: 'large' });
    const dy15 = SB.deck(0.0, -22.0, 10.0, 1.1, 0.34, { kind: 'metal', y: 4.77 });
    SB.pig('large', -3.0, dy15, -21);
    SB.pig('foreman', 3.0, dy15, -21);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 1.65, -18.6);
    SB.box('tnt', 0.5, 0.5, 0.5, -5.8, 1.65, -22.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 5.8, 1.65, -22.0);
  }),

  stage('w5l2s2', 'Watch Towers', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [54000, 108000, 162000], (SB) => {
    SB.setSpawn(0, 3.2, 0);
    SB.setActionZ(-25);
    SB.scatter({ count: 12, kinds: ['rock', 'grass'], rMin: 10, rMax: 34 });
    SB.deco('bannerPole', -8.4, 0, -20, { h: 5.0, color: 0xe8793a });
    SB.deco('bannerPole', 8.4, 0, -20, { h: 5.0, color: 0xe8793a });
    SB.platform(0, 1.6, -23, 16.0, 10.0, 2.2, { top: 0xa8927a, side: 0x6e767e });
    SB.tower(-6.4, -22, { y: 1.6, storeys: 5, w: 2.2, h: 1.8, mat: ['stone', 'stone', 'wood', 'wood', 'metal'], pigs: ['small', null, 'small', null, 'foreman'], crown: 'metal', slabs: true });
    SB.tower(6.4, -22, { y: 1.6, storeys: 5, w: 2.2, h: 1.8, mat: ['stone', 'stone', 'wood', 'wood', 'metal'], pigs: ['small', null, 'small', null, 'foreman'], crown: 'metal', slabs: true });
    SB.tower(0, -27, { y: 1.6, storeys: 4, w: 2.8, h: 1.9, mat: ['stone', 'metal', 'stone', 'metal'], pigs: [null, 'medium', null, 'large'], crown: 'metal' });
    SB.wall(-3.2, -18.6, { y: 1.6, cols: 3, rows: 4, bw: 0.62, bh: 0.6, kind: 'stone', cap: true });
    SB.wall(3.2, -18.6, { y: 1.6, cols: 3, rows: 4, bw: 0.62, bh: 0.6, kind: 'stone', cap: true });
    SB.pig('foreman', 0, 1.6, -18.6);
    const dy16 = SB.deck(0.0, -22.0, 15.0, 1.0, 0.34, { kind: 'metal', y: 11.17 });
    SB.pig('large', -6.4, dy16, -22);
    SB.pig('large', 6.4, dy16, -22);
    SB.box('tnt', 0.5, 0.5, 0.5, -3.2, 1.85, -21.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 3.2, 1.85, -21.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 1.85, -24.0);
  }),
]);

level(4, 3, 'The Keep', 'Three layers of pig military architecture.', [
  stage('w5l3s1', 'Barracks', ['red', 'chuck', 'bomb', 'blues', 'silver', 'terence'], [60000, 120000, 180000], (SB) => {
    SB.setSpawn(0, 3.2, 0);
    SB.setActionZ(-26);
    SB.scatter({ count: 12, kinds: ['rock', 'bannerPole'], rMin: 10, rMax: 34 });
    SB.deco('rack', -8.0, 0, -18, {});
    SB.deco('rack', 8.0, 0, -18, {});
    SB.deco('tent', -5.6, 0, -12.6, { s: 1.5, color: 0xd4622a });
    SB.deco('tent', 5.6, 0, -12.6, { s: 1.5, color: 0xd4622a });
    SB.platform(0, 1.6, -23, 16.0, 10.0, 2.2, { top: 0x9aa4ad, side: 0x6e767e });
    SB.wall(-6.8, -19.6, { y: 1.6, cols: 3, rows: 6, bw: 0.68, bh: 0.66, kind: 'stone', cap: true, capKind: 'metal' });
    SB.wall(6.8, -19.6, { y: 1.6, cols: 3, rows: 6, bw: 0.68, bh: 0.66, kind: 'stone', cap: true, capKind: 'metal' });
    SB.hut(-3.4, -22, { y: 1.6, pig: 'foreman', w: 3.0, h: 2.3, mat: 'stone', roofMat: 'metal', wallMat: 'wood' });
    SB.hut(3.4, -22, { y: 1.6, pig: 'foreman', w: 3.0, h: 2.3, mat: 'stone', roofMat: 'metal', wallMat: 'wood' });
    SB.cage(0, -26, { y: 1.6, pig: 'large', mat: 'metal', size: 1.9 });
    const dy17 = SB.deck(0.0, -22.0, 12.0, 1.2, 0.36, { kind: 'metal', y: 5.58 });
    SB.pig('large', -3.4, dy17, -22);
    SB.pig('large', 3.4, dy17, -22);
    SB.pig('foreman', 0, 1.6, -19.0);
    SB.box('tnt', 0.5, 0.5, 0.5, -6.8, 1.85, -23.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 6.8, 1.85, -23.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 5.65, -24.4);
  }),

  stage('w5l3s2', 'Siege Engines', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda', 'terence'], [66000, 132000, 198000], (SB) => {
    SB.setSpawn(0, 3.4, 0);
    SB.setActionZ(-28);
    SB.scatter({ count: 12, kinds: ['rock', 'barrelDeco'], rMin: 11, rMax: 36 });
    SB.deco('catapult', -7.4, 0, -16, { s: 1.2, rot: 0.4 });
    SB.deco('catapult', 7.4, 0, -16, { s: 1.2, rot: -0.4 });
    SB.deco('bannerPole', -4.0, 0, -11.6, { h: 4.4, color: 0xe8793a });
    SB.deco('bannerPole', 4.0, 0, -11.6, { h: 4.4, color: 0xe8793a });
    SB.platform(0, 1.8, -24, 17.0, 11.0, 2.4, { top: 0xa8927a, side: 0x6e767e });
    SB.ramp(0, -18.0, { y: 1.8, steps: 5, stepW: 0.72, stepH: 0.36, kind: 'stone', width: 3.0 });
    SB.wall(-7.0, -21.0, { y: 1.8, cols: 3, rows: 6, bw: 0.7, bh: 0.68, kind: 'stone', cap: true, capKind: 'metal' });
    SB.wall(7.0, -21.0, { y: 1.8, cols: 3, rows: 6, bw: 0.7, bh: 0.68, kind: 'stone', cap: true, capKind: 'metal' });
    SB.tower(-3.6, -26, { y: 1.8, storeys: 4, w: 2.4, h: 1.9, mat: ['stone', 'metal', 'stone', 'metal'], pigs: [null, 'medium', null, 'large'], crown: 'metal', slabs: true });
    SB.tower(3.6, -26, { y: 1.8, storeys: 4, w: 2.4, h: 1.9, mat: ['stone', 'metal', 'stone', 'metal'], pigs: [null, 'medium', null, 'large'], crown: 'metal', slabs: true });
    SB.frame(0, -26, { y: 1.8, w: 3.4, h: 3.0, mat: 'metal', pig: 'large' });
    const dy18 = SB.deck(0.0, -26.0, 12.0, 1.3, 0.4, { kind: 'metal', y: 10.6 });
    SB.pig('large', -3.6, dy18, -26);
    SB.pig('large', 3.6, dy18, -26);
    SB.pig('small', -2.2, 3.6, -20.0);
    SB.pig('small', 2.2, 3.6, -20.0);
    SB.box('tnt', 0.5, 0.5, 0.5, -7.0, 2.05, -24.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 7.0, 2.05, -24.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 2.05, -22.4);
    SB.box('tnt_small', 0.36, 0.36, 0.36, -1.0, 2.0, -23.4);
    SB.box('tnt_small', 0.36, 0.36, 0.36, 1.0, 2.0, -23.4);
  }),

  stage('w5l3s3', 'Throne of Swine', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda', 'terence'], [80000, 158000, 236000], (SB) => {
    SB.setSpawn(0, 3.6, 0);
    SB.setActionZ(-32);
    SB.scatter({ count: 14, kinds: ['rock', 'bannerPole', 'barrelDeco'], rMin: 12, rMax: 38 });
    SB.deco('bannerPole', -9.4, 0, -24, { h: 6.0, color: 0xe8793a });
    SB.deco('bannerPole', 9.4, 0, -24, { h: 6.0, color: 0xe8793a });
    SB.deco('catapult', -8.0, 0, -14, { s: 1.3, rot: 0.5 });
    SB.deco('catapult', 8.0, 0, -14, { s: 1.3, rot: -0.5 });
    SB.deco('rack', -4.6, 0, -12.6, {});
    SB.deco('rack', 4.6, 0, -12.6, {});
    SB.deco('throne', 0, 0, -34, { s: 1.6 });

    SB.platform(0, 2.0, -22, 18.0, 9.0, 2.6, { top: 0x9aa4ad, side: 0x6e767e });
    SB.platform(0, 5.2, -31, 13.0, 8.0, 2.4, { top: 0xa8927a, side: 0x6e767e });
    SB.pillarStatic(-5.4, 2.0, -27.4, 0.44, 3.2, { color: 0x77808a });
    SB.pillarStatic(5.4, 2.0, -27.4, 0.44, 3.2, { color: 0x77808a });

    SB.wall(-8.0, -19.0, { y: 2.0, cols: 3, rows: 7, bw: 0.7, bh: 0.68, kind: 'stone', cap: true, capKind: 'metal' });
    SB.wall(8.0, -19.0, { y: 2.0, cols: 3, rows: 7, bw: 0.7, bh: 0.68, kind: 'stone', cap: true, capKind: 'metal' });
    SB.arch(0, -19.0, { y: 2.0, kind: 'stone', w: 4.4, h: 4.0, t: 0.66, keystone: true });
    SB.cage(-4.6, -21.0, { y: 2.0, pig: 'foreman', mat: 'metal', size: 1.7 });
    SB.cage(4.6, -21.0, { y: 2.0, pig: 'foreman', mat: 'metal', size: 1.7 });
    SB.pig('foreman', -2.2, 2.0, -24.4);
    SB.pig('foreman', 2.2, 2.0, -24.4);

    SB.tower(-4.0, -31, { y: 5.2, storeys: 4, w: 2.5, h: 1.95, mat: ['stone', 'metal', 'stone', 'metal'], pigs: ['foreman', null, 'large', null], crown: 'metal', slabs: true });
    SB.tower(4.0, -31, { y: 5.2, storeys: 4, w: 2.5, h: 1.95, mat: ['stone', 'metal', 'stone', 'metal'], pigs: ['foreman', null, 'large', null], crown: 'metal', slabs: true });
    SB.frame(0, -32, { y: 5.2, w: 3.6, h: 3.2, mat: 'metal', pig: 'king' });
    const dy19 = SB.deck(0.0, -31.0, 13.0, 1.4, 0.44, { kind: 'metal', y: 13.82 });
    SB.pig('king', -4.0, dy19, -31);
    SB.pig('king', 4.0, dy19, -31);
    SB.box('tnt', 0.5, 0.5, 0.5, -8.0, 2.25, -22.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 8.0, 2.25, -22.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 5.45, -27.6);
    SB.box('tnt', 0.5, 0.5, 0.5, -4.0, 5.45, -28.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 4.0, 5.45, -28.4);
    SB.box('tnt_small', 0.36, 0.36, 0.36, 0, 5.4, -29.6);
  }),
]);

/* ============================================================
   WORLD 6 — MAGIC REALM
   ============================================================ */

level(5, 1, 'Spells and Spires', 'Wizard pigs, floating rocks and glowing crystal.', [
  stage('w6l1s1', 'Apprentice Yard', ['red', 'chuck', 'bomb', 'blues', 'silver'], [44000, 90000, 136000], (SB) => {
    SB.setSpawn(0, 2.8, 0);
    SB.setActionZ(-20);
    SB.scatter({ count: 20, kinds: ['grass', 'crystalGlow', 'mushroom', 'flower'], rMin: 7, rMax: 30 });
    SB.deco('crystalCluster', -6.0, 0, -14, { s: 1.5 });
    SB.deco('crystalCluster', 6.0, 0, -14, { s: 1.5 });
    SB.deco('mushroomRing', 0, 0, -10.4, { r: 1.8 });
    SB.deco('runeStone', -3.6, 0, -12.6, { s: 1.1 });
    SB.deco('runeStone', 3.6, 0, -12.6, { s: 1.1 });
    SB.platform(0, 1.4, -19, 10.0, 7.0, 1.8, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.tower(-2.6, -19, { y: 1.4, storeys: 3, w: 2.3, h: 1.9, mat: ['stone', 'glass', 'stone'], pigs: [null, 'small', 'foreman'], crown: 'glass' });
    SB.frame(2.6, -19, { y: 1.4, w: 2.4, h: 2.2, mat: 'glass', pig: 'small' });
    SB.pig('foreman', 0, 1.4, -16.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 1.65, -21.6);
  }),

  stage('w6l1s2', 'Floating Stones', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [50000, 100000, 150000], (SB) => {
    SB.setSpawn(0, 3.4, 0);
    SB.setActionZ(-22);
    SB.scatter({ count: 18, kinds: ['grass', 'crystalGlow', 'mushroom'], rMin: 8, rMax: 32 });
    SB.deco('crystalCluster', -7.4, 0, -18, { s: 1.8 });
    SB.deco('crystalCluster', 7.4, 0, -18, { s: 1.8 });
    SB.deco('floatRock', -4.4, 3.4, -13, { s: 1.4 });
    SB.deco('floatRock', 4.4, 4.4, -15, { s: 1.1 });
    SB.deco('floatRock', 0, 5.6, -11, { s: 0.9 });
    SB.platform(-4.8, 2.2, -18, 6.0, 5.0, 2.0, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.platform(4.8, 3.6, -23, 6.0, 5.0, 2.0, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.platform(0, 5.0, -29, 7.4, 5.6, 2.2, { top: 0xdff0ff, side: 0x6f5a86 });
    SB.hut(-4.8, -18, { y: 2.2, pig: 'foreman', w: 2.6, h: 2.0, mat: 'stone', roofMat: 'glass', wallMat: 'glass' });
    SB.frame(4.8, -23, { y: 3.6, w: 2.6, h: 2.4, mat: 'glass', pig: 'small' });
    SB.pig('foreman', 4.8, 6.0, -23);
    SB.tower(0, -29, { y: 5.0, storeys: 2, w: 2.6, h: 2.0, mat: ['stone', 'glass'], pigs: [null, 'large'], crown: 'glass' });
    SB.box('tnt', 0.5, 0.5, 0.5, -4.8, 2.45, -20.6);
    SB.box('tnt', 0.5, 0.5, 0.5, 4.8, 3.85, -25.6);
  }),
]);

level(5, 2, 'Wizard Works', 'Enchanted walls and pig sorcerers.', [
  stage('w6l2s1', 'Rune Circle', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda', 'terence'], [58000, 116000, 174000], (SB) => {
    SB.setSpawn(0, 3.2, 0);
    SB.setActionZ(-24);
    SB.scatter({ count: 20, kinds: ['grass', 'crystalGlow', 'mushroom', 'flower'], rMin: 9, rMax: 34 });
    SB.deco('runeStoneRing', 0, 0, -21, { r: 7.2, count: 8 });
    SB.deco('crystalCluster', -8.6, 0, -24, { s: 2.0 });
    SB.deco('crystalCluster', 8.6, 0, -24, { s: 2.0 });
    SB.platform(0, 1.6, -23, 14.0, 10.0, 2.2, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.pyramid(-4.0, -22, { y: 1.6, rows: 3, size: 0.62, kind: 'stone', topPig: 'small' });
    SB.pyramid(4.0, -22, { y: 1.6, rows: 3, size: 0.62, kind: 'stone', topPig: 'small' });
    SB.cage(0, -26, { y: 1.6, pig: 'large', mat: 'glass', size: 1.9 });
    const dy20 = SB.deck(0.0, -23.0, 9.0, 1.0, 0.32, { kind: 'metal', y: 5.16 });
    SB.pig('large', 0, dy20, -23);
    SB.pig('foreman', -2.4, 1.6, -18.6);
    SB.pig('foreman', 2.4, 1.6, -18.6);
    SB.box('tnt', 0.5, 0.5, 0.5, -4.0, 1.85, -25.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 4.0, 1.85, -25.0);
  }),

  stage('w6l2s2', 'Sorcerer Spire', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda', 'terence'], [64000, 128000, 192000], (SB) => {
    SB.setSpawn(0, 3.6, 0);
    SB.setActionZ(-26);
    SB.scatter({ count: 18, kinds: ['grass', 'crystalGlow', 'mushroom'], rMin: 10, rMax: 36 });
    SB.deco('crystalCluster', -8.0, 0, -20, { s: 2.2 });
    SB.deco('crystalCluster', 8.0, 0, -20, { s: 2.2 });
    SB.deco('floatRock', -5.6, 5.0, -16, { s: 1.5 });
    SB.deco('floatRock', 5.6, 6.4, -18, { s: 1.3 });
    SB.platform(0, 2.0, -24, 13.0, 9.0, 2.4, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.tower(-4.4, -24, { y: 2.0, storeys: 5, w: 2.2, h: 1.85, mat: ['stone', 'glass', 'stone', 'glass', 'metal'], pigs: ['small', null, 'foreman', null, 'foreman'], crown: 'metal', slabs: true });
    SB.tower(4.4, -24, { y: 2.0, storeys: 5, w: 2.2, h: 1.85, mat: ['stone', 'glass', 'stone', 'glass', 'metal'], pigs: ['small', null, 'foreman', null, 'foreman'], crown: 'metal', slabs: true });
    SB.tower(0, -27, { y: 2.0, storeys: 6, w: 2.8, h: 1.9, mat: ['stone', 'stone', 'glass', 'glass', 'metal', 'metal'], pigs: [null, 'small', null, 'foreman', null, 'large'], crown: 'glass' });
    SB.wall(-2.2, -19.6, { y: 2.0, cols: 2, rows: 5, bw: 0.62, bh: 0.6, kind: 'stone', cap: true });
    SB.wall(2.2, -19.6, { y: 2.0, cols: 2, rows: 5, bw: 0.62, bh: 0.6, kind: 'stone', cap: true });
    SB.pig('large', 0, 13.4, -27);
    SB.box('tnt', 0.5, 0.5, 0.5, -4.4, 2.25, -21.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 4.4, 2.25, -21.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 2.25, -22.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 6.0, -24.4);
  }),
]);

level(5, 3, 'Realm of Kings', 'The final three stages. Give it everything.', [
  stage('w6l3s1', 'Enchanted Gate', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda'], [70000, 140000, 210000], (SB) => {
    SB.setSpawn(0, 3.6, 0);
    SB.setActionZ(-28);
    SB.scatter({ count: 20, kinds: ['grass', 'crystalGlow', 'mushroom', 'flower'], rMin: 11, rMax: 38 });
    SB.deco('runeStone', -8.4, 0, -20, { s: 1.8 });
    SB.deco('runeStone', 8.4, 0, -20, { s: 1.8 });
    SB.deco('crystalCluster', -6.0, 0, -14, { s: 1.6 });
    SB.deco('crystalCluster', 6.0, 0, -14, { s: 1.6 });
    SB.platform(0, 2.0, -24, 17.0, 10.0, 2.6, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.wall(-7.4, -20.4, { y: 2.0, cols: 3, rows: 7, bw: 0.7, bh: 0.68, kind: 'stone', cap: true, capKind: 'metal' });
    SB.wall(7.4, -20.4, { y: 2.0, cols: 3, rows: 7, bw: 0.7, bh: 0.68, kind: 'stone', cap: true, capKind: 'metal' });
    SB.arch(0, -20.4, { y: 2.0, kind: 'stone', w: 4.4, h: 4.2, t: 0.66, keystone: true });
    SB.cage(-4.2, -23, { y: 2.0, pig: 'foreman', mat: 'glass', size: 1.7 });
    SB.cage(4.2, -23, { y: 2.0, pig: 'foreman', mat: 'glass', size: 1.7 });
    SB.tower(-3.6, -28, { y: 2.0, storeys: 3, w: 2.5, h: 1.95, mat: ['stone', 'glass', 'metal'], pigs: [null, 'foreman', null], crown: 'metal' });
    SB.tower(3.6, -28, { y: 2.0, storeys: 3, w: 2.5, h: 1.95, mat: ['stone', 'glass', 'metal'], pigs: [null, 'foreman', null], crown: 'metal' });
    SB.frame(0, -28, { y: 2.0, w: 3.4, h: 3.0, mat: 'metal', pig: 'large' });
    const dy21 = SB.deck(0.0, -26.0, 12.0, 1.3, 0.4, { kind: 'metal', y: 9.2 });
    SB.pig('large', -3.6, 9.2, -28);
    SB.pig('large', 3.6, 9.2, -28);
    SB.box('tnt', 0.5, 0.5, 0.5, -7.4, 2.25, -24.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 7.4, 2.25, -24.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 2.25, -23.0);
  }),

  stage('w6l3s2', 'Crystal Labyrinth', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda', 'terence'], [78000, 156000, 234000], (SB) => {
    SB.setSpawn(0, 3.8, 0);
    SB.setActionZ(-30);
    SB.scatter({ count: 22, kinds: ['crystalGlow', 'grass', 'mushroom'], rMin: 12, rMax: 40 });
    SB.deco('crystalCluster', -9.4, 0, -22, { s: 2.4 });
    SB.deco('crystalCluster', 9.4, 0, -22, { s: 2.4 });
    SB.deco('floatRock', -6.4, 6.0, -18, { s: 1.6 });
    SB.deco('floatRock', 6.4, 7.4, -20, { s: 1.4 });
    SB.deco('runeStoneRing', 0, 0, -27, { r: 9.0, count: 10 });
    SB.platform(0, 2.2, -26, 18.0, 11.0, 2.6, { top: 0xdff0ff, side: 0x6f5a86 });
    SB.platform(0, 5.6, -33, 12.0, 7.0, 2.4, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.pillarStatic(-5.0, 2.2, -30.0, 0.44, 3.4, { color: 0x7b6f96 });
    SB.pillarStatic(5.0, 2.2, -30.0, 0.44, 3.4, { color: 0x7b6f96 });
    SB.wall(-7.6, -22.4, { y: 2.2, cols: 3, rows: 6, bw: 0.68, bh: 0.66, kind: 'glass', cap: true, capKind: 'metal' });
    SB.wall(7.6, -22.4, { y: 2.2, cols: 3, rows: 6, bw: 0.68, bh: 0.66, kind: 'glass', cap: true, capKind: 'metal' });
    SB.wall(-3.4, -22.4, { y: 2.2, cols: 2, rows: 5, bw: 0.64, bh: 0.62, kind: 'stone', cap: true });
    SB.wall(3.4, -22.4, { y: 2.2, cols: 2, rows: 5, bw: 0.64, bh: 0.62, kind: 'stone', cap: true });
    SB.hut(0, -26, { y: 2.2, pig: 'large', w: 3.2, h: 2.6, mat: 'stone', roofMat: 'glass', wallMat: 'glass' });
    SB.pig('foreman', -5.6, 2.2, -26.0);
    SB.pig('foreman', 5.6, 2.2, -26.0);
    SB.tower(-3.4, -33, { y: 5.6, storeys: 3, w: 2.4, h: 1.95, mat: ['glass', 'metal', 'glass'], pigs: [null, 'foreman', null], crown: 'metal' });
    SB.tower(3.4, -33, { y: 5.6, storeys: 3, w: 2.4, h: 1.95, mat: ['glass', 'metal', 'glass'], pigs: [null, 'foreman', null], crown: 'metal' });
    SB.frame(0, -34, { y: 5.6, w: 3.4, h: 3.0, mat: 'metal', pig: 'large' });
    const dy22 = SB.deck(0.0, -33.0, 11.0, 1.3, 0.42, { kind: 'metal', y: 12.61 });
    SB.pig('large', -3.4, dy22, -33);
    SB.pig('large', 3.4, dy22, -33);
    SB.box('tnt', 0.5, 0.5, 0.5, -7.6, 2.45, -26.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 7.6, 2.45, -26.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 5.85, -29.4);
    SB.box('tnt', 0.5, 0.5, 0.5, -3.4, 5.85, -30.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 3.4, 5.85, -30.4);
  }),

  stage('w6l3s3', 'The Pig King', ['red', 'chuck', 'bomb', 'blues', 'silver', 'matilda', 'terence'], [100000, 196000, 292000], (SB) => {
    SB.setSpawn(0, 4.0, 0);
    SB.setActionZ(-34);
    SB.scatter({ count: 24, kinds: ['crystalGlow', 'grass', 'mushroom', 'flower'], rMin: 13, rMax: 42 });
    SB.deco('crystalCluster', -10.4, 0, -26, { s: 2.6 });
    SB.deco('crystalCluster', 10.4, 0, -26, { s: 2.6 });
    SB.deco('crystalCluster', -7.0, 0, -14, { s: 1.8 });
    SB.deco('crystalCluster', 7.0, 0, -14, { s: 1.8 });
    SB.deco('floatRock', -7.4, 7.0, -20, { s: 1.8 });
    SB.deco('floatRock', 7.4, 8.6, -22, { s: 1.6 });
    SB.deco('floatRock', 0, 10.4, -16, { s: 1.2 });
    SB.deco('runeStoneRing', 0, 0, -30, { r: 10.4, count: 12 });
    SB.deco('throne', 0, 15.0, -38, { s: 2.0 });

    SB.platform(0, 2.4, -24, 19.0, 9.0, 2.8, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.platform(0, 6.0, -33, 15.0, 9.0, 2.6, { top: 0xdff0ff, side: 0x6f5a86 });
    SB.platform(0, 10.4, -40, 10.0, 6.0, 2.4, { top: 0x8fd46a, side: 0x6f5a86 });
    SB.pillarStatic(-6.0, 2.4, -29.4, 0.5, 3.6, { color: 0x7b6f96 });
    SB.pillarStatic(6.0, 2.4, -29.4, 0.5, 3.6, { color: 0x7b6f96 });
    SB.pillarStatic(-3.6, 6.0, -37.0, 0.46, 4.4, { color: 0x7b6f96 });
    SB.pillarStatic(3.6, 6.0, -37.0, 0.46, 4.4, { color: 0x7b6f96 });

    SB.wall(-8.4, -20.6, { y: 2.4, cols: 3, rows: 7, bw: 0.72, bh: 0.7, kind: 'stone', cap: true, capKind: 'metal' });
    SB.wall(8.4, -20.6, { y: 2.4, cols: 3, rows: 7, bw: 0.72, bh: 0.7, kind: 'stone', cap: true, capKind: 'metal' });
    SB.arch(0, -20.6, { y: 2.4, kind: 'stone', w: 4.8, h: 4.4, t: 0.7, keystone: true });
    SB.cage(-5.0, -23.0, { y: 2.4, pig: 'foreman', mat: 'metal', size: 1.8 });
    SB.cage(5.0, -23.0, { y: 2.4, pig: 'foreman', mat: 'metal', size: 1.8 });
    SB.pig('foreman', -2.4, 2.4, -26.0);
    SB.pig('foreman', 2.4, 2.4, -26.0);

    SB.tower(-4.4, -33, { y: 6.0, storeys: 4, w: 2.5, h: 2.0, mat: ['stone', 'glass', 'metal', 'glass'], pigs: ['foreman', null, 'large', null], crown: 'metal', slabs: true });
    SB.tower(4.4, -33, { y: 6.0, storeys: 4, w: 2.5, h: 2.0, mat: ['stone', 'glass', 'metal', 'glass'], pigs: ['foreman', null, 'large', null], crown: 'metal', slabs: true });
    SB.frame(0, -33, { y: 6.0, w: 3.6, h: 3.2, mat: 'metal', pig: 'king' });
    const dy23 = SB.deck(0.0, -33.0, 14.0, 1.4, 0.46, { kind: 'metal', y: 15.23 });
    SB.pig('large', -4.4, dy23, -33);
    SB.pig('large', 4.4, dy23, -33);

    SB.tower(0, -40, { y: 10.4, storeys: 2, w: 3.0, h: 2.1, mat: ['metal', 'glass'], pigs: [null, 'king'], crown: 'metal' });
    SB.pig('king', -2.6, 10.4, -38.0);
    SB.pig('king', 2.6, 10.4, -38.0);

    SB.box('tnt', 0.5, 0.5, 0.5, -8.4, 2.65, -24.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 8.4, 2.65, -24.0);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 6.25, -29.4);
    SB.box('tnt', 0.5, 0.5, 0.5, -4.4, 6.25, -30.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 4.4, 6.25, -30.4);
    SB.box('tnt', 0.5, 0.5, 0.5, 0, 10.65, -37.0);
    SB.box('tnt_small', 0.36, 0.36, 0.36, -1.2, 10.6, -38.0);
    SB.box('tnt_small', 0.36, 0.36, 0.36, 1.2, 10.6, -38.0);
  }),
]);

/* ------------------------------------------------------------------ */
/* Query API                                                          */
/* ------------------------------------------------------------------ */

export const STAGE_COUNT = LEVELS.reduce((n, l) => n + l.stages.length, 0);

export function totalLevels() { return LEVELS.length; }
export function totalStages() { return STAGE_COUNT; }

export function getLevel(globalIndex) {
  if (globalIndex < 0 || globalIndex >= LEVELS.length) return null;
  return LEVELS[globalIndex];
}

export function levelsInWorld(worldIdx) {
  const out = [];
  for (let i = 0; i < LEVELS.length; i++) if (LEVELS[i].world === worldIdx) out.push(LEVELS[i]);
  return out;
}

export function worldOf(level) { return WORLDS[level.world]; }

/** Star thresholds are declared as [one, two, three] ascending totals. */
export function stageStars(stage) { return stage.stars; }

export function stagesOfLevel(level) { return level.stages; }

export function levelDisplayIndex(level) {
  const list = levelsInWorld(level.world);
  for (let i = 0; i < list.length; i++) if (list[i] === level) return i + 1;
  return level.index;
}

/** Every bird id that appears anywhere in the game (for the codex). */
export function allBirdIdsUsed() {
  const seen = {};
  const out = [];
  for (let i = 0; i < LEVELS.length; i++) {
    const st = LEVELS[i].stages;
    for (let s = 0; s < st.length; s++) {
      for (let b = 0; b < st[s].birds.length; b++) {
        const id = st[s].birds[b];
        if (!seen[id]) { seen[id] = true; out.push(id); }
      }
    }
  }
  return out;
}
