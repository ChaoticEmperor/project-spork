// Frozen lake under snowfall: a pale disc of ice between snow banks, a frozen waterfall behind it, one gritted way across.
// Ice is only a paint with less grip. It is dead level, because he can walk on level ice but not on icy slopes.
import { C, hypot, lerp, step, clamp, line, sin, cos, atan2, abs, max, min, PI, TAU } from '../kit.js';
import { icicle, heap, retouch, roof, pane, skin, standing } from '../looks-1.js';
import { spruce, tuft } from '../leaves.js';

const LAKE = [0.5, 0.5], R = 10.6, FALL = [0, 13.6];                              // middle and size of the lake, where the waterfall hangs
const SNOW = '#f3f4f0', SHADE = '#dfe9ea';
/** the snow on a tree: a cone without its underside */
const cap = (b, r, h, n, o) => { const T = []; for (let i = 0; i < n; i++) { const u = i * TAU / n, v = (i + 1) * TAU / n; T.push(r * sin(u), 0, r * cos(u), r * sin(v), 0, r * cos(v), 0, h, 0); } b.tris(T, '#f6f8f6', o); };
const WHITE = '#cfd5da', SNOWY = ['#f6f8f6', '#fafaf7', '#fbfbf8', '#e6f6f9'];       // fresh snow as the new look needs it (README): never whiter, or it burns out
export default {
  id: 'lake', version: 1, start: [-1, -12.3, 0],
  route: (p) => [0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.88].map((t) => { const a = p.plan.path.at(t); return [a.x, a.z]; }),
  camera: { dist: 32, pitch: 0.42, yaw: PI + 0.42, x: 0, y: 0.6, z: 0 }, portrait: { dist: 24, pitch: 0.34, yaw: PI + 0.4 },

  plan(p) {
    const d = p.dice('way'), wob = p.noise('shore');
    const shore = (x, z) => { const a = atan2(x - LAKE[0], z - LAKE[1]); return R + 1.1 * wob(2.2 * sin(a) + 5, 2.2 * cos(a) + 5) + 0.5 * wob(5 * sin(a), 5 * cos(a)); };          // how far the ice goes in this direction
    const path = line([[-1, -17], [-1, -12.3], [d.range(0, -4, -1.5), -7], [d.range(1, 0, 3.5), -1.5], [d.range(2, -4, 0), 4], [d.range(3, -1.5, 1.5), 9], [d.range(4, -2, 2), 11.4]]);
    // the path runs from south to north, so its distance can be read from a table of x over z: much faster than path.near()
    const table = []; for (let i = 0, k = 0; i <= 120; i++) { const z = -17 + i * 28.4 / 120, P = path.points; while (k < P.length - 2 && P[k + 1][1] < z) k++; const s = (P[k + 1][0] - P[k][0]) / max(0.05, P[k + 1][1] - P[k][1]); table.push([P[k][0] + s * (z - P[k][1]), 1 / Math.sqrt(1 + s * s)]); }
    return { shore, path, table, wide: lerp(1.15, 0.62, p.hard), hills: p.hills('snow'), cells: p.cells('cracks'), fine: p.cells('fine'), patch: p.hills('drift'), a: d.range(5, 1.1, 1.75), b: d.range(6, -1.9, -1.2) };
  },

  ground: {
    cell: 0.25,
    paints: [{ name: 'snow', colour: SNOW, vary: 0.025, real: { stuff: 'snow', colour: WHITE } }, { name: 'ice', colour: '#a9d9e4', vary: 0.03, grip: 0.4, real: { stuff: 'ice', colour: '#7d97a1' } }, { name: 'dark ice', colour: '#7fc0d2', vary: 0.03, grip: 0.4, real: { stuff: 'ice', colour: '#4d6773' } }, { name: 'crack', colour: '#eefafb', vary: 0.02, grip: 0.4, real: { stuff: 'ice', colour: '#a3b7bf' } }, { name: 'gritted path', colour: '#c9b295', vary: 0.12, real: { stuff: 'snow', colour: '#8e8b88' } },
      { name: 'snow in shade', colour: SHADE, vary: 0.03, real: { stuff: 'snow', colour: '#c3ccd4' } }, { name: 'snow on ice', colour: '#e6f1f3', vary: 0.02, real: { stuff: 'snow', colour: '#c6d0d6' } }, { name: 'cliff', colour: '#7c8590', vary: 0.12, real: { stuff: 'rock', colour: '#565b62', layers: true } }, { name: 'frozen rock', colour: '#a9bcc8', vary: 0.1, real: { stuff: 'rock', colour: '#747f88' } }],
    height(x, z, p) {
      const { shore, hills } = p.plan, r = hypot(x - LAKE[0], z - LAKE[1]), s = r - shore(x, z); if (s < 0) return 0;
      let h = lerp(0.06, 0.34, p.hard) * step(0, lerp(1.6, 1.9, p.hard), s) + hills(x / 5, z / 5) * lerp(0.03, 0.26, p.hard) * step(0.4, 3, s);     // the bank, then bumpy snow
      h *= lerp(0.45, 1, step(0.8, 2.6, off(x, z, p))); h = lerp(h * 0.4, h, step(1, 3, hypot(x + 1, z + 12.3)));
      const far = r - 13, wall = step(9.5, 1.5, abs(x + 0.35 * (z - 13.6)) - 2) * step(12.7, 13.7, z + 0.4 * hills(x / 3, 2));                        // the cliff the water fell from
      return max(h, 0) + 5.2 * wall * (1 + 0.14 * hills(x / 2.5, z / 2.5 + 7)) + 6.5 * step(5, 34, far) * (0.75 + 0.35 * hills(x / 13, z / 13)) * (z > 0 ? 1 : 0.55 + 0.45 * step(-14, 0, z)) * (1 - wall * 0.6) + 22 * step(40, 95, far) * (0.8 + 0.5 * hills(x / 30, z / 30)) * step(-60, 10, z);
    },
    paint(x, z, h, slope, p) {
      const { shore, wide, cells, fine, patch, hills } = p.plan, s = hypot(x - LAKE[0], z - LAKE[1]) - shore(x, z), d = off(x, z, p);
      if (d < wide + 0.12 * hills(x * 2, z * 2) && z < 11.8) return 'gritted path';
      if (s < 0) {
        if (d > wide + 0.4 && patch(x / 3.2, z / 3.2) + 0.5 * step(-2.2, 0, s) > lerp(0.12, 0.62, p.hard)) return 'snow on ice';                   // the harder, the less snow there is to stand on
        const big = cells(x / 3.4, z / 3.4), w = lerp(0.03, 0.055, p.rich); if (big.edge < w) return 'crack'; if (p.rich > 0.35 && big.id % 3 === 0 && fine(x / 1.25, z / 1.25).edge < 0.07) return 'crack';
        return patch(x / 5 + 20, z / 5) > 0.05 ? 'dark ice' : 'ice';
      }
      if (slope > 1.3) return patch(x / 1.5, z / 1.5) > 0 ? 'cliff' : 'frozen rock'; return hills(x / 5, z / 5) < -0.2 ? 'snow in shade' : 'snow';
    },
    far: (x, z, h) => (h > 13 ? 'snow in shade' : 'snow'),
  },

  light: { sky: ['#e6eff0', '#d3e5e9', '#a9cfd8', '#7fb3c2'], hemi: ['#eef7fa', '#a9c3d0', 2.35], sun: ['#fff1dc', 1.5, 232, 36], fog: ['#e6eff0', 14, 62], lamps: [{ x: 4.6, y: 1.5, z: 2.4, colour: '#ffb65c', power: 9, range: 7 }] },
  // the new look (README): light snowfall, the sun a pale spot behind thin cloud
  real: {
    air: { sun: [232, 30], haze: 2.4, clouds: 0.8, grey: 0.5, skylight: 1.35, fog: [9, 105, 13], ground: '#c4ccd2', glow: 1.6, rooms: 1.1, spill: 9, lamp: 0.03, exposure: 0.94 },
    stuff: { ...Object.fromEntries(SNOWY.map((c) => [c, 'snow'])), [C.mustard]: 'wood' }, colours: { ...Object.fromEntries(SNOWY.map((c) => [c, WHITE])), [C.wood]: '#7d6b57', '#9c6a48': '#6f5e4c', [C.bark]: '#55483c', [C.mustard]: '#7d6b57' },
  },
  weather: (p) => ({ count: Math.round(180 + 620 * p.rich), colour: '#ffffff', size: [0.06, 0.06, 0.06], fall: 0.9, drift: 0.7, top: 11, low: 0, wide: 36, opacity: 0.95, real: { size: [0.034, 0.034, 0.034], opacity: 0.9 } }),

  kinds: {
    fir: { r: 0.8, label: 'snowy fir', variants: 3, tints: ['#2a6f66', '#256b62', '#2f7a6a', '#1f5f60'], make(b, d) {
      const h = d.range(0, 3.6, 5.2), n = 3; b.post(0.16, 0.1, h * 0.7, C.bark, { sides: 5, solid: true });
      for (let i = 0; i < n; i++) { const y = h * (0.15 + 0.5 * i / (n - 1)), r = lerp(1.3, 0.6, i / (n - 1)), t = h * 0.44; b.cone(r, t, 'tint', { at: [0, y, 0], turn: i, sides: 7, sway: 0.2 }); cap(b, r * 0.74, t * 0.74, 7, { at: [0, y + t * 0.3, 0], turn: i + 0.2, sway: 0.2 }); }
    }, real: { far: true, tints: ['#a0a6a8', '#a8adae', '#989fa1', '#90989a'], make: (b, d, v, far) => spruce(b, d, { h: d.range(0, 3.6, 5.2) * 1.05, r: 1.32, trunk: 0.15, leaf: 'snowy', far }) } },
    distant: { r: 0.8, hand: false, shadow: false, stage: 'big', tints: ['#2a6f66', '#256b62', '#1f5f60'], make: (b) => { for (const [y, r, t] of [[0.6, 1.3, 2.1], [2, 0.85, 2.2]]) { b.cone(r, t, 'tint', { at: [0, y, 0], turn: y, sides: 5 }); cap(b, r * 0.7, t * 0.7, 5, { at: [0, y + t * 0.34, 0], turn: y + 0.2 }); } }, real: { far: true, tints: ['#a0a6a8', '#a8adae', '#949c9f'], make: (b, d) => spruce(b, d, { h: 4.4, r: 1.25, leaf: 'snowy', far: true }) } },
    icefall: { r: 0, label: 'frozen waterfall', stage: 'big', make(b, d) { // the landmark: rows of cones hanging from the edge, and what has grown up from below
      const A = ['#8fd0e2', '#b5e4ee', '#d9f3f7', '#74bdd6'];
      for (let row = 0; row < 3; row++) for (let i = 0; i < 9 - row; i++) { const k = row * 20 + i, x = (i - (8 - row) / 2) * 0.72 + 0.3 * (d(k) - 0.5), l = d.range(k + 100, 2.6, 4.9) * (1 - row * 0.22) * (1 - 0.05 * abs(x)), r = d.range(k + 200, 0.32, 0.5); b.post(0.03, r, l, A[(i * 3 + row) % 4], { at: [x, 5.3 - row * 0.25 - l, -0.15 - row * 0.38], sides: 6, glow: 0.12 }); }
      for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.8 + 0.4 * (d(i + 300) - 0.5); b.cone(d.range(i + 310, 0.45, 0.75), d.range(i + 320, 0.8, 2.3), A[i % 4], { at: [x, -0.1, -0.9 - 0.5 * d(i + 330)], sides: 6, solid: true, glow: 0.1 }); }
      b.box(6.8, 0.5, 1.7, '#f6f8f6', { at: [0, 5.15, 0.2], top: [0.94, 0.8] }); b.ball(3.1, '#c4e8f0', { at: [0, -0.32, -1.5], squash: [1.25, 0.13, 0.55], detail: 1 });
    }, real: { make(b, d) { // the same rows of hanging ice, each a folded column, small ones between them, snow on the edge
      const A = ['#8aa9b6', '#a9c0c9', '#bccbd1', '#7596a6']; for (let row = 0; row < 3; row++) for (let i = 0; i < 9 - row; i++) { const k = row * 20 + i, x = (i - (8 - row) / 2) * 0.72 + 0.3 * (d(k) - 0.5), l = d.range(k + 100, 2.6, 4.9) * (1 - row * 0.22) * (1 - 0.05 * abs(x)), r = d.range(k + 200, 0.32, 0.5), y = 5.32 - row * 0.25; icicle(b, d, k + 1, { x, z: -0.15 - row * 0.38, y1: y, y0: k % 2 ? y - l : -0.2, tip: k % 2 ? 0.04 : 0.55, r: r * 1.12, colour: A[(i * 3 + row) % 4] }); }
      for (let i = 0; i < 34; i++) { const x = (i / 33 - 0.5) * 6.5 + 0.1 * (d(i + 500) - 0.5), l = 0.3 + 1.5 * d(i + 540) ** 2; b.post(0.006, 0.05 + 0.03 * d(i + 580), l, A[i % 4], { at: [x, 5.0 - l, -0.75 - 0.5 * d(i + 600)], sides: 5, stuff: 'ice' }); }
      for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 0.8 + 0.4 * (d(i + 300) - 0.5); icicle(b, d, i + 70, { x, z: -0.9 - 0.5 * d(i + 330), y0: -0.15, y1: d.range(i + 320, 0.8, 2.3) - 0.1, r: d.range(i + 310, 0.45, 0.75), colour: A[i % 4], up: true, tip: 0.12 }); }
      heap(b, 7.4, 0.62, 2.3, WHITE, { at: [0, 5.05, 0.25], seed: 4 }); heap(b, 7.6, 0.4, 3.3, '#a9bcc6', { at: [0, -0.06, -1.5], stuff: 'ice', seed: 7 });
    } } },
    icicles: { r: 0.6, label: 'ice spikes', variants: 2, tints: ['#9fd6e4', '#c4e8f0', '#82c5da'], make: (b, d) => { for (let i = 0; i < 5; i++) b.cone(d.range(i, 0.16, 0.3), d.range(i + 9, 0.5, 1.5), 'tint', { at: [0.42 * sin(i * 1.4) * (i > 0), -0.05, 0.42 * cos(i * 1.4) * (i > 0)], lean: [0.16 * cos(i * 1.4), -0.16 * sin(i * 1.4)], sides: 5, solid: i < 3, glow: 0.12 }); }, real: { tints: ['#8daab6', '#a9bfc8', '#7f9dab'], stuff: 'ice', make: (b, d) => { for (let i = 0; i < 5; i++) { const h = d.range(i + 9, 0.5, 1.5), r = d.range(i, 0.16, 0.3), n = 7, lx = 0.16 * cos(i * 1.4), lz = 0.16 * sin(i * 1.4), x = 0.42 * sin(i * 1.4) * (i > 0), z = 0.42 * cos(i * 1.4) * (i > 0); skin(b, [[1, -0.08], [0.9, 0.3], [0.62, 0.7], [0.03, 1]].map(([k, y]) => Array.from({ length: n }, (_, j) => { const a = j / n * TAU, q = r * k * (0.8 + 0.4 * d(i * 9 + j + 40)); return [x + q * sin(a) + lz * y * h, h * y, z + q * cos(a) + lx * y * h]; })), 'tint', { stuff: 'ice', angle: 0.35 }); } heap(b, 1.5, 0.16, 1.4, WHITE, { at: [0, -0.02, 0] }); } } },
    iceblock: { r: 0.45, label: 'block of ice', variants: 2, loose: 14, tints: ['#a9dbe8', '#c4e8f0', '#8fcfe0'], make: (b, d) => b.box(0.62, 0.42, 0.46, 'tint', { top: [d.range(0, 0.82, 0.96), 0.9], solid: true, glow: 0.12 }).box(0.5, 0.03, 0.36, '#f6f8f6', { at: [0, 0.415, 0] }), real: { tints: ['#9ab4bf', '#a9bfc8', '#8aa7b4'], stuff: 'ice', top: 'snow', make: (b, d) => b.box(0.62, 0.42, 0.46, 'tint', { top: [d.range(0, 0.82, 0.96), 0.9] }) } },
    hut: { r: 1.6, label: 'fishing hut', make: hut, real: { stuff: { [C.mustard]: 'boards', '#d99a22': 'boards', [C.wood]: 'wood', '#5a382d': 'boards', [C.coral]: 'boards' }, colours: { [C.mustard]: '#5f3a30', '#d99a22': '#5a372e', [C.wood]: '#a89d8c', '#5a382d': '#4a3a30', [C.coral]: '#5f4a3c' }, make(b, d) { // red boards, white corners, half a metre of snow on the roof, light inside
      hut(retouch(b, (w, a) => { const o = a.at(-1), y = o?.at?.[1] ?? 0; if (o?.glow) return null; if (w === 'box' && a[3] === '#f6f8f6') return null; return a; })); const W = '#a89d8c'; pane(b, [-0.87, 0.82, -1.01], 0.5, 0.52, { turn: PI, frame: W, on: 0.95, sill: null, light: '#ffc67e' }); pane(b, [-1.21, 0.78, 0], 0.62, 0.55, { turn: -PI / 2, frame: W, on: 0.95, sill: null, light: '#ffc67e' }); pane(b, [0, 0.78, 1.01], 0.82, 0.55, { frame: W, on: 0.95, sill: null, light: '#ffc67e' });
      for (const x of [-1.2, 1.2]) for (const z of [-0.98, 0.98]) b.box(0.13, 1.78, 0.13, W, { at: [x, 0.14, z], stuff: 'painted' }); const R = retouch(b, (w, a) => [a[0].map((v, i) => (i % 3 === 0 ? a[0][i + 2] : i % 3 === 2 ? -a[0][i - 2] : v)), a[1], a[2]]); roof(R, { w: 2.72, half: 1.6, y0: 1.93, y1: 2.8, thick: 0.17, colour: WHITE, stuff: 'snow', soft: 1, sag: 0.02, under: '#5f4a3c' });
      for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const l = 0.06 + 0.24 * d(i + 40 * s + 50) ** 2; b.post(0.003, 0.014, l, '#a9bfc8', { at: [s * 1.6, 1.93 - l, -1.3 + i * 0.185 + 0.05 * d(i + 90)], sides: 5, stuff: 'ice' }); }
    } } },
    hole: { r: 0.6, label: 'fishing hole', stage: 'small', make: (b) => { b.post(0.42, 0.42, 0.02, '#1f5f78', { sides: 9 }); for (let i = 0; i < 9; i++) b.ball(0.1, '#e6f6f9', { at: [0.46 * sin(i * TAU / 9), 0.03, 0.46 * cos(i * TAU / 9)], squash: [1.3, 0.8, 1], rough: 0.2 }); b.box(0.36, 0.3, 0.3, C.coral, { at: [0.95, 0, 0.1], solid: true }).post(0.02, 0.012, 1.1, C.bark, { at: [0.75, 0.15, 0.05], lean: [0, 0.8], sides: 4 }).post(0.004, 0.004, 0.88, C.ink, { at: [-0.03, 0.02, 0.04], sides: 3 }); }, real: { stuff: { '#1f5f78': 'plastic', [C.coral]: 'plastic' }, colours: { '#1f5f78': '#10212a', [C.coral]: '#6f3a2e' }, make(b, d) { b.lathe([[0.45, 0.02], [0.43, 0.045], [0.4, 0.02], [0, 0.02]], '#1c3038', { sides: 20, stuff: 'plastic' }); for (let i = 0; i < 11; i++) heap(b, 0.34, 0.1 + 0.08 * d(i), 0.24, WHITE, { at: [0.52 * sin(i * TAU / 11), 0, 0.52 * cos(i * TAU / 11)], sides: 9, seed: i }); b.box(0.36, 0.26, 0.3, '#6f3a2e', { at: [0.95, 0, 0.1], stuff: 'plastic' }).box(0.38, 0.045, 0.32, '#a39d90', { at: [0.95, 0.26, 0.1], stuff: 'plastic' }).limb([[0.75, 0.12, 0.05], [0.35, 0.55, 0.05], [-0.03, 0.9, 0.04]], 0.013, 0.004, '#3a3029', { sides: 5, stuff: 'plastic' }).post(0.002, 0.002, 0.88, '#c9cdd0', { at: [-0.03, 0.02, 0.04], sides: 3 }); } } },
    snowman: { r: 0.5, tints: [C.coral, C.teal, C.mustard], make: (b) => { b.ball(0.42, '#fbfbf8', { at: [0, 0.36, 0], detail: 1, solid: true }).ball(0.3, '#fbfbf8', { at: [0, 0.94, 0], detail: 1, solid: true }).ball(0.21, '#fbfbf8', { at: [0, 1.36, 0], detail: 1, solid: true }).cone(0.04, 0.26, '#f0883a', { at: [0, 1.36, 0.17], lean: [PI / 2, 0], sides: 5 }).post(0.24, 0.24, 0.09, 'tint', { at: [0, 1.13, 0], sides: 8 }).box(0.1, 0.36, 0.04, 'tint', { at: [0.12, 0.83, 0.27], lean: [-0.2, 0] }).post(0.24, 0.24, 0.03, C.ink, { at: [0, 1.52, 0], sides: 8 }).post(0.15, 0.14, 0.22, C.ink, { at: [0, 1.54, 0], sides: 8 }); for (const s of [-1, 1]) b.box(0.05, 0.05, 0.03, C.ink, { at: [s * 0.08, 1.4, 0.18] }).post(0.02, 0.012, 0.6, C.bark, { at: [s * 0.25, 0.98, 0], lean: [0, -s * 1.1], sides: 4 }); for (const y of [0.8, 0.95]) b.box(0.05, 0.05, 0.03, C.ink, { at: [0, y, 0.29] }); }, real: { tints: ['#8a3a2c', '#2d5157', '#94753a'], stuff: { tint: 'cloth', [C.ink]: 'cloth', '#f0883a': 'skin' }, colours: { '#f0883a': '#a85e2a' }, make(b, d) { const S = (r, y, k) => b.stone(r, WHITE, { at: [0, y, 0], rough: 0.035, stuff: 'snow', fine: 3, turn: k }); S(0.43, 0.36, 0); S(0.31, 0.94, 1); S(0.215, 1.36, 2); b.cone(0.028, 0.25, '#a85e2a', { at: [0, 1.36, 0.18], lean: [PI / 2, 0.08], sides: 7, stuff: 'skin' }).lathe([[0.21, -0.03], [0.245, 0.02], [0.24, 0.07], [0.19, 0.1]], 'tint', { at: [0, 1.12, 0], sides: 18 }).box(0.11, 0.38, 0.03, 'tint', { at: [0.12, 0.78, 0.29], lean: [-0.16, 0.08] }).lathe([[0.24, 0], [0.245, 0.02], [0.155, 0.03], [0.145, 0.24], [0.12, 0.255], [0, 0.255]], '#2b2a2d', { at: [0, 1.52, 0], sides: 18, stuff: 'cloth', lean: [0.07, 0.09] }); for (const s of [-1, 1]) { b.stone(0.024, '#1d1b1c', { at: [s * 0.08, 1.42, 0.195], rough: 0.3 }); b.limb([[s * 0.25, 0.98, 0], [s * 0.55, 1.12, 0.03], [s * 0.82, 1.24, 0]], 0.017, 0.009, '#55483c', { stuff: 'bark', sides: 5 }).limb([[s * 0.6, 1.14, 0.03], [s * 0.7, 1.29, 0.06]], 0.009, 0.004, '#55483c', { stuff: 'bark', sides: 4 }); } for (let i = 0; i < 5; i++) b.stone(0.016, '#1d1b1c', { at: [0.035 * (i - 2), 1.29 + 0.006 * (i - 2) ** 2, 0.2], rough: 0.3 }); for (const y of [0.78, 0.94, 1.08]) b.stone(0.022, '#1d1b1c', { at: [0, y, 0.3 - 0.05 * (y - 0.94)], rough: 0.3 }); } } },
    snowrock: { r: 0.6, label: 'snowy rock', variants: 2, tints: ['#7c8590', '#8f8a92', '#6b7682'], make: (b, d) => b.ball(0.58, 'tint', { at: [0, 0.18, 0], squash: [1.15, d.range(0, 0.65, 0.95), 0.95], rough: 0.2, solid: true }).ball(0.5, '#f6f8f6', { at: [0.02, 0.18 + 0.36 * d.range(0, 0.65, 0.95), 0], squash: [1.05, 0.5, 0.9], rough: 0.1 }), real: { tints: ['#5f656d', '#6b686e', '#565e67'], top: 'snow', make: (b, d) => b.stone(0.6, 'tint', { at: [0, 0.18, 0], squash: [1.15, d.range(0, 0.65, 0.95), 0.95], rough: 0.26 }) } },
    sledge: { r: 0.6, loose: 5, tints: [C.coral, C.teal], real: { tints: ['#7a3f30', '#3c5659'], stuff: 'wood' }, make: (b) => { for (const s of [-1, 1]) b.box(0.05, 0.06, 1.2, C.bark, { at: [s * 0.22, 0, 0], solid: true }).box(0.05, 0.06, 0.3, C.bark, { at: [s * 0.22, 0.02, 0.68], lean: [-0.7, 0] }).box(0.04, 0.16, 0.05, C.bark, { at: [s * 0.22, 0.05, 0.3] }).box(0.04, 0.16, 0.05, C.bark, { at: [s * 0.22, 0.05, -0.35] }); for (const x of [-0.18, 0, 0.18]) b.box(0.15, 0.04, 1.15, 'tint', { at: [x, 0.2, 0], solid: true }); } },
    lantern: { r: 0.25, shadow: true, make: (b) => b.post(0.05, 0.04, 1.5, C.bark, { sides: 5, solid: true }).box(0.36, 0.04, 0.04, C.bark, { at: [0.14, 1.46, 0] }).box(0.17, 0.22, 0.17, '#ffc76b', { at: [0.28, 1.18, 0], glow: 1 }).cone(0.17, 0.12, C.ink, { at: [0.28, 1.39, 0], sides: 4, turn: 0 }).ball(0.1, '#f6f8f6', { at: [0, 1.52, 0], squash: [1.2, 0.5, 1.2] }), real: { make(b, d) { b.post(0.05, 0.042, 1.5, '#5d5043', { sides: 6, stuff: 'wood' }).box(0.4, 0.045, 0.045, '#5d5043', { at: [0.14, 1.45, 0], stuff: 'wood' }).limb([[0.02, 1.28, 0], [0.16, 1.45, 0]], 0.014, 0.014, '#5d5043', { stuff: 'wood' }).limb([[0.28, 1.45, 0], [0.28, 1.4, 0]], 0.006, 0.006, '#2c2a29', { stuff: 'metal' }); const I = '#2c2a29'; b.lathe([[0.07, 0], [0.105, 0.012], [0.105, 0.03], [0.075, 0.03]], I, { at: [0.28, 1.15, 0], sides: 12, stuff: 'metal' }).lathe([[0.05, 0], [0.062, 0.07], [0.055, 0.15], [0.03, 0.17]], '#ffb765', { at: [0.28, 1.18, 0], sides: 10, glow: 0.8, stuff: 'skin' }).lathe([[0.115, 0], [0.1, 0.025], [0.05, 0.06], [0.03, 0.085], [0.0, 0.09]], I, { at: [0.28, 1.34, 0], sides: 12, stuff: 'metal' }); for (let i = 0; i < 4; i++) b.post(0.006, 0.006, 0.18, I, { at: [0.28 + 0.088 * sin(i * PI / 2 + 0.78), 1.17, 0.088 * cos(i * PI / 2 + 0.78)], sides: 4, stuff: 'metal' }); heap(b, 0.2, 0.09, 0.2, WHITE, { at: [0, 1.49, 0], sides: 12 }); heap(b, 0.17, 0.05, 0.17, WHITE, { at: [0.28, 1.39, 0], sides: 10 }); } } },
    bank: { r: 0, label: 'snow drift', stage: 'small', shadow: true, variants: 2, make: (b, d) => b.ball(0.8, '#fafaf7', { at: [0, 0, 0], squash: [1.3, d.range(0, 0.28, 0.4), 0.8], detail: 1, rough: 0.05 }), real: { shadow: false, make: (b, d, v) => heap(b, 2.1, 0.8 * d.range(0, 0.28, 0.4), 1.35, WHITE, { seed: v + 3, sides: 16 }) } },
    twigs: { r: 0, label: 'frozen reeds', stage: 'small', tints: ['#a98f6a', '#c2ab84'], make: (b, d) => { for (let i = 0; i < 6; i++) b.sheet(0.025, d.range(i, 0.4, 0.85), 'tint', { at: [0.25 * (d(i + 9) - 0.5), 0, 0.25 * (d(i + 19) - 0.5)], turn: i, lean: [0.16, 0], sway: 0.4 }).box(0.045, 0.14, 0.045, i % 2 ? '#7a4a3a' : '#f6f8f6', { at: [0.25 * (d(i + 9) - 0.5) + 0.05 * sin(i), d.range(i, 0.4, 0.85) * 0.86, 0.25 * (d(i + 19) - 0.5) + 0.05 * cos(i)], sway: 0.3 }); }, real: { tints: ['#8a7a60', '#96866a'], make: (b, d) => { tuft(b, d, { n: 3, h: 0.72, w: 0.4, spread: 0.12, sway: 0.4 }); for (let i = 0; i < 4; i++) { const a = i * 1.9, x = 0.09 * sin(a), z = 0.09 * cos(a), h = d.range(i, 0.55, 0.9), l = 0.12 * (d(i + 40) - 0.5); b.limb([[x, 0, z], [x + l * 0.4, h * 0.6, z], [x + l, h, z]], 0.005, 0.004, '#8a7a60', { sides: 4, sway: 0.2 }).post(0.015, 0.014, 0.12, '#5c4430', { at: [x + l * 0.88, h - 0.13, z], sides: 6, stuff: 'cloth', sway: 0.2 }).ball(0.018, WHITE, { at: [x + l * 0.93, h, z], squash: [1, 0.7, 1], sway: 0.2 }); } } } },
  },

  scatter: [
    { kind: 'fir', step: 2.1, min: 0.2, most: 0.95, size: [0.75, 1.2], where: (x, z, p) => shore(x, z, p, 1.6) * (z < -7 ? 0.3 : 1) },
    { kind: 'distant', name: 'far', reach: 44, step: 4.2, min: 0.5, most: 0.8, size: [1.1, 1.8], where: (x, z) => (hypot(x, z) > 20 && !(abs(x) < 3.5 && z > 0) && z > -14 ? 1 : 0) },
    { kind: 'snowrock', step: 2.6, min: 0.05, most: 0.45, size: [0.5, 1.3], sink: 0.1, where: (x, z, p) => shore(x, z, p, 0.6) },
    { kind: 'icicles', step: 3, min: 0.02, most: 0.28, size: [0.6, 1.1], where: (x, z, p) => (p.on(x, z) !== 'gritted path' && off(x, z, p) > 2 && shore(x, z, p, -2.2) * (shore(x, z, p, -0.4) ? 0 : 1)) },
    { kind: 'iceblock', step: 3.2, min: 0, most: 0.4, size: [0.7, 1.15], where: (x, z, p) => (shore(x, z, p, -1) || off(x, z, p) < 1.9 ? 0 : 1) },
    { kind: 'bank', step: 2.2, min: 0.1, most: 0.7, size: [0.6, 1.4], where: (x, z, p) => shore(x, z, p, 0.5) },
    { kind: 'twigs', step: 1.2, min: 0.05, most: 0.5, size: [0.8, 1.3], where: (x, z, p) => (shore(x, z, p, -0.1) && !shore(x, z, p, 1.1) ? 1 : 0) },
  ],

  pieces(p, put) {
    const { shore: edge, path, a, b } = p.plan, d = p.dice('spots');
    put('icefall', 'icefall', { x: FALL[0], z: FALL[1] - 0.35, y: 0, on: [FALL[0], 10] });
    put('hut', 'hut', { x: 5, z: 3.3, turn: d.range(0, 0.1, 0.5) }); put('hole', 'hole', { x: 3.3, z: d.range(1, -0.6, 0.3), turn: d.range(2, -0.5, 0.5) });
    // the jetty: planks on posts, from the bank out over the ice, one easy step up
    const out = (t, r) => [LAKE[0] + sin(t) * r, LAKE[1] + cos(t) * r], t = b - 0.15, r1 = edge(...out(t, 9)) + 1, turn = t + PI, long = 4.6;
    for (let i = 0; i < 12; i++) { const [x, z] = out(t, r1 - 0.2 - i * long / 12); put('jetty/' + i, 'box', { x, z, y: 0.3, on: LAKE, turn, s: [1.5 + 0.12 * (i % 3), 0.07, 0.36], colour: i % 2 ? C.wood : '#9c6a48' }); }
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const [x, z] = out(t, r1 - 0.9 - i * 1.75); put(`post/${i}/${s}`, 'post', { x: x + s * 0.7 * cos(t), z: z - s * 0.7 * sin(t), on: LAKE, s: [0.16, 0.75, 0.16], colour: C.bark }); }
    { const [x, z] = out(t, r1 - long - 0.02); put('jetty/step', 'box', { x, z, on: LAKE, turn, s: [1.2, 0.17, 0.42], colour: C.mustard }); }
    { const [x, z] = out(a, edge(...out(a, 9)) + 1.4); put('snowman', 'snowman', { x, z, turn: a + PI + 0.5 }); } { const [x, z] = out(a - 0.55, 8.2); put('sledge', 'sledge', { x, z, turn: d.range(3, 0, 6), need: 0.1 }); }
    // lanterns show the gritted way
    [0.2, 0.42, 0.62, 0.84].forEach((k, i) => { const q = path.at(k), s = i % 2 ? 1 : -1; put('lantern/' + i, 'lantern', { x: q.x + s * 1.5 * cos(q.turn), z: q.z - s * 1.5 * sin(q.turn), turn: q.turn + (s > 0 ? PI : 0), need: [0, 0.3, 0, 0.3][i] }); });
  },
};
/** metres to the middle of the gritted path */
function off(x, z, p) { const T = p.plan.table, i = clamp((z + 17) / 28.4 * 120, 0, 120), k = min(119, Math.floor(i)), a = T[k], b = T[k + 1]; return hypot(abs(x - lerp(a[0], b[0], i - k)) * lerp(a[1], b[1], i - k), max(0, z - 11.4)); }
/** 1 on the snow, at least `gap` metres from the ice, off the path and not on the cliff */
function shore(x, z, p, gap) { const r = hypot(x - LAKE[0], z - LAKE[1]); return r > R - 2 + gap && !(z > 12 && abs(x) < 5) && r - p.plan.shore(x, z) > gap && off(x, z, p) > 1.7 && p.slope(x, z) < 0.7 ? 1 : 0; }
/** the fishing hut */
function hut(b) {
      const W = C.mustard, D = '#d99a22'; b.box(2.5, 0.14, 2.1, C.bark, { solid: true });
      for (const s of [-1, 1]) { b.box(0.1, 1.75, 2, s > 0 ? W : D, { at: [s * 1.15, 0.14, 0], solid: true }); for (const z of [-0.6, 0, 0.6]) b.box(0.02, 1.7, 0.04, C.wood, { at: [s * 1.21, 0.16, z] }); }
      b.box(2.4, 1.75, 0.1, D, { at: [0, 0.14, 0.95], solid: true }).box(0.7, 1.75, 0.1, W, { at: [-0.85, 0.14, -0.95], solid: true }).box(0.7, 1.75, 0.1, W, { at: [0.85, 0.14, -0.95], solid: true }).box(1, 0.2, 0.1, W, { at: [0, 1.69, -0.95] });
      b.box(0.5, 0.45, 0.03, '#ffd98c', { at: [-0.87, 0.85, -1.01], glow: 1 }).box(0.03, 0.5, 0.6, '#ffd98c', { at: [-1.21, 0.8, 0], glow: 1 }).box(0.8, 0.5, 0.03, '#ffd98c', { at: [0, 0.8, 1.01], glow: 1 }).box(0.92, 1.5, 0.03, '#5a382d', { at: [0, 0.14, 0.85] });
      b.roof(2.9, 0.85, 2.5, C.coral, { at: [0, 1.89, 0], solid: true }); for (const s of [-1, 1]) b.box(1.72, 0.14, 2.56, '#f6f8f6', { at: [s * 0.74, 2.27, 0], lean: [0, -s * 0.53] });
      b.post(0.1, 0.1, 0.9, C.slate, { at: [0.65, 2.3, 0.5], sides: 6 }).post(0.15, 0.13, 0.1, '#f6f8f6', { at: [0.65, 3.2, 0.5], sides: 6 });
}
