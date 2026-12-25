// Jungle temple: a stepped pyramid built stone by stone, paving that has sunk unevenly, a pool, a carved head, vines and green haze.
import { C, clamp, lerp, step, hypot, sin, cos, PI, abs, max, min, round } from '../kit.js';

const START = [0, -12.6, 0];
const FOOT = -4.4, STEPS = 20, TREAD = 0.42, TOP = FOOT + STEPS * TREAD;          // the stairs: where they begin, how many, where they arrive
const TIERS = 8, IN = 0.66, WIDE = 6, DEEP = 4.6, BEHIND = 0.45;                  // each tier is IN metres smaller than the one below on three sides
const STONE = ['#c2b594', '#b5ab8e', '#aaa588', '#bdb39a', '#9da07c', '#b0a084'], OLD = ['#8f9a6a', '#7f9160'];
const tier = (i) => { const k = TIERS - 1 - i; return { x: WIDE / 2 + IN * k, z0: TOP - IN * k, z1: TOP + DEEP + BEHIND * k }; };      // tier i: half its width, front and back
const BASE = tier(0), POOL = [-9.6, -7.2, 3.3, 2.5];
/** metres to the foot of the pyramid (0 inside) */
const temple = (x, z) => hypot(max(0, abs(x) - BASE.x), max(0, z - BASE.z1, BASE.z0 - z));
const pool = (x, z) => hypot((x - POOL[0]) / POOL[2], (z - POOL[1]) / POOL[3]);    // below 1 = in the water
const path = (x, z) => (z > FOOT ? 9 : max(0, abs(x) - lerp(1.5, 3.4, step(-8.4, -6, z))));    // metres to the paving
const rise = (p) => lerp(0.13, 0.16, p.hard);

export default {
  id: 'jungle', version: 1, start: START, camera: { dist: 33, pitch: 0.5, yaw: 3.62, x: 0, y: 1.4, z: 0 }, portrait: { dist: 27, pitch: 0.4, yaw: 3.6 },
  route: () => [[0, -9], [0, -5.4], [0, -1], [0, 2], [0, TOP + 0.75]],
  plan: (p) => ({ hills: p.hills('ground'), spots: p.hills('spots') }),

  ground: {
    paints: [{ name: 'undergrowth', colour: '#5b7f45' }, { name: 'moss', colour: '#7c9a4c' }, { name: 'leaf mould', colour: '#7d6a42' }, { name: 'trodden', colour: '#a08a5c' }, { name: 'mud', colour: '#6d5b42' }],
    height(x, z, p) {
      const r = hypot(x, z), calm = step(0, 2.5, temple(x, z)) * step(0, 2.5, path(x, z)), q = pool(x, z);
      let h = p.plan.hills(x / 7, z / 7) * lerp(0.04, 0.45, p.hard) * calm * step(1.1, 1.7, q);
      h += 0.1 * step(0.95, 1.12, q) * step(1.5, 1.2, q) - 0.36 * step(1.05, 0.75, q);                        // a low bank round the pool, and its bed
      return h + 6 * step(17, 42, r) * (0.75 + 0.35 * p.plan.hills(x / 13, z / 13));
    },
    paint(x, z, h, slope, p) {
      const q = pool(x, z), n = p.plan.spots(x / 3.5, z / 3.5); if (q < 1.12) return 'mud';
      if (path(x, z) < 0.5 + 0.3 * n || temple(x, z) < 0.5 + 0.35 * n) return 'trodden';
      if (abs(z + lerp(3, 5.6, step(4, 9, x))) < 0.6 && x > 3 && x < 8.8) return 'trodden';                              // the little way to the head
      return n > 0.22 ? 'moss' : n < -0.3 ? 'leaf mould' : 'undergrowth';
    },
  },
  water: { y: -0.07, colour: '#4d9f8c', clear: 0.3, wave: 0.01, glow: 0.18, area: [POOL[0], POOL[1], 7.4, 5.8] },

  light: { sky: ['#a9cfa4', '#9fc7a0', '#7fb497', '#5b9a86'], hemi: ['#d3ecc4', '#4c5a35', 1.9], sun: ['#ffeeb0', 2.5, 215, 46], fog: ['#a9cfa4', 13, 58] },
  weather: (p) => [{ count: round(20 + 70 * p.rich), colour: '#f6ff9c', size: [0.07, 0.07, 0.07], fall: 0.05, drift: 0.9, top: 3.4, low: 0.2, blink: 1.3, wide: 30 },
    { count: round(12 + 30 * p.rich), colour: '#8fae5d', size: [0.12, 0.07], flat: true, fall: 0.35, drift: 0.6, spin: 1.3, top: 8 }],

  kinds: {
    // ── the temple
    block: { unit: true, label: 'temple stone', fresh: [1.2, 0.4, 0.6], tints: STONE, r: 0.4, make: (b) => b.box(1, 1, 1, 'tint', { solid: true, top: [0.97, 0.93] }) },
    core: { unit: true, hand: false, r: 0.5, make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    tile: { unit: true, label: 'paving slab', fresh: [1, 0.25, 1], tints: STONE, r: 0, block: false, shadow: false, stage: 'paths', make: (b) => b.box(1, 1, 1, 'tint', { solid: true, top: [0.95, 0.95] }) },
    shrine: { r: 2.3, hand: false, make(b) { // walls with a doorway, a mask over it and a comb on the roof
      const s = '#b9ad8f', t = '#a59f80', m = '#8f9a6a';
      for (const k of [-1, 1]) b.box(1.35, 2.15, 0.5, s, { at: [k * 1.27, 0, -1], solid: true }).box(0.45, 2.15, 2, t, { at: [k * 1.72, 0, 0.1], solid: true }).box(0.12, 2.1, 0.56, C.mustard, { at: [k * 0.56, 0, -1.02] }).box(0.5, 0.5, 0.18, m, { at: [k * 1.3, 0.85, -1.3] }).box(0.26, 0.26, 0.1, '#6d7350', { at: [k * 1.3, 0.97, -1.38] }).box(0.7, 0.3, 0.2, s, { at: [k * 1.3, 0, -1.3] });
      b.box(3.9, 2.15, 0.4, t, { at: [0, 0, 1.2], solid: true }).box(4.4, 0.32, 3, '#c6ba99', { at: [0, 2.15, 0.05], solid: true }).box(3.8, 0.42, 2.5, s, { at: [0, 2.47, 0.1], top: [0.9, 0.86] }).box(1.24, 0.1, 0.58, C.mustard, { at: [0, 2.07, -1.02] });
      b.box(1.1, 0.6, 0.2, t, { at: [0, 2.42, -1.25] }); for (const k of [-1, 1]) b.box(0.24, 0.2, 0.1, C.coral, { at: [k * 0.28, 2.7, -1.38], glow: 0.5 });
      for (let i = 0; i < 5; i++) b.box(0.52, 1.25 - 0.22 * abs(i - 2), 0.4, i % 2 ? t : s, { at: [(i - 2) * 0.62, 2.89, 0.35], top: [0.8, 0.8] }); b.box(2.9, 0.16, 0.5, m, { at: [0, 3.3, 0.35] });
      b.box(1.0, 0.75, 0.7, '#8d8768', { at: [0, 0, 0.5] }).ball(0.2, C.mustard, { at: [0, 0.98, 0.5], glow: 0.9 });                                                     // an altar with something bright on it
    } },
    column: { r: 0.55, variants: 4, label: 'broken column', tints: STONE, make(b, d, v) {
      const h = [2.7, 1.7, 0.95, 2.2][v]; b.box(0.95, 0.22, 0.95, '#a59f80', { solid: true }); let y = 0.22, n = 0; while (y < h) { const k = min(0.62, h - y + 0.05); b.post(0.33, 0.31, k, n % 2 ? '#aaa588' : 'tint', { at: [0.05 * (d(n) - 0.5), y, 0.05 * (d(n + 9) - 0.5)], turn: d(n + 20) * 3, sides: 8, solid: true }); y += k; n++; }
      if (!v) b.box(0.95, 0.26, 0.95, '#c6ba99', { at: [0, y, 0], solid: true, top: [1.12, 1.12] }).box(0.7, 0.05, 0.6, C.moss, { at: [0.1, y + 0.26, 0] }); else b.post(0.3, 0.12, 0.2, 'tint', { at: [0.08, y, 0], sides: 5 }).ball(0.25, C.moss, { at: [-0.08, y, 0.1], squash: [1, 0.4, 1] });
    } },
    drum: { r: 0.7, label: 'fallen column', tints: STONE, make: (b) => b.post(0.32, 0.32, 1.3, 'tint', { at: [-0.65, 0.3, 0], lean: [0, -PI / 2], sides: 8, solid: true }).ball(0.24, C.moss, { at: [0.1, 0.58, 0], squash: [1.6, 0.3, 0.9] }) },
    head: { r: 1.3, label: 'stone head', tints: ['#a7a58a', '#b0a084'], make(b) { // looks along +z
      const k = '#8b8a70', e = '#5d614a'; b.box(2.1, 0.35, 1.8, k, { solid: true }).box(1.7, 1.05, 1.4, 'tint', { at: [0, 0.35, 0], solid: true, top: [1.06, 1] }).box(1.8, 0.95, 1.35, 'tint', { at: [0, 1.4, 0], solid: true, top: [0.92, 0.9] });
      b.box(2.0, 0.34, 1.6, k, { at: [0, 1.95, 0] }).box(1.75, 0.45, 1.35, 'tint', { at: [0, 2.29, 0], top: [0.8, 0.8] }).box(0.4, 0.75, 0.4, 'tint', { at: [0, 1.0, 0.75], top: [0.6, 0.45] }).box(0.95, 0.12, 0.12, e, { at: [0, 0.72, 0.7] }).box(0.9, 0.13, 0.2, k, { at: [0, 0.83, 0.72] }).box(0.8, 0.13, 0.2, k, { at: [0, 0.58, 0.72] });
      for (const s of [-1, 1]) b.box(0.42, 0.2, 0.1, e, { at: [s * 0.5, 1.5, 0.69] }).box(0.16, 0.16, 0.06, C.mustard, { at: [s * 0.5, 1.52, 0.74], glow: 0.35 }).box(0.55, 0.12, 0.22, k, { at: [s * 0.5, 1.75, 0.68] }).box(0.25, 0.9, 0.6, k, { at: [s * 1.0, 0.9, -0.05] }).box(0.32, 0.3, 0.4, 'tint', { at: [s * 1.02, 0.62, -0.02] });
      b.ball(0.6, C.moss, { at: [-0.45, 2.72, -0.1], squash: [1.1, 0.35, 0.9] }).ball(0.4, '#5f8650', { at: [0.55, 2.68, 0.25], squash: [1.1, 0.35, 0.9] });
    } },
    beam: { r: 0.4, label: 'fallen beam', make(b) { // 1.55 m of room below it: he has to duck
      for (const k of [-1, 1]) b.box(0.55, 1.55, 0.55, k > 0 ? '#b5ab8e' : '#a59f80', { at: [k * 1.35, 0, 0], solid: true, top: [0.88, 0.88] }).box(0.8, 0.2, 0.8, '#9da07c', { at: [k * 1.35, 0, 0], solid: true });
      b.box(3.9, 0.36, 0.5, '#c2b594', { at: [0.15, 1.55, 0], solid: true }).box(1.2, 0.06, 0.54, C.moss, { at: [-0.6, 1.9, 0] }).box(0.14, 0.1, 0.52, C.mustard, { at: [0.6, 1.58, 0.01] }).box(0.14, 0.1, 0.52, C.mustard, { at: [-0.6, 1.58, 0.01] }); for (let i = 0; i < 5; i++) b.sheet(0.09, 0.3 + 0.12 * (i % 3), '#5f8650', { at: [-1.1 + i * 0.36, 1.62, 0.27], lean: [PI, 0], tip: 0.2, sway: 0.5 });
    } },
    // ── growing things
    kapok: { r: 1.1, variants: 2, label: 'giant tree', tints: ['#3f7f4c', '#5a8f46', '#2f7356', '#6f9a48'], make(b, d) {
      const h = d.range(0, 6, 7.4); b.post(0.42, 0.24, h, '#8a7258', { sides: 7, solid: true }); for (let i = 0; i < 5; i++) b.post(0.26, 0.04, 1.7, '#7d6650', { at: [0.42 * sin(i * 1.26), 0, 0.42 * cos(i * 1.26)], turn: i * 1.26, lean: [-0.3, 0], sides: 4 });
      for (let i = 0; i < 6; i++) { const a = i * 1.257 + d(i + 3), r = i ? d.range(i + 10, 1.5, 2.1) : 0, y = h + (i ? d.range(i + 20, -0.7, 0.2) : 0.6); b.ball(d.range(i + 30, 1.35, 1.8), 'tint', { at: [r * sin(a), y, r * cos(a)], squash: [1.15, 0.5, 1.15], rough: 0.16, sway: 0.15 }); if (i) for (let k = 0; k < 2; k++) b.sheet(0.07, d.range(i * 3 + k + 40, 1.6, 3.6), '#55803f', { at: [(r + 0.3 * k) * sin(a + 0.3 * k), y - 0.4, (r + 0.3 * k) * cos(a + 0.3 * k)], lean: [PI, 0], turn: a, tip: 0.3, sway: 2 }); }
    } },
    distant: { r: 1, hand: false, shadow: false, tints: ['#3f7f4c', '#4f8a4a', '#2f7356'], make(b, d) { // the forest round the place: no shadows, few triangles
      b.post(0.42, 0.26, 7, '#8a7258', { sides: 5 }); for (let i = 0; i < 4; i++) { const a = i * 2.09, r = i ? 1.8 : 0; b.ball(1.9 - 0.2 * d(i), 'tint', { at: [r * sin(a), 7.5 - (i ? 0.7 : 0), r * cos(a)], squash: [1.2, 0.5, 1.2], rough: 0.16 }); if (i) b.sheet(0.1, 1.8 + 1.6 * d(i + 5), '#55803f', { at: [r * sin(a), 6.4, r * cos(a)], lean: [PI, 0], turn: a, tip: 0.3 }); }
    } },
    palm: { r: 0.5, variants: 2, tints: ['#4f8f4a', '#6f9f4f', '#3b8a58'], make(b, d) {
      const h = d.range(0, 2.6, 3.6), l = d.range(1, 0.08, 0.2); b.post(0.13, 0.08, h, '#8a7258', { lean: [l, 0], sides: 6, solid: true }); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.2 * d(i + 5), y = h * cos(l), z = h * sin(l); b.sheet(0.34, 1.05, 'tint', { at: [0, y, z], turn: a, lean: [1.15, 0], tip: 1.1, sway: 0.4 }).sheet(0.36, 0.85, 'tint', { at: [0.95 * sin(a), y + 0.42, z + 0.95 * cos(a)], turn: a, lean: [2.0, 0], tip: 0.05, sway: 0.5 }); }
    } },
    banana: { r: 0.35, variants: 3, stage: 'small', shadow: true, label: 'big-leaf plant', tints: ['#5fa04f', '#7fb052', '#3f8f56', '#8fae4a'], make(b, d) { for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5 * d(i), l = d.range(i + 10, 0.75, 1.15), k = 0.45 + 0.3 * d(i + 20); b.sheet(0.1, l * 0.5, '#7fae52', { turn: a, lean: [k, 0], tip: 3, sway: 0.2 }).sheet(0.36, l * 0.8, 'tint', { at: [l * 0.48 * sin(k) * sin(a), l * 0.48 * cos(k), l * 0.48 * sin(k) * cos(a)], turn: a, lean: [k + 0.55, 0], tip: 0.1, sway: 0.4 }); } } },
    fern: { r: 0, stage: 'small', variants: 2, tints: ['#4f8a45', '#6f9f4f', '#3b7f53'], make(b, d) { for (let i = 0; i < 6; i++) b.sheet(0.2, d.range(i, 0.4, 0.66), 'tint', { turn: i * 1.05 + d(i + 9), lean: [0.85, 0], tip: 0, sway: 0.5 }); } },
    orchid: { r: 0, stage: 'small', label: 'flowers', tints: [C.coral, '#e88a6a', C.cream, C.mustard], make(b) { for (const [x, z, h] of [[0, 0, 0.42], [0.12, 0.05, 0.3], [-0.08, 0.12, 0.34]]) b.sheet(0.02, h, '#5f8650', { at: [x, 0, z], sway: 0.6 }).ball(0.075, 'tint', { at: [x, h, z], squash: [1, 0.6, 1], sway: 0.6 }); for (let i = 0; i < 3; i++) b.sheet(0.1, 0.28, '#5f8650', { turn: i * 2.1, lean: [0.7, 0], tip: 0 }); } },
    ivy: { r: 0, stage: 'small', variants: 3, block: false, label: 'creeper', tints: ['#5f8f45', '#7fa04c', '#4a8050'], make(b, d) { // lies on an edge and hangs down over it, towards -z
      b.ball(0.34, 'tint', { at: [0, 0.03, 0.2], squash: [1.5, 0.28, 1], rough: 0.2 }); for (let i = 0; i < 7; i++) b.sheet(0.15, d.range(i, 0.25, 0.62), 'tint', { at: [(i - 3) * 0.14, 0.05, -0.08 - 0.03 * d(i + 9)], lean: [PI + 0.12, 0], tip: 0.25, sway: 0.25 });
    } },
    vine: { r: 0, stage: 'small', label: 'hanging vine', variants: 2, block: false, tints: ['#55803f', '#6f9a48'], make(b, d) { // hangs down from where it is put
      for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.16, l = d.range(i, 0.8, 1.7); b.sheet(0.035, l, 'tint', { at: [x, 0, 0], lean: [PI, 0], sway: 0.9 }); for (let k = 1; k < 5; k++) b.sheet(0.13, 0.17, 'tint', { at: [x + (k % 2 ? 0.05 : -0.05), -l * k / 5, 0.02], lean: [PI - 0.5, 0], tip: 0.1, sway: 0.4 }); }
    } },
    reed: { r: 0, stage: 'small', tints: ['#8fae5d', '#7f9f58'], make(b, d) { for (let i = 0; i < 6; i++) b.sheet(0.05, d.range(i, 0.5, 0.95), 'tint', { at: [0.25 * (d(i + 5) - 0.5), 0, 0.25 * (d(i + 9) - 0.5)], turn: i * 1.6, lean: [0.12, 0], tip: 0, sway: 0.5 }); } },
    lily: { r: 0, stage: 'small', label: 'water lily', tints: ['#6f9f4f', '#5f8f55'], make: (b) => b.post(0.24, 0.24, 0.02, 'tint', { sides: 7 }).post(0.17, 0.17, 0.02, 'tint', { at: [0.34, 0, 0.16], sides: 7 }).cone(0.07, 0.1, C.coral, { at: [0.05, 0.02, 0], sides: 5 }) },
  },

  scatter: [
    { kind: 'kapok', step: 4.2, min: 0.12, most: 0.6, size: [0.8, 1.1], where: (x, z) => step(2.2, 3, temple(x, z)) * step(3.4, 4.4, path(x, z)) * step(1.35, 1.6, pool(x, z)) * step(9.5, 11.5, max(abs(x), z)) * (x < -5 && z < 2 ? 0 : 1) },
    { kind: 'distant', reach: 38, step: 5.4, min: 0.5, most: 0.72, size: [1.1, 1.7], where: (x, z) => (hypot(x, z) > 20 && (z > -4 || x > 17) ? 1 : 0) },
    { kind: 'palm', step: 2.8, min: 0.05, most: 0.5, size: [0.8, 1.25], where: (x, z) => step(1.2, 1.8, temple(x, z)) * step(2, 2.6, path(x, z)) * step(1.25, 1.4, pool(x, z)) * step(5.5, 8, abs(x)) },
    { kind: 'rock', step: 3, min: 0.03, most: 0.25, size: [0.5, 1.1], sink: 0.1, where: (x, z) => (temple(x, z) > 0.8 && path(x, z) > 1.4 && pool(x, z) > 0.85 ? 1 : 0) },
    { kind: 'banana', step: 1.5, min: 0.08, most: 0.62, size: [0.8, 1.7], where: (x, z, p) => step(0.5, 0.8, temple(x, z)) * step(1.1, 1.8, path(x, z)) * step(1.2, 1.35, pool(x, z)) * (p.on(x, z) === 'trodden' ? 0 : p.on(x, z) === 'undergrowth' ? 1 : 0.4) },
    { kind: 'reed', step: 0.7, min: 0.08, most: 0.6, size: [0.7, 1.2], where: (x, z) => { const q = pool(x, z); return q > 0.93 && q < 1.2 ? 1 : 0; } },
    { kind: 'lily', step: 1.1, min: 0.1, most: 0.55, size: [0.8, 1.3], where: (x, z, p) => (pool(x, z) < 0.8 && abs(z - POOL[1]) > 0.95 ? 1 : 0), },
    { kind: 'fern', step: 0.95, min: 0.05, most: 0.6, size: [0.7, 1.5], where: (x, z, p) => step(0.2, 0.5, temple(x, z)) * step(0.5, 1, path(x, z)) * step(1.15, 1.3, pool(x, z)) * (p.on(x, z) === 'leaf mould' ? 0.3 : 0.8) },
    { kind: 'grass', step: 0.8, min: 0.05, most: 0.6, size: [0.8, 1.7], where: (x, z, p) => (temple(x, z) > 0.2 && path(x, z) > 0.2 && pool(x, z) > 1.1 && p.on(x, z) === 'moss' ? 1 : 0.05) * step(0, 0.1, temple(x, z)) * step(1, 1.1, pool(x, z)) },
    { kind: 'orchid', step: 1.7, min: 0.04, most: 0.4, size: [0.9, 1.5], where: (x, z) => (temple(x, z) > 0.3 && path(x, z) > 0.4 && pool(x, z) > 1.15 ? 1 : 0) },
  ],

  pieces(p, put) {
    const up = rise(p), high = up * STEPS / TIERS, tone = (d, n) => (d(n) < 0.16 ? d.pick(n + 1, OLD) : d.pick(n + 1, STONE));
    // the pyramid: eight solid plates, each with a skirt of separate stones that a hand can move
    for (let i = 0; i < TIERS; i++) {
      const t = tier(i), y = i * high; put('core/' + i, 'core', { x: 0, z: (t.z0 + t.z1) / 2, y, on: [0, 0], s: [t.x * 2 - 0.5, high - 0.004, t.z1 - t.z0 - 0.5], colour: i % 2 ? '#a39c7e' : '#aba486' });
      for (const [side, long] of [['s', t.x * 2], ['n', t.x * 2], ['w', t.z1 - t.z0], ['e', t.z1 - t.z0]]) {
        const n = round(long / 1.35), cuts = [0]; for (let k = 1; k < n; k++) cuts.push((k + 0.45 * (p.dice('cut' + side + i, k)(0) - 0.5)) / n); cuts.push(1);
        for (let k = 0; k < n; k++) {
          const d = p.dice('stone' + side + i, k), a = (cuts[k] + cuts[k + 1]) / 2 * long - long / 2, w = (cuts[k + 1] - cuts[k]) * long - 0.03, out = 0.06 * d(0) - 0.27; if (side === 's' && abs(a) + w / 2 < 1.5) continue;       // (behind the stairs)
          const flat = side === 's' || side === 'n', x = flat ? a : (side === 'w' ? -1 : 1) * (t.x + out), z = flat ? (side === 's' ? t.z0 - out : t.z1 + out) : (t.z0 + t.z1) / 2 + a;
          put(`stone/${i}${side}/${k}`, 'block', { x, z, y, on: [0, 0], turn: flat ? 0 : PI / 2, s: [w, high, 0.6], colour: tone(d, 2) });
        }
      }
    }
    // stairs he can climb, and the low walls beside them
    for (let i = 0; i < STEPS; i++) put('stair/' + i, 'block', { x: 0, z: FOOT + (i + 0.5) * TREAD, y: 0, on: [0, 0], s: [2.5, up * (i + 1), TREAD + 0.02], colour: i % 2 ? '#d3c6a4' : '#c6b995' });
    for (const k of [-1, 1]) { for (let i = 0; i < 5; i++) put(`rail/${k}/${i}`, 'block', { x: k * 1.52, z: FOOT + (i * 4 + 2) * TREAD, y: 0, on: [0, 0], s: [0.52, up * (i * 4 + 4) + 0.24, 4 * TREAD - 0.02], colour: i % 2 ? '#b0a88a' : '#a59f80' }); put(`post/${k}`, 'block', { x: k * 1.52, z: FOOT - 0.32, y: 0, on: [0, 0], s: [0.62, 1.05, 0.62], colour: '#bdb39a' }); put(`flame/${k}`, 'glow', { x: k * 1.52, z: FOOT - 0.32, y: 1.05, on: [0, 0], s: [0.3, 0.16, 0.3], colour: C.mustard }); }
    put('shrine', 'shrine', { x: 0, z: TOP + 2.95, y: high * TIERS, on: [0, 0], turn: 0 });
    for (const [i, x, l] of [[0, -1.75, 1], [1, 1.7, 1.15], [2, -0.95, 0.6], [3, 1.0, 0.7]]) put('drape/' + i, 'vine', { x, z: TOP + 1.42, y: high * TIERS + 2.45, on: [0, 0], turn: PI, size: l, need: 0.1 + i * 0.15 });
    // green on the ledges
    for (let i = 0; i < 46; i++) { const d = p.dice('ivy', i), k = d.int(0, 0, TIERS - 1), t = tier(k), side = d.int(1, 0, 3), u = d.range(2, -0.9, 0.9); let x, z, turn; if (side < 2) { x = (side ? 1 : -1) * lerp(1.95, t.x - 0.3, abs(u)); z = t.z0 + 0.06; turn = 0; } else { x = (side === 2 ? -1 : 1) * (t.x - 0.06); z = (t.z0 + t.z1) / 2 + u * (t.z1 - t.z0) / 2; turn = side === 2 ? PI / 2 : -PI / 2; } put('ivy/' + i, 'ivy', { x, z, turn, y: (k + 1) * high, on: [0, 0], size: d.range(4, 0.75, 1.35), need: i / 46 * 0.95 + 0.04 }); }

    // paving: level slabs that have sunk by different amounts. Flat at the start and at the foot of the stairs
    const spread = lerp(0.03, 0.18, p.hard);
    for (let k = 0; k < 10; k++) { const z = FOOT - 0.52 - k * 1.0, far = k < 3 ? 3 : 1; for (let i = -far; i <= far; i++) { const d = p.dice('tile', k * 20 + i + 10), calm = step(0, 2, k) * step(START[1] - 0.6, START[1] + 1.2, z); if (abs(i) === 3 && d(3) < 0.4 || abs(i) === 2 && d(3) < 0.15 || abs(i) * 1.02 > 1.2 && k === 0 && abs(i) < 2) continue; const w = 0.96 - 0.07 * d(4); put(`tile/${k}/${i}`, 'tile', { x: i * 1.0, z, y: -0.25 + 0.03 + spread * d(0) * calm, on: [0, 0], turn: 0.1 * (d(1) - 0.5) * (k ? 1 : 0), s: [w, 0.25, w + 0.02], colour: tone(d, 5) }); } }

    // columns left and right of the way: first the four that always stand
    [[-2.6, -8.9], [2.7, -8.9], [-2.6, -11.2], [2.7, -11.4], [-4.6, -5.2], [4.7, -5.6]].forEach(([x, z], i) => { const d = p.dice('column', i); put('column/' + i, 'column', { x, z, v: [0, 1, 3, 0, 1, 2][i] , turn: d(1) * 0.3, need: i < 2 ? 0 : 0.12 * i }); });
    [[5.8, -9.6, 0.5], [-5.3, -11.9, 1.9], [6.9, -7.9, 2.6], [-11.6, -1.6, 0.9]].forEach(([x, z, turn], i) => put('drum/' + i, 'drum', { x, z, turn: turn + 0.6 * p.dice('drum', i)(0), need: 0.2 + i * 0.17 }));
    // the head looks at whoever comes up the path, the beam lies across the little way to it
    put('head', 'head', { x: 9.6, z: -5.6, turn: -PI / 2 - 0.5, y: -0.08, size: 1.15 }); put('beam', 'beam', { x: 6.2, z: -3.6, turn: PI / 2 + 0.1 });
    // slabs through the pool
    for (let i = 0; i < 6; i++) { const d = p.dice('slab', i); put('slab/' + i, 'tile', { x: POOL[0] - 3.05 + i * 1.22, z: POOL[1] + 0.25 * sin(i * 1.3), y: -0.5, on: [POOL[0] - 4.6, POOL[1]], turn: 0.3 * (d(0) - 0.5), s: [1.12, 0.52 + lerp(0, 0.1, p.hard) * d(1), 1.15], colour: tone(d, 2) }); }
    // blocks that have come down
    for (let i = 0; i < 16; i++) { const d = p.dice('ruin', i), s = d(0) < 0.5 ? -1 : 1, x = s * d.range(1, BASE.x + 0.5, BASE.x + 2.6), z = d.range(2, BASE.z0 - 1, BASE.z1), w = d.range(3, 0.5, 1.1); if (hypot(x - 9.6, z + 5.6) < 2.8 || abs(z + 3.3) < 1.4 && x > 0) continue; put('ruin/' + i, 'block', { x, z, y: -0.06, turn: d(4) * 3, lean: [0.24 * (d(5) - 0.5), 0.24 * (d(6) - 0.5)], s: [w, d.range(7, 0.35, 0.55), d.range(8, 0.45, 0.75)], colour: tone(d, 9), need: 0.12 + i / 16 * 0.85 }); }
  },
};
