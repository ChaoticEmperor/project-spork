// Night market in the rain: a street between house fronts, two rows of stalls, a glowing arch, lanterns on strings.
// Only three real lamps. Everything else shines by itself (`glow`), and the "reflections" are faint glowing shapes on the wet ground.
import { C, hypot, lerp, step, abs, sin, cos, PI, max, min, round, floor, clamp } from '../kit.js';

const KERB = 4.4, FRONT = 6.6;                                // where the pavement starts and where the houses start (metres from the middle)
const DARK = '#1a2130', WARM = '#ffc46b';
const way = (p) => lerp(3, 1.4, p.hard);                      // free width between the stalls
const NEON = [C.coral, '#58d6d0', C.mustard, '#ff8fb0'];

/** a window: frame and pane. lit = it shines */
const pane = (b, x, y, z, w, h, lit, frame = DARK) => b.box(w + 0.14, h + 0.14, 0.06, frame, { at: [x, y - 0.07, z] }).box(w, h, 0.05, lit || '#22384a', { at: [x, y, z + 0.03], glow: lit ? 0.95 : 0.12, stuff: 'room' }).box(0.05, h, 0.03, frame, { at: [x, y, z + 0.06] }).box(w, 0.05, 0.03, frame, { at: [x, y + h * 0.55, z + 0.06] });
/** striped cloth, a little steeper than it looks, w wide */
const awning = (b, w, d, y, z, n, other = C.cream, tilt = 0.3) => { for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n, c = i % 2 ? other : 'tint'; b.box(w / n, 0.05, d, c, { at: [x, y, z], lean: [tilt, 0], glow: 0.16 }).box(w / n, 0.2, 0.03, c, { at: [x, y - sin(tilt) * d / 2 - 0.18, z + cos(tilt) * d / 2], top: [1, 1], glow: 0.16 }); } };

export default {
  id: 'market', version: 1, start: [0, -13, 0], camera: { dist: 34, pitch: 0.74, yaw: PI + 0.14, y: 1, z: 0 }, portrait: { dist: 21, pitch: 0.12, yaw: PI + 0.07, y: 2.6 },
  // down the middle, then up the kerb at the far end
  route: () => [[0, -9], [0, -5], [0, 0], [0, 4], [0, 8], [0, 13.2], [3.4, 13.3], [5.4, 13.3]],

  plan(p) {
    const d = p.dice('stalls');
    // sixteen places for stalls, 3 m apart. `need`: from which richness each one is there; three always are
    const spots = []; for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1, e = p.dice('stall', i); spots.push({ i, side, z: -6.6 + (i >> 1) * 2.42 + (side > 0 ? 0.5 : 0), v: e.int(0, 0, 3), key: e(1) }); }
    const order = [...spots].sort((a, b) => a.key - b.key); order.forEach((s, k) => { s.need = k < 3 ? 0 : (k - 2) / 14; });
    return { spots, order, wet: p.hills('puddle'), slab: p.cells('stones'), hue: d.int(0, 0, 3) };
  },

  ground: {
    cell: 0.25,
    paints: [{ name: 'wet street', colour: '#415266', vary: 0.12, real: { stuff: 'asphalt', colour: '#4a4b4e', wet: 0.62 } }, { name: 'joint', colour: '#334255', real: { stuff: 'asphalt', colour: '#444548', wet: 0.66 } }, { name: 'puddle', colour: '#2a6078', vary: 0.03, grip: 0.6, real: { stuff: 'asphalt', colour: '#3a3b3e', wet: 1 } }, { name: 'drain', colour: '#1c232f', real: { stuff: 'concrete', colour: '#45474a', wet: 0.7 } }, { name: 'yard', colour: '#26303c', real: { stuff: 'concrete', colour: '#5c5e60', wet: 0.45 } }, { name: 'painted line', colour: C.mustard, real: { stuff: 'asphalt', colour: '#a8843a', wet: 0.5 } }],
    height: () => 0,
    paint(x, z, h, s, p) {
      if (abs(x) > FRONT) return 'yard'; const n = p.plan.wet(x / 2.4, z / 3.4), more = lerp(0.62, 0.3, p.rich); if (abs(x) > KERB - 0.3) return 'drain'; if (n > more) return 'puddle';
      return p.plan.slab(x / 0.9, z / 0.9).edge < 0.07 ? 'joint' : 'wet street';
    },
    far: (x, z) => (abs(x) < KERB ? 'wet street' : 'yard'),
  },

  light: (p) => ({
    sky: ['#1b2938', '#17283a', '#12202f', '#0c1622'], hemi: ['#8fb9d4', '#4a4258', 3.5], sun: ['#9fd0e0', 1.2, 205, 52], fog: ['#1b2938', 14, 62], stars: 0,
    lamps: p.plan.order.slice(0, 3).map((s) => ({ x: s.side * 1.6, y: 2.1, z: s.z, colour: WARM, power: 22, range: 10 })),
  }),
  // the new look (README): a night after hours of rain. `mirror` draws the street a second time, upside down and small, for the wet ground to look into
  real: {
    air: { sun: [205, 52], own: 1, sky: ['#5a4636', '#33302f', '#23262b', '#1a1e24'], light: 0.25, sunlight: 0.5, sunColour: '#9fb8d8', clouds: 0, fog: [9, 58, 20], ground: '#3a3f4a', lamp: 0.16, glow: 1.5, rooms: 1.1, spill: 7 }, wet: 0.8, rain: 1, mirror: true,
    stuff: { [DARK]: 'metal', '#2b3040': 'roof', '#4d5a6a': 'metal', '#5c6a7a': 'metal', [C.bark]: 'wood', '#8a5a44': 'boards', [C.cream]: 'cloth', [C.ink]: 'metal', '#6a3f46': 'cloth', [C.coral]: 'painted', [C.teal]: 'painted', [C.brick]: 'painted', [C.deep]: 'painted', [C.stone]: 'metal' }, colours: { [DARK]: '#23262b', '#8a5a44': '#6f5540', '#5c6a7a': '#5a6068', '#4d5a6a': '#4b5158' },
  },
  weather: (p) => [{ count: round(lerp(120, 760, p.rich)), colour: '#a9cfe0', size: [0.014, 0.55, 0.014], real: { thin: true, count: round(lerp(500, 1600, p.rich)), size: [0.006, 0.4], colour: '#8d9aa6', opacity: 0.3 }, fall: 10, drift: 0.1, top: 10, opacity: 0.4 }],

  kinds: {
    house: { r: 0, stage: 'big', shadow: false, real: { stuff: { tint: 'plaster', [C.coral]: 'cloth', [C.teal]: 'cloth', [C.mustard]: 'cloth', [C.brick]: 'cloth' }, tints: ['#77716a', '#7a5a4c', '#6b7270', '#85765f', '#5f6470'] }, variants: 4, label: 'house front', tints: ['#3c4f66', '#5a4152', '#35595e', '#63504a', '#474a68'], make(b, d, v) { // 5 m wide, 3 m deep, the front looks at +z
      const h = [6.2, 7.6, 5.4, 8.4][v], n = round((h - 3) / 2), lit = (k) => d(k) < 0.55 && ['#ffd27a', '#ffe3a4', '#f7a95c'][d.int(k + 50, 0, 2)], neon = NEON[v];
      b.box(5, h, 3, 'tint', { at: [0, 0, -1.5], solid: true }).box(5.1, 0.18, 0.3, DARK, { at: [0, 2.72, 0.05] }).box(5.1, 0.25, 3.2, DARK, { at: [0, h, -1.5] });
      if (v === 1 || v === 2) b.roof(3.6, 1.2, 5.2, '#2b3040', { at: [0, h + 0.2, -1.5], turn: PI / 2 }); else b.box(0.9, 0.9, 0.9, '#2b3040', { at: [1.2, h + 0.2, -1.6] }).post(0.03, 0.03, 1.8, C.stone, { at: [-1.4, h + 0.2, -0.8], sides: 4 });
      // the shop below: a shutter or a shining window, a door, a cloth roof
      const open = d(3) < 0.7, s = v % 2 ? 1 : -1; if (open) b.box(2.5, 1.75, 0.05, '#ffc978', { at: [s * 0.95, 0.5, 0.02], glow: 0.8, stuff: 'room' }).box(2.5, 0.1, 0.1, DARK, { at: [s * 0.95, 1.3, 0.05] }).box(0.1, 1.75, 0.1, DARK, { at: [s * 0.95, 0.5, 0.05] }).box(2.7, 0.5, 0.12, DARK, { at: [s * 0.95, 0, 0.04] }); else for (let i = 0; i < 7; i++) b.box(2.5, 0.27, 0.06, i % 2 ? '#4d5a6a' : '#5c6a7a', { at: [s * 0.95, 0.15 + i * 0.3, 0.02], lean: [0.12, 0] });
      b.box(1.0, 2.15, 0.08, DARK, { at: [-s * 1.55, 0.1, 0] }).box(0.8, 2.0, 0.08, [C.coral, C.teal, C.brick, C.deep][v], { at: [-s * 1.55, 0.1, 0.03] }).box(0.3, 0.5, 0.05, '#ffd27a', { at: [-s * 1.55, 1.35, 0.07], glow: 0.9 });
      for (let i = 0; i < 6; i++) b.box(0.47, 0.05, 0.95, i % 2 ? C.cream : [C.coral, C.teal, C.mustard, C.brick][v], { at: [s * 0.95 - 1.18 + i * 0.47, 2.45, 0.45], lean: [0.32, 0], glow: 0.1 });
      for (let k = 0; k < n; k++) for (const x of [-1.6, 0, 1.6]) { const y = 3.35 + k * 1.95; pane(b, x, y, 0, 0.8, 1.05, lit(10 + k * 3 + x)); if (d(30 + k * 3 + x) > 0.6) b.box(1.15, 0.08, 0.45, DARK, { at: [x, y - 0.2, 0.22] }).box(1.15, 0.4, 0.04, '#5c6a7a', { at: [x, y - 0.15, 0.43] }); }
      // a shop sign that sticks out: a glowing bar with dark shapes that look like letters
      b.box(0.14, 1.9, 0.62, DARK, { at: [-s * 0.55, 3.0, 0.42] }).box(0.18, 1.74, 0.46, neon, { at: [-s * 0.55, 3.08, 0.42], glow: 1 }); for (let i = 0; i < 4; i++) b.box(0.2, 0.2, i % 2 ? 0.1 : 0.26, DARK, { at: [-s * 0.55, 3.2 + i * 0.4, 0.42 + (i % 2) * 0.05] });
    } },
    arch: { r: 0, stage: 'big', make(b) { // the landmark, 9 m wide
      for (const s of [-1, 1]) { b.box(0.62, 0.5, 0.62, C.slate, { at: [s * 3.9, 0, 0], solid: true }).post(0.2, 0.17, 4.6, C.coral, { at: [s * 3.9, 0.4, 0], sides: 8, solid: true }); for (let i = 0; i < 5; i++) b.post(0.225, 0.225, 0.09, C.mustard, { at: [s * 3.9, 1.0 + i * 0.8, 0], sides: 8, glow: 0.9 }); b.ball(0.32, C.coral, { at: [s * 3.9, 3.35, 0.5], squash: [1, 1.15, 1], detail: 1, glow: 0.95 }); }
      b.box(8.4, 0.22, 0.3, C.brick, { at: [0, 4.0, 0] }).box(8.4, 0.2, 0.34, C.brick, { at: [0, 5.45, 0] }).box(6.9, 1.2, 0.22, '#2a1a2a', { at: [0, 4.22, 0] }).box(9.6, 0.16, 0.9, C.teal, { at: [0, 5.65, 0], glow: 0.2 });
      for (const s of [-1, 1]) b.box(1.5, 0.14, 0.9, C.teal, { at: [s * 4.95, 5.74, 0], lean: [0, s * 0.4], glow: 0.2 }).box(3.4, 0.14, 0.7, C.teal, { at: [s * 1.6, 6.05, 0], lean: [0, -s * 0.2], glow: 0.2 });
      for (let i = 0; i < 23; i++) for (const y of [4.07, 5.52]) b.box(0.13, 0.13, 0.1, i % 2 ? C.cream : C.mustard, { at: [-3.85 + i * 0.35, y, -0.2], glow: 1 }); b.ball(0.3, C.mustard, { at: [0, 6.75, 0], detail: 1, glow: 1 });
    } },
    stall: { r: 1.2, real: { stuff: { tint: 'cloth', [C.sand]: 'boards', '#a8456a': 'skin', '#8fae5d': 'skin', '#e8a13a': 'skin', [C.coral]: 'skin' } }, variants: 4, tints: [C.coral, C.teal, C.mustard, '#4f9f8a', C.brick], make(b, d, v) { // 2.2 m wide, the open side looks at +z
      for (const x of [-1.02, 1.02]) { b.box(0.08, 2.15, 0.08, C.bark, { at: [x, 0, 0.55], solid: true }).box(0.08, 2.6, 0.08, C.bark, { at: [x, 0, -0.55], solid: true }); }
      b.box(2.1, 0.78, 0.72, '#8a5a44', { at: [0, 0, 0.18], solid: true }).box(2.24, 0.07, 0.86, C.wood, { at: [0, 0.78, 0.18], solid: true }).box(2.1, 0.5, 0.03, 'tint', { at: [0, 0.16, 0.555] }).box(2.06, 1.3, 0.04, '#6a3f46', { at: [0, 1.1, -0.57] });
      awning(b, 2.5, 1.6, 2.32, 0.06, 7); b.box(2.3, 0.05, 0.05, C.bark, { at: [0, 1.98, 0.5] }); for (const x of [-0.6, 0.6]) b.ball(0.12, '#ffe6a8', { at: [x, 1.86, 0.45], glow: 1 });
      const heap = (x, z, c, k) => { b.box(0.46, 0.14, 0.42, C.sand, { at: [x, 0.85, z] }); for (let i = 0; i < 5; i++) b.ball(0.1, c, { at: [x + (i % 3 - 1) * 0.13, 1.02 + (i > 2 ? 0.1 : 0), z + (i % 2 ? 0.1 : -0.06)], glow: 0.18 }); };
      if (v === 0) [[-0.75, C.coral], [-0.25, '#e8a13a'], [0.25, '#8fae5d'], [0.75, '#a8456a']].forEach(([x, c]) => heap(x, 0.25, c));       // fruit
      if (v === 1) { for (const x of [-0.6, 0.35]) b.post(0.26, 0.3, 0.3, C.slate, { at: [x, 0.85, 0.2], sides: 9 }).post(0.27, 0.27, 0.03, '#f7a95c', { at: [x, 1.13, 0.2], sides: 9, glow: 0.6 }); for (let i = 0; i < 4; i++) b.post(0.09, 0.13, 0.1, C.cream, { at: [0.85, 0.85 + i * 0.07, 0.2], sides: 7 }); b.box(0.5, 0.3, 0.03, C.cream, { at: [0, 1.6, -0.53], glow: 0.4 }); }        // soup
      if (v === 2) { b.box(1.9, 0.1, 0.6, C.ice, { at: [0, 0.85, 0.2], glow: 0.35 }); for (let i = 0; i < 6; i++) b.box(0.12, 0.07, 0.42, i % 2 ? '#e79a78' : C.aqua, { at: [-0.75 + i * 0.3, 0.95, 0.2], turn: 0.25, top: [0.4, 1] }); }        // fish on ice
      if (v === 3) { for (let i = 0; i < 6; i++) b.box(0.26, 0.55, 0.06, [C.coral, C.mustard, C.aqua, C.cream, '#ff8fb0', '#8fae5d'][i], { at: [-0.8 + i * 0.32, 1.35, -0.5], glow: 0.25 }); for (let i = 0; i < 5; i++) b.ball(0.13, [C.mustard, C.coral, C.aqua, '#ff8fb0', C.cream][i], { at: [-0.7 + i * 0.36, 0.98, 0.25], glow: 0.7 }); }        // toys and small lanterns
    } },
    lanterns: { r: 0, stage: 'light', shadow: false, block: false, variants: 2, label: 'string of lanterns', make(b, d, v) { // hangs over the street from house to house and swings about its own ends
      const n = 8, W = 11.6, sag = (x) => -0.9 * (1 - (2 * x / W) ** 2); for (let i = 0; i < n; i++) { const a = -W / 2 + i * W / n, c = a + W / n, k = Math.atan2(sag(c) - sag(a), W / n); b.box(hypot(W / n, sag(c) - sag(a)), 0.025, 0.025, C.ink, { at: [(a + c) / 2, (sag(a) + sag(c)) / 2, 0], lean: [0, k] }); }
      for (let i = 1; i < n; i++) { const x = -W / 2 + i * W / n, y = sag(x), c = [C.coral, C.mustard, C.coral, C.cream, '#ff8a4c'][(i + v * 2) % 5]; b.box(0.02, 0.16, 0.02, C.ink, { at: [x, y - 0.16, 0] }).post(0.12, 0.2, 0.15, c, { at: [x, y - 0.5, 0], sides: 6, glow: 1 }).post(0.2, 0.12, 0.15, c, { at: [x, y - 0.35, 0], sides: 6, glow: 1 }).box(0.13, 0.05, 0.13, C.ink, { at: [x, y - 0.2, 0] }).box(0.03, 0.18, 0.03, C.mustard, { at: [x, y - 0.68, 0], glow: 0.7 }); }
    }, move: (t, o, m, w = 0.5) => { m.tip = 0.12 * w + (0.04 + 0.2 * w) * sin(t * 1.1 + o.z) + 0.11 * w * sin(t * 2.3 + o.z * 2); },
      real: { make(b, d, v) { const W = 11.6, n = 8, sag = (x) => -0.9 * (1 - (2 * x / W) ** 2); b.limb(Array.from({ length: 17 }, (_, i) => { const x = -W / 2 + i * W / 16; return [x, sag(x), 0]; }), 0.012, 0.012, '#1c1a1e', { sides: 4, stuff: 'plastic' });
        for (let i = 1; i < n; i++) { const x = -W / 2 + i * W / n, y = sag(x), c = ['#d8452c', '#f0a030', '#d8452c', '#ffe2b0', '#f07038'][(i + v * 2) % 5]; b.box(0.012, 0.18, 0.012, '#1c1a1e', { at: [x, y - 0.17, 0], stuff: 'plastic' }); b.lathe(Array.from({ length: 9 }, (_, k) => { const a = -1.1 + k * 2.2 / 8; return [(k % 2 ? 0.2 : 0.211) * cos(a), 0.2 * sin(a)]; }), c, { at: [x, y - 0.35, 0], sides: 10, glow: 0.92 }); b.post(0.1, 0.1, 0.035, '#2a2020', { at: [x, y - 0.185, 0], sides: 6 }).post(0.1, 0.1, 0.035, '#2a2020', { at: [x, y - 0.545, 0], sides: 6 }).box(0.04, 0.17, 0.04, '#9c3320', { at: [x, y - 0.71, 0], stuff: 'cloth' }); }
      } } },
    shine: { unit: true, r: 0, real: { hide: true }, stage: 'light', shadow: false, block: false, clear: 0.87, label: 'wet shine', fresh: [0.9, 1, 3], tints: [WARM], make(b) { for (const [k, y] of [[1, 0.012], [0.86, 0.014], [0.7, 0.016], [0.52, 0.018], [0.32, 0.02]]) { const T = [], n = 10; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, c = (i + 1) / n * 2 * PI; T.push(0, y, 0, k * 0.5 * sin(a), y, k * 0.5 * cos(a), k * 0.5 * sin(c), y, k * 0.5 * cos(c)); } b.tris(T, 'tint', { glow: 1 }); } } },
    pavement: { unit: true, r: 0, real: { stuff: 'tiles' }, block: false, shadow: false, stage: 'paths', fresh: [2, 0.14, 2], make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    barrel: { r: 0.32, real: { stuff: { tint: 'metal' } }, stage: 'small', shadow: true, loose: 9, tints: ['#8a5a44', C.teal, C.brick], make: (b) => b.post(0.23, 0.28, 0.38, 'tint', { sides: 9, solid: true }).post(0.28, 0.23, 0.38, 'tint', { at: [0, 0.38, 0], sides: 9, solid: true }).post(0.285, 0.285, 0.06, C.slate, { at: [0, 0.35, 0], sides: 9 }).post(0.2, 0.2, 0.01, C.deep, { at: [0, 0.76, 0], sides: 9 }) },
    basket: { r: 0.3, real: { stuff: { [C.wood]: 'straw', [C.sand]: 'straw', all: 'skin', [C.coral]: 'skin', '#8fae5d': 'skin' } }, stage: 'small', variants: 3, make(b, d, v) { b.post(0.2, 0.28, 0.28, C.wood, { sides: 8, solid: true }).post(0.29, 0.29, 0.05, C.sand, { at: [0, 0.26, 0], sides: 8 }); for (let i = 0; i < 6; i++) b.ball(0.1, [C.coral, '#8fae5d', C.mustard][v], { at: [0.13 * sin(i * 1.26) * (i ? 1 : 0), i ? 0.33 : 0.41, 0.13 * cos(i * 1.26) * (i ? 1 : 0)], glow: 0.1 }); } },
    scooter: { r: 0.7, real: { stuff: { tint: 'plastic', [C.ink]: 'plastic', [C.stone]: 'steel' } }, tints: [C.aqua, C.coral, C.cream], make(b) { for (const z of [-0.55, 0.6]) b.post(0.23, 0.23, 0.12, C.ink, { at: [0.06, 0.23, z], lean: [0, PI / 2], sides: 10, solid: true }).post(0.1, 0.1, 0.14, C.stone, { at: [0.07, 0.23, z], lean: [0, PI / 2], sides: 7 }); b.box(0.32, 0.1, 0.7, 'tint', { at: [0, 0.24, 0.1] }).box(0.36, 0.42, 0.62, 'tint', { at: [0, 0.3, -0.42], top: [0.75, 0.9], solid: true }).box(0.3, 0.12, 0.66, C.bark, { at: [0, 0.72, -0.4], solid: true }).box(0.36, 0.72, 0.1, 'tint', { at: [0, 0.3, 0.46], lean: [-0.18, 0], solid: true }).box(0.62, 0.05, 0.05, C.ink, { at: [0, 1.02, 0.36] }).box(0.2, 0.16, 0.14, C.cream, { at: [0, 0.88, 0.42], glow: 0.7 }).box(0.24, 0.14, 0.32, 'tint', { at: [0, 0.4, 0.62], lean: [0.1, 0] }).box(0.12, 0.08, 0.04, C.coral, { at: [0, 0.55, -0.74], glow: 0.9 }); } },
    grate: { r: 0, stage: 'paths', shadow: false, make(b) { b.box(0.5, 0.015, 1.1, C.ink); for (let i = 0; i < 6; i++) b.box(0.42, 0.02, 0.07, C.slate, { at: [0, 0.005, -0.42 + i * 0.17] }); } },
    cable: { r: 0, stage: 'small', shadow: false, label: 'cable cover', make: (b) => b.box(4.6, 0.05, 0.24, C.mustard, { top: [1, 0.45], solid: true }).box(4.6, 0.015, 0.05, C.ink, { at: [0, 0.045, 0] }) },
    lamp_post: { r: 0.3, stage: 'big', make: (b) => b.post(0.12, 0.09, 0.4, C.ink, { sides: 7, solid: true }).post(0.05, 0.05, 2.9, C.ink, { sides: 6, solid: true }).box(0.34, 0.42, 0.34, WARM, { at: [0, 2.9, 0], glow: 1, top: [1.25, 1.25] }).cone(0.34, 0.24, C.ink, { at: [0, 3.32, 0], sides: 6 }) },
    parasol: { r: 0.8, real: { tints: ['#8e3b2c', '#2b5a60', '#a07c38'], stuff: { tint: 'cloth' } }, tints: [C.coral, C.teal, C.mustard], make(b) { b.post(0.035, 0.035, 2.3, C.bark, { sides: 5, solid: true }).cone(1.15, 0.5, 'tint', { at: [0, 1.95, 0], sides: 8, glow: 0.12 }).post(0.38, 0.38, 0.05, C.cream, { at: [0, 0.72, 0], sides: 9, solid: true }); for (const s of [-1, 1]) b.post(0.17, 0.15, 0.44, 'tint', { at: [s * 0.62, 0, 0.1], sides: 7, solid: true }); } },
    tower: { hand: false, r: 0, stage: 'big', shadow: false, block: false, variants: 3, real: { mirror: false, make(b, d, v) { // most people are asleep: few windows shine, none quite like the next
      const h = [11, 15, 9][v], w = [6, 5, 8][v], n = round(w / 1.05), W = ['#ffd08c', '#ffe4bb', '#e8ab5e', '#b9ccd4'], pane = (x, y, a, c) => [x - a, y, 2.52, x + a, y, 2.52, x + a, y + c, 2.52, x - a, y, 2.52, x + a, y + c, 2.52, x - a, y + c, 2.52], dark = [];
      b.box(w, h, 5, ['#4a4744', '#52483f', '#43474a'][v], { stuff: 'concrete' }).box(w + 0.2, 0.35, 5.2, '#35363a', { at: [0, h - 0.1, 0], stuff: 'concrete' }).box(1.6, 1.3, 1.6, '#3a3a3c', { at: [w * 0.2, h + 0.2, -0.8], stuff: 'concrete' }).post(0.03, 0.02, 2.2, '#2a2a2c', { at: [-w * 0.3, h + 0.2, 0], sides: 4 });
      for (let k = 0, y = 1.6; y < h - 1.2; k++, y += 1.45) { b.box(w + 0.08, 0.09, 5.08, '#3a3a3c', { at: [0, y - 0.32, 0], stuff: 'concrete' }); const late = d(900 + k) < 0.35 ? 0.5 : 0.16; for (let i = 0; i < n; i++) { const e = k * 20 + i, x = (i + 0.5 - n / 2) * w / n, wide = d(e + 300) < 0.2 ? 0.4 : 0.27; if (d(e) < late) b.tris(pane(x, y, wide, 0.55 + 0.3 * d(e + 100)), W[floor(4 * d(e + 200))], { glow: 0.12 + 0.5 * d(e + 400) ** 2 }); else dark.push(...pane(x, y, wide, 0.85)); } } b.tris(dark, '#15181c', { stuff: 'plastic' });
    } }, make(b, d, v) { const h = [11, 15, 9][v], w = [6, 5, 8][v]; b.box(w, h, 5, '#1c2a3a', {}); for (let i = 0; i < 4; i++) for (let k = 0; k < h - 3; k += 1.8) if (d(i * 20 + round(k * 10)) < 0.42) b.sheet(0.6, 0.8, d(i + k * 7) < 0.7 ? '#d9a55c' : '#6fa6b4', { at: [(i - 1.5) * w / 4.6, k + 2, 2.55], glow: 0.7 }); } },
  },

  pieces(p, put) {
    const { spots, order, hue } = p.plan, { hard, rich } = p, w = way(p), kerb = lerp(0.12, 0.16, hard);
    // pavements in slabs of three metres, houses on them
    for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const z = -13.5 + i * 3; put(`pave/${s}/${i}`, 'pavement', { x: s * (KERB + FRONT) / 2, z, s: [FRONT - KERB, kerb, 2.99], colour: i % 2 ? '#56637a' : '#4f5b70' }); put(`kerb/${s}/${i}`, 'mat', { x: s * (KERB + 0.09), z, y: kerb - 0.004, s: [0.2, 0.014, 2.96], colour: hard > 0.6 && i % 2 ? C.mustard : '#8794a6' }); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const d = p.dice('house', s * 10 + i); put(`house/${s}/${i}`, 'house', { x: s * FRONT, z: -12.5 + i * 5, turn: -s * PI / 2, v: (d.int(0, 0, 3) + i) % 4, y: 0 }); }
    for (let i = 0; i < 15; i++) { const d = p.dice('tower', i), far = i < 9, s = i % 2 ? 1 : -1, x = far ? (i - 4) * 6 + d.range(0, -2, 2) : s * d.range(0, 15, 24), z = far ? d.range(1, 24, 34) : -10 + (i - 9) * 5; put('tower/' + i, 'tower', { x, z, turn: far ? PI : -s * PI / 2 - s * 0.3, size: d.range(2, 0.8, 1.25) }); }
    // the arch with its name on both sides
    put('arch', 'arch', { x: 0, z: -9.6 }); put('name', 'sign', { x: 0, z: -9.73, y: 4.33, turn: PI, s: [6.5, 1.0], text: ['NIGHT MARKET', 'LANTERN STREET', 'RAIN MARKET', 'MOON BAZAAR'][hue], colour: '#2a1a2a', ink: '#ffd27a', glow: true });
    for (const s of [-1, 1]) for (const [k, x] of [['a', s * 3.9], ['b', s * 1.9]]) put(`shine/arch${s}${k}`, 'shine', { x, z: -12, s: [1, 1, 4.4], colour: k === 'a' ? C.coral : C.mustard, need: k === 'a' ? 0 : 0.2 });
    // stalls, the light they throw on the wet street, and goods in front of and beside them
    for (const s of spots) {
      const x = s.side * (w / 2 + 0.78), turn = -s.side * PI / 2, d = p.dice('goods', s.i); put('stall/' + s.i, 'stall', { x, z: s.z, turn, v: s.v, need: s.need });
      put('shine/' + s.i, 'shine', { x: s.side * w * 0.28, z: s.z - 0.8, s: [0.7, 1, 2.6], colour: [WARM, C.coral, C.aqua, C.mustard][s.v], need: s.need });
      put('basket/' + s.i, 'basket', { x: s.side * (w / 2 + 0.5), z: s.z + 1.32 * (d(0) < 0.5 && s.i < 14 ? 1 : -1), v: d.int(1, 0, 2), need: max(s.need, 0.25 + 0.6 * d(2)) });
      const k = d(3) < 0.5 ? 'crate' : 'barrel'; put(`${k}/${s.i}`, k, { x: s.side * d.range(4, KERB - 1.0, KERB - 0.6), z: s.z + d.range(5, -0.8, 0.8), turn: d(6), need: max(s.need, 0.15 + 0.6 * d(7)) });
      if (d(8) < 0.5) put('upper/' + s.i, 'crate', { x: s.side * (FRONT - 0.45), z: s.z + d.range(9, -0.5, 0.5), y: kerb, turn: d(10) * 0.6, need: 0.3 + 0.6 * d(11) });
    }
    // strings of lanterns from house to house, more of them with the slider
    [2, 7, -3, 11, 4.6, -5.6, 9, -0.6, 13, 0.8].forEach((z, i) => put('string/' + i, 'lanterns', { x: 0, z, y: 4.6 + 0.35 * p.dice('string', i)(0), v: i % 2, need: i < 2 ? 0 : i / 11 }));
    for (let i = 0; i < 10; i++) { const d = p.dice('glint', i), s = i % 2 ? 1 : -1; put('glint/' + i, 'shine', { x: s * d.range(0, 0.2, 3.8), z: d.range(1, -12, 13), s: [d.range(2, 0.35, 0.7), 1, d.range(3, 1.4, 3)], colour: d.pick(4, [C.coral, C.mustard, '#58d6d0', WARM]), need: 0.1 + i * 0.09 }); }
    for (const [i, z] of [[0, -11.6], [1, 14.4]]) for (const s of [-1, 1]) put(`post/${i}/${s}`, 'lamp_post', { x: s * (KERB + 0.4), z, y: kerb, need: i ? 0.2 : 0 });
    put('scooter', 'scooter', { x: -3.5, z: -11, turn: 0.45, need: 0 }); put('scooter/2', 'scooter', { x: -3.6, z: 14, turn: 2.7, need: 0.5 }); put('parasol', 'parasol', { x: 3.4, z: -11.2, need: 0.35 }); put('parasol/2', 'parasol', { x: -5.4, z: 11.5, y: kerb, need: 0.6 });
    for (let i = 0; i < 5; i++) put('grate/' + i, 'grate', { x: (i % 2 ? 1 : -1) * (KERB - 0.32), z: -9.5 + i * 5.6 });
    // in the way on difficult ground: covered cables to step over, crates to push aside or walk round
    for (let i = 0; i < 5; i++) if (hard > 0.2 + i * 0.15) put('cable/' + i, 'cable', { x: 0, z: [1.3, 6.1, -3.6, 9.9, -10.4][i] });
    for (let i = 0; i < 5; i++) if (hard > 0.3 + i * 0.15) { const d = p.dice('block', i); put('inway/' + i, 'crate', { x: (i % 2 ? 1 : -1) * (w / 2 - d.range(0, 0.1, 0.25)), z: [3, -1.2, 7.4, 10.6, -4.6][i], turn: d(1) }); }
  },
};
