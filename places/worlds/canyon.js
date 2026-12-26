// Desert canyon at sunset: a dry river bed between striped walls, a rock arch across it, a ledge along the right-hand wall.
// The walls are ground: a slope cut into layers, one colour per layer. So the brushes can dig and paint them like everything else.
import { C, hypot, lerp, step, clamp, noise, sin, cos, abs, max, min, floor, PI } from '../kit.js';
import { skin, standing, dyed, cactus, agave, layers } from '../looks-1.js';
import { tuft } from '../leaves.js';

const LAYERS = ['red rock', 'orange rock', 'pale rock', 'rust rock', 'orange rock', 'plum rock', 'pale rock', 'red rock'];
const BAND = ['#b9573f', '#dc8a55', '#f0c08a', '#a9573f', '#dc8a55', '#8d4a45', '#f0c08a', '#c4623f'];      // the same stripes for the arch and the table mountains
const ARCH = 7.5, ON = -8.5, OFF = 4.5;                                          // z of the arch; where the ledge begins and ends
const THICK = 1.1, strip = (h, bend = 0) => (((floor((h + bend) / THICK) % 8) + 8) % 8);

const TAU2 = PI * 2, TRUE = ['#8a4c37', '#9c6245', '#ac8767', '#7c4633', '#9c6245', '#6b433b', '#ac8767', '#8a4c37'];      // the same layers as they are outside, dull and dusty
export default {
  id: 'canyon', version: 1,
  start: (p) => [p.plan.bed(-12), -12, 0],
  route: (p) => [-9.5, -7, -4.5, -2, 0.5, 3, 5.5, 8, 10.5, 12.5].map((z) => [p.plan.bed(z), z]),
  camera: { dist: 30, pitch: 0.31, yaw: PI + 0.2, x: 0, y: 1.6, z: 0.5 }, portrait: { dist: 23, pitch: 0.24, yaw: PI + 0.24 },

  plan(p) {
    const d = p.dice('river'), a = d.range(0, 0, 6.28), swing = d.range(1, 1.2, 2.4), long = d.range(2, 0.2, 0.28), rough = p.noise('wall'), hills = p.hills('dunes'), wave = p.noise('bands');
    const bed = (z) => swing * sin(z * long + a) * (1 - 0.5 * step(20, 60, abs(z)));
    const inLedge = (z) => step(ON - 2.6, ON - 0.8, z) * step(OFF + 2.6, OFF + 0.8, z), wide = lerp(1.75, 1.1, p.hard);
    // metres from the bed to the foot of the wall. The canyon opens towards the desert in the south
    const free = (z, side) => 5.3 + (1.5 * rough(side * 9.3, z / 4.5) + 0.3 * rough(side * 4.1 + 3, z / 2.2)) * (1 - 0.7 * step(3.5, 1.5, abs(z - ARCH))) + 18 * (side > 0 ? step(-9.5, -19, z) : step(-6.5, -11, z)) + 5 * step(18, 60, z);
    const foot = (z, side) => (side > 0 && inLedge(z) > 0 ? lerp(free(z, side), bed(-2) * 0.7 + 4.9 - bed(z), inLedge(z)) : free(z, side));          // straight where the ledge is
    const ledge = (z) => 0.85 * min(clamp((z - ON) / 5.6), clamp((OFF - z) / 5.6));             // up over 5.6 m, a level part, down again
    // where the wall runs across the valley, a metre in x is much less than a metre away from it: without this it would be a one-cell cliff with saw teeth
    const seen = new Map(), lean = (z, side) => { const k = z * side + (side > 0 ? 1e4 : -1e4); let v = seen.get(k); if (v === undefined) seen.set(k, v = 1 / hypot(1, (foot(z + 0.3, side) - foot(z - 0.3, side)) / 0.6)); return v; };
    return { bed, foot, lean, ledge, wide, inLedge, hills, wave, rough };
  },

  ground: {
    cell: 0.25,
    paints: [{ name: 'sand', colour: '#e8b27c', real: { stuff: 'sand', colour: '#a87a55', blades: 0.05, bladeColour: '#8f8150' } }, { name: 'dry river', colour: '#f3d3a6', vary: 0.05, real: { stuff: 'sand', colour: '#b8946f' } }, { name: 'cracked mud', colour: '#c98f66', real: { stuff: 'gravel', colour: '#8a6d55' } }, { name: 'dune', colour: '#df9f68', real: { stuff: 'sand', colour: '#a5714a', blades: 0.09, bladeColour: '#8f8150' } }, { name: 'ledge', colour: '#f6d9a8', vary: 0.04, real: { stuff: 'rock', colour: '#a98463' } },
      { name: 'red rock', colour: BAND[0], vary: 0.1, real: { stuff: 'rock', colour: TRUE[0], layers: true } }, { name: 'orange rock', colour: BAND[1], vary: 0.08, real: { stuff: 'rock', colour: TRUE[1], layers: true } }, { name: 'pale rock', colour: BAND[2], vary: 0.06, real: { stuff: 'rock', colour: TRUE[2], layers: true } }, { name: 'rust rock', colour: BAND[3], vary: 0.1, real: { stuff: 'rock', colour: TRUE[3], layers: true } }, { name: 'plum rock', colour: BAND[5], vary: 0.1, real: { stuff: 'rock', colour: TRUE[5], layers: true } }],
    height(x, z, p) {
      const { bed, foot, lean, ledge, wide, inLedge, hills, wave, rough } = p.plan, d = x - bed(z), a = abs(d), side = d < 0 ? -1 : 1, f = foot(z, side);
      let t = (a - f) * lean(z, side), h = hills(x / 6, z / 6) * lerp(0.03, 0.36, p.hard) * step(1.1, 3, a) * step(-0.2, -1.6, t);        // dunes, not on the river bed and not against the wall
      h -= lerp(0.06, 0.16, p.hard) * step(1.9, 0.9, a); h *= step(1.2, 3, hypot(x - bed(-12), z + 12));
      const on = side > 0 && z > ON && z < OFF, y = on ? ledge(z) : 0; if (side > 0) t -= (wide + 0.1) * inLedge(z);                           // the ledge is cut out in front of the wall
      let wall = 3.3 * clamp(t / 2) + 3.3 * clamp((t - 3) / 2.1) + 0.3 * wave(x / 2.6, z / 2.6) * step(0, 1, t) + 5 * step(5.5, 26, t) * (0.6 + 0.4 * rough(x / 14, z / 14));
      if (t > 0) h = max(max(0, wall), y + (on ? min(1.3, 0.4 + 5 * t) * inLedge(z) * step(0, 0.35, y) : 0));
      else if (on && t > -wide - 0.1) h = max(h, y);
      return h;
    },
    paint(x, z, h, slope, p) {
      const { bed, foot, wide, hills, wave } = p.plan, d = x - bed(z), a = abs(d), t = a - foot(z, d < 0 ? -1 : 1);
      if (d > 0 && z > ON && z < OFF && t > -0.02 && t < wide + 0.12 && h < 1.2) return 'ledge';
      if (t > 0 && h > 0.35 || h > 0.75) return LAYERS[strip(h, 0.12 * wave(x / 5, z / 5))];
      if (a < 1.35 + 0.35 * wave(z / 2, 3)) return 'dry river'; if (a < 2 + 0.5 * wave(z / 2, 8)) return 'cracked mud';
      return hills(x / 6, z / 6) > 0.12 ? 'dune' : 'sand';
    },
    far: (x, z, h) => (h > 0.6 ? 'orange rock' : 'sand'),
  },

  light: { sky: ['#ffcf96', '#b9d6c2', '#5fb5c0', '#2c8794'], hemi: ['#bfe0dd', '#d9754a', 1.75], sun: ['#ffb46e', 3.1, 214, 24], fog: ['#ffcf96', 34, 125] },
  // the new look (README): late afternoon in dry air, the far table mountains already blue
  real: {
    air: { sun: [214, 29], haze: 1.5, clouds: 0.3, skylight: 1.35, fog: [30, 300, 40], ground: '#a06a48' }, grass: { tall: 0.17 },
  },
  weather: (p) => ({ count: Math.round(30 + 110 * p.rich), colour: '#fff0cf', size: [0.045, 0.045, 0.045], fall: 0.12, drift: 1.6, top: 5, low: 0, opacity: 0.7, real: { size: [0.013, 0.013, 0.013], opacity: 0.55 } }),          // dust in the evening light

  kinds: {
    arch: { r: 0, label: 'rock arch', stage: 'big', make(b, d) { // a thick bow of ten blocks, striped like the walls; both feet stand in them
      const N = 16, D = 1.2, P = [];
      for (let i = 0; i <= N; i++) { const a = PI * i / N, r = (n, k) => 1 + k * (d(n * 40 + i) - 0.5); P.push({ in: [-3.35 * cos(a) * r(1, 0.08), max(-0.6, 4 * sin(a) * r(2, 0.12)) - (i % N ? 0 : 0.6)], out: [-(5.5 - 0.5 * cos(a)) * cos(a) * r(3, 0.1), max(-0.6, 5.9 * sin(a) ** 0.8 * r(4, 0.1)) - (i % N ? 0 : 0.6)], w: D * r(5, 0.35) * (1.15 - 0.3 * sin(a)) }); }
      for (let i = 0; i < N; i++) {
        const u = P[i], v = P[i + 1], q = (A, B, X, Y) => [A, B, X, A, X, Y].flat(), at = (k, s, w) => [...k, s * w];
        const f = [at(u.in, 1, u.w), at(v.in, 1, v.w), at(v.out, 1, v.w * 0.8), at(u.out, 1, u.w * 0.8)], g = f.map(([x, y, z]) => [x, y, -z]);
        const T = [q(f[0], f[3], f[2], f[1]), q(g[0], g[1], g[2], g[3]), q(f[3], g[3], g[2], f[2]), q(f[0], f[1], g[1], g[0])].flat(), flip = []; for (let k = 0; k < T.length; k += 9) flip.push(...T.slice(k, k + 3), ...T.slice(k + 6, k + 9), ...T.slice(k + 3, k + 6));
        b.tris(flip, BAND[strip((u.out[1] + v.out[1] + u.in[1] + v.in[1]) / 4 + 0.3)], { solid: true });
      }
    }, real: { make(b, d) { // the same bow through the same corners, but worn round, with ledges, and layers that lie level right through it
      const N = 16, D = 1.2, P = [], n = noise(5, 'arch'), M = 52, K = 20, R = [];
      for (let i = 0; i <= N; i++) { const a = PI * i / N, r = (n, k) => 1 + k * (d(n * 40 + i) - 0.5); P.push([-3.35 * cos(a) * r(1, 0.08), max(-0.6, 4 * sin(a) * r(2, 0.12)) - (i % N ? 0 : 0.6), -(5.5 - 0.5 * cos(a)) * cos(a) * r(3, 0.1), max(-0.6, 5.9 * sin(a) ** 0.8 * r(4, 0.1)) - (i % N ? 0 : 0.6), D * r(5, 0.35) * (1.15 - 0.3 * sin(a))]); }
      for (let i = 0; i <= M; i++) { const t = i / M * N, k = min(N - 1, floor(t)), f = t - k, q = [0, 1, 2, 3, 4].map((c) => { const [a, e, g, h] = [P[max(0, k - 1)][c], P[k][c], P[k + 1][c], P[min(N, k + 2)][c]]; return e + 0.5 * f * (g - a + f * (2 * a - 5 * e + 4 * g - h + f * (3 * (e - g) + h - a))); });
        R.push(Array.from({ length: K }, (_, j) => { const w = j / K * 2 * PI, c = cos(w), s = sin(w), sq = (v) => Math.sign(v) * abs(v) ** 0.62, u = 0.5 + 0.5 * sq(c), x = q[0] + (q[2] - q[0]) * u, y = q[1] + (q[3] - q[1]) * u, z = q[4] * sq(s) * (1 - 0.18 * u), l = 0.07 * n(y * 3.1, 2) + 0.16 * n(x * 0.7 + z, y * 0.6) + 0.06 * n(x * 2.3, y * 2.3 + z); return [x * (1 + l * 0.12), y + l * c * 0.4, z * (1 + l * 1.1)]; })); }
      dyed(b, (x, y, z) => { const t = layers(n)(x, y, z); return t; }, () => skin(b, R, '#a4623f', { stuff: 'rock', angle: 0.8 }));
    } } },
    mesa: { r: 0, hand: false, variants: 2, stage: 'big', shadow: false, make(b, d) { let y = -1, r = d.range(0, 6, 8); b.post(r * 1.5, r * 1.02, 3.4, '#c98f66', { at: [0, -1, 0], sides: 9 }); y = 2.4; for (let i = 0; i < 7; i++) { const h = d.range(i + 1, 1.1, 2); b.post(r, r * d.range(i + 10, 0.9, 0.99), h, BAND[i], { at: [0, y, 0], sides: 9 }); y += h; r *= d.range(i + 20, 0.9, 1); } }, real: { pure: true, make(b, d) { // a butte: a slope of rubble, upright walls with flutes in them, a flat top
      const n = noise(3, 'mesa' + d.range(0, 6, 8)), r = d.range(0, 6, 8), hs = Array.from({ length: 7 }, (_, i) => d.range(i + 1, 1.1, 2)), top = 2.4 + hs.reduce((a, c) => a + c, 0), rows = [[r * 1.75, -1], [r * 1.5, 0.1], [r * 1.25, 1.4], [r * 1.06, 2.5]]; let y = 2.5, q = r; for (let i = 0; i < 7; i++) { rows.push([q * 0.99, y + 0.15], [q * 0.965, y + hs[i] * 0.55], [q * 0.95, y + hs[i] * 0.94]); y += hs[i]; q *= d.range(i + 20, 0.92, 0.985); } rows.push([q * 0.9, top], [q * 0.4, top + 0.1]);
      dyed(b, (x, y, z) => { const t = layers(n)(x, y * 0.45, z); return y < 2.4 ? [0.95, 0.9, 0.86] : t; }, () => standing(b, rows, '#a05f40', (a, y) => 1 + (y < 2.6 ? 0.08 : 0.16) * n(a * 1.27 + 9 * (a > 6 ? 0 : 0), 2) * min(1, a, TAU2 - a) + (y < 2.6 ? 0.05 : 0.07) * n(a * 5.1, 9 + y * 0.12) * min(1, a, TAU2 - a), { sides: 34, stuff: 'rock', angle: 0.55 }));
    } } },
    saguaro: { r: 0.6, label: 'tall cactus', variants: 3, tints: ['#3f7f5c', '#4f8a55', '#2f7a5e'], make(b, d, i) {
      const h = d.range(0, 2.2, 3.4); b.post(0.2, 0.22, h, 'tint', { sides: 8, solid: true }).ball(0.225, 'tint', { at: [0, h, 0], squash: [1, 0.7, 1] });
      for (let k = 0; k < 1 + i % 3; k++) { const s = k % 2 ? -1 : 1, y = h * d.range(k + 1, 0.32, 0.55), l = d.range(k + 5, 0.4, 0.55), up = d.range(k + 9, 0.7, 1.2); b.post(0.13, 0.13, l, 'tint', { at: [0, y, 0], lean: [0, -s * PI / 2], sides: 6 }).post(0.14, 0.14, up, 'tint', { at: [s * l, y - 0.1, 0], sides: 6 }).ball(0.145, 'tint', { at: [s * l, y - 0.1 + up, 0], squash: [1, 0.7, 1] }); }
      if (i) b.ball(0.08, C.coral, { at: [0.05, h + 0.15, 0] }).ball(0.07, C.cream, { at: [-0.08, h + 0.12, 0.06] });
    }, real: { tints: ['#6b7350', '#757b57', '#62694c'], far: true, make(b, d, i, far) {
      const h = d.range(0, 2.2, 3.4), rs = far ? 7 : 11, P = [0, 0.12, 0.35, 0.6, 0.82, 1].map((t) => [0.03 * sin(t * 5 + i), h * t - 0.05, 0.03 * sin(t * 4 + 2 * i), lerp(0.19, 0.235, step(0, 0.5, t)) - 0.03 * step(0.75, 1, t)]); cactus(b, far ? [P[0], P[3], P[5]] : P, { ribs: rs });
      for (let k = 0; k < 1 + i % 3; k++) { const s = k % 2 ? -1 : 1, y = h * d.range(k + 1, 0.32, 0.55), l = d.range(k + 5, 0.4, 0.55), up = d.range(k + 9, 0.7, 1.2), Q = [[s * 0.12, y - 0.02, 0, 0.1], [s * (l - 0.14), y, 0, 0.125], [s * (l - 0.02), y + 0.07, 0, 0.135], [s * l, y + 0.22, 0, 0.14], [s * (l + 0.01), y + up * 0.6, 0.02, 0.145], [s * l, y + up - 0.08, 0.02, 0.13]]; cactus(b, far ? [Q[0], Q[2], Q[5]] : Q, { ribs: far ? 6 : 8 }); }
    } } },
    barrel: { r: 0.4, label: 'round cactus', tints: ['#5c8f57', '#4f8a55', '#7f9f58'], shadow: true, make: (b) => { b.ball(0.34, 'tint', { at: [0, 0.26, 0], squash: [1, 0.95, 1], detail: 1, solid: true }).ball(0.2, 'tint', { at: [0.36, 0.14, 0.14], detail: 0 }); for (let i = 0; i < 3; i++) b.cone(0.06, 0.1, C.coral, { at: [0.09 * sin(i * 2.1), 0.55, 0.09 * cos(i * 2.1)], sides: 5 }); }, real: { tints: ['#6d7648', '#626e45', '#7a7d4d'], make(b) { cactus(b, [[0, -0.03, 0, 0.26], [0, 0.1, 0, 0.335], [0, 0.26, 0, 0.35], [0, 0.45, 0, 0.27]], { ribs: 12, deep: 0.14 }); cactus(b, [[0.36, -0.02, 0.14, 0.15], [0.36, 0.1, 0.14, 0.195], [0.36, 0.2, 0.14, 0.17]], { ribs: 8, deep: 0.14 }); for (let i = 0; i < 6; i++) b.card('herb', 0.09, 0.09, '#a8632f', { at: [0.07 * sin(i * 1.05), 0.56, 0.07 * cos(i * 1.05)], turn: i * 1.05, lean: [0.4, 0] }); } } },
    boulder: { r: 0.75, variants: 3, tints: ['#c97b50', '#b9573f', '#dc8a55', '#a9674f'], make: (b, d) => b.ball(0.68, 'tint', { at: [0, 0.3, 0], squash: [1.1, d.range(1, 0.65, 0.95), 0.95], rough: 0.2, solid: true }).ball(0.3, 'tint', { at: [0.72, 0.1, 0.25], squash: [1, 0.75, 1], rough: 0.2, solid: true }), real: { stuff: 'rock', tints: ['#9c6144', '#8b4b35', '#a9704c', '#875240'], make(b, d) { const n = noise(5, 'boulder'); dyed(b, layers(n), () => b.stone(0.68, 'tint', { fine: 2, at: [0, 0.3, 0], squash: [1.1, d.range(1, 0.65, 0.95), 0.95], rough: 0.3 }).stone(0.3, 'tint', { at: [0.72, 0.1, 0.25], squash: [1, 0.75, 1], rough: 0.3 }).stone(0.11, 'tint', { at: [0.5, 0.03, 0.55], squash: [1, 0.7, 1], rough: 0.3 }).stone(0.08, 'tint', { at: [-0.2, 0.02, 0.76], rough: 0.3 })); } } },
    stack: { r: 0.7, label: 'balanced stones', variants: 2, make: (b, d) => { let y = 0; for (const [i, r] of [0.62, 0.42, 0.5, 0.3].entries()) { const h = d.range(i, 0.42, 0.62); b.post(r, r * d.range(i + 5, 0.85, 1.1), h, BAND[(i * 2 + 1) % 8], { at: [0.08 * (d(i + 9) - 0.5), y, 0.08 * (d(i + 13) - 0.5)], turn: i, sides: 7, solid: true }); y += h; } }, real: { stuff: 'rock', make: (b, d) => { let y = 0; for (const [i, r] of [0.62, 0.42, 0.5, 0.3].entries()) { const h = d.range(i, 0.42, 0.62); const n = noise(i, 'stack'), e = 5 * d(i + 40), q = d.range(i + 5, 0.9, 1.08); standing(b, [[r * 0.8, y - 0.02], [r * 0.96, y + 0.06], [r * 1.02, y + h * 0.3], [r * 0.93, y + h * 0.48], [r * 1.0 * q, y + h * 0.62], [r * 0.97 * q, y + h - 0.07], [r * 0.82 * q, y + h]], TRUE[(i * 2 + 1) % 8], (a, u) => 1 + 0.1 * n(2.2 * sin(a) + e, 2.2 * cos(a)) + 0.05 * n(5 * sin(a) + u * 3, 5 * cos(a)), { mid: [0.08 * (d(i + 9) - 0.5), 0.08 * (d(i + 13) - 0.5)], sides: 22, stuff: 'rock', angle: 0.7 }); y += h; } } } },
    bones: { r: 0.9, label: 'old bones', stage: 'small', shadow: true, make(b) {
      const W = '#fff3df'; b.post(0.06, 0.04, 1.9, W, { at: [-0.95, 0.42, 0], lean: [0, -PI / 2 - 0.08], sides: 5 });
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -0.6 + i * 0.3, r = 0.42 - 0.05 * abs(i - 1.5); b.post(0.035, 0.03, r, W, { at: [x, 0.42, 0], lean: [s * 1.9, 0], sides: 4 }).post(0.03, 0.012, 0.42, W, { at: [x, 0.42 + r * cos(1.9), s * r * sin(1.9)], lean: [s * 2.95, 0], sides: 4 }); }
      b.box(0.36, 0.24, 0.3, W, { at: [1.18, 0.08, 0], top: [0.8, 0.9] }).box(0.3, 0.14, 0.2, W, { at: [1.45, 0.06, 0] }); for (const s of [-1, 1]) b.box(0.08, 0.08, 0.02, C.ink, { at: [1.22, 0.2, s * 0.14] }).post(0.05, 0.01, 0.42, W, { at: [1.08, 0.28, s * 0.12], lean: [s * 1.1, 0.2], sides: 5 });
    }, real: { stuff: 'plaster', make(b, d) { // bleached, half sunk: a backbone out of single joints, ribs that bend, a skull with horns
      const W = '#bdae90', D = '#a5926f'; for (let i = 0; i < 15; i++) { const x = -1 + i * 0.135, y = 0.44 - 0.012 * abs(i - 7) + 0.03 * sin(i * 1.3); b.ball(0.055, i % 3 ? W : D, { at: [x, y, 0.02 * sin(i)], squash: [0.9, 1, 1.05] }).box(0.03, 0.12, 0.022, W, { at: [x - 0.01, y + 0.02, 0], lean: [0, 0.35], top: [0.6, 0.6] }); }
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { if (d(i * 2 + s + 1) < 0.14) continue; const x = -0.72 + i * 0.17, r = 0.42 - 0.035 * abs(i - 3), e = 0.05 * (d(i + 30) - 0.5); b.limb([[x, 0.43, s * 0.03], [x + e, 0.45, s * r * 0.55], [x + e, 0.3, s * r * 0.95], [x + 0.05 + e, 0.12, s * r * 0.98], [x + 0.08, -0.02, s * r * 0.78]], 0.02, 0.012, i % 2 ? W : D, { sides: 6 }); }
      skin(b, [[1.0, 0.24, 0.13, 0.1], [1.1, 0.23, 0.17, 0.13], [1.24, 0.2, 0.15, 0.12], [1.4, 0.15, 0.09, 0.085], [1.56, 0.11, 0.075, 0.06], [1.64, 0.1, 0.05, 0.04]].map(([x, y, w, h]) => Array.from({ length: 12 }, (_, j) => { const a = -j / 12 * 2 * PI; return [x, y + h * sin(a), w * cos(a)]; })), W); for (const s of [-1, 1]) b.ball(0.045, '#241c17', { at: [1.23, 0.25, s * 0.115], squash: [1, 1, 0.6] }).limb([[1.06, 0.29, s * 0.12], [1.02, 0.33, s * 0.3], [1.04, 0.42, s * 0.42], [1.1, 0.55, s * 0.45]], 0.036, 0.007, '#6f6350', { sides: 7 });
    } } },
    shrub: { r: 0, label: 'dry shrub', stage: 'small', tints: ['#a98f58', '#8f8a55', '#c2a066'], make: (b, d) => { for (let i = 0; i < 6; i++) b.sheet(0.1, d.range(i, 0.28, 0.5), 'tint', { turn: i * 1.05 + d(i + 9), lean: [0.6, 0], tip: 0.1, sway: 0.4 }); }, real: { tints: ['#8a8458', '#77794f', '#93825a'], make: (b, d) => { for (let i = 0; i < 7; i++) b.card('bare', 0.34, d.range(i, 0.3, 0.5), '#8a7455', { at: [0, -0.02, 0], turn: i * 2.4 + d(i), lean: [0.25 + 0.45 * d(i + 7), 0], sway: 0.25, shade: 0.8 }); for (let i = 0; i < 9; i++) { const a = i * 2.4 + 1, r = 0.05 + 0.17 * d(i + 20); b.card('herb', 0.2, 0.24, 'tint', { at: [r * sin(a), 0.1 + 0.16 * d(i + 30), r * cos(a)], turn: a, lean: [0.5 + 0.3 * d(i + 40), 0], sway: 0.35, round: [0, -0.1, 0], shade: 0.65 + 0.35 * d(i + 30) }); } } } },
    agave: { r: 0.3, stage: 'small', shadow: true, tints: ['#6f9f8a', '#8fae7d', '#5a8f80'], make: (b, d) => { for (let i = 0; i < 9; i++) b.sheet(0.16, d.range(i, 0.45, 0.62), 'tint', { turn: i * 2.4, lean: [i < 5 ? 1 : 0.45, 0], tip: 0, sway: 0.1 }); }, real: { shadow: false, tints: ['#7c8a72', '#8a9170', '#6f8070'], make: (b, d) => agave(b, d, { n: 11, wide: 0.064 }) } },
    tumbleweed: { r: 0.45, loose: 0.8, tints: ['#b98f52', '#a97f4a'], make(b, d) { // he can kick it along
      b.ball(0.34, 'tint', { at: [0, 0.36, 0], detail: 1, solid: true }); for (let i = 0; i < 16; i++) { const u = d.range(i, 0, 6.28), w = d.range(i + 20, -1.2, 1.2); b.sheet(0.05, 0.5, i % 2 ? '#d9b070' : '#8a6238', { at: [0.3 * cos(w) * sin(u), 0.36 + 0.3 * sin(w), 0.3 * cos(w) * cos(u)], turn: u, lean: [d.range(i + 40, -1.4, 1.4), 0.7], tip: 0.3 }); }
    }, real: { tints: ['#8f7a54', '#83704e'], make(b, d) { for (let i = 0; i < 26; i++) { const u = i * 2.4, w = Math.asin(1 - 2 * (i + 0.5) / 26); b.card('bare', 0.42, 0.44, 'tint', { at: [-0.06 * cos(w) * sin(u), 0.36 - 0.06 * sin(w), -0.06 * cos(w) * cos(u)], turn: u, lean: [PI / 2 - w, d(i) * 3], bend: 0.9, parts: 2, shade: 0.6 + 0.4 * d(i + 30), hue: [1, 0.9 + 0.1 * d(i + 60), 0.85] }); } } } },
    vulture: { r: 0, stage: 'light', shadow: false, make: (b) => b.box(0.16, 0.12, 0.6, C.ink).sheet(0.5, 1.1, C.ink, { at: [0.05, 0.08, 0.1], lean: [0, -1.35], tip: 0.4 }).sheet(0.5, 1.1, C.ink, { at: [-0.05, 0.08, 0.1], lean: [0, 1.35], tip: 0.4 }).box(0.1, 0.1, 0.16, C.coral, { at: [0, 0.02, 0.36] }), real: { make: (b) => { b.lathe([[0, -0.34], [0.05, -0.28], [0.085, -0.05], [0.07, 0.14], [0.03, 0.26], [0, 0.3]], '#2a2320', { lean: [PI / 2, 0], at: [0, 0.06, 0], sides: 8 }).ball(0.04, '#7d3a2c', { at: [0, 0.05, 0.32] }); const T = []; for (const s of [-1, 1]) { const Q = [[0.05, 0.08, 0.14, -0.16], [0.42, 0.17, 0.2, -0.14], [0.85, 0.2, 0.12, -0.16], [1.22, 0.28, -0.04, -0.22]]; for (let i = 0; i < 3; i++) { const [x, y, f, g] = Q[i], [X, Y, F, G] = Q[i + 1], a = [s * x, y, f], c = [s * x, y, g], e = [s * X, Y, F], h = [s * X, Y, G]; T.push(...a, ...e, ...h, ...a, ...h, ...c, ...a, ...h, ...e, ...a, ...c, ...h); } } T.push(-0.05, 0.06, -0.3, 0.05, 0.06, -0.3, 0.13, 0.06, -0.52, -0.05, 0.06, -0.3, 0.13, 0.06, -0.52, -0.13, 0.06, -0.52, 0.05, 0.06, -0.3, -0.05, 0.06, -0.3, 0.13, 0.06, -0.52, -0.05, 0.06, -0.3, -0.13, 0.06, -0.52, 0.13, 0.06, -0.52); b.tris(T, '#2a2320', { sway: 0 }); } },
      move: (t, o, m) => { const a = t * 0.25 + o.dice * 6.3, r = 5 + 3 * o.dice; m.x = r * sin(a); m.z = r * cos(a); m.turn = a + PI / 2 - o.turn; m.roll = -0.25; m.y = 0.4 * sin(t * 0.7) + (o.y < 2 ? 9 : 0); } },
  },

  scatter: [
    { kind: 'boulder', step: 2.7, min: 0.08, most: 0.75, size: [0.45, 1.25], sink: 0.12, where: (x, z, p) => free(x, z, p, 2.1) },
    { kind: 'saguaro', step: 3, min: 0.12, most: 0.65, size: [0.75, 1.2], where: (x, z, p) => free(x, z, p, 2.2) },
    { kind: 'saguaro', name: 'rim', step: 3.4, min: 0.05, most: 0.4, size: [0.8, 1.3], where: (x, z, p) => (p.H(x, z) > 3.4 && p.slope(x, z) < 0.25 ? 1 : 0) },
    { kind: 'barrel', step: 1.9, min: 0, most: 0.4, size: [0.7, 1.3], where: (x, z, p) => free(x, z, p, 1.8) },
    { kind: 'agave', step: 1.8, min: 0.02, most: 0.42, size: [0.8, 1.4], where: (x, z, p) => (p.slope(x, z) < 0.5 && p.H(x, z) > 1.5 ? 0.7 : free(x, z, p, 1.6)) },
    { kind: 'shrub', step: 1.05, min: 0.03, most: 0.5, size: [0.7, 1.6], where: (x, z, p) => (p.slope(x, z) > 0.6 ? 0 : p.H(x, z) > 1 ? 0.5 : free(x, z, p, 1.3)) },
    { kind: 'boulder', name: 'far', reach: 42, step: 7, min: 0.15, most: 0.4, size: [1.2, 2.6], sink: 0.2, where: (x, z) => (z < -18 && abs(x) > 5 ? 1 : 0) },
    { kind: 'saguaro', name: 'plain', reach: 42, step: 6.5, min: 0.2, most: 0.5, size: [0.9, 1.4], where: (x, z) => (z < -18 && abs(x) > 6 ? 1 : 0) },
  ],

  pieces(p, put) {
    const { bed, foot } = p.plan, d = p.dice('spots'), turn = Math.atan2(bed(ARCH + 1) - bed(ARCH - 1), 2);
    put('arch', 'arch', { x: bed(ARCH), z: ARCH, turn, size: d.range(0, 0.95, 1.1), on: [bed(ARCH), ARCH] });
    [[-44, 62, 1.15], [-17, 88, 1.35], [16, 76, 1.05], [47, 58, 1.3], [-66, 20, 1.2], [68, 12, 1.1]].forEach(([x, z, s], i) => put('mesa/' + i, 'mesa', { x: x + d.range(10 + i, -6, 6), z: z + d.range(20 + i, -6, 6), y: -1 - max(0, p.H(x, z) - 6), size: s * d.range(30 + i, 0.85, 1.15), turn: d.range(40 + i, 0, 6) }));
    const side = d(1) > 0.5 ? 1 : -1, by = (z, s, k) => ({ x: bed(z) + s * (foot(z, s) - k), z });
    put('bones', 'bones', { ...by(-5.5, -1, 1.6), turn: d.range(2, 0.4, 1.4) }); put('stack', 'stack', { ...by(-2.4, -1, 1.1), size: 1.15 });
    put('stack/2', 'stack', { ...by(11.8, -side, 1.4), need: 0.55 }); put('bones/2', 'bones', { ...by(10.4, side, 1.7), turn: 2.4, need: 0.75, size: 0.8 });
    for (let i = 0; i < 4; i++) { const z = [-8.6, -1.5, 4.6, 11][i] + d.range(50 + i, -0.8, 0.8), s = i % 2 ? 1 : -1; put('weed/' + i, 'tumbleweed', { x: bed(z) + s * d.range(60 + i, 1.7, 2.6), z, y: 0.02, need: [0, 0.2, 0.5, 0.8][i], size: d.range(70 + i, 0.85, 1.25) }); }
    for (let i = 0; i < 3; i++) put('bird/' + i, 'vulture', { x: [-3, 6, 0][i], z: [8, 14, 2][i], y: 10 + i * 1.6 - p.H([-3, 6, 0][i], [8, 14, 2][i]), need: [0, 0.4, 0.7][i], size: 1.2 });
  },
};
/** sandy floor: `gap` metres clear of the middle of the river bed, not on the ledge and not in the wall */
function free(x, z, p, gap) { const { bed, foot } = p.plan, d = x - bed(z), a = abs(d); return a > gap && a < foot(z, d < 0 ? -1 : 1) - 0.5 && !(d > 0 && z > ON - 3 && z < OFF + 3 && a > foot(z, 1) - 1.2) && p.slope(x, z) < 0.6 ? 1 : 0; }
