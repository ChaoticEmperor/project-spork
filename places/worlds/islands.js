// Floating islands: no ground at all. Round meadows with rock roots, joined by plank bridges, and a stone gate at the far end.
// The way (start, two islands, gate) is laid first; each further island hangs on to the nearest one already there, so everything stays joined.
import { C, stairs, hypot, lerp, clamp, abs, max, sin, cos, atan2, sqrt, PI, TAU } from '../kit.js';

const STEP = 0.16, TREAD = 0.42, GREENS = ['#8fb765', '#7fae62', '#a3bd68'], STONE = '#c9bda9', STONE2 = '#b3a593';
const wrap = (v, w) => ((v + w) % (2 * w) + 2 * w) % (2 * w) - w, turnTo = (a, b) => atan2(b.x - a.x, b.z - a.z), apart = (a, b) => abs(atan2(sin(a - b), cos(a - b)));

export default {
  id: 'islands', version: 1, start: [0, -11, 0, 0], fall: -6, ground: null, camera: { dist: 32, pitch: 0.46, yaw: 3.5, x: 0, y: -0.4, z: 0 }, portrait: { dist: 25, pitch: 0.4, yaw: 3.62 },
  route: (p) => p.plan.route,

  plan(p) {
    const d = p.dice('isles'), k = d(0) < 0.5 ? -1 : 1, { hard } = p, isles = [], links = [];
    const level = (i) => Math.round(hard * p.dice('high', i).range(0, -2.9, 2.9)) * STEP, add = (o) => { isles.push({ i: isles.length, y: level(isles.length), out: [], ...o }); return isles[isles.length - 1]; };
    const link = (a, b, need) => { const t = turnTo(a, b), len = hypot(b.x - a.x, b.z - a.z); links.push({ id: a.i + '-' + b.i, a, b, turn: t, len, need }); a.out.push(t); b.out.push(t + PI); };
    add({ x: 0, z: -11, r: 3, need: 0, y: 0 }); add({ x: k * d.range(1, 2, 4.2), z: d.range(2, -4, -3.2), r: d.range(3, 2.3, 2.8), need: 0 }); add({ x: -k * d.range(4, 1.2, 4), z: d.range(5, 3, 3.8), r: d.range(6, 2.2, 2.7), need: 0 }); add({ x: k * d.range(7, 0.5, 3), z: 10.9, r: 3.3, need: 0 });
    for (let i = 0; i < 3; i++) link(isles[i], isles[i + 1], 0);
    // the others: try many spots, keep the one that fits closest without touching an island or a bridge
    const beside = (x, z, l) => { const ux = l.b.x - l.a.x, uz = l.b.z - l.a.z, q = clamp(((x - l.a.x) * ux + (z - l.a.z) * uz) / (ux * ux + uz * uz)); return hypot(x - l.a.x - ux * q, z - l.a.z - uz * q); };
    for (let n = 0; n < 5; n++) {
      const e = p.dice('extra', n), r = e.range(0, 1.6, 2.5); let best = null, least = 4.8;
      for (let i = 0; i < 60; i++) {
        const x = e.range(1 + i * 2, -12.6, 12.6), z = e.range(2 + i * 2, -11.5, 12); let near = null, gap = 99; for (const o of isles) { const g = hypot(o.x - x, o.z - z) - o.r - r; if (g < gap) { gap = g; near = o; } }
        if (gap < 1.7 || gap > least || links.some((l) => beside(x, z, l) < r + 1.1)) continue; const l = { a: near, b: { x, z } }, t = turnTo(near, l.b);
        if (isles.some((o) => o !== near && beside(o.x, o.z, l) < o.r + 0.9) || near.out.some((q) => apart(q, t) < 0.8)) continue; least = gap; best = { x, z, near };
      }
      if (best) { const need = 0.12 + 0.18 * n, o = add({ x: best.x, z: best.z, r, need }); link(best.near, o, need); }
    }
    // how each bridge crosses its gap: level, sloping, or level with a few steps up
    for (const l of links) {
      const { a, b } = l, e = p.dice('bridge', l.id); l.from = a.r - 0.28; l.to = l.len - b.r + 0.28; const dy = b.y - a.y, gap = l.to - l.from; l.steps = 0;
      if (abs(dy) > 0.01 && (abs(dy) / gap > 0.17 || e(0) > 0.5) && abs(dy) / STEP * TREAD < gap - 0.9) l.steps = Math.round(abs(dy) / STEP);
      l.up = dy > 0; l.ya = l.steps && !l.up ? b.y : a.y; l.yb = l.steps && l.up ? a.y : b.y; if (l.steps) { if (l.up) l.to -= l.steps * TREAD - 0.04; else l.from += l.steps * TREAD - 0.04; }
    }
    // a quiet side of an island for its pond and waterfall
    const quiet = (o, name) => { const e = p.dice(name, o.i); let best = 0, room = -1; for (let i = 0; i < 16; i++) { const t = (i + e(0)) / 16 * TAU, q = Math.min(...o.out.map((w) => apart(w, t))) + (cos(t) < 0.2 ? 0.25 : 0); if (q > room) { room = q; best = t; } } return best; };
    const falls = [isles[1], isles[3], ...isles.slice(4)].filter((o) => o.r > 1.9).map((o, i) => ({ o, t: quiet(o, 'fall'), need: max(o.need, [0, 0.3, 0.5, 0.7, 0.8, 0.9, 1][i]) }));
    const gate = { x: isles[3].x + sin(links[2].turn) * 0.9, z: isles[3].z + cos(links[2].turn) * 0.9, turn: links[2].turn, y: isles[3].y }, route = [];
    for (const l of links.slice(0, 3)) for (const s of [l.a.r - 0.9, l.len / 2, l.len - l.b.r + 0.9, l.len - 0.2]) route.push([l.a.x + sin(l.turn) * s, l.a.z + cos(l.turn) * s]);
    return { isles, links, falls, gate, route };
  },

  light: { sky: ['#c3e4e4', '#ffe6c6', '#9ad4d6', '#52a9b8'], hemi: ['#f1f6ee', '#d99a80', 2.25], sun: ['#fff0d2', 2.5, 232, 40], fog: ['#c3e4e4', 34, 125] },
  weather: (p) => ({ count: Math.round(20 + 70 * p.rich), colour: '#fff3df', size: [0.07, 0.07], flat: true, fall: 0.12, drift: 1.4, spin: 1.2, top: 9, low: -3 }),       // petals and seeds

  kinds: {
    island: { r: 1, block: false, variants: 3, tints: GREENS, stage: 'paths', shadow: true, make(b, d) { // drawn 1 m in radius. Its flat top is what he stands on; the rest hangs down
      b.post(1, 1, 0.09, 'tint', { at: [0, -0.09, 0], sides: 16, solid: true }).post(0.88, 0.97, 0.1, '#a9764f', { at: [0, -0.185, 0], sides: 16, turn: 0.1 }); for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + d(i) * 0.3; b.box(0.3, d.range(i + 20, 0.07, 0.17), 0.05, 'tint', { at: [sin(a) * 0.965, -0.2, cos(a) * 0.965], turn: a, lean: [0.12, 0] }); }
      b.post(0.55, 0.9, 0.36, '#c08c6f', { at: [d.range(40, -0.04, 0.04), -0.52, 0], sides: 9 }).post(0.2, 0.6, 0.42, '#a8755e', { at: [d.range(41, -0.1, 0.1), -0.9, d.range(42, -0.1, 0.1)], sides: 8 }).post(0, 0.26, 0.5, '#8d6154', { at: [d.range(43, -0.12, 0.12), -1.36, d.range(44, -0.12, 0.12)], sides: 6 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + d(i + 50), r = d.range(i + 60, 0.45, 0.72), h = d.range(i + 70, 0.3, 0.62); b.post(0, d.range(i + 80, 0.14, 0.26), h, i % 2 ? '#a8755e' : '#b98468', { at: [sin(a) * r, -0.3 - h, cos(a) * r], sides: 6, turn: i }); }
    } },
    path_patch: { r: 0, block: false, stage: 'paths', shadow: false, label: 'round path', tints: [C.earth], make: (b) => b.post(1, 1, 0.012, 'tint', { sides: 12 }) },
    bridge: { unit: true, r: 0.5, stage: 'paths', shadow: true, label: 'plank bridge', fresh: [0.9, 0.1, 3.2], tints: [C.mustard], make(b) { b.box(0.94, 0.94, 1, C.bark, { solid: true }); for (let i = 0; i < 12; i++) b.box(1, 0.95, 0.07, i % 3 ? 'tint' : C.wood, { at: [0, 0.07, (i - 5.5) / 12] }); } },
    rail: { unit: true, r: 0, block: false, stage: 'paths', shadow: true, label: 'rope rail', fresh: [0.06, 0.95, 3.2], tints: [C.bark], make: (b) => { for (const z of [-0.485, 0, 0.485]) b.box(1.3, 1, 0.022, 'tint', { at: [0, 0, z] }); b.box(0.6, 0.045, 1, C.sand, { at: [0, 0.9, 0], solid: true }).box(0.5, 0.035, 1, C.sand, { at: [0, 0.5, 0], solid: true }); } },
    // ── the landmark ──
    gate: { r: 1.6, label: 'stone gate', make(b, d) {
      for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) b.box(0.78 - 0.02 * i, 0.56, 0.74, i % 2 ? STONE : STONE2, { at: [s * 1.36 + d.range(i + s * 9 + 9, -0.04, 0.04), i * 0.55, d.range(i + 30, -0.03, 0.03)], turn: d.range(i + 40, -0.06, 0.06), solid: true }); b.box(1.1, 0.22, 1.1, STONE2, { at: [s * 1.36, -0.04, 0] }).box(0.32, 0.5, 0.05, C.teal, { at: [s * 1.36, 1.75, -0.38], glow: 0.4 }).box(0.32, 0.5, 0.05, C.teal, { at: [s * 1.36, 1.75, 0.38], glow: 0.4 }); }
      b.box(4.3, 0.6, 0.95, STONE, { at: [0, 3.3, 0], solid: true, top: [1.04, 1] }).box(3.4, 0.4, 0.8, STONE2, { at: [0, 3.9, 0] }).roof(0.9, 0.4, 3.6, C.coral, { at: [0, 4.3, 0], turn: PI / 2 }).ball(0.2, C.mustard, { at: [0, 3.6, -0.5], glow: 0.7 }).ball(0.2, C.mustard, { at: [0, 3.6, 0.5], glow: 0.7 }); for (const [x, y] of [[-1.7, 1.1], [1.15, 2.4], [1.75, 0.5]]) b.ball(0.24, '#7fae62', { at: [x, y, -0.33], squash: [1, 0.5, 0.5] });
    } },
    gate_light: { r: 0, block: false, shadow: false, clear: 0.45, stage: 'light', hand: false, move: (t, o, m) => { m.size = 1 + 0.012 * sin(t * 1.7); }, make: (b) => { b.box(1.95, 3.25, 0.05, '#9fe6e2', { glow: 0.9 }); for (let i = 1; i < 4; i++) b.box(1.95 - i * 0.5, 3.25 - i * 0.7, 0.05 + i * 0.03, '#d6fbf4', { at: [0, i * 0.35, 0], glow: 0.8 }); } },
    ruin: { r: 0.5, label: 'broken pillar', variants: 2, make: (b, d, v) => { b.box(0.7, 0.18, 0.7, STONE2, { solid: true }); for (let i = 0; i < (v ? 2 : 4); i++) b.post(0.25, 0.25, 0.44, i % 2 ? STONE2 : STONE, { at: [d.range(i, -0.03, 0.03), 0.18 + i * 0.44, 0], sides: 8, solid: true }); if (v) b.post(0.25, 0.25, 0.7, STONE, { at: [0.35, 0.25, 0.35], lean: [PI / 2 - 0.05, 0], sides: 8 }); else b.box(0.7, 0.2, 0.7, STONE2, { at: [0, 1.94, 0] }); } },
    lantern: { r: 0.25, stage: 'small', shadow: true, make: (b) => b.box(0.32, 0.14, 0.32, STONE2, { solid: true }).box(0.14, 0.6, 0.14, STONE, { at: [0, 0.14, 0], solid: true }).box(0.3, 0.26, 0.3, '#ffdf9e', { at: [0, 0.74, 0], glow: 0.9 }).cone(0.32, 0.24, C.teal, { at: [0, 1, 0], sides: 4, turn: PI / 4 }) },
    // ── growing things ──
    tree: { r: 0.6, label: 'round tree', variants: 3, tints: [C.coral, '#e58a63', '#6fa65c', '#4f8f66', '#e9a75a', C.coral], make(b, d) { const h = d.range(0, 1.1, 1.7); b.post(0.15, 0.09, h + 0.5, C.bark, { sides: 6, solid: true, lean: [d.range(1, -0.08, 0.08), d.range(2, -0.08, 0.08)] }); b.ball(0.85, 'tint', { at: [0, h + 0.85, 0], detail: 1, rough: 0.07, squash: [1, 0.9, 1], sway: 0.2 }).ball(0.5, 'tint', { at: [d.range(3, 0.45, 0.65), h + 0.6, d.range(4, -0.3, 0.3)], rough: 0.1, sway: 0.2 }).ball(0.42, 'tint', { at: [-0.5, h + 0.75, d.range(5, -0.4, 0.4)], rough: 0.1, sway: 0.2 }); } },
    poplar: { r: 0.45, label: 'slim tree', tints: ['#2c7f6f', '#3b8a68'], make: (b) => b.post(0.09, 0.07, 0.6, C.bark, { sides: 5, solid: true }).ball(0.42, 'tint', { at: [0, 1.65, 0], squash: [1, 3, 1], detail: 1, rough: 0.05, sway: 0.4 }) },
    sheep: { r: 0.45, stage: 'small', shadow: true, make: (b) => { b.ball(0.34, C.cream, { at: [0, 0.5, 0], squash: [0.9, 0.85, 1.2], detail: 1, rough: 0.08, solid: true }).box(0.2, 0.24, 0.24, C.ink, { at: [0, 0.52, 0.42], top: [0.9, 0.8] }).ball(0.13, C.cream, { at: [0, 0.77, 0.4] }); for (const x of [-0.14, 0.14]) for (const z of [-0.2, 0.2]) b.box(0.07, 0.28, 0.07, C.ink, { at: [x, 0, z] }); for (const x of [-0.15, 0.15]) b.box(0.12, 0.05, 0.07, C.ink, { at: [x, 0.66, 0.4] }); } },
    boulder: { r: 0.45, variants: 2, tints: ['#b3a593', '#c08c6f', '#a89f98'], make: (b, d) => b.ball(0.42, 'tint', { at: [0, 0.14, 0], squash: [1.1, d.range(0, 0.6, 0.9), 0.95], rough: 0.2, solid: true }).ball(0.2, '#7fae62', { at: [0.1, 0.34, 0.08], squash: [1.1, 0.4, 1] }) },
    flower: { r: 0, stage: 'small', tints: [C.coral, C.mustard, C.cream, '#f0a08a'], make: (b, d) => { for (let i = 0; i < 3; i++) { const x = 0.12 * sin(i * 2.1), z = 0.12 * cos(i * 2.1), h = d.range(i, 0.16, 0.28); b.sheet(0.02, h, C.moss, { at: [x, 0, z], sway: 0.4 }).ball(0.06, 'tint', { at: [x, h, z], squash: [1, 0.6, 1], sway: 0.4 }); } } },
    grass: { r: 0, stage: 'small', tints: ['#9cc06c', '#7ba75c', '#b6c874'], make: (b, d) => { for (let i = 0; i < 4; i++) b.sheet(0.07, d.range(i, 0.16, 0.32), 'tint', { at: [0.1 * (d(i + 5) - 0.5), 0, 0.1 * (d(i + 9) - 0.5)], turn: i * 1.6, lean: [0.3, 0], tip: 0, sway: 0.7 }); } },
    // ── water that falls into nothing ──
    pond: { r: 0.7, block: true, stage: 'paths', make: (b, d) => { b.post(0.62, 0.62, 0.02, C.aqua, { sides: 10, glow: 0.15 }); for (let i = 0; i < 9; i++) { const a = 0.45 + i / 9 * (TAU - 0.5); b.ball(d.range(i, 0.12, 0.2), i % 2 ? STONE : STONE2, { at: [sin(a) * 0.68, 0.04, cos(a) * 0.68], squash: [1, 0.7, 1], rough: 0.15 }); } b.box(0.5, 0.022, 0.8, C.aqua, { at: [0, 0, 0.85], glow: 0.15 }); } },       // its outlet points to +z
    waterfall: { r: 0, block: false, shadow: false, clear: 0.25, stage: 'paths', make: (b) => { b.box(0.62, 0.06, 0.24, '#d5f3f1', { at: [0, -0.04, 0], glow: 0.3 }); let y = 0; for (const [h, w, c] of [[1.6, 0.62, '#8fd6da'], [1.9, 0.56, '#a3dfe1'], [2, 0.46, '#b9e8e8'], [1.8, 0.32, '#cdeeed']]) { y += h; b.box(w, h, 0.08, c, { at: [0, -y, 0.1], glow: 0.25, sway: 0.25 }); } } },
    drops: { r: 0, block: false, shadow: false, stage: 'light', hand: false, move: (t, o, m) => { const k = (t * 0.55 + o.dice * 7) % 1; m.y = -7 * k * k - 0.3 * k; m.size = 1 - 0.6 * k; }, make: (b) => b.box(0.09, 0.75, 0.03, C.white, { at: [0, -0.75, 0], glow: 0.5 }).box(0.07, 0.5, 0.03, C.white, { at: [0.17, -1.1, 0], glow: 0.5 }).box(0.06, 0.5, 0.03, C.white, { at: [-0.18, -0.6, 0], glow: 0.5 }) },
    // ── sky ──
    sky_stone: { r: 0, block: false, shadow: false, hand: false, variants: 2, tints: ['#c08c6f', '#a8755e'], move: (t, o, m) => { m.y = 0.25 * sin(t * 0.5 + o.dice * 20); m.turn = t * 0.08 * (o.dice - 0.5); }, make: (b, d) => b.ball(0.5, 'tint', { squash: [1, 1.3, 0.9], rough: 0.25 }).post(0.5, 0.42, 0.12, '#8fb765', { at: [0, 0.42, 0], sides: 7 }).cone(0.16, 0.5, d(1) > 0.5 ? '#4f8f66' : C.coral, { at: [0.05, 0.5, 0], sides: 6 }) },
    cloud: { r: 0, block: false, shadow: false, variants: 2, stage: 'light', hand: false, move: (t, o, m) => { m.x = wrap(o.x + t * (0.25 + 0.3 * o.dice), 70) - o.x; m.y = 0.3 * sin(t * 0.2 + o.dice * 9); }, make: (b, d) => { for (let i = 0; i < 6; i++) b.ball(d.range(i, 0.9, 1.6) * (i ? 1 : 1.3), '#fff8ec', { at: [(i - 2.5) * 1.05, d.range(i + 10, -0.15, 0.35), d.range(i + 20, -0.9, 0.9)], squash: [1.25, 0.7, 1], glow: 0.22, detail: i < 3 ? 1 : 0 }); } },
  },

  scatter: [
    { kind: 'tree', step: 1.4, min: 0.3, most: 0.85, size: [0.75, 1.25], where: (x, z, p) => room(x, z, p, 0.42, 1.15) },
    { kind: 'poplar', step: 1.3, min: 0.06, most: 0.35, size: [0.8, 1.2], where: (x, z, p) => room(x, z, p, 0.45, 1.25) },
    { kind: 'ruin', step: 2.1, min: 0, most: 0.24, where: (x, z, p) => room(x, z, p, 0.6, 1.4) },
    { kind: 'boulder', step: 1.4, min: 0.03, most: 0.25, size: [0.6, 1.2], where: (x, z, p) => room(x, z, p, 0.4, 1.2) },
    { kind: 'sheep', step: 2.3, min: 0.03, most: 0.35, size: [0.8, 1.05], where: (x, z, p) => room(x, z, p, 0.6, 1.2) },
    { kind: 'flower', step: 0.62, min: 0.03, most: 0.5, size: [0.8, 1.4], where: (x, z, p) => room(x, z, p, 0.15, 0.75) },
    { kind: 'grass', step: 0.5, min: 0.12, most: 0.7, size: [0.7, 1.4], where: (x, z, p) => room(x, z, p, 0.1, 0.65) },
  ],

  pieces(p, put) {
    const { isles, links, falls, gate } = p.plan, { hard } = p, wide = lerp(1.2, 0.74, hard);
    for (const o of isles) { put('isle/' + o.i, 'island', { x: o.x, z: o.z, y: o.y, size: o.r, need: o.need }); put('patch/' + o.i, 'path_patch', { x: o.x, z: o.z, y: o.y + 0.002, size: o.r * 0.32, need: o.need }); }
    for (const l of links) {
      const { a, b, turn, need } = l, fx = sin(turn), fz = cos(turn), at = (s) => ({ x: a.x + fx * s, z: a.z + fz * s }), w = l.a.i < 3 && l.b.i < 4 && l.b.i === l.a.i + 1 ? wide : lerp(1.1, 0.5, hard), main = need === 0;
      // paths from the middle of each island to the bridge
      for (const [k, o, s] of [['a', a, a.r / 2], ['b', b, l.len - b.r / 2]]) put(`path/${l.id}/${k}`, 'mat', { ...at(s), y: o.y + (k === 'a' ? 0.001 : 0.003), turn, s: [0.8, 0.01, o.r - 0.1], colour: C.earth, need });
      // the bridge: one long board to walk on, with planks drawn across it
      const long = l.to - l.from, dy = l.yb - l.ya, tip = Math.asin(clamp(dy / long, -1, 1)), m = at((l.from + l.to) / 2), y = (l.ya + l.yb) / 2, n = Math.round(long / 0.27);
      put('bridge/' + l.id, 'box', { ...m, y: y - 0.085, turn, lean: [-tip, 0], s: [w * 0.94, 0.09, long], colour: C.bark, need });
      for (let i = 0; i < n; i++) { const q = p.dice('plank' + l.id, i), k = (i + 0.5) / n - 0.5; put(`plank/${l.id}/${i}`, 'mat', { ...at((l.from + l.to) / 2 + k * long), y: y + k * dy - 0.05, turn: turn + q.range(0, -0.04, 0.04), lean: [-tip, 0], s: [w + q.range(1, 0, 0.12), 0.062, long / n - 0.035], colour: q.pick(2, [C.mustard, '#e3a43a', '#d99a45', C.wood]), need }); }
      // ropes on both sides of the way. On difficult ground the side bridges have only one, or none
      const out = max(w / 2 + 0.07, 0.48), sides = main || hard < 0.45 ? [-1, 1] : hard < 0.8 ? [1] : []; for (const k of sides) { const c = at((l.from + l.to) / 2); put(`rail/${l.id}/${k}`, 'rail', { x: c.x + fz * k * out, z: c.z - fx * k * out, y: y - 0.02, turn, lean: [-tip, 0], s: [0.06, 0.95, long - 0.5], colour: C.bark, need }); }
      if (l.steps) { const s = l.up ? l.to - 0.02 : l.from + 0.02, q = at(s); stairs(put, 'steps/' + l.id, { ...q, y: Math.min(a.y, b.y), turn: l.up ? turn : turn + PI, wide: max(w + 0.25, 1), steps: l.steps, rise: STEP, tread: TREAD, colour: STONE, other: STONE2, need }); }
    }
    put('gate', 'gate', { ...gate }); put('gate_light', 'gate_light', { ...gate }); for (const k of [-1, 1]) put('lantern/' + k, 'lantern', { x: gate.x - sin(gate.turn) * 1.7 + cos(gate.turn) * k * 1.35, z: gate.z - cos(gate.turn) * 1.7 - sin(gate.turn) * k * 1.35, y: gate.y, turn: gate.turn });
    for (const [i, a] of [[0, 2.2], [1, -2.2]]) put('lantern/s' + i, 'lantern', { x: sin(a) * 2.2, z: -11 + cos(a) * 2.2, need: 0.2 });
    for (const { o, t, need } of falls) { const f = (r) => ({ x: o.x + sin(t) * r, z: o.z + cos(t) * r }); put('pond/' + o.i, 'pond', { ...f(o.r - 1.15), y: o.y, turn: t, need }); put('fall/' + o.i, 'waterfall', { ...f(o.r + 0.02), y: o.y, turn: t, need }); for (let i = 0; i < 4; i++) put(`drops/${o.i}/${i}`, 'drops', { ...f(o.r + 0.2), y: o.y, turn: t, need }); }
    // the sky all round: small stones, distant islands, clouds below
    for (let i = 0; i < 16; i++) { const e = p.dice('stone', i), a = e(0) * TAU, r = e.range(1, 9, 21); const x = sin(a) * r, z = cos(a) * r, y = e.range(2, -5, 4.5); if (isles.some((o) => hypot(o.x - x, o.z - z) < o.r + 1.2) || abs(x) < 5 && z < -13) continue; put('sky/' + i, 'sky_stone', { x, z, y, size: e.range(3, 0.5, 1.5), turn: e(4) * 6, need: 0.08 + 0.7 * e(5) }); }
    for (let i = 0; i < 7; i++) { const e = p.dice('distant', i), a = (i - 3) * 0.42 + e.range(0, -0.1, 0.1), r = e.range(1, 36, 72), x = sin(a) * r, z = cos(a) * r, y = e.range(2, -9, 3), s = e.range(3, 4, 7.5); put('distant/' + i, 'island', { x, z, y, size: s, need: i % 2 ? 0.3 : 0 }); for (let k = 0; k < 3; k++) put(`distant/${i}/${k}`, 'tree', { x: x + sin(k * 2.2 + i) * s * 0.5, z: z + cos(k * 2.2 + i) * s * 0.5, y, size: e.range(6 + k, 1.6, 2.6), need: i % 2 ? 0.3 : 0 }); }
    for (let i = 0; i < 26; i++) { const e = p.dice('cloud', i); put('cloud/' + i, 'cloud', { x: e.range(0, -68, 68), z: i % 2 ? e.range(1, -16, 14) : e.range(1, 14, 62), y: e.range(2, -17, -8.5), size: e.range(3, 1.2, 3), need: i < 10 ? 0 : (i - 10) / 22 }); }
  },
};
// on an island, `rim` metres from its edge and `way` metres from paths, ponds and the gate?
function room(x, z, p, rim, way) {
  for (const o of p.plan.isles) {
    const dx = x - o.x, dz = z - o.z, r = hypot(dx, dz); if (r > o.r - rim) continue; if (o.need > p.rich || r < o.r * 0.32 + way - 0.5) return 0;
    for (const t of o.out) if (dx * sin(t) + dz * cos(t) > 0 && abs(dx * cos(t) - dz * sin(t)) < way - 0.2) return 0;
    if (o.i === 3 && hypot(x - p.plan.gate.x, z - p.plan.gate.z) < 1.9 + rim) return 0; for (const f of p.plan.falls) if (f.o === o && dx * sin(f.t) + dz * cos(f.t) > 0 && abs(dx * cos(f.t) - dz * sin(f.t)) < 0.7 + rim) return 0; return 1;
  } return 0;
}
