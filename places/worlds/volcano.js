// Volcano: dark ground split by glowing cracks, a river of lava with stepping stones, a dry causeway, and the cone on the skyline.
import { C, lerp, step, line, hypot, sin, cos, PI, abs, max, min, round, clamp } from '../kit.js';
import { chip, lumpy, puff, rockbar, volcano } from '../looks-3.js';

const START = [0, -12.5, 0], SHEET = -0.14, TOP = 0.1;                                       // SHEET: height of the glowing lava. Whatever the ground does below it, burns
const CONE = [5, 45];                                                              // the volcano itself stands outside the 30 m
const HOT = '#ff6a1f', ROCK = ['#4b3f45', '#574448', '#40383f', '#5d4a48'];

export default {
  id: 'volcano', version: 1, start: START, camera: { dist: 33, pitch: 0.36, yaw: 3.36, x: 0, y: 2.6, z: 2 }, portrait: { dist: 30, pitch: 0.24, yaw: 3.38, y: 4.2 },
  route: (p) => [0.16, 0.3, 0.4, 0.5, 0.6, 0.72, 0.84, 0.95].map((t) => { const a = p.plan.way.at(t); return [a.x, a.z]; }).filter((a) => a[1] > START[1] + 1),

  // where the lava runs, where the dry way crosses it, and where the stones are
  plan(p) {
    const d = p.dice('lava'), side = d(0) < 0.5 ? -1 : 1, dry = side * d.range(1, 6.4, 8.2);
    const river = line([[-60, d.range(2, 6, 14)], [-20, d.range(3, 0, 6)], [-8, d.range(4, -2.5, 1.5)], [0, d.range(5, -1, 2)], [8, d.range(6, -2, 1.5)], [20, d.range(7, -5, 3)], [60, d.range(8, -8, 4)]], 5);
    const mid = river.near(dry, 0), way = line([[0, -14], [0, -11.2], [dry * 0.6, -7.5], [dry, mid.z - 3], [dry, mid.z + 3], [dry * 0.55, 8], [d.range(9, -1.5, 1.5), 11.5]], 6);
    // the stones: a row across the river near the middle, from bank to bank
    const at = river.near(-side * d.range(10, 0.5, 2.5), 0), n = p.dice('stones');
    const wide = lerp(1.5, 2.6, p.hard), size = lerp(1.6, 1.25, p.hard) / 1.25, pitch = size * 1.25 + lerp(0.04, 0.17, p.hard), count = Math.ceil((2 * wide + 1.5) / pitch);
    // how far to the dry way? Asked twice for every corner of the ground (height, then paint), so remembered there
    const seen = new Float32Array(121 * 121).fill(-1), off = (x, z) => { const i = (x + 15) * 4, k = (z + 15) * 4; if (i < 0 || k < 0 || i > 120 || k > 120 || i % 1 || k % 1) return way.near(x, z).d; const j = i * 121 + k; if (seen[j] < 0) seen[j] = way.near(x, z).d; return seen[j]; };
    return { river, way, off, dry, mid, side, cross: { x: at.x, z: at.z }, row: { size, pitch, count, end: count * pitch / 2 }, trail: line([[START[0], START[1]], [at.x, at.z - count * pitch / 2 - 1], [at.x, at.z + count * pitch / 2 + 1]], 1), hills: p.hills('ground'), cracks: p.cells('cracks'), wide, n };
  },

  ground: {
    cell: 0.25,
    paints: [
      { name: 'ash', colour: '#51444a', real: { stuff: 'soil', colour: '#4a4541', steep: 'warm rock' } }, { name: 'black rock', colour: '#3a3239', real: { stuff: 'clinker', colour: '#3c393a' } }, { name: 'warm rock', colour: '#6d4543', real: { stuff: 'clinker', colour: '#54463e' } }, { name: 'glowing edge', colour: '#d9573f', real: { stuff: 'clinker', colour: '#3d3330', high: 0.1 } },
      { name: 'lava', colour: HOT, hot: true, real: { stuff: 'lava', colour: '#6a2008', glow: 0.6 } }, { name: 'dust way', colour: '#927a72', real: { stuff: 'soil', colour: '#6a5d51' } },
    ],
    height(x, z, p) {
      const { river, off, cracks, hills, wide, mid, dry } = p.plan, r = hypot(x, z), w = off(x, z), s = river.near(x, z).d - wide - 0.35 * hills(x / 2.5 + 40, z / 2.5), c = cracks(x / 3.4, z / 3.4);
      let h = (0.06 + 0.5 * hills(x / 8, z / 8)) * lerp(0.1, 0.8, p.hard) * step(0.9, 3.2, w); h = max(h, -0.03);
      const isle = step(1.35, 2.1, w);                                                                  // no crack and no river on the dry way
      h += 0.16 * step(1.5, 0.3, s) * step(-0.2, 0.3, s) * isle;                                        // a crust along the bank
      h = lerp(h, -0.5, step(0.25, -0.35, s) * isle);
      const { cross, row } = p.plan, ex = abs(x - cross.x), ez = abs(z - cross.z);                          // level ground where the stones begin and end
      h = lerp(TOP, h, max(step(1.1, 2, ex), step(row.end + 1.2, row.end + 2.6, ez), step(row.end - 0.3, row.end - 0.55, ez)));
      const share = lerp(0.12, 0.62, max(p.hard * 0.75, p.rich)), on = step(share, share - 0.12, 0.5 + 0.5 * hills(x / 6 + 70, z / 6)) * step(1.5, 2.6, w) * step(1.8, 3, hypot(x - START[0], z - START[1])) * max(step(1.8, 3, ex), step(row.end + 2, row.end + 3.5, ez));
      h = lerp(h, -0.42, step(0.075, 0.035, c.edge) * on * step(20, 15, r));                            // cracks between the plates
      if (r <= 18) return h;
      return h + 7.5 * step(18, 46, r) * (0.75 + 0.45 * hills(x / 11, z / 11)) * step(3, 9, river.near(x, z).d) * lerp(0.15, 1, step(15, 27, hypot(x - CONE[0], z - CONE[1])));
    },
    paint(x, z, h, slope, p) {
      if (h < SHEET - 0.02) return 'lava'; if (h < SHEET + 0.1 && slope > 0.25) return 'glowing edge'; const w = p.plan.off(x, z); if (w < 0.95 + 0.2 * p.plan.hills(x, z)) return 'dust way';
      const n = p.plan.hills(x / 3 + 20, z / 3); return slope > 0.55 ? 'warm rock' : n > 0.15 ? 'black rock' : n < -0.45 ? 'warm rock' : 'ash';
    },
    far: (x, z, h, p) => (p.plan.river.near(x, z).d < p.plan.wide ? 'lava' : hypot(x - CONE[0], z - CONE[1]) < 21 ? 'warm rock' : p.plan.hills(x / 9, z / 9) > 0 ? 'black rock' : 'ash'),
  },
  water: { real: { lava: 1.7, flow: [0.05, 0.012], throws: 0.35 }, y: SHEET, colour: HOT, clear: 0.12, wave: 0.012, glow: 0.95, area: [0, 0, 76, 46] },

  light: { sky: ['#8a3a34', '#b34a35', '#5d2a33', '#2a1a26'], hemi: ['#e08a6c', '#a03a26', 2.6], sun: ['#ffb27a', 1.7, 300, 24], fog: ['#7c3633', 26, 110], stars: 0 },
  // the new look (README): evening under a sky full of ash. The river lights the rocks from below, the last sun comes in low from the side
  real: {
    air: { sun: [300, 17], own: 1, sky: ['#74594b', '#5c5353', '#4b4c54', '#43464f'], light: 0.55, sunlight: 0.7, sunColour: '#ffd0ac', skylight: 1.25, clouds: 0, fog: [14, 120, 18], ground: '#4a3a33', glow: 1.5, spill: 5 },
    stuff: { [C.mustard]: 'wood' }, colours: { [C.mustard]: '#8a6c3c' },
  },
  weather: (p) => [{ real: { size: [0.016, 0.016, 0.016] }, count: round(60 + 220 * p.rich), colour: '#ffb14a', size: [0.05, 0.05, 0.05], fall: -0.7, drift: 0.8, top: 8, low: -0.1, blink: 1.1 }, { real: { size: [0.022, 0.018], colour: '#77706e', opacity: 0.55 }, count: round(40 + 120 * p.rich), colour: '#8a7a80', size: [0.06, 0.05], flat: true, fall: 0.3, drift: 0.5, spin: 1.2, top: 9, opacity: 0.7 }],

  kinds: {
    mountain: { r: 6, block: false, shadow: false, hand: false, real: { spill: false, make: (b, d) => volcano(b, d) }, make(b, d) { // three rings of slope, a broken rim, a glowing throat and lava running down
      const N = 14, rings = [[17, 0], [11.5, 4.6], [7, 10], [4.1, 15.2]], at = (k, i) => { const j = i % N, a = j / N * 2 * PI, u = 1 + 0.14 * (d(k * 40 + j) - 0.5); return [rings[k][0] * u * sin(a), rings[k][1] + (k === 3 ? 1.6 * (d(200 + j) - 0.4) : k ? 0.8 * (d(300 + k * 20 + j) - 0.5) : 0), rings[k][0] * u * cos(a)]; };
      const tone = ['#46343c', '#563b40', '#6b4142'];
      for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) { const A = at(k, i), B = at(k, i + 1), D = at(k + 1, i), E = at(k + 1, i + 1), c = d(400 + k * 20 + i); b.tris([...A, ...B, ...E], c > 0.6 ? tone[(k + 1) % 3] : tone[k]).tris([...A, ...E, ...D], c < 0.3 ? tone[(k + 2) % 3] : tone[k]); }
      for (let i = 0; i < N; i++) { const A = at(3, i), B = at(3, i + 1), m = [A[0] * 0.72, 14.2, A[2] * 0.72], n = [B[0] * 0.72, 14.2, B[2] * 0.72]; b.tris([...A, ...B, ...n, ...A, ...n, ...m], '#ff8a3a', { glow: 0.85 }).tris([...m, ...n, 0, 14, 0], '#ffd27a', { glow: 1 }); }
      // streams: they start at the rim and follow the slope, facing the place (-z)
      for (const [f, w, last] of [[7, 0.55, 0], [6, 0.3, 1], [9, 0.35, 0.5], [4, 0.25, 1.4]]) for (let k = 2; k >= Math.floor(last); k--) { const p = (q, u) => { const A = at(q, f), B = at(q, f + 1), g = 0.5 + 0.12 * (d(500 + f * 5 + q) - 0.5); return [0, 1, 2].map((m) => (lerp(A[m], B[m], g) + u * (B[m] - A[m]) / hypot(B[0] - A[0], B[2] - A[2])) * (m === 1 ? 1 : 1.03) + (m === 1 ? 0.25 : 0)); }; const e = w * (1 + 0.5 * (2 - k)), A = p(k, -e * 1.2), B = p(k, e * 1.2), D = p(k + 1, -e), E = p(k + 1, e); b.tris([...A, ...B, ...E, ...A, ...E, ...D], k > 1 ? '#ffb347' : HOT, { glow: 1 }); }
    } },
    stone: { r: 0.6, stage: 'big', label: 'stepping stone', tints: ROCK, real: { tints: ['#57534f', '#5f5852', '#4e4b49', '#625a50'], make(b, d) { b.lathe([[0.72, 0.02], [0.76, 0.24], [0.735, 0.44], [0.728, 0.58], [0.7, 0.612], [0.62, 0.622], [0, 0.624]], 'tint', { sides: 6, turn: PI / 6, stuff: 'rock' }); b.lathe([[0.79, 0.1], [0.8, 0.2], [0.76, 0.27]], '#2c2422', { sides: 12, stuff: 'clinker' }); } }, make: (b) => b.post(0.76, 0.72, 0.62, 'tint', { sides: 6, solid: true, turn: PI / 6 }).post(0.79, 0.775, 0.3, '#c2452e', { sides: 6, turn: PI / 6, glow: 0.45 }).post(0.6, 0.57, 0.015, '#7a6162', { at: [0, 0.62, 0], sides: 6, turn: PI / 6 }) },          // drawn 1.25 m across the flats
    column: { r: 0.8, variants: 3, label: 'basalt columns', tints: ROCK, real: { tints: ['#565250', '#5d5752', '#4c4a49', '#605950'], make(b, d) { for (let i = 0; i < 13; i++) { const own = i < 7, a = i * 1.047 + (own ? 0 : 0.52), r = i ? (own ? 0.435 : 0.76) : 0, h = own ? (i ? 0.5 : 1.7) + 1.1 * d(i) : 0.12 + 0.35 * d(i + 40), q = 0.8 + 0.2 * d(i + 60), R = 0.25, P = []; let y = -0.1; while (y < h) { const s = min(h - y, 0.22 + 0.2 * d(P.length + i * 9)); P.push([R - 0.012, y], [R, y + 0.02], [R, y + s - 0.02], [R - 0.012, y + s]); y += s; } P.push([0, h + 0.03 * d(i + 80)]); b.lathe(P, 'tint', { at: [r * sin(a), 0, r * cos(a)], sides: 6, turn: 0.04 * d(i + 90), lean: [0.03 * (d(i + 100) - 0.5), 0.03 * (d(i + 110) - 0.5)], stuff: 'rock', hue: [q, q, q] }); } } }, make(b, d) { for (let i = 0; i < 7; i++) { const a = i * 1.047, r = i ? 0.42 : 0; b.post(0.25, 0.24, (i ? 0.5 : 1.7) + 1.1 * d(i), i % 3 ? 'tint' : '#6a5557', { at: [r * sin(a), 0, r * cos(a)], sides: 6, solid: true }); } } },
    spike: { r: 0.6, variants: 3, label: 'rock spike', tints: ROCK, real: { tints: ['#4c4744', '#554c46', '#433f3e', '#5a4d45'], make(b, d) { const spire = (r, h, at, lean, k) => { const n = 7, R = []; for (let i = 0; i <= n; i++) { const t = i / n; R.push([i === n ? 0 : r * (1 - t ** 1.5) ** 0.9 * (1 + 0.4 * (d(k + i) - 0.5)) + 0.03, h * t - 0.1]); } lumpy(b, d, R, 'tint', { at, lean, sides: 9, lumps: 0.42, seed: k, bend: [0.3 * r * (d(k + 9) - 0.5), 0.3 * r * (d(k + 10) - 0.5)], angle: 0.5, stuff: 'rock' }); }; spire(0.55, d.range(0, 1.7, 3) + 0.1, [0, 0, 0], [0.16 * (d(1) - 0.5), 0.3 * (d(2) - 0.5)], 20); spire(0.36, d.range(3, 0.8, 1.5), [0.42, 0, 0.15], [0.1, -0.3], 40); spire(0.3, d.range(4, 0.5, 1), [-0.34, 0, 0.3], [0.3, 0.25], 60); for (let i = 0; i < 7; i++) chip(b, d, 0.05 + 0.1 * d(i + 80), 'tint', { at: [0.8 * sin(i * 2.4), 0.03, 0.75 * cos(i * 2.4)], seed: i * 6 + 90 }); } }, make(b, d) { b.cone(0.55, d.range(0, 1.7, 3), 'tint', { sides: 5, lean: [0.16 * (d(1) - 0.5), 0.3 * (d(2) - 0.5)], solid: true }).cone(0.36, d.range(3, 0.8, 1.5), '#5d4a50', { at: [0.42, 0, 0.15], sides: 5, lean: [0.1, -0.3] }).cone(0.3, d.range(4, 0.5, 1), 'tint', { at: [-0.34, 0, 0.3], sides: 4, lean: [0.3, 0.25] }); } },
    boulder: { r: 0.55, variants: 3, label: 'lava rock', tints: ROCK, real: { tints: ['#4a4543', '#534a45', '#403d3d', '#584c44'], make: (b, d) => { b.stone(0.55, 'tint', { at: [0, 0.22, 0], squash: [1.1, d.range(1, 0.65, 0.9), 0.95], rough: 0.42, fine: 2, stuff: 'clinker' }); for (let i = 0; i < 5; i++) chip(b, d, 0.05 + 0.09 * d(i + 80), 'tint', { at: [0.66 * sin(i * 2.4 + 1), 0.03, 0.62 * cos(i * 2.4 + 1)], seed: i * 6 + 90, stuff: 'clinker' }); } }, make: (b, d) => b.ball(0.55, 'tint', { at: [0, 0.22, 0], squash: [1.1, d.range(1, 0.65, 0.9), 0.95], rough: 0.24, solid: true }).box(0.5, 0.05, 0.09, HOT, { at: [0.05, 0.14, 0.42], turn: 0.3, lean: [0.3, 0.3], glow: 1 }) },
    deadtree: { r: 0.45, variants: 3, label: 'burnt tree', tints: ['#2a2226', '#33282b'], real: { tints: ['#2b2725', '#35302c'], make(b, d) { // charred, the bark split
      const h = d.range(0, 2, 3), lx = 0.2 * (d(2) - 0.5) * h, lz = 0.1 * (d(1) - 0.5) * h, at = (t) => [-lx * t, h * t, lz * t]; b.limb([[0, -0.1, 0], [0.02, 0.15, 0], [at(0.35)[0] + 0.05, h * 0.35, at(0.35)[2]], [at(0.7)[0] - 0.04, h * 0.7, at(0.7)[2] + 0.03], at(1)], 0.17, 0.05, 'tint', { sides: 9, foot: 1.4, knob: 0.07, stuff: 'bark' });
      for (let i = 0; i < 7; i++) { const a = i * 1.9 + d(i + 3), t = d.range(i + 10, 0.4, 0.97), l = d.range(i + 20, 0.5, 1.15), o = at(t), p = [o[0] + 0.5 * l * sin(a), o[1] + 0.28 * l, o[2] + 0.5 * l * cos(a)], q = [p[0] + 0.32 * l * sin(a + 0.5), p[1] + 0.4 * l, p[2] + 0.32 * l * cos(a + 0.5)]; b.limb([o, p, q], 0.05, 0.012, 'tint', { sides: 5, stuff: 'bark' }).limb([p, [p[0] + 0.3 * l * sin(a - 0.9), p[1] + 0.16 * l, p[2] + 0.3 * l * cos(a - 0.9)]], 0.02, 0.007, 'tint', { sides: 4, stuff: 'bark' }); if (i % 2) b.card('bare', 0.45, 0.55, '#3a332e', { at: q, turn: a, lean: [0.7, 0.3], sway: 0.1 }); }
    } }, make(b, d) {
      const h = d.range(0, 2, 3); b.post(0.18, 0.08, h, 'tint', { sides: 5, lean: [0.1 * (d(1) - 0.5), 0.2 * (d(2) - 0.5)], solid: true }); for (let i = 0; i < 5; i++) { const a = i * 1.9 + d(i + 3), y = h * d.range(i + 10, 0.45, 0.95), l = d.range(i + 20, 0.6, 1.2); b.post(0.06, 0.02, l, 'tint', { at: [0, y, 0], turn: a, lean: [0.9, 0], sides: 4 }).post(0.03, 0.01, l * 0.55, 'tint', { at: [l * 0.5 * sin(a), y + l * 0.36, l * 0.5 * cos(a)], turn: a + 0.6, lean: [0.35, 0], sides: 3 }); } b.box(0.07, 0.35, 0.05, HOT, { at: [0, 0.35, 0.15], glow: 1 }).box(0.05, 0.22, 0.05, HOT, { at: [0.06, 0.8, 0.11], glow: 0.9 });
    } },
    arch: { r: 1.6, label: 'rock arch', tints: ['#574448'], real: { tints: ['#4f4844'], make(b, d) { rockbar(b, d, [[-1.56, -0.3, 0], [-1.55, 0.35, 0.03], [-1.45, 1.0, 0], [-1.3, 1.6, -0.04], [-0.98, 2.15, 0], [-0.5, 2.5, 0.05], [0.05, 2.62, 0], [0.55, 2.48, -0.04], [0.95, 2.15, 0], [1.28, 1.6, 0.04], [1.46, 1.0, 0], [1.55, 0.35, -0.03], [1.56, -0.3, 0]], 0.46, 'tint', { arch: true, flat: 1, lumps: 0.26, sides: 14, ends: 1.35, stuff: 'rock' }); for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1; b.stone(0.1 + 0.14 * d(i + 50), 'tint', { at: [s * (1.55 + 0.55 * (d(i + 60) - 0.5)), 0.05, 0.75 * (d(i + 70) - 0.5) * 1.6], rough: 0.3, stuff: 'rock' }); } } }, make(b) { for (const [x, y, w, h, l] of [[-1.5, -0.1, 0.95, 1.5, 0.1], [1.5, -0.1, 0.85, 1.6, -0.12], [-1.28, 1.2, 0.8, 1.15, -0.45], [1.24, 1.3, 0.75, 1.15, 0.5]]) b.post(w * 0.62, w * 0.5, h, 'tint', { at: [x, y, 0], lean: [0, l], sides: 6, solid: true }); b.post(0.42, 0.38, 2, '#5d4a50', { at: [-1, 2.42, 0], lean: [0.05, -PI / 2], sides: 6, solid: true }).cone(0.2, 0.6, 'tint', { at: [0.3, 2.3, 0], lean: [PI, 0], sides: 5 }).cone(0.14, 0.4, 'tint', { at: [-0.4, 2.3, 0.05], lean: [PI, 0], sides: 5 }); } },
    vent: { r: 0.6, label: 'smoking vent', tints: ROCK, real: { tints: ['#4a423d', '#53463e', '#403b39', '#584a40'], make(b, d) { lumpy(b, d, [[0.86, -0.1], [0.74, 0.06], [0.58, 0.24], [0.45, 0.42], [0.37, 0.54], [0.31, 0.57], [0.25, 0.5], [0.22, 0.36]], 'tint', { sides: 16, lumps: 0.16, stuff: 'clinker' }); b.lathe([[0.28, 0.38], [0.14, 0.41], [0, 0.4]], '#f0561a', { sides: 12, glow: 0.62, stuff: 'clinker' }); for (let i = 0; i < 6; i++) chip(b, d, 0.06 + 0.1 * d(i + 80), i % 2 ? 'tint' : '#7d6c3c', { at: [0.8 * sin(i * 1.3), 0.03, 0.8 * cos(i * 1.3)], seed: i * 6 + 90, stuff: 'clinker' }); } }, make(b) { b.post(0.75, 0.34, 0.55, 'tint', { sides: 7, solid: true }).post(0.28, 0.28, 0.02, '#ffc35a', { at: [0, 0.55, 0], sides: 7, glow: 1 }).cone(0.25, 0.4, '#5d4a50', { at: [0.62, 0, 0.2], sides: 5 }); } },
    smoke: { r: 0, stage: 'light', block: false, shadow: false, clear: 0.62, hand: false, tints: ['#6d5358', '#7d5a58', '#5d4a50'], real: { soft: 0.3, clear: 0.42, tints: ['#8a8380', '#7d7572', '#6f6866'], make: (b, d) => { for (let i = 0; i < 4; i++) puff(b, d, 0.36, [1, 0.9, 1], 'tint', { at: [0.22 * sin(i * 2.4), 0.2 * (i - 1.5) * 0.7, 0.22 * cos(i * 2.4)], seed: i * 5 }); } }, make: (b) => b.ball(0.5, 'tint', { rough: 0.12 }), // one puff: it rises, grows and starts again
      move(t, o, m) { const long = o.big ? 14 : 7, k = (t / long + o.dice + (o.part ?? 0)) % 1; m.y = (o.big ? 11 : 3.6) * k; m.x = (o.big ? 5 : 0.9) * k * k; m.turn = t * 0.2; m.size = max(0.02, step(0, 0.2, k) * step(1, 0.7, k) * (0.4 + 1.3 * k)); } },
    embers: { r: 0, stage: 'small', label: 'glowing embers', tints: [HOT, '#ff8a3a', C.coral], real: { tints: ['#ff6a22', '#ff7f30', '#e24a1c'], spill: false, make(b, d) { for (let i = 0; i < 9; i++) { const o = { at: [0.44 * (d(i + 9) - 0.5), 0.012, 0.44 * (d(i + 19) - 0.5)], seed: i * 7 }, r = d.range(i, 0.014, 0.045); if (i % 3) chip(b, d, r, '#2c2624', { ...o, stuff: 'clinker' }); else chip(b, d, r, 'tint', { ...o, glow: 0.75, stuff: 'clinker' }); } } }, make(b, d) { for (let i = 0; i < 6; i++) b.ball(d.range(i, 0.018, 0.045), 'tint', { at: [0.4 * (d(i + 9) - 0.5), 0.03, 0.4 * (d(i + 19) - 0.5)], glow: 1 }); } },
    shard: { r: 0, stage: 'small', shadow: true, label: 'obsidian', tints: ['#2a2230', '#3b2f42'], real: { tints: ['#1a191c', '#232126'], make(b, d) { for (let i = 0; i < 5; i++) lumpy(b, d, [[0.055, -0.03], [0.065, 0.04], [0.035, 0.12], [0, d.range(i, 0.14, 0.32)]], 'tint', { at: [0.26 * (d(i + 5) - 0.5), -0.02, 0.26 * (d(i + 9) - 0.5)], lean: [1.1 * (d(i + 13) - 0.5), 1.1 * (d(i + 17) - 0.5)], sides: 5, lumps: 0.4, seed: i * 8, angle: 0.05, stuff: 'plastic' }); } }, make(b, d) { for (let i = 0; i < 3; i++) b.cone(0.1, d.range(i, 0.2, 0.45), 'tint', { at: [0.2 * (d(i + 5) - 0.5), -0.02, 0.2 * (d(i + 9) - 0.5)], lean: [0.8 * (d(i + 13) - 0.5), 0.8 * (d(i + 17) - 0.5)], sides: 4 }); } },
  },

  scatter: [
    { kind: 'spike', step: 2.6, min: 0.06, most: 0.5, size: [0.6, 1.3], sink: 0.1, where: (x, z, p) => dry(x, z, p, 0.75) * step(2.4, 3.6, p.plan.way.near(x, z).d) * step(3, 8, hypot(x, z)) * edges(x, z) },
    { kind: 'spike', name: 'far', reach: 36, step: 5, min: 0.2, most: 0.55, size: [1.4, 2.8], sink: 0.2, where: (x, z, p) => (hypot(x, z) > 19 && z > -14 && p.plan.river.near(x, z).d > 5 && hypot(x - CONE[0], z - CONE[1]) > 15 ? 1 : 0) },
    { kind: 'deadtree', step: 3, min: 0.06, most: 0.5, size: [0.8, 1.3], where: (x, z, p) => dry(x, z, p, 0.5) * step(1.7, 2.4, p.plan.way.near(x, z).d) },
    { kind: 'column', step: 4, min: 0.04, most: 0.4, size: [0.8, 1.2], sink: 0.1, where: (x, z, p) => dry(x, z, p, 0.8) * step(2.4, 3.4, p.plan.way.near(x, z).d) * edges(x, z) },
    { kind: 'boulder', step: 2, min: 0.05, most: 0.4, size: [0.45, 1.2], sink: 0.08, where: (x, z, p) => dry(x, z, p, 0.5) * step(1.5, 2, p.plan.way.near(x, z).d) },
    { kind: 'shard', step: 1.1, min: 0.03, most: 0.4, size: [0.7, 1.6], where: (x, z, p) => dry(x, z, p, 0.2) * step(1.1, 1.4, p.plan.way.near(x, z).d) },
    { kind: 'embers', step: 1.3, min: 0.05, most: 0.5, size: [0.8, 1.6], where: (x, z, p) => dry(x, z, p, 0.2) * step(1, 1.3, p.plan.way.near(x, z).d) * (p.on(x, z) === 'glowing edge' ? 1 : 0.35) },
  ],

  pieces(p, put) {
    const { cross, river, wide, n, way, side, row } = p.plan;
    put('mountain', 'mountain', { x: CONE[0], z: CONE[1], y: -0.6, on: [0, -30], size: 0.8 });
    for (let i = 0; i < 6; i++) put('plume/' + i, 'smoke', { x: CONE[0], z: CONE[1], y: 11.5, on: [0, -30], size: 5, big: true, part: i / 6, need: i < 3 ? 0 : 0.3 });
    // stepping stones, bank to bank: a gap of 5 to 20 cm between them, and tops that differ by up to 12 cm. Straight along z, as the river runs along x
    const { size, pitch, count, end } = row;
    for (let i = 0; i < 6; i++) { if (i >= count) break; put('stone/' + i, 'stone', { x: cross.x + 0.12 * p.hard * (n(i) - 0.5), z: cross.z + (i - (count - 1) / 2) * pitch, y: TOP - 0.62 * size + lerp(0, 0.12, p.hard) * (n(i + 9) - 0.4), on: [0, START[1]], turn: 0, size }); }
    for (const k of [-1, 1]) put('mark/' + k, 'post', { x: cross.x + 1.05, z: cross.z + k * (end + 0.25), y: -0.1, s: [0.14, 1.2, 0.14], colour: C.mustard });
    // things with a place of their own
    const a = way.at(0.93); put('arch', 'arch', { x: a.x, z: a.z, turn: a.turn, y: -0.15, size: 1.12 });
    for (let i = 0; i < 4; i++) { const d = p.dice('vent', i), x = [-side * 9.5, side * 2.2, -side * 5, side * 12][i] + d.range(0, -1, 1), z = [7.5, 5.5, -7.5, -9][i] + d.range(1, -1, 1); if (river.near(x, z).d < wide + 1.2) continue; put('vent/' + i, 'vent', { x, z, y: -0.08, size: d.range(2, 0.9, 1.4), need: i * 0.22 }); for (let k = 0; k < 3; k++) put(`puff/${i}/${k}`, 'smoke', { x, z, y: 0.5, part: k / 3, need: max(0.05, i * 0.22) }); }
  },
};
/** 1 on solid ground, 0 in or close to lava (r: how much room it needs) */
function dry(x, z, p, r) { for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (p.H(x + a, z + b) < SHEET + 0.08) return 0; return p.plan.trail.near(x, z).d > 0.75 + r ? 1 : 0; }
/** tall things keep to the sides and the back, where they hide nothing */
function edges(x, z) { return max(step(7, 11, abs(x)), step(6, 10, z)); }
