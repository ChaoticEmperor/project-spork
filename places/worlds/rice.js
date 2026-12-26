// Rice terraces in the first light: curved steps up a hillside, each with its own field, and a stair path to the hut on top.
// Level number = floor(distance uphill / 3.5 m). The contour lines are bent by noise, but straight where the path crosses them.
import { C, hypot, lerp, step, clamp, sin, cos, abs, max, min, floor, PI, TAU } from '../kit.js';
import { wild, roof, gables, pane, wisps, buttress, scarecrow, buffalo, egret, bamboo, karst, retouch } from '../looks-1.js';
import { broadleaf, tuft } from '../leaves.js';

const FOOT = -10.5, DEEP = 3.5, TOP = 6;                                          // z of the first wall, depth of a terrace, number of walls
const STEPS = 4, TREAD = 0.42;
export default {
  id: 'rice', version: 1, start: (p) => [p.plan.way(-13) , -13.2, 0],
  route: (p) => Array.from({ length: 13 }, (_, i) => { const k = i >> 1, z = FOOT + k * DEEP + (i % 2 ? 0.35 : -STEPS * TREAD - 0.15); return [p.plan.way(z), z]; }).concat([[p.plan.way(12), 12.2]]),
  camera: { dist: 32, pitch: 0.4, yaw: PI + 0.36, x: 0, y: 1.6, z: -0.3 }, portrait: { dist: 24, pitch: 0.34, yaw: PI + 0.36 },

  plan(p) {
    const d = p.dice('way'), xs = [d.range(0, -1.5, 1.5)]; for (let k = 1; k <= TOP; k++) xs.push(clamp(xs[k - 1] + d.range(k, -1.1, 1.1), -3, 3));
    const way = (z) => { const u = (z - FOOT) / DEEP, k = clamp(floor(u), -1, TOP), on = (u - k) * DEEP, a = xs[max(0, k)], b = xs[min(TOP, k + 1)]; return lerp(a, b, clamp(on / (DEEP - STEPS * TREAD - 0.1))); };       // level part: slanting, stairs: straight
    const n = p.noise('bend'), a = d.range(20, 0, 9), out = d.range(21, 0.014, 0.026);
    const uphill = (x, z) => { const e = x - way(z), q = abs(e); return (z - FOOT - out * max(0, q - 1.5) ** 2 + 1.9 * n(x / 6.5 + a, z / 13) * step(1.4, 5, q)) / DEEP; };
    const rise = lerp(0.42, 0.62, p.hard), wide = lerp(0.6, 0.34, p.hard);         // of a wall; of the earth bank round a field
    const plot = (x, z, u) => { const k = floor(u), e = x - way(z), s = e < 0 ? -1 : 1, w = 5.4 + 1.6 * p.dice('plot', k * 2 + (s > 0 ? 1 : 0))(0), m = (abs(e) - 0.95) / w, i = floor(m); return { k, id: k * 16 + (s > 0 ? 8 : 0) + min(7, max(0, i)), edge: min((m - i) * w, (i + 1 - m) * w), e: abs(e) }; };
    const ends = Array.from({ length: (TOP + 1) * 2 }, (_, i) => 10.6 + 3 * p.dice('end', i)(0)), end = (x, u) => ends[clamp(floor(u), 0, TOP) * 2 + (x > 0 ? 1 : 0)];      // each step runs out at its own place
    // what grows there: decided once for each field
    const crop = (id) => { const c = p.dice('crop', id)(0); return c < 0.44 ? 'water' : c < 0.78 ? 'young' : 'ripe'; };
    return { xs, way, uphill, rise, wide, plot, crop, end, sky: p.hills('sky'), hills: p.hills('land') };
  },

  ground: {
    cell: 0.25,
    paints: [{ name: 'grass', colour: '#8aa650', real: { stuff: 'grass', colour: '#57603a', blades: 0.85, steep: 'mud wall' } }, { name: 'mud wall', colour: '#a06a42', vary: 0.12, real: { stuff: 'soil', colour: '#5e4d3c', blades: 0.4, bladeColour: '#5f7034' } }, { name: 'field edge', colour: '#9cb457', vary: 0.09, real: { stuff: 'grass', colour: '#5e6839', blades: 0.9 } }, { name: 'path', colour: '#e3bd86', vary: 0.07, real: { stuff: 'soil', colour: '#846c50' } }, { name: 'water', colour: '#9bd8ea', vary: 0.02, real: { stuff: 'soil', colour: '#746246', wet: 1.2 } }, { name: 'bright water', colour: '#c9eef2', vary: 0.02, real: { stuff: 'soil', colour: '#7e6b4c', wet: 1.2 } }, { name: 'green field', colour: '#6f9a4c', vary: 0.09, real: { stuff: 'soil', colour: '#4a4630', wet: 0.75, blades: 0.7, bladeColour: '#5a702c' } }, { name: 'ripe field', colour: '#cfa544', vary: 0.09, real: { stuff: 'soil', colour: '#665538', blades: 0.95, bladeColour: '#94803f' } }, { name: 'far hills', colour: '#7f9f58', real: { stuff: 'grass', colour: '#4f5d2f' } }],
    height(x, z, p) {
      const { uphill, rise, wide, plot, hills, way, end } = p.plan, u = uphill(x, z), k = clamp(floor(u), 0, TOP), f = (u - floor(u)) * DEEP; let h = k * rise;
      if (u < 0) h = 0.05 * hills(x / 5, z / 5) * p.hard * step(1, 3, abs(x - way(z)));
      else if (k < TOP) { const q = plot(x, z, u), bank = max(step(wide + 0.25, wide, f), step(wide / 2 + 0.25, wide / 2, q.edge)) * step(0.7, 1.1, q.e); h += lerp(-0.09 * step(0.75, 1.2, q.e), 0.1 * step(0.8, 1.2, q.e), bank); }
      else h += step(TOP + 0.5, TOP + 1.6, u) * 0.12 * hills(x / 4, z / 4) * p.hard * step(1, 3, abs(x - way(z)));
      h = lerp(h, clamp(u, 0, TOP + 1) * rise, step(end(x, u) - 0.2, end(x, u) + 1.7, abs(x)));                                                                    // at the sides the steps run out into a slope
      return h + step(17, 55, z) * 6 * (0.75 + 0.5 * hills(x / 15, z / 15)) - 7 * step(-16, -50, z) + step(16, 40, abs(x)) * step(-20, 10, z) * 3 * (0.7 + 0.6 * hills(x / 14, z / 14));
    },
    paint(x, z, h, slope, p) {
      const { uphill, wide, plot, crop, sky, way, end } = p.plan, e = abs(x - way(z)); if (e < 0.8) return 'path';
      const u = uphill(x, z), f = (u - floor(u)) * DEEP; if (u >= 0.7 && u < TOP + 0.6 && slope > 0.75 && abs(x) < end(x, u) + 0.9) return 'mud wall';
      if (u < 0 || u >= TOP || abs(x) > end(x, u) + 0.2) return 'grass'; const q = plot(x, z, u); if (f < wide + 0.12 || f > DEEP - 0.13 || q.edge < wide / 2 + 0.1) return 'field edge';
      const c = crop(q.id); return c === 'young' ? 'green field' : c === 'ripe' ? 'ripe field' : sky(x / 3.2 + z / 3, z / 5) > 0.02 ? 'bright water' : 'water';
    },
    far: () => 'far hills',
  },

  light: { sky: ['#ffdca0', '#f7d9b0', '#a9cfc4', '#6fb0ba'], hemi: ['#f3f1e4', '#a3904f', 1.9], sun: ['#ffd08a', 2.8, 268, 27], fog: ['#ffdca0', 18, 88] },
  // the new look (README): an hour after sunrise, mist still lying in the valley, the flooded fields full of sky
  real: {
    air: { sun: [268, 21], haze: 2.6, clouds: 0.4, skylight: 1.6, fog: [12, 150, 12], ground: '#6a6a3c', glow: 1 }, grass: { tall: 0.17 },
    stuff: { '#b5aa9c': 'rock', '#c9bda8': 'rock', [C.mustard]: 'wood' }, colours: { '#b5aa9c': '#7d766a', '#c9bda8': '#8a8273', [C.stone]: '#7a7468', [C.bark]: '#5a4a3b', [C.wood]: '#7a6650', [C.mustard]: '#806a50', '#c48d62': '#8a7459' },
  },
  weather: (p) => ({ count: Math.round(30 + 60 * p.rich), colour: '#fff3c4', size: [0.05, 0.05, 0.05], fall: 0.04, drift: 0.9, top: 4, low: 0.4, blink: 1.2, opacity: 0.9, real: { size: [0.012, 0.012, 0.012], opacity: 0.8 } }),         // midges in the sun. The mist is the fog, which starts close

  kinds: {
    hut: { r: 2.3, label: 'thatched hut', make(b) {
      const T = '#c99a4e'; b.box(3.6, 0.3, 3, C.stone, { solid: true }).box(3, 1.7, 2.4, '#d9b583', { at: [0, 0.3, 0.1], solid: true }); for (const x of [-1.52, 0, 1.52]) for (const z of [-1.12, 1.32]) b.box(0.13, 1.75, 0.13, C.bark, { at: [x, 0.3, z] });
      b.box(0.85, 1.45, 0.06, '#5a382d', { at: [0.55, 0.3, -1.12] }).box(0.7, 0.6, 0.06, '#ffd487', { at: [-0.72, 0.95, -1.12], glow: 0.9 }).box(0.05, 0.62, 0.08, C.bark, { at: [-0.72, 0.95, -1.13] }).box(0.7, 0.05, 0.08, C.bark, { at: [-0.72, 1.23, -1.13] });
      // thatch: two big slopes that hang over, and a cap on the ridge along x
      for (const s of [-1, 1]) b.box(4.3, 0.2, 2.35, s > 0 ? T : '#d8ab5e', { at: [0, 2.32, 0.1 + s * 0.92], lean: [s * 0.62, 0], solid: true }).box(4.36, 0.09, 0.3, '#a97c3a', { at: [0, 1.75, 0.1 + s * 1.83], lean: [s * 0.62, 0] });
      b.roof(2.1, 1.15, 3.7, '#d9b583', { at: [0, 2, 0.1], turn: PI / 2 }).box(4.5, 0.16, 0.5, '#a97c3a', { at: [0, 3.03, 0.1] }); for (let i = 0; i < 4; i++) b.box(0.1, 0.12, 0.62, C.bark, { at: [-1.7 + i * 1.13, 3.12, 0.1] });
      b.box(1.1, 0.14, 0.45, C.mustard, { at: [0.55, 0, -1.72], solid: true });
    }, real: { make(b, d) { // clay walls between posts, a thick roof of rice straw that sags a little, frayed at the eaves
      const T = '#7d6b4a', W = '#a08a69', P = '#54473a'; b.box(3.6, 0.3, 3, C.stone, { stuff: 'brick' }).box(3, 1.75, 2.4, W, { at: [0, 0.3, 0.1], stuff: 'plaster' }); for (const x of [-1.52, 0, 1.52]) for (const z of [-1.12, 1.32]) b.limb([[x, 0.28, z], [x + 0.02, 1.2, z], [x, 2.05, z]], 0.075, 0.065, P, { stuff: 'wood', sides: 8 }); for (const z of [-1.13, 1.33]) b.box(3.2, 0.12, 0.1, P, { at: [0, 1.88, z], stuff: 'wood' });
      gables(b, { x: 1.5, half: 1.5, y0: 1.9, y1: 3.0, colour: W, stuff: 'plaster' }); for (const x of [-1.52, 1.52]) for (const s of [-1, 1]) b.limb([[x, 1.95, 0.1 + s * 1.25], [x, 2.95, 0.1]], 0.045, 0.045, P, { stuff: 'wood', sides: 6 });
      roof(b, { w: 4.4, half: 1.95, y0: 1.62, y1: 3.0, thick: 0.3, colour: T, stuff: 'straw', soft: 1, sag: 0.1, mid: [0, 0.1], parts: 8 }); b.box(4.5, 0.18, 0.5, '#6a5a3e', { at: [0, 3.15, 0.1], top: [1, 0.35], stuff: 'straw' }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.limb([[-1.8 + i * 0.9, 3.45, 0.1 - s * 0.12], [-1.8 + i * 0.9, 3.1, 0.1 + s * 0.42]], 0.028, 0.024, P, { stuff: 'wood', sides: 5 });
      wisps(b, d, 44, (i) => { const s = i % 2 ? 1 : -1; return [-2.15 + 4.3 * (i + d(i + 100)) / 44, 1.82, 0.1 + s * 1.9, s > 0 ? 0 : PI, 2.25 + 0.3 * d(i + 150)]; }, { size: 0.24, colour: '#8a774f' });
      b.box(0.95, 1.52, 0.05, P, { at: [0.55, 0.3, -1.1], stuff: 'wood' }).box(0.8, 1.42, 0.06, '#5f4c3a', { at: [0.55, 0.3, -1.12], stuff: 'boards' }); pane(b, [-0.72, 0.95, -1.11], 0.72, 0.62, { turn: PI, frame: '#5a4a3b', on: 0.5, bars: 3, sill: '#5a4a3b' }); b.box(1.1, 0.14, 0.45, C.stone, { at: [0.55, 0, -1.72], stuff: 'rock' });
      for (let i = 0; i < 4; i++) b.limb([[-1.3 + i * 0.09, 0.3, 1.5 + 0.03 * i], [-1.35 + i * 0.12, 2.0, 1.4]], 0.02, 0.016, '#7f8046', { stuff: 'skin', sides: 5 });
    } } },
    old_tree: { r: 1.6, label: 'big tree', tints: ['#6f9a45', '#7fa84c', '#5f8f4a'], make(b, d) {
      b.post(0.5, 0.3, 2.5, C.bark, { sides: 8, solid: true, lean: [0, 0.06] }); for (let i = 0; i < 5; i++) b.post(0.17, 0.05, 0.9, C.bark, { at: [0.35 * sin(i * 1.26), -0.05, 0.35 * cos(i * 1.26)], lean: [1.1 * cos(i * 1.26), -1.1 * sin(i * 1.26)], sides: 5 });
      for (let i = 0; i < 4; i++) b.post(0.17, 0.08, 1.7, C.bark, { at: [-0.12, 2.2, 0], lean: [0.8 * cos(i * 1.57 + 0.4), -0.8 * sin(i * 1.57 + 0.4)], sides: 5 });
      for (let i = 0; i < 8; i++) { const a = i * 0.9, r = i ? (i % 2 ? 1.75 : 1.15) : 0; b.ball(d.range(i, 0.95, 1.3), 'tint', { at: [r * sin(a), 3.4 + (i ? 0.5 * d(i + 9) + (i % 2 ? 0 : 0.5) : 1.2), r * cos(a)], squash: [1.2, 0.72, 1.2], rough: 0.14, sway: 0.2 }); }
    }, real: { tints: ['#54682e', '#5f7234', '#4a5f2f'], make(b, d) { buttress(b, d, { r: 0.45, n: 7, high: 0.7, out: 0.85, colour: '#6a5b4b' }); broadleaf(b, d, { trunk: 0.4, fork: 2.3, bark: '#6a5b4b', cards: 38, size: 0.72, crown: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i * 0.9, r = i ? (i % 2 ? 1.75 : 1.15) : 0; return [r * sin(a), 3.4 + (i ? 0.5 * d(i + 9) + (i % 2 ? 0 : 0.5) : 1.2), r * cos(a), d.range(i, 0.9, 1.2)]; }) }); } } },
    bamboo: { r: 0.7, variants: 2, tints: ['#8fae5d', '#7fa04c', '#a5b860'], make(b, d) { for (let i = 0; i < 6; i++) { const a = i * 2.4, r = 0.32 * d(i), h = d.range(i + 9, 2.8, 4.3), x = r * sin(a), z = r * cos(a), l = [0.12 * cos(a), -0.12 * sin(a)]; b.post(0.05, 0.03, h, i % 2 ? '#b5b45a' : '#94a84c', { at: [x, 0, z], lean: l, sides: 5, solid: i < 2, sway: 0.12 }); for (let k = 0; k < 6; k++) { const y = h * (0.45 + 0.1 * k), t = k * 2.1 + i; b.sheet(0.22, 0.75, 'tint', { at: [x + y * 0.12 * sin(a), y, z + y * 0.12 * cos(a)], turn: t, lean: [1.25, 0], tip: 0, sway: 0.4 }); } } }, real: { far: true, tints: ['#66782f', '#5a6e2e', '#757f3a'], make: (b, d, v, far) => bamboo(b, d, { far }) } },
    rice: { r: 0, label: 'green rice', stage: 'small', variants: 2, tints: ['#8fc25a', '#a5cf62', '#7db355'], make: (b, d) => { for (let i = 0; i < 5; i++) b.sheet(0.07, d.range(i, 0.3, 0.5), 'tint', { at: [0.12 * (d(i + 5) - 0.5), 0, 0.12 * (d(i + 9) - 0.5)], turn: i * 1.26 + d(i + 20), lean: [0.34, 0], tip: 0, sway: 0.7 }); }, real: { tints: ['#4f652a', '#5a7030', '#475d28'], make: (b, d) => tuft(b, d, { n: 5, h: 0.48, w: 0.5, spread: 0.2, sway: 0.7 }) } },
    ripe_rice: { r: 0, label: 'ripe rice', stage: 'small', variants: 2, tints: ['#eac052', '#f3cf6a', '#d9ab42'], make: (b, d) => { for (let i = 0; i < 5; i++) b.sheet(0.08, d.range(i, 0.36, 0.55), 'tint', { at: [0.13 * (d(i + 5) - 0.5), 0, 0.13 * (d(i + 9) - 0.5)], turn: i * 1.26 + d(i + 20), lean: [0.42, 0], tip: 0.35, sway: 0.7 }); }, real: { tints: ['#978249', '#a18d54', '#867944'], make: (b, d) => { tuft(b, d, { leaf: 'wheat', n: 4, h: 0.58, w: 0.52, spread: 0.2, sway: 0.7 }); tuft(b, d, { n: 3, h: 0.46, w: 0.5, spread: 0.18, sway: 0.6 }); } } },
    seedling: { r: 0, stage: 'small', tints: ['#9fd062', '#b5d86f'], make: (b, d) => { for (let i = 0; i < 3; i++) b.sheet(0.05, d.range(i, 0.16, 0.26), 'tint', { turn: i * 2.1 + d(i + 5), lean: [0.3, 0], tip: 0, sway: 0.5 }); }, real: { tints: ['#6f8a30', '#7a9238'], make: (b, d) => tuft(b, d, { n: 2, h: 0.24, w: 0.13, spread: 0.02, sway: 0.5 }) } },
    scarecrow: { r: 0.4, tints: [C.coral, C.teal, C.mustard], make: (b) => b.post(0.04, 0.04, 1.75, C.bark, { sides: 5, solid: true }).box(1.5, 0.05, 0.05, C.bark, { at: [0, 1.22, 0] }).box(0.5, 0.62, 0.24, 'tint', { at: [0, 0.75, 0], top: [1.1, 1] }).box(0.4, 0.17, 0.17, 'tint', { at: [0.42, 1.16, 0] }).box(0.4, 0.17, 0.17, 'tint', { at: [-0.42, 1.16, 0] }).ball(0.17, '#e7cf9a', { at: [0, 1.56, 0], detail: 1 }).cone(0.42, 0.24, '#d8ab5e', { at: [0, 1.64, 0], sides: 10 }).sheet(0.16, 0.24, '#eac052', { at: [0.66, 1.0, 0], sway: 0.3 }).sheet(0.16, 0.24, '#eac052', { at: [-0.66, 1.0, 0], sway: 0.3 }).sheet(0.4, 0.3, '#eac052', { at: [0, 0.5, 0], sway: 0.1 }), real: { tints: ['#7a4031', '#3f5358', '#85713f'], make: (b, d) => scarecrow(b, d, 'tint') } },
    basket: { r: 0.35, loose: 2, tints: ['#d8ab5e', '#c08a48'], shadow: true, make: (b) => b.post(0.2, 0.3, 0.3, 'tint', { sides: 9, solid: true }).post(0.315, 0.315, 0.05, '#a97c3a', { at: [0, 0.27, 0], sides: 9 }).ball(0.25, '#f3d98f', { at: [0, 0.31, 0], squash: [1, 0.45, 1] }), real: { tints: ['#8f7748', '#7d6640'], make: (b, d) => { b.lathe([[0.19, 0], [0.205, 0.02], [0.285, 0.27], [0.3, 0.3], [0.285, 0.32], [0.265, 0.3]], 'tint', { sides: 20, stuff: 'cloth' }).lathe([[0.27, 0.27], [0.19, 0.345], [0.09, 0.385], [0, 0.4]], '#a08a55', { sides: 18, stuff: 'sand' }); for (const y of [0.05, 0.28]) b.lathe([[0.2 + 0.32 * y, y - 0.012], [0.217 + 0.32 * y, y], [0.2 + 0.32 * y, y + 0.012]], '#6a5636', { sides: 20, stuff: 'wood' }); } } },
    sheaf: { r: 0.4, label: 'bundle of straw', tints: ['#e2b85a', '#d9ab42'], make: (b) => { b.post(0.26, 0.11, 0.55, 'tint', { sides: 7, solid: true }).post(0.13, 0.13, 0.06, C.coral, { at: [0, 0.52, 0], sides: 7 }); for (let i = 0; i < 6; i++) b.sheet(0.12, 0.42, 'tint', { at: [0, 0.55, 0], turn: i * 1.05, lean: [0.45, 0], tip: 0.7, sway: 0.2 }); }, real: { tints: ['#a08a52', '#947e48'], make: (b, d) => { b.lathe([[0.27, 0], [0.22, 0.18], [0.12, 0.46], [0.105, 0.53], [0.14, 0.62]], 'tint', { sides: 12, stuff: 'straw' }).lathe([[0.112, 0.49], [0.125, 0.52], [0.112, 0.55]], '#6d5a38', { sides: 12, stuff: 'straw' }); for (let i = 0; i < 9; i++) b.card('wheat', 0.4, 0.46, 'tint', { at: [0, 0.48, 0], turn: i * 0.7, lean: [0.35 + 0.4 * d(i), 0], bend: 0.5, sway: 0.2, shade: 0.85 }); wisps(b, d, 7, (i) => [0.2 * sin(i * 0.9), 0.16, 0.2 * cos(i * 0.9), i * 0.9, 2.75], { size: 0.2 }); } } },
    buffalo: { r: 0.95, label: 'water buffalo', tints: ['#5f6470', '#6b6560', '#54585f'], make(b) {
      b.box(0.72, 0.62, 1.35, 'tint', { at: [0, 0.55, 0], top: [0.8, 0.94], solid: true }).box(0.62, 0.3, 0.5, 'tint', { at: [0, 1.05, 0.3], top: [0.6, 0.6] }).box(0.36, 0.4, 0.46, 'tint', { at: [0, 0.78, 0.86], lean: [0.25, 0] }).box(0.3, 0.24, 0.26, '#8f8a88', { at: [0, 0.68, 1.12], lean: [0.25, 0] });
      for (const s of [-1, 1]) { for (const z of [-0.5, 0.45]) b.box(0.2, 0.6, 0.22, 'tint', { at: [s * 0.24, 0, z], solid: true }); b.post(0.075, 0.055, 0.45, C.ink, { at: [s * 0.14, 1.12, 0.84], lean: [-0.25, -s * 1.25], sides: 5 }).post(0.055, 0.01, 0.42, C.ink, { at: [s * 0.55, 1.25, 0.74], lean: [-0.7, -s * 0.15], sides: 5 }).box(0.24, 0.05, 0.13, 'tint', { at: [s * 0.3, 1.05, 0.86] }).box(0.05, 0.05, 0.03, C.ink, { at: [s * 0.13, 1.03, 1.07] }); }
      b.post(0.03, 0.02, 0.6, C.ink, { at: [0, 0.55, -0.72], sides: 4 });
    }, real: { tints: ['#393532', '#423c37', '#33302e'], make: (b, d) => buffalo(b, d) } },
    water_wheel: { r: 0.4, label: 'water wheel', move: (t, o, m) => { m.tip = t * 0.7; if (o.y < 0.3) m.y = 1.32 * o.size; }, make(b) { // turns round its own middle, so it is placed 1.3 m up (and lifted that far when a hand puts it on the ground)
      const R = 1.15; b.post(0.09, 0.09, 1, C.ink, { at: [0.5, 0, 0], lean: [0, PI / 2], sides: 6 }); for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const a = i * TAU / 10; if (i % 2 === 0) b.box(0.06, R, 0.08, C.wood, { at: [s * 0.28, 0, 0], lean: [a, 0] }); b.box(0.07, 0.12, 2 * R * sin(PI / 10) + 0.05, C.bark, { at: [s * 0.28, R * cos(a + PI / 10) - 0.06 * cos(a + PI / 10), R * sin(a + PI / 10) - 0.06 * sin(a + PI / 10)], lean: [a + PI / 10, 0] }); }
      for (let i = 0; i < 10; i++) { const a = i * TAU / 10; b.box(0.62, 0.34, 0.045, i % 2 ? '#c48d62' : C.wood, { at: [0, (R - 0.18) * cos(a), (R - 0.18) * sin(a)], lean: [a, 0] }); }
    } },
    wheel_stand: { r: 0.9, label: 'wheel stand', make: (b) => { for (const s of [-1, 1]) for (const z of [-1, 1]) b.box(0.12, 1.5, 0.12, C.bark, { at: [s * 0.55, -0.05, z * 0.42], lean: [-z * 0.28, 0], solid: true }); b.box(0.4, 0.08, 2.1, C.wood, { at: [0, 2.42, 1.15] }).box(0.05, 0.2, 2.1, C.bark, { at: [0.2, 2.42, 1.15] }).box(0.05, 0.2, 2.1, C.bark, { at: [-0.2, 2.42, 1.15] }).box(0.36, 0.05, 2.14, '#8fd6dc', { at: [0, 2.5, 1.13], glow: 0.4 }).box(0.34, 1.3, 0.05, '#c4eef0', { at: [0, 1.25, 0.08], glow: 0.4 }).box(0.12, 2.5, 0.12, C.bark, { at: [0.28, 0, 1.95], solid: true }).box(0.12, 2.5, 0.12, C.bark, { at: [-0.28, 0, 1.95], solid: true }).box(1, 0.12, 2, '#8fd6dc', { at: [0, -0.02, -0.1], glow: 0.2 }); }, real: { stuff: { '#8fd6dc': 'plastic', '#c4eef0': 'plastic' }, colours: { '#8fd6dc': '#2f3a34', '#c4eef0': '#8fa3a5' } } },
    spout: { r: 0, label: 'bamboo spout', move: (t, o, m) => { const k = (t * 0.22 + o.dice) % 1; m.tip = k < 0.8 ? -0.35 + 0.1 * k : k < 0.86 ? lerp(-0.27, 0.42, (k - 0.8) / 0.06) : lerp(0.42, -0.35, min(1, (k - 0.86) / 0.1)); if (o.y < 0.3) m.y = 0.74 * o.size; }, make: (b) => b.post(0.07, 0.07, 1, '#a5b85a', { at: [0, 0, -0.45], lean: [PI / 2, 0], sides: 7 }).post(0.078, 0.078, 0.05, '#7f9440', { at: [0, 0, -0.1], lean: [PI / 2, 0], sides: 7 }).post(0.078, 0.078, 0.05, '#7f9440', { at: [0, 0, 0.3], lean: [PI / 2, 0], sides: 7 }), real: { stuff: 'skin', colours: { '#a5b85a': '#7f8046', '#7f9440': '#5f6636' } } },
    basin: { r: 0.55, label: 'stone basin', make: (b) => { b.post(0.42, 0.5, 0.34, C.stone, { at: [0, 0, 0.42], sides: 8, solid: true }).post(0.4, 0.4, 0.03, '#8fd6dc', { at: [0, 0.33, 0.42], sides: 8, glow: 0.3 }); for (const s of [-1, 1]) b.post(0.035, 0.035, 0.78, '#94a84c', { at: [s * 0.14, 0, 0], sides: 5 }); b.post(0.045, 0.045, 1.05, '#94a84c', { at: [0, 0, -0.75], sides: 5 }).post(0.05, 0.05, 0.5, '#a5b85a', { at: [0, 0.98, -0.78], lean: [1.75, 0], sides: 6 }); for (const [x, z] of [[-0.5, 0.75], [0.45, 0.85], [0.62, 0.2]]) b.ball(0.16, '#8f8a88', { at: [x, 0.05, z], squash: [1.1, 0.7, 1], rough: 0.2 }); }, real: { top: 'patchy', stuff: { '#8fd6dc': 'plastic', '#94a84c': 'skin', '#a5b85a': 'skin', '#8f8a88': 'rock', [C.stone]: 'rock' }, colours: { '#8fd6dc': '#20281f', '#94a84c': '#727840', '#a5b85a': '#7f8046', '#8f8a88': '#6a675f' } } },
    lantern: { r: 0.35, label: 'stone lantern', make: (b) => b.box(0.46, 0.14, 0.46, C.stone, { solid: true }).post(0.1, 0.09, 0.5, '#b5aa9c', { at: [0, 0.14, 0], sides: 6, solid: true }).box(0.4, 0.08, 0.4, C.stone, { at: [0, 0.64, 0] }).box(0.24, 0.2, 0.24, '#ffd487', { at: [0, 0.72, 0], glow: 1 }).post(0.4, 0.1, 0.18, C.stone, { at: [0, 0.92, 0], sides: 4, turn: PI / 4, solid: true }).ball(0.07, C.stone, { at: [0, 1.13, 0] }), real: { top: 'patchy', stuff: 'rock', colours: { '#b5aa9c': '#75705f', [C.stone]: '#7a7466' } } },
    egret: { r: 0.2, label: 'white heron', stage: 'small', shadow: true, make: (b) => { b.ball(0.17, '#ffffff', { at: [0, 0.52, 0], squash: [0.75, 0.75, 1.4] }).post(0.05, 0.035, 0.36, '#ffffff', { at: [0, 0.58, 0.16], lean: [0.2, 0], sides: 5 }).ball(0.065, '#ffffff', { at: [0, 0.97, 0.25], squash: [0.8, 0.8, 1.2] }).cone(0.022, 0.2, C.mustard, { at: [0, 0.96, 0.31], lean: [1.6, 0], sides: 4 }); for (const s of [-1, 1]) b.post(0.012, 0.012, 0.44, C.ink, { at: [s * 0.05, 0, 0], sides: 3 }); }, real: { make: (b) => egret(b) } },
    peak: { r: 0, hand: false, variants: 3, shadow: false, tints: ['#86a878', '#7fa58a', '#94ad72'], make: (b, d) => b.ball(1, 'tint', { at: [0, 0, 0], squash: [0.62, 1.5, 0.6], detail: 1, rough: 0.13 }).ball(0.7, 'tint', { at: [0.72, -0.15, 0.2], squash: [0.7, 1.4, 0.7], detail: 1, rough: 0.13 }), real: { stuff: 'rock', pure: true, make: (b, d) => karst(b, d) } },
    bush: wild.bush({ cards: 24 }), grass: wild.grass(),
  },

  scatter: [
    { kind: 'bamboo', step: 2.6, min: 0.12, most: 0.7, size: [0.8, 1.15], where: (x, z, p) => { const u = p.plan.uphill(x, z), e = abs(x - p.plan.way(z)); return u > TOP + 0.5 && z > 12 && e > 1.8 ? 1 : u < -0.3 && e > 4 && z > -13 ? 0.5 : 0; } },
    { kind: 'bamboo', name: 'far', reach: 40, step: 5.4, min: 0.25, most: 0.5, size: [1.1, 1.7], where: (x, z) => (max(abs(x), z) > 17 && z > -16 ? 0.8 : 0) },
    { kind: 'bush', step: 1.5, min: 0.5, most: 0.95, size: [0.8, 1.9], sink: 0.1, where: (x, z, p) => (p.plan.uphill(x, z) > -0.4 && abs(x) > p.plan.end(x, p.plan.uphill(x, z)) + 0.6 ? 0.8 : 0) },
    { kind: 'bush', name: 'farbush', reach: 42, step: 3.6, min: 0.35, most: 0.6, size: [1.4, 3.4], sink: 0.15, where: (x, z) => (max(abs(x), z) > 16.5 && z > -14 ? 0.8 : 0) },
    { kind: 'sheaf', step: 1.8, min: 0.02, most: 0.6, where: (x, z, p) => (field(x, z, p, 0.6) === 'ripe' ? 0.5 : p.plan.uphill(x, z) > TOP + 0.5 && abs(x - p.plan.way(z)) > 1.6 ? 0.35 : 0) },
    { kind: 'rice', step: 0.52, min: 0.35, most: 0.95, size: [0.8, 1.25], where: (x, z, p) => (field(x, z, p, 0.16) === 'young' ? 1 : 0) },
    { kind: 'ripe_rice', step: 0.52, min: 0.35, most: 0.95, size: [0.8, 1.2], where: (x, z, p) => (field(x, z, p, 0.16) === 'ripe' ? 1 : 0) },
    { kind: 'seedling', step: 0.7, min: 0.1, most: 0.85, size: [0.8, 1.3], where: (x, z, p) => (field(x, z, p, 0.3) === 'water' ? 0.75 : 0) },
    { kind: 'egret', step: 3.4, min: 0.03, most: 0.35, size: [0.9, 1.2], where: (x, z, p) => (field(x, z, p, 0.4) === 'water' ? 1 : 0) },
    { kind: 'grass', step: 0.95, min: 0.05, most: 0.6, size: [0.8, 1.5], where: (x, z, p) => (p.on(x, z) === 'grass' ? 1 : 0) },
  ],

  pieces(p, put) {
    const { xs, way, rise, uphill, plot, crop } = p.plan, d = p.dice('spots');
    for (let k = 0; k <= TOP; k++) { if (!k) continue; const z = FOOT + k * DEEP, x = xs[k]; // the stair path: four steps in front of every wall
      for (let i = 0; i < STEPS; i++) put(`step/${k}/${i}`, 'box', { x, z: z - (STEPS - i - 0.5) * TREAD, y: (k - 1) * rise - p.H(x, z - (STEPS - i - 0.5) * TREAD), s: [1.5, rise * (i + 1) / STEPS, TREAD], colour: i % 2 ? '#b5aa9c' : '#c9bda8' }); }
    const top = FOOT + TOP * DEEP, side = d(0) > 0.5 ? 1 : -1, hx = xs[TOP] + side * 4.4;
    put('hut', 'hut', { x: hx, z: 13.2 - 0.3, y: -0.05, turn: side * 0.3, on: [hx, 12] }); put('tree', 'old_tree', { x: xs[TOP] - side * 4.6, z: 12.9, turn: d.range(1, 0, 6), size: 1.1 });
    put('lantern', 'lantern', { x: xs[TOP] + side * 1.35, z: top + 0.75, need: 0.1 }); put('lantern/low', 'lantern', { x: way(-11.6) - side * 1.6, z: -11.5, need: 0.4 });
    // animals and tools: each looks for the middle of a field, on the levels where the eye finds them first
    const spot = (n, want, k, s) => { for (let i = 0; i < 24; i++) { const x = way(FOOT + k * DEEP) + s * d.range(n + i, 2.4, 9), z = FOOT + (k + d.range(n + 40 + i, 0.3, 0.75)) * DEEP, u = uphill(x, z + 0), q = plot(x, z, u); if (abs(x) < 14 && q.k < TOP && q.k > 0 && field(x, z, p, 1.35 - p.plan.wide) && (i > 14 || crop(q.id) === want)) return { x, z }; } return { x: s * 5, z: FOOT + (k + 0.55) * DEEP }; };
    put('scarecrow', 'scarecrow', { ...spot(100, 'ripe', 2, side), turn: PI + d.range(2, -0.5, 0.5) }); put('scarecrow/2', 'scarecrow', { ...spot(200, 'young', 4, -side), turn: PI + d.range(3, -0.5, 0.5), need: 0.55 });
    put('buffalo', 'buffalo', { ...spot(300, 'water', 1, -side), turn: d.range(4, 0, 6.3) }); put('buffalo/2', 'buffalo', { ...spot(400, 'water', 3, side), turn: d.range(5, 0, 6.3), need: 0.65, size: 0.8 });
    const wx = xs[TOP] - side * 9.6, wz = 9.4, wy = p.H(wx, wz); put('wheel', 'water_wheel', { x: wx, z: wz, y: 1.32, turn: 0 }); put('wheelstand', 'wheel_stand', { x: wx, z: wz, y: wy - p.H(wx, wz) });
    const bx = way(-11.5) + side * 1.9; put('basin', 'basin', { x: bx, z: -11.3, turn: PI }); put('spout', 'spout', { x: bx, z: -11.3, y: 0.74, turn: PI });
    for (let i = 0; i < 6; i++) { const z = [-11.9, 11.2, 11.9, 11.4, -12.4, 12.3][i], s = i % 2 ? side : -side; put('basket/' + i, 'basket', { x: way(z) + s * [2.6, 1.7, 1.6, 2.5, 3.1, 2.5][i], z, y: 0.01, need: [0, 0.1, 0.3, 0.45, 0.6, 0.8][i] }); }
    [[-34, 60, 15], [-12, 78, 19], [14, 70, 14], [36, 58, 18], [-58, 34, 14], [60, 30, 15]].forEach(([x, z, s], i) => { const X = x + d.range(60 + i, -6, 6); put('peak/' + i, 'peak', { x: X, z, y: 2 - p.H(X, z), size: s * d.range(70 + i, 0.8, 1.2), turn: d.range(80 + i, 0, 6) }); });
  },
};
/** what grows here, or null within `rim` metres of a wall, bank or path */
function field(x, z, p, rim) { const { uphill, plot, crop, wide, end } = p.plan, u = uphill(x, z), f = (u - floor(u)) * DEEP; if (u < 0 || u >= TOP || abs(x) > end(x, u) - 0.2 || f < wide + 0.1 + rim || f > DEEP - 0.1 - rim) return null; const q = plot(x, z, u); return q.e > 1.15 + rim && q.edge > wide / 2 + rim ? crop(q.id) : null; }
