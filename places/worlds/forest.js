// Forest clearing: soft hills, a stream with stones and a plank, a fallen trunk. The example for places on height ground.
import { C, hypot, lerp, step, line, clamp } from '../kit.js';
import { spruce, broadleaf, rosette, tuft } from '../leaves.js';

const START = [0, -9, 0];
export default {
  id: 'forest', version: 1, start: START,
  route: (p) => [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map((t) => { const a = p.plan.path.at(t); return [a.x, a.z]; }).filter((a) => a[1] > START[1] + 1 && a[1] < 13),

  // worked out once for each seed: where the stream and the path run
  plan(p) {
    const d = p.dice('stream');
    const stream = line([[-60, d.range(0, 6, 12)], [-16, d.range(1, 2, 6)], [-6, d.range(2, 3, 6)], [5, d.range(3, 2, 5.5)], [16, d.range(4, 4, 8)], [60, d.range(5, 0, 12)]]);
    const path = line([[START[0], START[1] - 6], [START[0], START[1]], [d.range(6, -3.5, -1.5), -3.5], [d.range(7, 0.5, 2.5), 1], [d.range(8, -1, 1), 7], [d.range(9, -3, 3), 16]]);
    // where the path meets the water: the crossing gets stones
    let t = 0, best = 9; for (let k = 0; k <= 1; k += 0.01) { const a = path.at(k), n = stream.near(a.x, a.z).d; if (n < best) { best = n; t = k; } }
    return { stream, path, ford: path.at(t), hills: p.hills('ground') };
  },

  ground: {
    cell: 0.25,                                                         // finer than usual (0.5), so that the path has clean edges
    paints: [ // the first one is what "as yet unpainted" looks like while it grows
      { name: 'grass', colour: '#7f9f58', real: { stuff: 'grass', colour: '#55602f', blades: 0.8, steep: 'bank' } }, { name: 'moss', colour: '#5f8650', real: { stuff: 'moss', colour: '#4a5527', blades: 0.12, steep: 'bank' } }, { name: 'path', colour: C.earth, real: { stuff: 'soil', colour: '#7a6249' } },
      { name: 'bank', colour: '#a98760', real: { stuff: 'soil', colour: '#5d4a37', blades: 0.1 } }, { name: 'pebbles', colour: C.stone, real: { stuff: 'gravel', colour: '#7c756a' } }, { name: 'leaves', colour: '#b98a52', real: { stuff: 'litter', colour: '#5e4a35', steep: 'bank' } },
    ],
    height(x, z, p) {
      const { stream, path, hills } = p.plan, r = hypot(x, z), s = stream.near(x, z).d;
      let h = hills(x / 9, z / 9) * lerp(0.03, 0.62, p.hard);
      h *= lerp(0.25, 1, step(0.8, 3.5, path.near(x, z).d));            // the path goes round the worst of it
      h = lerp(0, h, step(1.2, 5, s));                                  // level beside the water
      h -= lerp(0.12, 0.38, p.hard) * step(1.5, 0.5, s);                // the bed
      h = Math.max(h, 0.6 * step(1.3, 2.6, s) - 0.6);                 // no puddles away from the stream
      return h + 7 * step(17, 45, r) * (0.7 + 0.3 * hills(x / 14, z / 14)) * step(3, 14, s);      // wooded hills all round
    },
    paint(x, z, h, slope, p) {
      const { stream, path } = p.plan, s = stream.near(x, z).d, d = path.near(x, z).d, n = p.plan.hills(x / 4 + 30, z / 4);
      if (s < 0.75) return 'pebbles'; if (s < 1.5) return 'bank'; if (d < 0.8 + 0.25 * n) return 'path';
      return n > 0.28 ? 'moss' : n < -0.42 && p.rich > 0.3 ? 'leaves' : 'grass';
    },
  },
  water: (p) => ({ y: lerp(-0.05, -0.16, p.hard), colour: '#4f9fa3', clear: 0.35, wave: 0.012, area: [0, 6, 90, 34] }),

  light: { sky: ['#dcead9', '#cfe3d3', '#8fcac8', '#5aaab2'], hemi: ['#e4f0e4', '#8a6a4a', 2.1], sun: ['#fff0c8', 2.6, 235, 34], fog: ['#dcead9', 16, 62] },
  // the new look (README): late morning after rain, sun through the trees
  real: {
    air: { sun: [235, 38], haze: 2.2, clouds: 0.45, skylight: 2.1, fog: [6, 70, 9], ground: '#5a5a38' }, grass: { tall: 0.13 },
    water: { deep: '#132a24', shallow: '#4a5f45', murk: 3, dark: 2.5, waves: 1.8, sky: 0.36, flow: [0.12, 0.02] },
  },
  weather: (p) => ({ count: Math.round(14 + 60 * p.rich), colour: '#e0a24f', size: [0.09, 0.07], real: { size: [0.06, 0.035], colour: '#b0803c' }, flat: true, fall: 0.45, drift: 0.7, spin: 1.6, top: 7 }),

  kinds: {
    pine: { r: 0.8, variants: 3, tints: ['#2c7f6f', '#2f7a5e', '#3b8a68', '#256b62'], make(b, d) {
      const h = d.range(0, 4.2, 6), n = 3 + (d(1) > 0.5); b.post(0.17, 0.09, h * 0.8, C.bark, { sides: 5, solid: true });
      for (let i = 0; i < n; i++) b.cone(lerp(1.35, 0.55, i / (n - 1)), h * 0.42, 'tint', { at: [0, h * (0.2 + 0.56 * i / (n - 1)), 0], turn: i, sides: 7, sway: 0.5 });
    }, real: { far: true, tints: ['#4a5e34', '#53663a', '#5b6b3d', '#445733'], make: (b, d, i, far) => spruce(b, d, { h: d.range(0, 4.2, 6) * 1.04, r: 1.4, far }) } },
    oak: { r: 1.1, variants: 2, tints: ['#8fae5d', '#c9a04a', '#a9b45a', '#d9824a'], make(b, d) {
      b.post(0.2, 0.13, 2, C.bark, { sides: 6, solid: true }); b.post(0.09, 0.05, 1.1, C.bark, { at: [0.05, 1.7, 0], lean: [0, -0.7], sides: 4 }); b.post(0.09, 0.05, 1.1, C.bark, { at: [-0.05, 1.6, 0], lean: [0.4, 0.6], sides: 4 });
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + d(i); b.ball(d.range(9 + i, 0.75, 1.05), 'tint', { at: [i ? 0.75 * Math.sin(a) : 0, i ? 2.7 + 0.35 * d(20 + i) : 3.4, i ? 0.75 * Math.cos(a) : 0], squash: [1.1, 0.82, 1.1], rough: 0.14, sway: 0.35 }); }
    }, real: { far: true, tints: ['#5d6b30', '#87702f', '#70702f', '#7f4f2b'], make: (b, d, v, far) => broadleaf(b, d, { trunk: 0.18, fork: 1.75, far, crown: [0, 1, 2, 3].map((i) => { const a = i * 1.7 + d(i); return [i ? 0.75 * Math.sin(a) : 0, i ? 2.7 + 0.35 * d(20 + i) : 3.4, i ? 0.75 * Math.cos(a) : 0, d.range(9 + i, 0.8, 1.1)]; }) }) } },
    log: { r: 1.2, make(b) { // the landmark: 0.6 m thick, right for a vault
      b.post(0.31, 0.25, 6.5, C.bark, { at: [-3.25, 0.26, 0], lean: [0, -Math.PI / 2], sides: 8, solid: true }); b.post(0.26, 0.26, 0.02, C.earth, { at: [-3.27, 0.26, 0], lean: [0, Math.PI / 2], sides: 8 });
      for (const [x, a] of [[-1.4, 0.7], [0.6, -0.6], [1.9, 0.5]]) b.post(0.07, 0.03, 0.8, C.bark, { at: [x, 0.42, 0], lean: [a, a * 0.5], sides: 4 });
      for (const [x, z] of [[-0.6, 0.1], [0.2, -0.05], [1.2, 0.08]]) b.ball(0.2, C.moss, { at: [x, 0.5, z], squash: [1.6, 0.35, 0.8] });
    }, real: { top: 'moss', make(b) {
      b.limb([[-3.27, 0.27, 0], [-1.6, 0.26, 0.03], [0.4, 0.25, -0.02], [2.2, 0.26, 0.02], [3.25, 0.28, 0]], 0.31, 0.24, '#6a5443', { stuff: 'bark', sides: 14, knob: 0.03 }).post(0.3, 0.3, 0.02, '#a98c66', { at: [-3.26, 0.27, 0], lean: [0, Math.PI / 2], sides: 12, stuff: 'wood', top: '' }).post(0.235, 0.235, 0.02, '#a98c66', { at: [3.26, 0.28, 0], lean: [0, Math.PI / 2], sides: 12, stuff: 'wood', top: '' });
      for (const [x, a] of [[-1.4, 0.7], [0.6, -0.6], [1.9, 0.5]]) b.limb([[x, 0.4, 0], [x - 0.1 * a, 0.75, 0.3 * a], [x - 0.5 * a, 1.05, 0.5 * a]], 0.075, 0.025, '#6a5443', { stuff: 'bark', sides: 6, top: '' });
    } } },
    stump: { r: 0.5, make: (b) => b.post(0.34, 0.27, 0.42, C.bark, { sides: 7, solid: true }).post(0.25, 0.25, 0.02, C.earth, { at: [0, 0.42, 0], sides: 7 }) },
    rock: { r: 0.6, variants: 3, tints: [C.stone, '#b5aa9c', '#8f8a88'], make: (b, d) => b.ball(0.55, 'tint', { at: [0, 0.16, 0], squash: [1.1, d.range(1, 0.6, 0.85), 0.9], rough: 0.22, solid: true }).ball(0.26, '#5f8650', { at: [0.16, 0.4, 0.1], squash: [1, 0.35, 1] }),
      real: { top: 'moss', tints: ['#77736b', '#857d70', '#6c6a68'], make: (b, d) => b.stone(0.55, 'tint', { at: [0, 0.16, 0], squash: [1.1, d.range(1, 0.6, 0.85), 0.9], rough: 0.22 }) } },
    slab: { r: 0.6, tints: [C.stone, '#b5aa9c'], real: { tints: ['#7a766e', '#85807a'], make: (b) => b.slab(0.6, 0.5, 'tint') }, make: (b) => b.post(0.62, 0.56, 0.5, 'tint', { sides: 7, solid: true }) },
    root: { r: 0.5, stage: 'small', shadow: true, make: (b) => b.post(0.07, 0.04, 1.7, C.bark, { at: [-0.85, 0.02, 0], lean: [0, -Math.PI / 2], sides: 5, solid: true }).post(0.05, 0.03, 0.8, C.bark, { at: [0, 0.02, 0], lean: [1.4, 0.6], sides: 4 }) },
    fern: { r: 0, stage: 'small', variants: 2, tints: ['#4f8a55', '#6f9f4f', '#3b7f63'], make(b, d) { for (let i = 0; i < 6; i++) b.sheet(0.2, d.range(i, 0.4, 0.62), 'tint', { turn: i * 1.05 + d(i + 9), lean: [0.85, 0], tip: 0, sway: 0.5 }); }, real: { tints: ['#54692f', '#637336', '#4b602c'], make: (b, d) => rosette(b, d, { leaf: 'fern', n: 11, long: 0.72 }) } },
    grass: { r: 0, stage: 'small', tints: ['#8fae5d', '#a5b860', '#7f9f58'], make(b, d) { for (let i = 0; i < 4; i++) b.sheet(0.06, d.range(i, 0.16, 0.3), 'tint', { at: [0.1 * (d(i + 5) - 0.5), 0, 0.1 * (d(i + 9) - 0.5)], turn: i * 1.6, lean: [0.3, 0], tip: 0, sway: 0.6 }); }, real: { tints: ['#66742f', '#7b7d3c', '#58682c'], make: (b, d) => tuft(b, d, { h: 0.34, w: 0.36 }) } },
    mushroom: { r: 0, stage: 'small', tints: [C.coral, C.coral, C.mustard], make(b) { for (const [x, z, s] of [[0, 0, 1], [0.13, 0.05, 0.7], [-0.04, 0.13, 0.55]]) b.post(0.025 * s, 0.02 * s, 0.13 * s, C.cream, { at: [x, 0, z], sides: 5 }).cone(0.085 * s, 0.08 * s, 'tint', { at: [x, 0.11 * s, z], sides: 7 }); }, real: { tints: ['#8a3423', '#7c3a26', '#94703a'], make(b) { for (const [x, z, s] of [[0, 0, 1], [0.13, 0.05, 0.7], [-0.04, 0.13, 0.55]]) b.limb([[x, -0.01, z], [x + 0.012 * s, 0.07 * s, z], [x, 0.14 * s, z]], 0.02 * s, 0.015 * s, '#b8ab90', { sides: 5, stuff: 'skin' }).lathe([[0.012 * s, 0], [0.07 * s, -0.012 * s], [0.078 * s, 0.004 * s], [0.055 * s, 0.045 * s], [0, 0.066 * s]], 'tint', { at: [x, 0.125 * s, z], sides: 8, lean: [0.16 * s, 0.1], stuff: 'skin' }); } } },
    flower: { r: 0, stage: 'small', tints: [C.cream, C.mustard, '#e79a78'], make: (b) => b.sheet(0.015, 0.22, C.moss, { sway: 0.6 }).ball(0.045, 'tint', { at: [0, 0.23, 0], squash: [1, 0.6, 1], sway: 0.6 }) },
  },

  scatter: [ // big ones first: whoever stands first keeps his place
    { kind: 'pine', step: 2.2, min: 0.12, most: 0.85, size: [0.75, 1.25], where: (x, z, p) => step(5.5, 11, hypot(x * 0.9, z)) * step(1.4, 2.2, p.plan.path.near(x, z).d) * step(1.6, 2.4, p.plan.stream.near(x, z).d) },
    { kind: 'pine', name: 'far', reach: 44, step: 4.6, min: 0.5, most: 0.75, size: [1.1, 1.9], where: (x, z, p) => (hypot(x, z) > 20 && p.plan.stream.near(x, z).d > 3 ? 1 : 0) },
    { kind: 'oak', step: 3.6, min: 0.05, most: 0.5, size: [0.8, 1.2], where: (x, z, p) => step(4, 8, hypot(x, z)) * step(1.6, 2.4, p.plan.path.near(x, z).d) * step(1.8, 2.6, p.plan.stream.near(x, z).d) },
    { kind: 'rock', step: 2.6, min: 0.04, most: 0.32, size: [0.5, 1.4], sink: 0.12, where: (x, z, p) => step(1.1, 1.6, p.plan.path.near(x, z).d) },
    { kind: 'stump', step: 4, min: 0, most: 0.3, where: (x, z, p) => step(1.3, 1.6, p.plan.path.near(x, z).d) * step(1.8, 2, p.plan.stream.near(x, z).d) },
    { kind: 'fern', step: 1.1, min: 0.02, most: 0.5, size: [0.7, 1.5], where: (x, z, p) => (p.on(x, z) === 'moss' ? 1 : 0.15) * step(1.2, 1.6, p.plan.path.near(x, z).d) * step(1, 1.4, p.plan.stream.near(x, z).d) },
    { kind: 'grass', step: 0.75, min: 0.05, most: 0.75, size: [0.7, 1.5], where: (x, z, p) => (p.on(x, z) === 'grass' ? 1 : 0.1) * step(0.9, 1.2, p.plan.path.near(x, z).d) },
    { kind: 'mushroom', step: 1.7, min: 0, most: 0.35, size: [0.8, 1.7], where: (x, z, p) => (p.on(x, z) === 'moss' || p.on(x, z) === 'leaves' ? 1 : 0.1) },
    { kind: 'flower', step: 1.2, min: 0.04, most: 0.4, where: (x, z, p) => (p.on(x, z) === 'grass' ? step(10, 5, hypot(x, z)) : 0) },
  ],

  pieces(p, put) {
    const { path, ford } = p.plan, d = p.dice('log'), fx = Math.sin(ford.turn), fz = Math.cos(ford.turn);
    put('log', 'log', { x: d.range(0, 4.5, 6), z: d.range(1, -3, -1), turn: d.range(2, 0.6, 1.4) });
    // stones across the stream, their tops level with the banks
    for (let i = -1; i <= 1; i++) put('stone/' + i, 'slab', { x: ford.x + fx * i * 1.22, z: ford.z + fz * i * 1.22, y: -0.46, turn: i, on: [ford.x - fx * 2.2, ford.z - fz * 2.2] });
    // roots across the path: something to step over, only on difficult ground
    for (let i = 0; i < 5; i++) if (p.hard > 0.25 + i * 0.13) { const a = path.at(0.36 + i * 0.045), e = p.dice('root', i); put('root/' + i, 'root', { x: a.x, z: a.z, turn: a.turn + e.range(0, -0.3, 0.3) }); }
  },
};
