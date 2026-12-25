// Desert canyon at sunset: a dry river bed between striped walls, a rock arch across it, a ledge along the right-hand wall.
// The walls are ground: a slope cut into layers, one colour per layer. So the brushes can dig and paint them like everything else.
import { C, hypot, lerp, step, clamp, sin, cos, abs, max, min, floor, PI } from '../kit.js';

const LAYERS = ['red rock', 'orange rock', 'pale rock', 'rust rock', 'orange rock', 'plum rock', 'pale rock', 'red rock'];
const BAND = ['#b9573f', '#dc8a55', '#f0c08a', '#a9573f', '#dc8a55', '#8d4a45', '#f0c08a', '#c4623f'];      // the same stripes for the arch and the table mountains
const ARCH = 7.5, ON = -8.5, OFF = 4.5;                                          // z of the arch; where the ledge begins and ends
const THICK = 1.1, strip = (h, bend = 0) => (((floor((h + bend) / THICK) % 8) + 8) % 8);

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
    paints: [{ name: 'sand', colour: '#e8b27c' }, { name: 'dry river', colour: '#f3d3a6', vary: 0.05 }, { name: 'cracked mud', colour: '#c98f66' }, { name: 'dune', colour: '#df9f68' }, { name: 'ledge', colour: '#f6d9a8', vary: 0.04 },
      { name: 'red rock', colour: BAND[0], vary: 0.1 }, { name: 'orange rock', colour: BAND[1], vary: 0.08 }, { name: 'pale rock', colour: BAND[2], vary: 0.06 }, { name: 'rust rock', colour: BAND[3], vary: 0.1 }, { name: 'plum rock', colour: BAND[5], vary: 0.1 }],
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
  weather: (p) => ({ count: Math.round(30 + 110 * p.rich), colour: '#fff0cf', size: [0.045, 0.045, 0.045], fall: 0.12, drift: 1.6, top: 5, low: 0, opacity: 0.7 }),          // dust in the evening light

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
    } },
    mesa: { r: 0, hand: false, variants: 2, stage: 'big', shadow: false, make(b, d) { let y = -1, r = d.range(0, 6, 8); b.post(r * 1.5, r * 1.02, 3.4, '#c98f66', { at: [0, -1, 0], sides: 9 }); y = 2.4; for (let i = 0; i < 7; i++) { const h = d.range(i + 1, 1.1, 2); b.post(r, r * d.range(i + 10, 0.9, 0.99), h, BAND[i], { at: [0, y, 0], sides: 9 }); y += h; r *= d.range(i + 20, 0.9, 1); } } },
    saguaro: { r: 0.6, label: 'tall cactus', variants: 3, tints: ['#3f7f5c', '#4f8a55', '#2f7a5e'], make(b, d, i) {
      const h = d.range(0, 2.2, 3.4); b.post(0.2, 0.22, h, 'tint', { sides: 8, solid: true }).ball(0.225, 'tint', { at: [0, h, 0], squash: [1, 0.7, 1] });
      for (let k = 0; k < 1 + i % 3; k++) { const s = k % 2 ? -1 : 1, y = h * d.range(k + 1, 0.32, 0.55), l = d.range(k + 5, 0.4, 0.55), up = d.range(k + 9, 0.7, 1.2); b.post(0.13, 0.13, l, 'tint', { at: [0, y, 0], lean: [0, -s * PI / 2], sides: 6 }).post(0.14, 0.14, up, 'tint', { at: [s * l, y - 0.1, 0], sides: 6 }).ball(0.145, 'tint', { at: [s * l, y - 0.1 + up, 0], squash: [1, 0.7, 1] }); }
      if (i) b.ball(0.08, C.coral, { at: [0.05, h + 0.15, 0] }).ball(0.07, C.cream, { at: [-0.08, h + 0.12, 0.06] });
    } },
    barrel: { r: 0.4, label: 'round cactus', tints: ['#5c8f57', '#4f8a55', '#7f9f58'], shadow: true, make: (b) => { b.ball(0.34, 'tint', { at: [0, 0.26, 0], squash: [1, 0.95, 1], detail: 1, solid: true }).ball(0.2, 'tint', { at: [0.36, 0.14, 0.14], detail: 0 }); for (let i = 0; i < 3; i++) b.cone(0.06, 0.1, C.coral, { at: [0.09 * sin(i * 2.1), 0.55, 0.09 * cos(i * 2.1)], sides: 5 }); } },
    boulder: { r: 0.75, variants: 3, tints: ['#c97b50', '#b9573f', '#dc8a55', '#a9674f'], make: (b, d) => b.ball(0.68, 'tint', { at: [0, 0.3, 0], squash: [1.1, d.range(1, 0.65, 0.95), 0.95], rough: 0.2, solid: true }).ball(0.3, 'tint', { at: [0.72, 0.1, 0.25], squash: [1, 0.75, 1], rough: 0.2, solid: true }) },
    stack: { r: 0.7, label: 'balanced stones', variants: 2, make: (b, d) => { let y = 0; for (const [i, r] of [0.62, 0.42, 0.5, 0.3].entries()) { const h = d.range(i, 0.42, 0.62); b.post(r, r * d.range(i + 5, 0.85, 1.1), h, BAND[(i * 2 + 1) % 8], { at: [0.08 * (d(i + 9) - 0.5), y, 0.08 * (d(i + 13) - 0.5)], turn: i, sides: 7, solid: true }); y += h; } } },
    bones: { r: 0.9, label: 'old bones', stage: 'small', shadow: true, make(b) {
      const W = '#fff3df'; b.post(0.06, 0.04, 1.9, W, { at: [-0.95, 0.42, 0], lean: [0, -PI / 2 - 0.08], sides: 5 });
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -0.6 + i * 0.3, r = 0.42 - 0.05 * abs(i - 1.5); b.post(0.035, 0.03, r, W, { at: [x, 0.42, 0], lean: [s * 1.9, 0], sides: 4 }).post(0.03, 0.012, 0.42, W, { at: [x, 0.42 + r * cos(1.9), s * r * sin(1.9)], lean: [s * 2.95, 0], sides: 4 }); }
      b.box(0.36, 0.24, 0.3, W, { at: [1.18, 0.08, 0], top: [0.8, 0.9] }).box(0.3, 0.14, 0.2, W, { at: [1.45, 0.06, 0] }); for (const s of [-1, 1]) b.box(0.08, 0.08, 0.02, C.ink, { at: [1.22, 0.2, s * 0.14] }).post(0.05, 0.01, 0.42, W, { at: [1.08, 0.28, s * 0.12], lean: [s * 1.1, 0.2], sides: 5 });
    } },
    shrub: { r: 0, label: 'dry shrub', stage: 'small', tints: ['#a98f58', '#8f8a55', '#c2a066'], make: (b, d) => { for (let i = 0; i < 6; i++) b.sheet(0.1, d.range(i, 0.28, 0.5), 'tint', { turn: i * 1.05 + d(i + 9), lean: [0.6, 0], tip: 0.1, sway: 0.4 }); } },
    agave: { r: 0.3, stage: 'small', shadow: true, tints: ['#6f9f8a', '#8fae7d', '#5a8f80'], make: (b, d) => { for (let i = 0; i < 9; i++) b.sheet(0.16, d.range(i, 0.45, 0.62), 'tint', { turn: i * 2.4, lean: [i < 5 ? 1 : 0.45, 0], tip: 0, sway: 0.1 }); } },
    tumbleweed: { r: 0.45, loose: 0.8, tints: ['#b98f52', '#a97f4a'], make(b, d) { // he can kick it along
      b.ball(0.34, 'tint', { at: [0, 0.36, 0], detail: 1, solid: true }); for (let i = 0; i < 16; i++) { const u = d.range(i, 0, 6.28), w = d.range(i + 20, -1.2, 1.2); b.sheet(0.05, 0.5, i % 2 ? '#d9b070' : '#8a6238', { at: [0.3 * cos(w) * sin(u), 0.36 + 0.3 * sin(w), 0.3 * cos(w) * cos(u)], turn: u, lean: [d.range(i + 40, -1.4, 1.4), 0.7], tip: 0.3 }); }
    } },
    vulture: { r: 0, stage: 'light', shadow: false, make: (b) => b.box(0.16, 0.12, 0.6, C.ink).sheet(0.5, 1.1, C.ink, { at: [0.05, 0.08, 0.1], lean: [0, -1.35], tip: 0.4 }).sheet(0.5, 1.1, C.ink, { at: [-0.05, 0.08, 0.1], lean: [0, 1.35], tip: 0.4 }).box(0.1, 0.1, 0.16, C.coral, { at: [0, 0.02, 0.36] }),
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
