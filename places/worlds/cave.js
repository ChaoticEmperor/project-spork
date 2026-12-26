// Crystal cave: fat tubes round a few lines are the air, everything else is rock. The rock is cut off at 2 m, so that you can look in from above.
import { C, lerp, step, line, hypot, sin, cos, PI, max, min, round, abs } from '../kit.js';
import { drip, lamp, lumpy, quartz, rockbar } from '../looks-3.js';

const START = [0, -12.3, 0], GLOW = '#7fe0d8', GLOWS = [GLOW, GLOW, '#5fcbd6', '#a6f2df'], ROCK = ['#5f6470', '#6b6a78', '#545a68'], HIGH = 1.95;
const CART = (b) => { b.box(0.78, 0.5, 1.15, '#8a4f3a', { at: [0, 0.32, 0], solid: true, top: [1.18, 1.12] }).box(0.98, 0.07, 1.36, C.ink, { at: [0, 0.8, 0] }).box(0.6, 0.12, 1.2, C.ink, { at: [0, 0.22, 0] }); for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) b.post(0.16, 0.16, 0.07, '#9aa0ac', { at: [x + 0.035, 0.28, z], lean: [0, PI / 2], sides: 8 }); };
const GIANT = [[0, 0, 0.52, 3.6, [0.05, 0.08], 'tint'], [0.62, 0.15, 0.32, 2.3, [0.12, -0.38], '#5fcbd6'], [-0.62, 0.1, 0.34, 2.5, [0.05, 0.36], '#a6f2df'], [0.1, -0.68, 0.28, 1.7, [-0.42, 0.05], 'tint'], [-0.1, 0.66, 0.3, 1.9, [0.4, 0.06], '#5fcbd6'], [0.85, -0.55, 0.18, 0.9, [-0.4, -0.5], '#a6f2df'], [-0.9, -0.5, 0.2, 1.0, [-0.35, 0.5], 'tint']];      // x, z, radius, height, lean, colour of its crystals

export default {
  id: 'cave', version: 1, start: START, camera: { dist: 32, pitch: 0.82, yaw: 3.55, x: 0, y: 0, z: -0.5 }, portrait: { dist: 23, pitch: 0.62, yaw: 3.55 },
  route: (p) => [0.14, 0.27, 0.4, 0.52, 0.64, 0.76, 0.88].map((t) => { const a = p.plan.main.at(t); return [a.x, a.z]; }),

  // four halls and the ways between them. They always hang together: the main way runs from the start to the last hall, side ways branch off it
  plan(p) {
    const d = p.dice('cave'), s = d(0) < 0.5 ? -1 : 1, mid = [s * d.range(1, -0.8, 1), d.range(2, -1, 1)], pool = [-s * d.range(3, 8.6, 9.8), d.range(4, 2, 5)], last = [s * d.range(5, -1.5, 2.5), 10.4], rail = s * d.range(6, 10.2, 11);
    const main = line([[0, -12.6], [0, -11], [s * d.range(7, 1.4, 2.6), -7.6], [mid[0] - s * 0.6, mid[1] - 4], [mid[0] - s * 2.5, mid[1]], [mid[0] - s * 1.2, mid[1] + 3.8], [last[0] + s * 0.6, 7.6], [last[0] - s * 1.2, last[1] - 0.6]], 4);
    const side = [[[mid[0] - s * 2, mid[1]], [-s * 6, mid[1] + d.range(8, -1.5, 1.5)], pool], [pool, [-s * 7.5, 8.6], [-s * 3.6, 10.6], last], [[0, -11.6], [s * 5, -11.2], [s * 9, -9.4], [rail, -7]], [[mid[0] + s * 2, mid[1]], [s * 6.2, mid[1] + d.range(9, -1.2, 1.2)], [rail, mid[1]]], [[rail, 6.5], [s * 8.4, 9.6], [last[0] + s * 2, last[1]]]].map((q) => line(q, 3));
    const halls = [[0, -12.2, 2.3], [...mid, 4.1], [...pool, 3.5], [...last, 3.3]], bump = p.noise('wall'), fine = p.noise('fine'), broad = lerp(1.6, 1.35, p.hard), thin = lerp(1.05, 0.72, p.hard);
    /** metres of air to the nearest wall: above 0 = in the cave, below 0 = inside the rock */
    const raw = (x, z) => {
      let a = broad - main.near(x, z).d; for (const q of side) a = max(a, thin - q.near(x, z).d); for (const [u, v, r] of halls) a = max(a, r - hypot(x - u, z - v));
      if (abs(z) < 9) a = max(a, 1.35 - abs(x - rail)); else a = max(a, 1.35 - hypot(x - rail, abs(z) - 9));
      return a + 0.24 * bump(x / 1.5, z / 1.5) + 0.1 * fine(x / 0.6, z / 0.6);
    };
    // asked twice for every corner of the ground (height, then paint), so remembered there
    const seen = new Float32Array(121 * 121).fill(99), air = (x, z) => { const i = (x + 15) * 4, k = (z + 15) * 4; if (i < 0 || k < 0 || i > 120 || k > 120 || i % 1 || k % 1) return raw(x, z); const j = i * 121 + k; if (seen[j] > 90) seen[j] = raw(x, z); return seen[j]; };
    return { s, mid, pool, last, rail, main, side, air, hills: p.hills('floor') };
  },

  ground: {
    cell: 0.25,
    paints: [
      { name: 'cave floor', colour: '#6d6876', real: { stuff: 'soil', colour: '#6f6151', wet: 0.38, steep: 'rock wall' } }, { name: 'gravel', colour: '#8a7f82', real: { stuff: 'gravel', colour: '#7c7366', wet: 0.12 } }, { name: 'damp', colour: '#3f6f78', real: { stuff: 'flowstone', colour: '#7d7566', wet: 0.6 } },
      { name: 'rock wall', colour: '#5f6470', real: { stuff: 'flowstone', colour: '#85796a', wet: 0.3 } }, { name: 'rock top', colour: '#3a3d4a', real: { stuff: 'rock', colour: '#5d564c' } }, { name: 'deep rock', colour: '#1a1f29', real: { stuff: 'rock', colour: '#3d3932' } },
    ],
    height(x, z, p) {
      const { air, hills, pool } = p.plan, out = max(abs(x), abs(z)); if (out > 15.5) return HIGH + 0.5 * hills(x / 5, z / 5);
      const a = air(x, z), calm = step(1.2, 2.4, hypot(x - START[0], z - START[1])); let h = 0.15 * p.hard * hills(x / 1.9, z / 1.9) * calm;
      if (a < 0.3) h += 0.12 * step(0.3, 0, a);                                                          // rubble at the foot of the walls
      const q = hypot((x - pool[0]) / 2.3, (z - pool[1]) / 2.1); h -= 0.4 * step(1.05, 0.65, q);
      const top = HIGH + 0.4 * hills(x / 2.2, z / 2.2) + 0.35 * step(-0.8, -3, a), low = step(-12.6, -14, z) * step(4.5, 2.5, abs(x));       // lower behind the start, where the camera follows him in
      return lerp(h, lerp(top, 0.55, low), step(0, -0.42, a));
    },
    paint(x, z, h, slope, p) {
      if ((h > HIGH - 0.55 || h > 0.35 && z < -13.5) && slope < 1.6) return p.plan.air(x, z) > -1.3 ? 'rock top' : 'deep rock'; if (slope > 0.75) return 'rock wall';
      const q = hypot((x - p.plan.pool[0]) / 2.3, (z - p.plan.pool[1]) / 2.1); if (q < 1.25) return 'damp'; return p.plan.main.near(x, z).d < 0.75 + 0.3 * p.plan.hills(x, z) || abs(x - p.plan.rail) < 0.75 ? 'gravel' : 'cave floor';
    },
    far: () => 'deep rock',
  },
  water: (p) => ({ y: -0.08, colour: '#3fb0b4', clear: 0.3, wave: 0.01, glow: 0.45, area: [p.plan.pool[0], p.plan.pool[1], 6, 6] }),

  light: (p) => { const { mid, pool, rail } = p.plan; return { sky: ['#10151d', '#141a22', '#141a22', '#0c1017'], hemi: ['#8fb8c4', '#3a3040', 2.6], sun: ['#a8dfe6', 1.25, 215, 48], fog: ['#10151d', 14, 44],
    lamps: [{ x: mid[0], y: 2.4, z: mid[1] - 1.4, colour: GLOW, power: 34, range: 11 }, { x: rail - p.plan.s * 0.8, y: 2.1, z: -3, colour: '#ffc35a', power: 20, range: 9 }, { x: pool[0], y: 1.6, z: pool[1], colour: '#6fe0e0', power: 16, range: 8 }] }; },
  // the new look (README): limestone, wet clay, and light that comes only from the crystals, the miner's lamps and a pale shimmer from above
  real: {
    air: { sun: [215, 52], own: 1, sky: ['#0d0f11', '#1a1f23', '#48525a', '#66727c'], light: 0.52, sunlight: 0.4, sunColour: '#b9c9d4', skylight: 1, clouds: 0, fog: [16, 90, 12], ground: '#3a352d', lamp: 0.3, glow: 1.1, spill: 5 },
    water: { deep: '#0c3b40', shallow: '#3c7a76', murk: 0.55, dark: 1, waves: 0.35, sky: 0.8 },
    stuff: { [C.bark]: 'wood', [C.wood]: 'wood', [C.ink]: 'metal', '#9aa0ac': 'steel' }, colours: { '#9aa0ac': '#8b8780', [C.bark]: '#5f4c3b', [C.wood]: '#80664a' },
  },
  weather: (p) => ({ real: { size: [0.012, 0.012, 0.012], colour: '#cfe6e0', opacity: 0.5 }, count: round(30 + 110 * p.rich), colour: '#b9fff2', size: [0.035, 0.035, 0.035], fall: -0.05, drift: 0.5, top: 3.4, low: 0.1, blink: 0.9, wide: 28 }),

  kinds: {
    giant: { r: 1.5, label: 'giant crystal', tints: [GLOW], make(b, d) { // the landmark: 4.5 m of light
      b.post(1.7, 1.3, 0.3, '#5f6470', { sides: 9, solid: true });
      for (const [x, z, r, h, a, c] of GIANT) gem(b, x, 0.2, z, r, h, a, c, 0.72, true);
    }, real: { tints: ['#7fcfc6'], make(b, d) {
      lumpy(b, d, [[1.78, -0.15], [1.72, 0.12], [1.5, 0.26], [1.1, 0.42], [0.62, 0.6], [0, 0.66]], '#7d7264', { sides: 18, lumps: 0.1, stuff: 'flowstone' });
      GIANT.forEach(([x, z, r, h, a, c], i) => quartz(b, d, r, h, c, { at: [x, 0.2, z], lean: a, seed: i * 40, glow: 0.52 }));
      for (let i = 0; i < 22; i++) { const a = i * 2.4 + d(i + 300), q = 0.75 + 0.75 * d(i + 330), h = d.range(i + 360, 0.16, 0.6); quartz(b, d, h * 0.2, h, i % 3 ? 'tint' : '#c5e6dc', { at: [q * sin(a), 0.3 - 0.14 * q, q * cos(a)], lean: [0.6 * q * cos(a), -0.6 * q * sin(a)], turn: 0, seed: 400 + i * 9, glow: 0.45 }); }
    } } },
    crystal: { r: 0.32, variants: 4, stage: 'small', label: 'crystals', tints: GLOWS, make(b, d, v) { const n = [3, 4, 5, 2][v]; for (let i = 0; i < n; i++) { const a = i * 2.4 + d(i), r = i ? 0.14 + 0.08 * d(i + 5) : 0; gem(b, r * sin(a), -0.05, r * cos(a), d.range(i + 10, 0.05, 0.1), d.range(i + 20, 0.25, 0.65) * (i ? 0.8 : 1.2), [0.9 * r / 0.2 * cos(a) * 0.5, -0.9 * r / 0.2 * sin(a) * 0.5], i % 3 === 1 ? '#a6f2df' : 'tint', 0.8, false); } },
      real: { tints: ['#7fcfc6', '#8fd2c4', '#74bcc4', '#b9ddd0'], make(b, d, v) { const n = [6, 9, 10, 4][v]; lumpy(b, d, [[0.26, -0.06], [0.22, 0.02], [0.1, 0.05], [0, 0.055]], '#7d7264', { sides: 8, stuff: 'flowstone' }); for (let i = 0; i < n; i++) { const a = i * 2.4 + d(i), r = i ? 0.06 + 0.16 * d(i + 5) : 0, h = d.range(i + 20, 0.22, 0.6) * (i ? 1 - 1.6 * r : 1.25); quartz(b, d, h * d.range(i + 10, 0.09, 0.14), h, i % 3 === 1 ? '#cfe6da' : 'tint', { at: [r * sin(a), -0.03, r * cos(a)], lean: [2.6 * r * cos(a), -2.6 * r * sin(a)], seed: 100 + i * 30, glow: 0.42 }); } } } },
    spike: { r: 0.4, variants: 3, label: 'standing spike', tints: ROCK, make(b, d) { b.cone(0.3, d.range(0, 0.9, 1.9), 'tint', { sides: 6, solid: true }).cone(0.2, d.range(1, 0.4, 0.9), '#4a4d5a', { at: [0.28, 0, 0.08], sides: 5 }).cone(0.14, d.range(2, 0.3, 0.6), 'tint', { at: [-0.2, 0, 0.2], sides: 5 }); },
      real: { tints: ['#8c8071', '#998b78', '#7f766a'], make(b, d) { drip(b, d, 0.27, d.range(0, 0.9, 1.9), 'tint', { sides: 12 }); drip(b, d, 0.17, d.range(1, 0.4, 0.9), 'tint', { at: [0.28, 0, 0.08], seed: 50, sides: 9 }); drip(b, d, 0.12, d.range(2, 0.3, 0.6), 'tint', { at: [-0.2, 0, 0.2], seed: 90, sides: 8 }); lumpy(b, d, [[0.55, -0.1], [0.46, 0.03], [0.2, 0.09], [0, 0.1]], 'tint', { sides: 12, stuff: 'flowstone', seed: 7 }); } } },
    bridge: { r: 0.3, block: false, label: 'rock bridge', tints: ['#565a68'], make(b, d) { // spans the way, 2.1 m of room below it, spikes hang from it
      const n = 7; for (let i = 0; i < n; i++) { const x = (i - 3) * 0.78, y = 2.75 - 0.075 * (i - 3) ** 2; b.ball(d.range(i, 0.5, 0.62), i % 2 ? 'tint' : '#4a4d5a', { at: [x, y, 0.1 * (d(i + 9) - 0.5)], squash: [1.1, 0.8, 1.15], rough: 0.2, solid: true }); }
      for (let i = 0; i < 9; i++) { const x = -1.9 + i * 0.47, l = abs(x) < 0.9 ? 0.3 : 0.45 + 0.5 * d(i + 20); b.cone(0.12, l, i % 2 ? '#6b6a78' : 'tint', { at: [x, 2.42 - 0.06 * x * x, 0.4 * (d(i + 30) - 0.5)], lean: [PI, 0], sides: 5 }); }
      gem(b, 1.5, 2.95, 0.1, 0.09, 0.5, [0.2, -0.3], GLOW, 0.8, false); gem(b, 1.7, 2.9, -0.1, 0.07, 0.35, [-0.2, -0.6], '#a6f2df', 0.8, false);
    }, real: { tints: ['#7b7062'], make(b, d) { rockbar(b, d, Array.from({ length: 13 }, (_, i) => { const u = (i - 6) / 2 * 1.08; return [u * 0.8, 2.78 - 0.075 * u * u + 0.07 * (d(i) - 0.5), 0.1 * (d(i + 9) - 0.5)]; }), 0.52, 'tint', { stuff: 'flowstone', lumps: 0.24 });
      for (let i = 0; i < 16; i++) { const x = -2 + i * 0.27, l = (abs(x) < 0.9 ? 0.28 : 0.4 + 0.5 * d(i + 40)) * (0.5 + 0.6 * d(i + 60)); drip(b, d, 0.05 + 0.1 * l, -l, 'tint', { at: [x, 2.42 - 0.06 * x * x, 0.55 * (d(i + 30) - 0.5)], sides: 7, rings: 4, seed: i * 20 + 100 }); }
      for (const [x, y, z, r, h, a] of [[1.5, 2.95, 0.1, 0.06, 0.5, [0.2, -0.3]], [1.7, 2.9, -0.1, 0.05, 0.35, [-0.2, -0.6]], [1.35, 2.95, -0.05, 0.04, 0.26, [-0.3, 0.2]]]) quartz(b, d, r, h, '#8fd2c4', { at: [x, y, z], lean: a, seed: x * 90, glow: 0.42 }); } } },
    support: { r: 0.3, block: false, label: 'mine support', real: { make(b, d) { for (const k of [-1, 1]) b.limb([[k * 1.08, -0.1, 0], [k * 1.09, 1, 0.015], [k * 1.075, 2.14, 0]], 0.105, 0.09, '#6b5641', { stuff: 'bark', sides: 9, knob: 0.04 }).box(0.11, 0.62, 0.09, '#80664a', { at: [k * 0.88, 1.6, 0], lean: [0, k * 0.75], stuff: 'wood' }); b.limb([[-1.32, 2.22, 0.01], [0, 2.2, -0.01], [1.32, 2.23, 0]], 0.11, 0.1, '#75604a', { stuff: 'bark', sides: 9, knob: 0.05 }); for (const k of [-1, 1]) b.post(0.092, 0.092, 0.012, '#a08a68', { at: [k * 1.32, 2.225, 0], lean: [0, -k * PI / 2], sides: 9, stuff: 'wood' }); b.box(0.008, 0.2, 0.008, '#3a3633', { at: [0.55, 1.99, 0.14], stuff: 'metal' }).box(0.012, 0.012, 0.16, '#3a3633', { at: [0.55, 2.18, 0.07], stuff: 'metal' }); lamp(b, [0.55, 1.73, 0.14], 1.2); } }, make(b) { for (const k of [-1, 1]) b.box(0.18, 2.12, 0.18, C.bark, { at: [k * 1.08, 0, 0], solid: true }).box(0.12, 0.62, 0.1, C.wood, { at: [k * 0.88, 1.6, 0], lean: [0, k * 0.75] }); b.box(2.6, 0.2, 0.2, C.wood, { at: [0, 2.12, 0], solid: true }).box(0.02, 0.18, 0.02, C.ink, { at: [0.55, 1.95, 0.14] }).box(0.16, 0.2, 0.16, C.mustard, { at: [0.55, 1.75, 0.14], glow: 1 }).box(0.2, 0.04, 0.2, C.ink, { at: [0.55, 1.95, 0.14] }); } },
    lowbeam: { r: 0.3, block: false, label: 'low beam', real: { make(b) { for (const k of [-1, 1]) b.limb([[k * 0.98, -0.1, 0], [k * 0.985, 0.9, 0.01], [k * 0.98, 1.78, 0]], 0.11, 0.1, '#6b5641', { stuff: 'bark', sides: 9, knob: 0.04 }); b.limb([[-1.15, 1.62, 0], [0, 1.65, 0.01], [1.15, 1.69, 0]], 0.115, 0.105, '#75604a', { stuff: 'bark', sides: 9, knob: 0.05 }); for (const x of [-0.3, 0.3]) b.box(0.13, 0.1, 0.012, '#a8843a', { at: [x, 1.6 + x * 0.03, -0.115], stuff: 'painted' }).box(0.13, 0.1, 0.012, '#a8843a', { at: [x, 1.6 + x * 0.03, 0.115], stuff: 'painted' }); } }, make(b) { for (const k of [-1, 1]) b.box(0.2, 1.75, 0.2, C.bark, { at: [k * 0.98, 0, 0], solid: true }); b.box(2.3, 0.2, 0.22, C.wood, { at: [0, 1.55, 0], lean: [0, 0.03], solid: true }).box(0.16, 0.12, 0.24, C.mustard, { at: [0.3, 1.58, 0] }).box(0.16, 0.12, 0.24, C.mustard, { at: [-0.3, 1.6, 0] }); } },       // duck
    track: { r: 0, stage: 'paths', shadow: false, label: 'mine rails', make(b) { for (let i = 0; i < 4; i++) b.box(1.05, 0.05, 0.16, C.bark, { at: [0, 0, (i - 1.5) * 0.5] }); for (const k of [-1, 1]) b.box(0.05, 0.07, 2, '#9aa0ac', { at: [k * 0.36, 0.05, 0] }); } },
    buffer: { r: 0.5, label: 'rail stop', make: (b) => b.box(0.12, 0.7, 0.4, C.bark, { at: [-0.4, 0, 0], solid: true }).box(0.12, 0.7, 0.4, C.bark, { at: [0.4, 0, 0], solid: true }).box(1.1, 0.22, 0.16, C.coral, { at: [0, 0.45, -0.18], solid: true }) },
    cart: { r: 0.7, hand: false, real: { stuff: { '#8a4f3a': 'rust', [C.ink]: 'rust', '#9aa0ac': 'steel' }, colours: { '#8a4f3a': '#6e4a38', [C.ink]: '#4a3a32' }, make(b, d) { const K = [[0, 0, 0.55], [0.2, 0.3, 0.4], [-0.2, 0.25, 0.45], [0.15, -0.3, 0.5], [-0.22, -0.22, 0.38]]; CART(b); lumpy(b, d, [[0.52, 0], [0.4, 0.1], [0, 0.18]], '#6e675d', { at: [0, 0.66, 0], sides: 12, stuff: 'gravel' }); K.forEach(([x, z, h], i) => quartz(b, d, 0.07, h, '#8fd2c4', { at: [x, 0.75, z], lean: [z * 1.2, -x * 1.6], seed: i * 30, glow: 0.42 })); } }, make(b) { CART(b); for (const [x, z, h] of [[0, 0, 0.55], [0.2, 0.3, 0.4], [-0.2, 0.25, 0.45], [0.15, -0.3, 0.5], [-0.22, -0.22, 0.38]]) gem(b, x, 0.75, z, 0.1, h, [z * 1.2, -x * 1.6], h > 0.45 ? GLOW : '#a6f2df', 0.8, false); },
      move(t, o, m) { m.z = 5 * sin(t * 0.17); } },                                                       // to and fro along z, 0.85 m/s at most
    boulder: { r: 0.5, variants: 3, label: 'cave rock', tints: ROCK, real: { tints: ['#7f7568', '#8a7e6e', '#6e675d'], make: (b, d) => b.stone(0.5, 'tint', { at: [0, 0.18, 0], squash: [1.1, d.range(1, 0.6, 0.85), 0.95], rough: 0.24, stuff: 'rock' }).stone(0.2, 'tint', { at: [0.45, 0.08, 0.2], rough: 0.2, stuff: 'rock' }).stone(0.12, 'tint', { at: [0.1, 0.04, 0.55], rough: 0.2, stuff: 'rock' }) }, make: (b, d) => b.ball(0.5, 'tint', { at: [0, 0.18, 0], squash: [1.1, d.range(1, 0.6, 0.85), 0.95], rough: 0.24, solid: true }).ball(0.2, '#4a4d5a', { at: [0.45, 0.08, 0.2], rough: 0.2 }) },
    shroom: { r: 0, stage: 'small', label: 'glowing mushrooms', tints: ['#a6f2df', GLOW, C.mustard], make(b) { for (const [x, z, s] of [[0, 0, 1], [0.13, 0.05, 0.7], [-0.05, 0.13, 0.55]]) b.post(0.02 * s, 0.018 * s, 0.17 * s, '#cfe3d3', { at: [x, 0, z], sides: 5 }).cone(0.09 * s, 0.08 * s, 'tint', { at: [x, 0.15 * s, z], sides: 7, glow: 0.75 }); },
      real: { tints: ['#a9d8c8', '#8cc9bd', '#c9a860'], make(b, d) { for (const [x, z, s] of [[0, 0, 1], [0.13, 0.05, 0.7], [-0.05, 0.13, 0.55], [-0.09, -0.06, 0.4], [0.06, 0.16, 0.35]]) b.limb([[x * 0.8, -0.01, z * 0.8], [x + 0.014 * s, 0.09 * s, z], [x, 0.16 * s, z]], 0.014 * s, 0.009 * s, '#c9c4b4', { sides: 5, stuff: 'skin' }).lathe([[0.01 * s, 0.012 * s], [0.074 * s, -0.004 * s], [0.08 * s, 0.006 * s], [0.06 * s, 0.045 * s], [0.02 * s, 0.075 * s], [0, 0.08 * s]], 'tint', { at: [x, 0.145 * s, z], sides: 9, glow: 0.45, stuff: 'skin', lean: [0.12, 0.1 * s] }); } } },
    pick: { r: 0, stage: 'small', label: 'pickaxe', make: (b) => b.box(0.05, 0.9, 0.05, C.wood, { lean: [0.35, 0] }).box(0.07, 0.07, 0.62, '#9aa0ac', { at: [0, 0.8, 0.3], lean: [0.35, 0] }) },
  },

  scatter: [
    { kind: 'spike', step: 1.7, min: 0.06, most: 0.55, size: [0.6, 1.15], sink: 0.05, where: (x, z, p) => { const a = p.plan.air(x, z); return a > 0.1 && a < 0.8 && room(x, z, p) ? 1 : 0; } },
    { kind: 'boulder', step: 2, min: 0.03, most: 0.32, size: [0.5, 1.1], sink: 0.06, where: (x, z, p) => { const a = p.plan.air(x, z); return a > 0.15 && a < 1.1 && room(x, z, p) ? 1 : 0; } },
    { kind: 'crystal', step: 0.85, min: 0.02, most: 0.85, size: [0.7, 1.7], where: (x, z, p) => { const a = p.plan.air(x, z); return a > 0.02 && a < 0.6 && room(x, z, p) ? 1 : 0; } },
    { kind: 'crystal', name: 'ledge', step: 1.2, min: 0.02, most: 0.7, size: [0.8, 2.2], lean: 0.3, sink: 0.08, where: (x, z, p) => { const a = p.plan.air(x, z); return a > -1.6 && a < -0.45 && max(abs(x), abs(z)) < 14.4 ? 1 : 0; } },
    { kind: 'boulder', name: 'top', step: 2.4, min: 0.1, most: 0.5, size: [0.6, 1.4], sink: 0.2, where: (x, z, p) => { const a = p.plan.air(x, z); return a < -0.6 && a > -1.5 ? 1 : 0; } },
    { kind: 'shroom', step: 1.2, min: 0.03, most: 0.45, size: [0.9, 1.8], where: (x, z, p) => { const a = p.plan.air(x, z); return a > 0.05 && a < 0.9 && room(x, z, p) ? (p.on(x, z) === 'damp' ? 1 : 0.4) : 0; } },
  ],

  pieces(p, put) {
    const { mid, rail, main, side, s, last, pool } = p.plan;
    put('giant', 'giant', { x: mid[0] + s * 0.7, z: mid[1], y: -0.1, turn: p.dice('giant')(0) * 6 });
    put('giant2', 'giant', { x: last[0] + s * 1.5, z: last[1] + 1.3, y: -0.12, turn: 2, size: 0.62, need: 0.35 }); put('giant3', 'giant', { x: pool[0] - s * 2.6, z: pool[1] + 1.4, y: -0.15, turn: 4, size: 0.5, need: 0.55 });
    // hanging spikes: rock bridges over the way
    [0.2, 0.7].forEach((t, i) => { const a = main.at(t); put('bridge/' + i, 'bridge', { x: a.x, z: a.z, turn: a.turn, y: -0.02, need: i * 0.25 }); }); { const a = side[1].at(0.45); put('bridge/2', 'bridge', { x: a.x, z: a.z, turn: a.turn, need: 0.6, size: 0.95 }); }
    // the mine
    for (let i = 0; i < 9; i++) put('track/' + i, 'track', { x: rail, z: -8 + i * 2, y: 0.01 }); put('cart', 'cart', { x: rail, z: 0, y: 0.02 }); for (const k of [-1, 1]) put('buffer/' + k, 'buffer', { x: rail, z: k * 8.7, turn: k > 0 ? 0 : PI });
    [-3, 3.6, -6.8, 7].forEach((z, i) => put('support/' + i, 'support', { x: rail, z, turn: s > 0 ? PI : 0, need: i * 0.2 }));
    { const a = main.at(0.09); put('support/in', 'support', { x: a.x, z: a.z, turn: a.turn, size: 1.12 }); }
    // on difficult ground: beams to duck under, in the side ways only
    [[0, 0.5], [3, 0.45], [2, 0.55], [4, 0.4]].forEach(([k, t], i) => { if (p.hard > 0.2 + i * 0.2) { const a = side[k].at(t); put('low/' + i, 'lowbeam', { x: a.x, z: a.z, turn: a.turn }); } });
    put('pick', 'pick', { x: rail - s * 0.95, z: 1.2, turn: s * PI / 2, need: 0.1 }); for (let i = 0; i < 3; i++) put('crate/' + i, 'crate', { x: rail + s * (0.85 - 0.1 * (i % 2)), z: [-5.6, 5.4, 6.1][i], turn: i, need: 0.2 + 0.2 * i });
  },
};
/** a six-sided crystal with a point */
function gem(b, x, y, z, r, h, lean, colour, glow, solid) { // (the point sits on top of the leaning shaft)
  const k = h * 0.74, [u, w] = lean, up = [-sin(w), cos(u) * cos(w), sin(u) * cos(w)]; b.post(r * 0.82, r, k, colour, { at: [x, y, z], lean, sides: 6, glow, solid }).cone(r, h - k, colour, { at: [x + up[0] * k, y + up[1] * k, z + up[2] * k], lean, sides: 6, glow: min(1, glow + 0.2) });
}
/** may something stand here? Not on the main way, not on the rails, not in the water */
function room(x, z, p) { const { main, rail, pool, side } = p.plan; return main.near(x, z).d > 1.05 && abs(x - rail) > 0.8 && hypot(x - pool[0], z - pool[1]) > 2.4 && side.every((q) => q.near(x, z).d > 0.55); }
