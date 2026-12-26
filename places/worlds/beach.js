// Beach at noon: sand sloping gently into the sea, a pier to walk out on, a striped lighthouse on the rocks.
// The sea is only a picture. He walks on its bed, which is never deeper than 0.4 m inside the 30 m.
import { C, hypot, lerp, step, clamp, sin, cos, atan2, abs, max, min, floor, PI, TAU } from '../kit.js';
import { palmTop, tuft } from '../leaves.js';

const LIGHT = [-8.8, 7.6], PIER = { from: -2.6, to: 13.4, wide: 2.3 };       // the lighthouse; the pier runs along z
const SLAT = 0.2;                                                                    // one board
export default {
  id: 'beach', version: 1, start: (p) => [p.plan.pier - 1.5, -11.5, 0.12],
  route: (p) => [[p.plan.pier - 0.6, -8], [p.plan.pier, -5.2], [p.plan.pier, -3.2], ...[-1, 1.5, 4, 6.5, 9, 11.2].map((z) => [p.plan.pier + 0.4 * p.plan.good * step(0, 0.3, p.hard), z])],
  camera: { dist: 32, pitch: 0.34, yaw: PI + 0.34, x: -2.6, y: 1, z: 0 }, portrait: { dist: 25, pitch: 0.28, yaw: PI + 0.36 },

  plan(p) {
    const d = p.dice('coast'), n = p.noise('coast'), pier = d.range(0, 1.5, 4.5), a = d.range(1, 0, 6.3);
    const coast = (x) => 2 + 1.3 * sin(x * 0.17 + a) + 0.8 * n(x / 5, 3);             // z where the water begins
    return { pier, coast, good: d(2) > 0.5 ? 1 : -1, hills: p.hills('dunes'), rocks: p.noise('rocks') };
  },

  ground: {
    cell: 0.25,
    paints: [{ name: 'sand', colour: '#f2d6a6', vary: 0.045, real: { stuff: 'sand', colour: '#c4aa82' } }, { name: 'wet sand', colour: '#d3ab7c', vary: 0.04, real: { stuff: 'sand', colour: '#b39a74', wet: 0.6 } }, { name: 'damp sand', colour: '#e4c191', vary: 0.04, real: { stuff: 'sand', colour: '#bba27b', wet: 0.3 } }, { name: 'dune sand', colour: '#f8e3ba', vary: 0.05, real: { stuff: 'sand', colour: '#cdb48c' } }, { name: 'sea bed', colour: '#bfc79a', vary: 0.05, real: { stuff: 'sand', colour: '#b9a57d' } }, { name: 'dune grass', colour: '#bdb676', vary: 0.12, real: { stuff: 'sand', colour: '#b3a279', blades: 0.42, bladeColour: '#7f7c4a' } }, { name: 'deep water', colour: '#1f8aa3', vary: 0.02 }, { name: 'rocks', colour: '#9a938d', vary: 0.14, real: { stuff: 'rock', colour: '#7a736a' } }, { name: 'boardwalk dust', colour: '#e0bd8c', vary: 0.06, real: { stuff: 'sand', colour: '#b89d75' } }],
    height(x, z, p) {
      const { coast, hills, pier } = p.plan, s = coast(x) - z, r = hypot(x - LIGHT[0], (z - LIGHT[1]) * 1.05);        // s: metres up the beach
      let h = s > 0 ? 0.045 * min(s, 26) : max(-0.36, 0.055 * s);
      const track = step(0.9, 3, abs(x - pier + 0.9 * step(-6, -11, z)) );                                         // the way to the pier stays easy
      h += (hills(x / 5, z / 5) + 0.45) * lerp(0.02, 0.36, p.hard) * step(5.5, 9, s) * lerp(0.12, 1, track);
      h = max(h, 1.15 * step(4.6, 2.3, r + 0.7 * hills(x / 2, z / 2)) - 0.36 * step(2, 5, r));                        // the rocks the lighthouse stands on
      const out = max(0, abs(x) - 15, -15 - z); return h + (s > 0 ? 3.2 * step(2, 26, out) * (0.6 + 0.5 * hills(x / 12, z / 12)) * step(1, 9, s) : -4 * step(13, 24, z) - 3 * step(0, 14, abs(x) - 15) * step(-1, -6, s));
    },
    paint(x, z, h, slope, p) {
      const { coast, hills, pier } = p.plan, s = coast(x) - z, r = hypot(x - LIGHT[0], z - LIGHT[1]);
      if (r < 5 + 0.7 * hills(x / 2, z / 2) && h > -0.25) return 'rocks'; if (h < -0.05) return 'sea bed'; if (s < 0.9) return 'wet sand'; if (s < 1.7 + 0.5 * hills(x / 3, 1)) return 'damp sand';
      if (abs(x - pier + 0.9 * step(-6, -11, z)) < 0.9 + 0.15 * hills(x * 2, z) && z < PIER.from) return 'boardwalk dust';
      const n = hills(x / 5, z / 5); return n > 0.34 && s > 8 ? 'dune grass' : n > -0.05 ? 'dune sand' : 'sand';
    },
    far: (x, z, h) => (h < -1.2 ? 'deep water' : h < -0.05 ? 'sea bed' : h > 1.9 ? 'dune grass' : 'sand'),
  },
  water: (p) => ({ y: 0, colour: '#35a9b8', clear: 0.24, wave: lerp(0.018, 0.045, p.hard), glow: 0.16, area: [0, 59, 270, 120] }),

  light: { sky: ['#dff0ea', '#9fd6de', '#5bb7cb', '#2f8fb0'], hemi: ['#e6f6f8', '#e2b98a', 2.0], sun: ['#fff4dc', 2.35, 236, 56], fog: ['#dff0ea', 50, 150] },
  // the new look (README): a clear day with fair-weather clouds
  real: {
    air: { sun: [236, 47], exposure: 1.18, haze: 1.4, clouds: 0.42, fog: [30, 420, 16], ground: '#b59d78' }, grass: { tall: 0.2 },
    water: { deep: '#06506b', shallow: '#36b3b0', drink: [0.95, 0.13, 0.05], murk: 0.5, dark: 0.42, waves: 1.6, foam: 1, flow: [0.02, -0.05] },
    stuff: { '#fff7ea': 'painted', '#8a5a40': 'wood', '#c48d62': 'wood', '#a5714c': 'wood', '#bd8659': 'wood', '#a5744e': 'bark', '#94643f': 'bark', [C.cream]: 'painted', [C.mustard]: 'wood' }, colours: { [C.mustard]: '#927654', '#a5714c': '#93795c', '#bd8659': '#a58c6c', '#8a5a40': '#6f5a45', '#c48d62': '#97795a', '#7a4a3a': '#5f5042' },
  },
  weather: (p) => ({ count: Math.round(20 + 40 * p.rich), colour: '#ffffff', size: [0.05, 0.02, 0.05], fall: 0.02, drift: 1.8, top: 0.25, low: 0.02, blink: 2.2, opacity: 0.8 }),   // glitter, low over sand and water

  kinds: {
    lighthouse: { r: 1.7, real: { stuff: { [C.coral]: 'plaster', '#fff7ea': 'plaster', [C.teal]: 'painted', [C.ink]: 'metal', [C.stone]: 'rock' }, colours: { [C.coral]: '#94392c' } }, make(b) {
      const S = [C.coral, '#fff7ea']; let y = 0.35; b.post(1.75, 1.6, 0.5, C.stone, { sides: 10, solid: true });
      for (let i = 0; i < 6; i++) { const r = lerp(1.25, 0.8, i / 6), q = lerp(1.25, 0.8, (i + 1) / 6); b.post(r, q, 1.15, S[i % 2], { at: [0, y, 0], sides: 12, solid: true }); y += 1.15; }
      b.post(1.15, 1.15, 0.12, C.ink, { at: [0, y, 0], sides: 12 }); for (let i = 0; i < 8; i++) b.box(0.05, 0.42, 0.05, C.ink, { at: [1.07 * sin(i * PI / 4), y + 0.12, 1.07 * cos(i * PI / 4)] }); b.post(1.1, 1.1, 0.05, C.ink, { at: [0, y + 0.5, 0], sides: 12 });
      b.post(0.6, 0.6, 0.85, '#ffe9a8', { at: [0, y + 0.12, 0], sides: 8, glow: 0.9 }).cone(0.85, 0.7, C.coral, { at: [0, y + 0.97, 0], sides: 10 }).ball(0.12, C.mustard, { at: [0, y + 1.72, 0] });
      b.box(0.72, 1.35, 0.12, C.teal, { at: [0, 0.4, -1.23], lean: [0.04, 0] }); for (const [h, a] of [[2.6, 0.4], [4.4, 5.9], [3.5, 3.6]]) b.box(0.3, 0.45, 0.1, C.ink, { at: [sin(a + PI) * 1.02, h, cos(a + PI) * 1.02], turn: a });
    } },
    palm: { r: 0.6, variants: 3, tints: ['#3f9a5f', '#5aa857', '#2f8a62'], make(b, d) {
      const n = 6, lean = d.range(0, 0.05, 0.12), L = d.range(1, 0.55, 0.72); let x = 0, y = -0.05, a = 0.02; for (let i = 0; i < n; i++) { b.post(lerp(0.17, 0.1, i / n), lerp(0.13, 0.075, i / n), L * 1.04, i % 2 ? '#a5744e' : '#94643f', { at: [x, y, 0], lean: [0, -a], sides: 6, solid: true }); x += L * sin(a); y += L * cos(a); a += lean; }
      for (let i = 0; i < 8; i++) { const t = i * TAU / 8 + 0.3 * d(i + 5), l = d.range(i + 20, 0.95, 1.2), u = 1.15, w = 1.95, s1 = sin(u), c1 = cos(u); // each leaf: two sheets, the outer one hangs
        b.sheet(0.42, l, 'tint', { at: [x, y, 0], turn: t, lean: [u, 0], tip: 1.1, sway: 0.25 }).sheet(0.46, l, 'tint', { at: [x + l * s1 * sin(t), y + l * c1, l * s1 * cos(t)], turn: t, lean: [w, 0], tip: 0.1, sway: 0.4 }); }
      for (let i = 0; i < 3; i++) b.ball(0.12, C.bark, { at: [x + 0.15 * sin(i * 2.1), y - 0.1, 0.15 * cos(i * 2.1)] });
    }, real: { far: true, tints: ['#66763f', '#717d43', '#5e6d3a'], make(b, d, v, far) { // the same trunk, bent by the same numbers
      const n = 6, lean = d.range(0, 0.05, 0.12), L = d.range(1, 0.55, 0.72), P = [[0, -0.1, 0]]; let x = 0, y = -0.05, a = 0.02; for (let i = 0; i < n; i++) { P.push([x, y + 0.02, 0]); x += L * sin(a); y += L * cos(a); a += lean; } P.push([x, y + 0.1, 0]);
      b.limb(P, 0.18, 0.085, '#85735d', { stuff: 'palmtrunk', sides: far ? 6 : 11, foot: 1.45 });
      palmTop(b, d, { at: [x, y + 0.05, 0], n: far ? 11 : 19, long: 2.1, far }); for (let i = 0; i < 4; i++) b.ball(0.11, '#6b5a35', { at: [x + 0.14 * sin(i * 1.7), y - 0.12, 0.14 * cos(i * 1.7)], squash: [1, 1.15, 1], stuff: 'skin' });
    } } },
    parasol: { r: 1, real: { tints: ['#a5452f', '#2b5a60', '#b0873c', '#b98468'], stuff: { tint: 'cloth', '#fff7ea': 'cloth', [C.cream]: 'plastic', [C.teal]: 'plastic' } }, tints: [C.coral, C.teal, C.mustard, '#e79a78'], make(b) { b.post(0.03, 0.03, 2, C.cream, { sides: 5, solid: true }); const T = [[], []], n = 10, R = 1.25, y = 1.55, h = 0.55; for (let i = 0; i < n; i++) { const u = i * TAU / n, v = (i + 1) * TAU / n, A = [R * sin(u), y, R * cos(u)], B = [R * sin(v), y, R * cos(v)], M = [0, y + h, 0], q = T[i % 2]; q.push(...A, ...B, ...M, ...B, ...A, ...M); } b.tris(T[0], 'tint').tris(T[1], '#fff7ea').ball(0.05, C.cream, { at: [0, 2.12, 0] }); b.box(0.8, 0.025, 1.7, 'tint', { at: [0.75, 0.005, 0.1], turn: 0.1 }).box(0.8, 0.028, 0.25, '#fff7ea', { at: [0.72, 0.006, 0.55], turn: 0.1 }).box(0.28, 0.2, 0.2, C.cream, { at: [-0.55, 0, 0.3], turn: 0.4 }).box(0.3, 0.05, 0.22, C.teal, { at: [-0.55, 0.2, 0.3], turn: 0.4 }); } },
    chair: { r: 0.7, real: { tints: ['#2b5a60', '#a5452f', '#b0873c'], stuff: { tint: 'cloth', [C.wood]: 'wood' } }, label: 'deck chair', tints: [C.teal, C.coral, C.mustard], make: (b) => { for (const s of [-1, 1]) b.box(0.05, 0.05, 1.3, C.wood, { at: [s * 0.3, 0.2, 0], lean: [-0.25, 0], solid: true }).box(0.05, 0.05, 1, C.wood, { at: [s * 0.3, 0.17, 0.05], lean: [0.4, 0] }); b.box(0.56, 0.03, 0.75, 'tint', { at: [0, 0.24, 0.2], lean: [-0.12, 0], solid: true }).box(0.56, 0.03, 0.75, 'tint', { at: [0, 0.48, -0.44], lean: [0.85, 0], solid: true }); } },
    rowboat: { r: 1.1, real: { stuff: { tint: 'painted' } }, label: 'rowing boat', tints: [C.coral, C.teal, '#fff7ea', C.mustard], make: (b) => boat(b) },
    sailboat: { r: 0, real: { stuff: { tint: 'painted', '#fff7ea': 'cloth' } }, label: 'sailing boat', stage: 'big', shadow: false, tints: [C.coral, C.teal], make: (b) => { boat(b); b.post(0.05, 0.03, 4, C.bark, { at: [0, 0.1, 0.2], sides: 5 }); b.tris([0, 0.7, 0.1, 0, 0.7, -1.7, 0, 3.9, 0.15, 0, 0.7, -1.7, 0, 0.7, 0.1, 0, 3.9, 0.15].flat(), '#fff7ea').tris([0, 0.8, 0.3, 0, 3.4, 0.25, 0, 0.6, 1.5, 0, 3.4, 0.25, 0, 0.8, 0.3, 0, 0.6, 1.5].flat(), 'tint'); }, move: (t, o, m) => { const a = t * 0.12 + o.dice * 6; m.x = 6 * sin(a); m.turn = (cos(a) > 0 ? 1 : -1) * 1.5 * min(1, abs(cos(a)) * 4) - o.turn; m.y = 0.06 * sin(t * 1.3 + a); m.roll = 0.06 * sin(t * 1.1); } },
    foam: { r: 0, real: { hide: true }, label: 'wave foam', stage: 'paths', shadow: false, block: false, variants: 3, make: (b, d) => { const T = [], n = 9; for (let i = 0; i < n; i++) { const X = (k) => (k / n - 0.5) * 4.4, f = (k) => 0.2 * sin(k * 0.9 + 6 * d(1)) + 0.1 * (d(k + 5) - 0.5), w = (k) => (k % n ? d.range(k + 20, 0.07, 0.24) : 0.02), a = [X(i), 0, f(i) - w(i)], c = [X(i), 0, f(i) + w(i)], e = [X(i + 1), 0, f(i + 1) - w(i + 1)], g = [X(i + 1), 0, f(i + 1) + w(i + 1)]; T.push(...a, ...c, ...g, ...a, ...g, ...e); } b.tris(T, '#ffffff', { glow: 0.5 }); },      // rolls up the sand and back
      move: (t, o, m) => { const k = sin(t * 0.8 + o.x * 0.25), s = 0.55 * k; m.x = -s * sin(o.turn); m.z = -s * cos(o.turn); m.y = 0.028 * k + 0.012; m.size = 1; } },
    plank: { unit: true, r: 0, real: { stuff: 'wood' }, label: 'board', fresh: [2.3, 0.07, 0.19], tints: [C.wood, '#9c6a48', '#c48d62'], make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    ball: { r: 0.3, real: { stuff: 'plastic', colours: { [C.mustard]: '#b8913d' }, make(b) { const R = 0.27, n = 8, col = [C.coral, '#e8e2d6', C.teal, '#e8e2d6', C.mustard, '#e8e2d6', C.aqua, '#e8e2d6'], P = (u, v) => [R * sin(v) * sin(u), R - R * cos(v), R * sin(v) * cos(u)]; for (let i = 0; i < n; i++) { const T = []; for (let j = 0; j < 3; j++) for (let k = 0; k < 9; k++) { const u = (i + j / 3) * TAU / n, w = (i + (j + 1) / 3) * TAU / n, a = PI * k / 9, e = PI * (k + 1) / 9, A = P(u, a), B = P(w, a), D = P(u, e), E = P(w, e); if (k) T.push(...A, ...B, ...E); if (k < 8) T.push(...A, ...E, ...D); } b.tris(T, col[i], { angle: 1 }); } } }, label: 'beach ball', loose: 0.3, stage: 'small', shadow: true, make(b) { const R = 0.27, n = 8, rows = 4, col = [C.coral, '#fff7ea', C.teal, '#fff7ea', C.mustard, '#fff7ea', C.aqua, '#fff7ea'], P = (i, k) => { const u = i * TAU / n, v = PI * k / rows; return [R * sin(v) * sin(u), R - R * cos(v), R * sin(v) * cos(u)]; }; b.ball(R * 0.97, '#fff7ea', { at: [0, R, 0], detail: 0, solid: true }); for (let i = 0; i < n; i++) { const T = []; for (let k = 0; k < rows; k++) { const a = P(i, k), c = P(i + 1, k), e = P(i, k + 1), f = P(i + 1, k + 1); if (k) T.push(...a, ...c, ...f); if (k < rows - 1) T.push(...a, ...f, ...e); } b.tris(T, col[i]); } } },
    rock: { r: 0.65, real: { tints: ['#77706a', '#857c72', '#66615c'], stuff: { tint: 'rock' }, colours: { '#6f8f6a': '#4d5a35' } }, variants: 3, tints: ['#9a938d', '#a89f98', '#857f7c'], make: (b, d) => b.ball(0.6, 'tint', { at: [0, 0.14, 0], squash: [1.15, d.range(0, 0.55, 0.85), 0.95], rough: 0.2, solid: true }).ball(0.32, 'tint', { at: [0.55, 0.04, 0.3], squash: [1, 0.7, 1], rough: 0.2, solid: true }).ball(0.3, '#6f8f6a', { at: [-0.15, 0.24, 0.2], squash: [1.2, 0.6, 1] }) },
    pool: { r: 1, real: { stuff: { '#4fb9c4': 'plastic' }, colours: { '#4fb9c4': '#1f4a48' } }, label: 'rock pool', stage: 'small', shadow: true, make: (b, d) => { b.post(0.85, 0.85, 0.05, '#4fb9c4', { sides: 9, glow: 0.2 }); for (let i = 0; i < 9; i++) { const a = i * TAU / 9; b.ball(d.range(i, 0.2, 0.34), i % 2 ? '#9a938d' : '#857f7c', { at: [0.92 * sin(a), 0.03, 0.92 * cos(a)], squash: [1.1, 0.75, 1], rough: 0.2, solid: true }); } star(b, 0.2, 0.06, 0.15, C.coral); star(b, -0.35, 0.06, -0.2, C.mustard); } },
    castle: { r: 0.6, real: { stuff: { '#e2b77f': 'sand', '#eac795': 'sand' }, colours: { '#e2b77f': '#ab9068', '#eac795': '#b39a72' } }, label: 'sand castle', stage: 'small', shadow: true, make: (b) => { const S = '#e2b77f'; b.box(0.8, 0.26, 0.8, S, { top: [0.86, 0.86], solid: true }).post(0.16, 0.15, 0.5, S, { at: [0, 0.2, 0], sides: 8 }).cone(0.18, 0.2, '#eac795', { at: [0, 0.7, 0], sides: 8 }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.post(0.13, 0.12, 0.36, S, { at: [x * 0.36, 0, z * 0.36], sides: 7 }).cone(0.14, 0.13, '#eac795', { at: [x * 0.36, 0.36, z * 0.36], sides: 7 }); b.post(0.01, 0.01, 0.3, C.bark, { at: [0, 0.86, 0], sides: 3 }).sheet(0.16, 0.1, C.coral, { at: [0.08, 1.05, 0], sway: 0.2 }).box(0.16, 0.2, 0.05, C.bark, { at: [0, 0, 0.4] }).post(0.12, 0.15, 0.24, C.teal, { at: [0.72, 0, 0.25], sides: 8 }); } },
    surfboard: { r: 0.3, real: { tints: ['#b0873c', '#6a9aa0', '#a5452f'], stuff: 'plastic' }, tints: [C.mustard, C.aqua, C.coral], make: (b) => b.box(0.46, 1.5, 0.06, 'tint', { at: [0, 0, 0], lean: [-0.14, 0], solid: true }).box(0.46, 0.5, 0.06, 'tint', { at: [0, 1.485, -0.209], lean: [-0.14, 0], top: [0.25, 1] }).box(0.07, 1.8, 0.075, '#fff7ea', { at: [0, 0.02, 0], lean: [-0.14, 0] }) },
    lookout: { r: 1, label: 'lifeguard seat', make: (b) => { for (const x of [-1, 1]) for (const z of [-1, 1]) b.post(0.05, 0.05, 1.75, '#fff7ea', { at: [x * 0.6, 0, z * 0.5], lean: [-z * 0.08, x * 0.08], sides: 5, solid: true }); b.box(1.15, 0.08, 1, C.wood, { at: [0, 1.6, 0], solid: true }).box(1.05, 0.7, 0.07, C.coral, { at: [0, 1.68, -0.42] }).box(0.9, 0.35, 0.4, C.coral, { at: [0, 1.68, -0.15] }).box(1.3, 0.06, 1.3, '#fff7ea', { at: [0, 2.75, 0] }).box(1, 0.05, 1.31, C.coral, { at: [0, 2.77, 0] }); for (const x of [-1, 1]) b.box(0.05, 1.1, 0.05, '#fff7ea', { at: [x * 0.5, 1.68, -0.42] }).box(0.05, 1.1, 0.05, '#fff7ea', { at: [x * 0.5, 1.68, 0.42] }); for (let i = 0; i < 4; i++) b.box(0.9, 0.05, 0.05, '#fff7ea', { at: [0, 0.25 + i * 0.36, 0.56 - i * 0.03] }); } },
    flagpole: { r: 0.25, real: { stuff: { tint: 'cloth' }, make(b) { b.post(0.05, 0.035, 3.4, '#cfc8ba', { sides: 10, stuff: 'painted' }).ball(0.07, C.mustard, { at: [0, 3.42, 0], stuff: 'wood' }); const n = 12; for (let k = 0; k < 3; k++) { const T = []; for (let i = 0; i < n; i++) { const p = (j, y) => [0.04 + j / n, y - 0.1 * (j / n) ** 2, 0.03 * sin(j * 0.9 + y * 2) * j / n], A = p(i, 2.55 + k * 0.24), B = p(i + 1, 2.55 + k * 0.24), D = p(i + 1, 2.79 + k * 0.24), E = p(i, 2.79 + k * 0.24), z = ([x, y, q]) => [x, y, q - 0.004]; T.push(...A, ...B, ...D, ...A, ...D, ...E, ...z(A), ...z(D), ...z(B), ...z(A), ...z(E), ...z(D)); } b.tris(T, k % 2 ? '#d8d0c0' : 'tint', { stuff: 'cloth', angle: 1.2, sway: 1, swing: (x) => x }); } } }, label: 'flag', tints: [C.coral, C.mustard, C.teal], make: (b) => { b.post(0.05, 0.035, 3.4, '#fff7ea', { sides: 6, solid: true }).ball(0.07, C.mustard, { at: [0, 3.42, 0] }); for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) b.sheet(0.34, 0.24, k % 2 ? '#fff7ea' : 'tint', { at: [0.2 + i * 0.33, 2.55 + k * 0.24, 0.05 * sin(i * 2)], turn: 0.25 * (i % 2 ? 1 : -1), sway: 0.25 + 0.25 * i }); } },
    gull: { r: 0, label: 'seagull', stage: 'light', shadow: false, make: (b) => b.box(0.12, 0.1, 0.46, '#fff7ea').box(0.05, 0.05, 0.12, C.mustard, { at: [0, 0.02, 0.28] }).sheet(0.24, 0.62, '#ffffff', { at: [0.04, 0.07, 0.04], lean: [0, -1.25], tip: 0.35 }).sheet(0.24, 0.62, '#ffffff', { at: [-0.04, 0.07, 0.04], lean: [0, 1.25], tip: 0.35 }), move: (t, o, m) => { const a = t * 0.35 + o.dice * 6.3, r = 3 + 3 * o.dice; m.x = r * sin(a); m.z = r * cos(a); m.turn = a + PI / 2 - o.turn; m.roll = -0.3; m.y = 0.5 * sin(t * 0.9 + a) + (o.y < 2 ? 5 : 0); } },
    marram: { r: 0, label: 'beach grass', stage: 'small', tints: ['#a9b56c', '#8fa85d', '#c2bd7a'], make: (b, d) => { for (let i = 0; i < 6; i++) b.sheet(0.05, d.range(i, 0.35, 0.65), 'tint', { at: [0.2 * (d(i + 9) - 0.5), 0, 0.2 * (d(i + 19) - 0.5)], turn: i * 1.1, lean: [0.32, 0], tip: 0, sway: 0.8 }); }, real: { tints: ['#7f7d4a', '#747845', '#8c8453'], make: (b, d) => tuft(b, d, { n: 4, h: 0.62, w: 0.5, sway: 0.8, spread: 0.1 }) } },
    shell: { r: 0, real: { stuff: 'skin' }, stage: 'small', tints: ['#fff7ea', '#f2b8a0', C.coral], make: (b, d, i) => b.cone(0.07, 0.1, 'tint', { at: [0, 0.02, 0], lean: [1.2, 0], sides: 6 }) },
  },

  scatter: [
    { kind: 'palm', step: 3.6, min: 0.12, most: 0.7, size: [0.85, 1.25], where: (x, z, p) => dry(x, z, p, 5.5) * (z < -9 ? 0.45 : 1) },
    { kind: 'parasol', step: 3.1, min: 0.08, most: 0.75, size: [0.9, 1.08], where: (x, z, p) => (dry(x, z, p, 2.2) && !dry(x, z, p, 8.5) && p.slope(x, z) < 0.2 ? 1 : 0) },
    { kind: 'chair', step: 2.6, min: 0.02, most: 0.35, where: (x, z, p) => (dry(x, z, p, 2) && !dry(x, z, p, 8) ? 1 : 0) },
    { kind: 'rock', step: 1.9, min: 0.3, most: 0.8, size: [0.5, 1.3], sink: 0.1, where: (x, z, p) => { const r = hypot(x - LIGHT[0], z - LIGHT[1]); return r > 2.4 && r < 6 ? 1 : 0; } },
    { kind: 'rock', name: 'strewn', step: 3.4, min: 0.02, most: 0.3, size: [0.4, 1.1], sink: 0.1, where: (x, z, p) => (abs(x - p.plan.pier) > 2.6 ? 0.25 + 0.75 * p.hard : 0) },
    { kind: 'palm', name: 'inland', reach: 40, step: 5.5, min: 0.3, most: 0.7, size: [1, 1.5], where: (x, z, p) => (p.H(x, z) > 1.3 && z > -22 && abs(x) > 17 ? 1 : 0) },
    { kind: 'marram', step: 1, min: 0.05, most: 0.6, size: [0.8, 1.5], where: (x, z, p) => (p.on(x, z) === 'dune grass' ? 1 : 0.06 * dry(x, z, p, 6)) },
    { kind: 'shell', step: 1.6, min: 0.05, most: 0.6, size: [0.8, 1.6], where: (x, z, p) => (dry(x, z, p, 0.2) && !dry(x, z, p, 3.5) ? 1 : 0) },
  ],

  pieces(p, put) {
    const { pier, coast } = p.plan, d = p.dice('spots'), { from, to, wide } = PIER, base = [pier, from - 0.6];
    put('lighthouse', 'lighthouse', { x: LIGHT[0], z: LIGHT[1], y: -0.15, turn: 0.5 });
    // the pier: boards across, on posts. On difficult ground some boards have lost one end, all on the same side: the other side is the easy way. (A hole right across made him fall 10 times in 12)
    const deck = p.H(...base) + 0.32, n = floor((to - from) / SLAT), up = (x, z, h) => h - p.H(x, z);
    const gone = (i) => i > 5 && i < n - 4 && d(1000 + i) < 0.45 * p.hard && !(d(999 + i) < 0.45 * p.hard);
    for (let i = 0; i < n; i++) { const lost = gone(i) ? d.range(600 + i, 0.75, 1) : 0, z = from + (i + 0.5) * SLAT, x = pier + 0.05 * (d(300 + i) - 0.5) + p.plan.good * lost / 2; put('plank/' + i, 'plank', { x, z, y: up(x, z, deck - 0.07), s: [wide + 0.14 * d(400 + i) - lost, 0.07, SLAT - 0.012], colour: [C.wood, '#a5714c', '#bd8659'][floor(3 * d(500 + i))] }); }
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const x = pier + s * (wide / 2 + 0.12), z = from + 0.4 + i * (to - from - 0.6) / 5; put(`pile/${i}/${s}`, 'post', { x, z, y: up(x, z, -1), s: [0.22, deck + 1 + (i % 5 ? 0.55 : 0.9), 0.22], colour: C.bark }); if (i < 5) put(`rope/${i}/${s}`, 'mat', { x, z: z + (to - from - 0.6) / 10, y: up(x, z + (to - from - 0.6) / 10, deck + 0.42), s: [0.04, 0.04, (to - from - 0.6) / 5], colour: '#fff3df' }); }
    for (const s of [-1, 1]) put('beam/' + s, 'box', { x: pier + s * 0.8, z: (from + to) / 2, y: up(pier + s * 0.8, (from + to) / 2, deck - 0.24), s: [0.14, 0.16, to - from], colour: '#7a4a3a' });
    for (let i = 0; i < 2; i++) put('step/' + i, 'box', { x: pier, z: from - 0.21 - 0.42 * i, y: up(pier, from - 0.21 - 0.42 * i, deck - 0.5), s: [1.9, 0.5 - 0.13 * (i + 1), 0.42], colour: C.mustard });
    // the last thing on the pier: a bench and a flag. Boats, and foam along the edge of the water
    put('flag', 'flagpole', { x: pier + wide / 2 - 0.25, z: to - 0.5, y: up(pier + wide / 2 - 0.25, to - 0.5, deck) }); put('chest', 'crate', { x: pier - 0.75, z: to - 0.6, y: up(pier - 0.75, to - 0.6, deck), need: 0.3 });
    put('sail/0', 'sailboat', { x: 11, z: 27, y: up(11, 27, -0.12), size: 1.5 }); put('sail/1', 'sailboat', { x: -20, z: 44, y: up(-20, 44, -0.12), size: 1.8, need: 0.5 });
    const right = pier + 4 + d.range(0, 0, 2); put('boat/0', 'rowboat', { x: right, z: coast(right) - 1.6, y: 0.02, turn: d.range(1, -0.5, 0.5), lean: [0, 0.12] }); put('boat/1', 'rowboat', { x: pier - 3.2, z: 6.8, y: up(pier - 3.2, 6.8, -0.1), turn: d.range(2, 1, 2), need: 0.35 }); put('boat/2', 'rowboat', { x: pier - 4.5, z: coast(pier - 4.5) - 1.4, turn: d.range(3, 2.4, 3.6), need: 0.7 });
    for (let i = 0; i < 8; i++) { const x = -13.5 + i * 3.9, z = coast(x), a = atan2(coast(x + 1) - coast(x - 1), 2); if (hypot(x - LIGHT[0], z - LIGHT[1]) > 5.2) put('foam/' + i, 'foam', { x, z: z + 0.1, y: 0.02, on: [x, z], turn: -a }); }
    put('ball', 'ball', { x: pier - 3.4, z: -6.6, y: 0.01 }); put('ball/2', 'ball', { x: pier + 4.2, z: -4, y: 0.01, need: 0.6 });
    put('castle', 'castle', { x: pier - 5, z: coast(pier - 5) - 2.9, turn: d.range(4, -0.4, 0.4), need: 0.15 }); put('lookout', 'lookout', { x: pier + 5.4, z: -2.6, turn: d.range(5, -0.3, 0.3) + 0.1 }); put('board', 'surfboard', { x: pier + 3.4, z: -5.4, y: -0.1, turn: 0.5, need: 0.2 });
    put('pool/0', 'pool', { x: LIGHT[0] + 4.6, z: LIGHT[1] - 5.4 }); put('pool/1', 'pool', { x: LIGHT[0] - 1.5, z: LIGHT[1] - 6.3, need: 0.5, size: 0.8 });
    for (let i = 0; i < 4; i++) put('gull/' + i, 'gull', { x: [-7, 4, 9, 0][i], z: [6, 9, 2, 14][i], y: 5 + 1.1 * i, need: [0, 0.2, 0.5, 0.75][i], size: 1.3 });
  },
};
/** 1 on sand at least `up` metres from the water, not on the way to the pier, not on the rocks */
function dry(x, z, p, up) { return p.plan.coast(x) - z > up && abs(x - p.plan.pier + 0.9 * step(-6, -11, z)) > 1.9 && hypot(x - LIGHT[0], z - LIGHT[1]) > 5.5 ? 1 : 0; }
/** a small open boat, bow towards +z */
function boat(b) {
  const Z = [-1.35, -0.6, 0.4, 1.1, 1.6], W = [0.42, 0.6, 0.58, 0.34, 0.03], Y = [0.46, 0.42, 0.42, 0.48, 0.58], K = [0.1, 0, 0, 0.08, 0.3], T = [], I = [], F = [];
  const q = (L, a, b, c, d) => L.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const A = [s * W[i], Y[i], Z[i]], B = [s * W[i + 1], Y[i + 1], Z[i + 1]], D = [s * W[i + 1] * 0.55, K[i + 1], Z[i + 1]], E = [s * W[i] * 0.55, K[i], Z[i]]; if (s > 0) { q(T, A, E, D, B); q(I, A, B, D, E); } else { q(T, A, B, D, E); q(I, A, E, D, B); } if (s > 0) { q(T, E, [-E[0], E[1], E[2]], [-D[0], D[1], D[2]], D); q(F, [E[0], E[1] + 0.05, E[2]], [D[0], D[1] + 0.05, D[2]], [-D[0], D[1] + 0.05, D[2]], [-E[0], E[1] + 0.05, E[2]]); } }
  const a = [-W[0], Y[0], Z[0]], c = [W[0], Y[0], Z[0]], e = [W[0] * 0.55, K[0], Z[0]], f = [-W[0] * 0.55, K[0], Z[0]]; q(T, a, c, e, f); q(I, a, f, e, c);
  b.tris(T, 'tint', { solid: true }).tris(I, '#c48d62').tris(F, '#8a5a40'); for (const z of [-0.7, 0.25]) b.box(1.05, 0.05, 0.24, C.wood, { at: [0, 0.3, z] }); for (const s of [-1, 1]) b.post(0.025, 0.025, 1.7, '#fff3df', { at: [s * 0.25, 0.4, -0.95], lean: [PI / 2 - 0.05, 0], sides: 4 }).box(0.13, 0.02, 0.36, '#fff3df', { at: [s * 0.25, 0.46, 0.85] });
}
/** a starfish lying at (x, y, z) */
function star(b, x, y, z, colour) { const T = []; for (let i = 0; i < 5; i++) { const u = i * TAU / 5, v = u + TAU / 10, w = u - TAU / 10; T.push(x, y + 0.05, z, x + 0.05 * sin(w), y, z + 0.05 * cos(w), x + 0.15 * sin(u), y, z + 0.15 * cos(u), x, y + 0.05, z, x + 0.15 * sin(u), y, z + 0.15 * cos(u), x + 0.05 * sin(v), y, z + 0.05 * cos(v)); } b.tris(T, colour); }
