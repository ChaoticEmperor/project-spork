// Building site: a bare concrete frame on a grid under a tower crane. Trench with a plank, ramps, scaffolding, pipes, loose bricks.
// Everything is laid out in plan(p) as if nothing were hidden; the richness slider only uncovers it (`need`), so nothing jumps.
import { C, line, hypot, lerp, step, clamp, abs, max, min, sin, cos, atan2, floor, PI, TAU } from '../kit.js';

const BAY = 3.2, NX = 3, NZ = 2, UP = 0.5, STOREY = 2.8, SLAB = 0.26, MAST = 15.5, OUT = 10.5;           // m: grid of the frame, height of the ground slab, storey, thickness, crane height, how far out the load hangs
const CON = '#d3cbbd', CON2 = '#bfb6a8', STEEL = '#6d5a52';
// a straight bar from A to B, whatever its direction: for lattice work, ropes, handles
const bar = (b, A, B, w, colour, o = {}) => { const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], l = hypot(x, y, z); return b.box(w, l, w, colour, { at: A, turn: atan2(x, z), lean: [Math.acos(y / l), 0], ...o }); };
const swing = (t, o) => o.turn + 0.9 * sin(t * 0.11) + 0.25 * sin(t * 0.043);                          // where the arm points

export default {
  id: 'site', version: 1, start: [0, -12.6, 0], camera: { dist: 38, pitch: 0.48, yaw: 3.42, x: 0, y: 3.6, z: 1 }, portrait: { dist: 31, pitch: 0.36, yaw: 3.6 },
  route: (p) => p.plan.route,

  plan(p) {
    const d = p.dice('layout'), side = d(0) < 0.5 ? -1 : 1, bx = side * d.range(1, 1.2, 2.8), bz = d.range(2, 4.6, 5.4), hx = NX * BAY / 2, hz = NZ * BAY / 2;
    const rise = lerp(0.15, 0.2, p.hard), long = UP / rise, bay = d.int(3, 0, NX - 1), rx = bx + (bay - (NX - 1) / 2) * BAY, front = bz - hz;
    const px = clamp(rx + d.range(4, -1.1, 1.1), -3, 3), trench = line([[-10.5, d.range(5, -6.4, -5)], [-6, d.range(6, -6.4, -5)], [px, -5.7], [6, d.range(7, -6.4, -5)], [10.5, d.range(8, -6.6, -5)]]);
    const cut = trench.near(px, -5.7), out = { x: bx - side * (hx + long), z: bz + BAY / 2 };
    const wheels = line([[side * 22, -10.5], [side * 13, -9.3], [side * 3, -8.7], [-side * 8, -8.4], [-side * 12, -4], [-side * 12.4, 2], [-side * 12.8, 12]]);
    return {
      side, bx, bz, hx, hz, rise, long, rx, front, px, trench, cross: cut, out, wheels, crane: { x: -side * 9.6, z: d.range(9, 8.6, 10.6) },
      heap: { x: -side * d.range(10, 6.2, 7.6), z: d.range(11, -1.6, 0) }, bumps: p.hills('ground'), far: p.hills('far'),
      route: [[px, -8.4], [px, -3.9], [rx, front - long - 0.7], [rx, front + 0.7], [rx, bz + 0.1], [bx - side * (hx - 0.8), bz + BAY / 2], [out.x - side * 0.8, out.z]],
    };
  },

  ground: {
    cell: 0.25,
    paints: [{ name: 'earth', colour: '#e3bd8e' }, { name: 'ruts', colour: '#b58a63' }, { name: 'gravel', colour: '#c9bba6', vary: 0.12 }, { name: 'dug out', colour: '#a5714e' }, { name: 'sand', colour: '#f3d9a4' }, { name: 'weeds', colour: '#a9ae6a' }],
    height(x, z, p) {
      const { plan: L, hard } = p, r = max(abs(x), abs(z)); let h = r < 16 ? L.bumps(x / 5, z / 5) * lerp(0.015, 0.09, hard) : 0;
      if (r < 18) {
        const w = rutted(x, z, L); h -= lerp(0.03, 0.1, hard) * step(0.6, 0.1, abs(w - 0.8)) * step(18, 15, r);         // two ruts
        h *= step(0, 1.2, max(abs(x - L.bx) - L.hx, abs(z - L.bz) - L.hz));                                                                       // level under the building
        const t = dug(x, z, L), end = step(10.4, 9.2, abs(x)); h -= lerp(0.18, 0.3, hard) * step(0.75, 0.4, t) * end; h += 0.1 * step(0.45, 0, abs(t - 1.25)) * end * step(1, 1.6, abs(x - L.px));   // the trench and what came out of it
        const s = hypot(x - L.heap.x, z - L.heap.z); h += lerp(0.55, 0.85, hard) * step(1, 0, s / 3.1) * (1 + 0.12 * L.bumps(x, z));
      }
      return h + 5 * step(40, 110, hypot(x, z)) * (0.6 + 0.5 * L.far(x / 30, z / 30));
    },
    paint(x, z, h, slope, p) {
      const L = p.plan; if (hypot(x - L.heap.x, z - L.heap.z) < 2.5) return 'sand'; const t = dug(x, z, L); if (t < (abs(x - L.px) > 1.2 ? 1.45 : 0.8) && abs(x) < 10.2) return 'dug out';
      if (abs(rutted(x, z, L) - 0.8) < 0.3) return 'ruts'; const e = max(abs(x - L.bx) - L.hx, abs(z - L.bz) - L.hz); if (e < 1.3 + 0.7 * L.bumps(x / 2, z / 2)) return 'gravel';
      return max(abs(x), abs(z)) > 15.05 || max(abs(x), abs(z)) > 12.5 + 1.5 * L.bumps(x / 3 + 9, z / 3) ? 'weeds' : 'earth';
    },
    far: (x, z, h, p) => 'weeds',
  },

  light: { sky: ['#dcebe6', '#bfe0e2', '#7cc3cf', '#3f9aa8'], hemi: ['#e6f3f5', '#c99a72', 2.0], sun: ['#fff3da', 2.9, 236, 46], fog: ['#dcebe6', 45, 135] },
  weather: (p) => ({ count: Math.round(12 + 40 * p.rich), colour: '#f0d9b4', size: [0.07, 0.05], flat: true, fall: 0.15, drift: 2.4, spin: 3, top: 3.5, low: 0.1 }),        // dust and paper in the wind

  kinds: {
    // ── the crane: a mast that stands, an arm that turns, a load that follows it a little late ──
    crane: { r: 1.3, label: 'crane mast', make(b) {
      b.box(3, 0.4, 3, CON2, { solid: true }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.9, 0.5, 0.9, CON, { at: [x, 0.4, z], solid: true });
      const h = MAST - 0.6, n = 9, a = 0.55; for (const x of [-a, a]) for (const z of [-a, a]) b.box(0.13, h, 0.13, C.mustard, { at: [x, 0.4, z] }); b.box(1.2, 2.4, 1.2, C.mustard, { at: [0, 0.4, 0], solid: true, top: [0.9, 0.9] });
      for (let i = 0; i < n; i++) { const y = 0.4 + i * h / n, u = y + h / n, k = i % 2 ? 1 : -1; bar(b, [-a * k, y, a], [a * k, u, a], 0.07, C.mustard); bar(b, [a * k, y, -a], [-a * k, u, -a], 0.07, C.mustard); bar(b, [a, y, -a * k], [a, u, a * k], 0.07, C.mustard); bar(b, [-a, y, a * k], [-a, u, -a * k], 0.07, C.mustard); }
    } },
    crane_arm: { r: 0, block: false, shadow: false, stage: 'big', hand: false, move: (t, o, m) => { m.turn = swing(t, o) - o.turn; }, make(b) {
      b.box(1.5, 0.35, 1.5, C.ink).box(1.15, 1.25, 1.3, C.cream, { at: [0.95, 0.1, 0.8] }).box(1.0, 0.7, 0.06, C.teal, { at: [0.95, 0.55, 1.46] }).box(0.06, 0.6, 0.9, C.teal, { at: [1.55, 0.6, 0.85] });
      const y = 0.5, L = 15, n = 10, top = 1.05; for (const x of [-0.45, 0.45]) b.box(0.12, 0.12, L, C.mustard, { at: [x, y, L / 2] }); b.box(0.12, 0.12, L - 1, C.mustard, { at: [0, y + top, L / 2 - 0.5] });
      for (let i = 0; i < n; i++) { const z = i * L / n, u = (i + 1) * L / n, m = (z + u) / 2; for (const x of [-0.45, 0.45]) { bar(b, [x, y, z], [0, y + top, m], 0.06, C.mustard); bar(b, [0, y + top, m], [x, y, u], 0.06, C.mustard); } }
      for (const x of [-0.45, 0.45]) b.box(0.12, 0.12, 5, C.mustard, { at: [x, y, -2.5] }); b.box(1.5, 1.3, 1.5, CON2, { at: [0, y - 0.9, -4.3] }).box(1.6, 0.2, 1.6, C.coral, { at: [0, y - 0.3, -4.3] });
      bar(b, [-0.45, y, 0], [0, y + 3.4, 0], 0.12, C.mustard); bar(b, [0.45, y, 0], [0, y + 3.4, 0], 0.12, C.mustard); bar(b, [0, y + 3.3, 0], [0, y + top, 10.5], 0.05, C.ink); bar(b, [0, y + 3.3, 0], [0, y, -4.6], 0.05, C.ink); b.box(0.9, 0.22, 0.9, C.ink, { at: [0, y - 0.25, OUT] }).box(0.35, 0.35, 0.35, C.coral, { at: [0, y + 3.4, 0], glow: 0.6 });
    } },
    crane_load: { r: 0, block: false, shadow: false, stage: 'big', hand: false, move(t, o, m) { const a = swing(t - 0.5, o), k = 0.05 * sin(t * 1.3); m.x = sin(a) * OUT; m.z = cos(a) * OUT; m.turn = a - o.turn + 0.3 * sin(t * 0.3); m.tip = k; m.roll = 0.03 * sin(t * 1.1 + 2); }, make(b) { // hung from above: 0 is the hook at the arm
      b.box(0.05, 2.7, 0.05, C.ink, { at: [0.1, -2.7, 0] }).box(0.05, 2.7, 0.05, C.ink, { at: [-0.1, -2.7, 0] }).box(0.34, 0.4, 0.2, C.coral, { at: [0, -3.0, 0] }); for (const x of [-1, 1]) for (const z of [-0.35, 0.35]) bar(b, [0, -3, 0], [x, -4.1, z], 0.04, C.ink);
      for (let i = 0; i < 4; i++) b.box(3.4, 0.2, 0.2, i % 2 ? C.wood : C.dune, { at: [0, -4.3 + 0.2 * floor(i / 2) - 0.1, i % 2 ? 0.2 : -0.2] }); b.box(3.4, 0.18, 0.8, C.wood, { at: [0, -4.58, 0] });
    } },
    // ── the frame ──
    slab: { unit: true, r: 2, fresh: [3.2, 0.26, 3.2], tints: [CON], make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    column: { unit: true, r: 0.3, fresh: [0.38, 2.54, 0.38], tints: [CON2], make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    rebar: { r: 0, stage: 'big', shadow: false, label: 'steel ends', make: (b) => { for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) b.box(0.03, 0.75, 0.03, C.rust, { at: [x, 0, z] }); } },
    brickwork: { r: 1.2, label: 'half a wall', variants: 2, make(b, d, v) { const n = v ? 5 : 3; for (let i = 0; i < n; i++) { const w = 2.7 - i * (v ? 0.36 : 0.12); b.box(w, 0.24, 0.24, i % 2 ? '#b9583c' : '#cb6a48', { at: [(2.7 - w) / -2, i * 0.26, 0], solid: true }).box(w - 0.05, 0.02, 0.22, C.cream, { at: [(2.7 - w) / -2, i * 0.26 + 0.24, 0] }); } } },
    plank: { unit: true, r: 0.6, fresh: [0.8, 0.07, 3], label: 'plank bridge', tints: [C.mustard, C.wood], make: (b) => b.box(1, 1, 1, 'tint', { solid: true }).box(1.02, 0.6, 0.02, C.bark, { at: [0, 0.2, 0.3] }).box(1.02, 0.6, 0.02, C.bark, { at: [0, 0.2, -0.3] }) },
    gangway: { unit: true, r: 1, fresh: [1.6, 0.5, 3], label: 'ramp with battens', tints: [C.mustard], make: (b) => { b.ramp(1, 1, 1, 'tint', { solid: true }); for (let i = 1; i < 8; i++) b.box(0.98, 0.025, 0.012, C.wood, { at: [0, i / 8, i / 8 - 0.5] }); } },
    scaffold: { r: 1.5, make(b) { // one bay of 3.2 m along z. Its lower boards are separate, because they get narrower
      for (const z of [-1.55, 1.55]) { for (const x of [-0.55, 0.55]) b.post(0.035, 0.035, 4.1, STEEL, { at: [x, 0, z], sides: 5, solid: true }).box(0.18, 0.03, 0.18, C.ink, { at: [x, 0, z] }); b.box(1.1, 0.05, 0.05, STEEL, { at: [0, 2.72, z] }).box(1.1, 0.05, 0.05, STEEL, { at: [0, 0.36, z] }); }
      for (const y of [3.3, 3.75]) b.box(0.05, 0.05, 3.2, C.coral, { at: [0.55, y, 0] }); for (const y of [1.0, 1.5]) b.box(0.05, 0.07, 3.2, C.coral, { at: [0.55, y, 0], solid: true }); bar(b, [0.55, 0.5, -1.55], [0.55, 2.7, 1.55], 0.045, STEEL);
      for (const x of [-0.27, 0.27]) b.box(0.5, 0.05, 3.2, x < 0 ? C.wood : C.dune, { at: [x, 2.77, 0], solid: true });
    } },
    tarp: { r: 0, stage: 'small', shadow: true, tints: [C.teal, C.coral], label: 'sheet in the wind', make: (b) => b.sheet(2.1, 2.3, 'tint', { sway: 1.3 }).box(2.15, 0.04, 0.03, C.cream, { at: [0, 0, 0.02] }) },
    // ── stuff ──
    digger: { r: 1.9, make(b) {
      for (const x of [-0.8, 0.8]) { b.box(0.5, 0.55, 2.7, C.ink, { at: [x, 0, 0], solid: true, top: [1, 0.85] }); for (let i = 0; i < 4; i++) b.box(0.54, 0.2, 0.3, C.slate, { at: [x, 0.16, -0.9 + i * 0.6] }); } b.box(1.1, 0.3, 1.4, C.slate, { at: [0, 0.35, 0] });
      b.box(2, 0.75, 2.3, C.coral, { at: [0, 0.65, -0.25], solid: true, top: [0.96, 0.92] }).box(1.9, 0.35, 0.8, '#b9432f', { at: [0, 1.4, -0.95] }).box(0.95, 1.15, 1.15, C.coral, { at: [-0.5, 1.4, 0.2], solid: true, top: [0.9, 0.8] }).box(0.75, 0.65, 0.05, C.aqua, { at: [-0.5, 1.68, 0.73], lean: [-0.1, 0] }).box(0.05, 0.6, 0.75, C.aqua, { at: [-0.98, 1.7, 0.2] }).box(0.16, 0.45, 0.16, C.ink, { at: [0.6, 1.75, -1] });
      bar(b, [0.35, 1.2, 0.8], [0.35, 2.75, 2.4], 0.3, C.coral); bar(b, [0.35, 2.7, 2.3], [0.35, 1.0, 3.5], 0.24, C.coral); bar(b, [0.35, 1.3, 1.3], [0.35, 2.2, 1.95], 0.1, C.cream); b.box(0.85, 0.55, 0.6, C.ink, { at: [0.35, 0.45, 3.45], top: [1, 0.5], solid: true }); for (const x of [0.02, 0.24, 0.46, 0.68]) b.box(0.08, 0.2, 0.1, C.cream, { at: [x, 0.3, 3.2] });
    } },
    cabin: { r: 2.6, label: 'site office', make: (b) => { b.box(4.4, 0.18, 2.3, C.ink, { solid: true }).box(4.4, 2.3, 2.3, C.cream, { at: [0, 0.18, 0], solid: true }).box(4.55, 0.16, 2.45, C.teal, { at: [0, 2.48, 0] }).box(4.42, 0.22, 2.32, C.teal, { at: [0, 0.4, 0] }).box(0.85, 1.85, 0.06, C.coral, { at: [-1.4, 0.2, 1.15] }).box(1.5, 0.9, 0.06, C.aqua, { at: [0.75, 1.1, 1.15] }).box(0.05, 0.9, 0.08, C.cream, { at: [0.75, 1.1, 1.16] }).box(1.1, 0.18, 0.6, C.stone, { at: [-1.4, 0, 1.5], solid: true }); } },
    toilet: { r: 0.8, label: 'site toilet', tints: [C.teal, C.coral], make: (b) => b.box(1.1, 2.1, 1.1, 'tint', { solid: true }).box(1.2, 0.14, 1.2, C.cream, { at: [0, 2.1, 0], top: [0.85, 0.85] }).box(0.75, 1.75, 0.05, C.cream, { at: [0, 0.12, 0.55] }).box(0.08, 0.12, 0.05, C.ink, { at: [0.26, 0.95, 0.59] }).box(0.3, 0.06, 0.05, C.ink, { at: [0, 1.6, 0.59] }) },
    pipe_gate: { r: 0.3, label: 'pipe to duck under', make: (b) => { // 1.55 m of room below it
      b.post(0.17, 0.17, 4.4, C.coral, { at: [-2.2, 1.72, 0], lean: [0, -PI / 2], sides: 9, solid: true }); for (const x of [-2.2, -0.75, 0.75, 2.2]) b.post(0.2, 0.2, 0.1, C.cream, { at: [x, 1.72, 0], lean: [0, -PI / 2], sides: 9 });
      for (const x of [-1.7, 1.7]) { bar(b, [x, 0, -0.45], [x, 1.62, 0], 0.09, C.bark, { solid: true }); bar(b, [x, 0, 0.45], [x, 1.62, 0], 0.09, C.bark, { solid: true }); }
    } },
    pipe_ring: { r: 0.9, label: 'concrete pipe', make: (b) => { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; b.box(0.37, 0.1, 1.6, i % 2 ? CON : CON2, { at: [0.5 * sin(a), 0.55 + 0.5 * cos(a), 0], lean: [0, -a], solid: true }); } } },
    bricks: { r: 0.6, label: 'bricks on a pallet', make: (b) => { b.box(1, 0.12, 0.8, C.wood, { solid: true }); for (let i = 0; i < 3; i++) b.box(0.94, 0.165, 0.74, i % 2 ? '#b9583c' : '#cb6a48', { at: [0, 0.12 + i * 0.175, 0], solid: true }); b.box(0.06, 0.55, 0.78, C.cream, { at: [0.2, 0.1, 0] }); } },
    block: { r: 0.22, loose: 4, stage: 'small', shadow: true, label: 'loose brick', tints: ['#cb6a48', '#b9583c', '#d98a5f', CON], make: (b) => b.box(0.4, 0.2, 0.2, 'tint', { solid: true }) },
    cone: { r: 0.25, loose: 1.2, stage: 'small', shadow: true, label: 'traffic cone', make: (b) => b.box(0.36, 0.04, 0.36, C.ink, { solid: true }).cone(0.15, 0.6, C.coral, { at: [0, 0.04, 0], sides: 7, solid: true }).post(0.105, 0.07, 0.14, C.cream, { at: [0, 0.24, 0], sides: 7 }) },
    barrier: { r: 0.6, make: (b) => { for (const x of [-0.75, 0.75]) b.box(0.07, 1, 0.07, C.cream, { at: [x, 0, 0], solid: true }).box(0.1, 0.06, 0.55, C.ink, { at: [x, 0, 0] }); for (let i = 0; i < 6; i++) b.box(0.29, 0.22, 0.05, i % 2 ? C.cream : C.coral, { at: [-0.725 + i * 0.29, 0.7, 0.03], solid: true }); b.box(1.6, 0.08, 0.05, C.cream, { at: [0, 0.35, 0] }); } },
    boards: { r: 0.9, label: 'pile of boards', make: (b, d) => { for (let i = 0; i < 8; i++) b.box(0.24, 0.07, d.range(i, 2, 2.6), i % 3 ? C.wood : C.dune, { at: [-0.4 + (i % 4) * 0.26, 0.08 + floor(i / 4) * 0.075, d.range(20 + i, -0.1, 0.1)], turn: d.range(9 + i, -0.05, 0.05), solid: true }); b.box(1.1, 0.08, 0.1, C.bark, { at: [0, 0, 0.7] }).box(1.1, 0.08, 0.1, C.bark, { at: [0, 0, -0.7] }); } },
    barrow: { r: 0.6, label: 'wheelbarrow', make: (b) => { b.box(0.65, 0.32, 0.85, C.teal, { at: [0, 0.34, 0], top: [1.2, 1.25], solid: true }).box(0.6, 0.06, 0.8, '#f3d9a4', { at: [0, 0.62, 0] }).post(0.18, 0.18, 0.08, C.ink, { at: [-0.04, 0.18, 0.62], lean: [0, -PI / 2], sides: 9 }); for (const x of [-0.25, 0.25]) { bar(b, [x, 0.32, 0.5], [x * 1.1, 0.6, -1.05], 0.045, C.bark); b.box(0.05, 0.36, 0.05, C.bark, { at: [x, 0, -0.35] }); } } },
    mixer: { r: 0.6, label: 'cement mixer', make: (b) => b.post(0.24, 0.42, 0.45, C.coral, { at: [0, 0.75, -0.2], lean: [0.6, 0], sides: 9, solid: true }).post(0.42, 0.22, 0.4, '#e8765c', { at: [0, 1.12, 0.05], lean: [0.6, 0], sides: 9 }).box(0.08, 0.95, 0.08, C.ink, { at: [-0.45, 0, 0], solid: true }).box(0.08, 0.95, 0.08, C.ink, { at: [0.45, 0, 0], solid: true }).box(1, 0.08, 0.7, C.ink, { at: [0, 0, 0] }) },
    hoarding: { r: 1, label: 'site fence', shadow: false, tints: [C.teal, C.teal, '#2a7d86', C.cream], make: (b) => b.box(2.92, 1.9, 0.07, 'tint', { solid: true }).box(2.92, 0.16, 0.09, C.cream, { at: [0, 1.6, 0] }).box(0.12, 2, 0.14, C.bark, { at: [-1.46, 0, -0.06] }) },
    rubble: { r: 0, stage: 'small', variants: 2, tints: ['#cb6a48', CON, CON2, C.wood], label: 'bits lying about', make: (b, d) => { for (let i = 0; i < 4; i++) b.box(d.range(i, 0.08, 0.2), 0.05, d.range(i + 5, 0.06, 0.12), 'tint', { at: [d.range(i + 10, -0.25, 0.25), 0, d.range(i + 15, -0.25, 0.25)], turn: i * 1.3 }); } },
    weed: { r: 0, stage: 'small', tints: ['#8f9a55', '#b3ae62'], make: (b, d) => { for (let i = 0; i < 4; i++) b.sheet(0.07, d.range(i, 0.2, 0.42), 'tint', { turn: i * 1.6, lean: [0.35, 0], tip: 0, sway: 1 }); } },
    town: { r: 3, shadow: false, hand: false, variants: 3, tints: ['#efe0c4', '#dfae8a', '#9cc2bd', '#e6c79c', '#cf8f70'], make(b, d, v) { const h = [5, 8, 12][v]; b.box(5.5, h, 5.5, 'tint'); if (v < 2) b.roof(6, 2, 6, v ? C.teal : '#b9583c', { at: [0, h, 0] }); else b.box(2, 1.4, 2, C.stone, { at: [1, h, 0] }); for (let i = 1; i * 2.6 < h; i++) b.box(4.4, 0.8, 5.56, '#7d8f95', { at: [0, i * 2.6 - 1, 0] }).box(5.56, 0.8, 4.4, '#7d8f95', { at: [0, i * 2.6 - 1, 0] }); } },
  },

  scatter: [
    { kind: 'town', reach: 70, step: 11, min: 0.55, most: 0.75, size: [0.9, 1.5], turn: 0.25, where: (x, z) => (hypot(x, z) > 32 ? 1 : 0) },
    { kind: 'boards', step: 4, min: 0.02, most: 0.45, where: (x, z, p) => open(x, z, p, 1.9) },
    { kind: 'bricks', step: 3.4, min: 0.04, most: 0.4, where: (x, z, p) => open(x, z, p, 1.5) },
    { kind: 'cone', step: 2.4, min: 0.05, most: 0.45, where: (x, z, p) => open(x, z, p, lerp(1.3, 0.85, p.hard)) },
    { kind: 'block', step: 1.5, min: 0, most: 0.32, where: (x, z, p) => lerp(0.4, 1, p.hard) * open(x, z, p, lerp(1.2, 0.75, p.hard)) },
    { kind: 'rubble', step: 1.1, min: 0.02, most: 0.5, size: [0.7, 1.4], where: (x, z, p) => (max(abs(x), abs(z)) < 14 && p.on(x, z) !== 'weeds' && max(abs(x - p.plan.bx) - p.plan.hx, abs(z - p.plan.bz) - p.plan.hz) > 0.2 ? 0.8 : 0) },
    { kind: 'weed', step: 0.8, min: 0.08, most: 0.5, size: [0.7, 1.5], where: (x, z, p) => (p.on(x, z) === 'weeds' ? 1 : 0) },
  ],

  pieces(p, put) {
    const { plan: L, rich, hard } = p, { side, bx, bz, hx, hz, front, crane, trench, px } = L, col = (i) => bx - hx + i * BAY, row = (k) => bz - hz + k * BAY, wide = lerp(0.8, 0.55, hard), d = p.dice('frame');
    const aim = atan2(bx - crane.x, bz - 2 - crane.z);
    put('crane', 'crane', { ...crane }); put('arm', 'crane_arm', { ...crane, y: MAST, turn: aim }); put('load', 'crane_load', { ...crane, y: MAST + 0.3, turn: aim });
    // the frame: a plinth, then floor after floor. The top one is only half finished
    put('plinth', 'slab', { x: bx, z: bz, y: -0.2, s: [hx * 2 + 0.6, UP + 0.2, hz * 2 + 0.6], colour: CON });
    const half = d(0) < 0.5 ? 0 : 1, parts = (f) => (f < 3 ? [0, NX] : [half, half + 2]);            // which bays a floor covers
    for (let f = 1; f <= 3; f++) {
      const need = [0, 0, 0.35, 0.72][f], [a, b] = parts(f), y = UP + (f - 1) * STOREY + (f > 1 ? 0 : 0);
      for (let i = a; i <= b; i++) for (let k = 0; k <= NZ; k++) put(`column/${f}/${i},${k}`, 'column', { x: col(i), z: row(k), y, s: [0.38, STOREY - SLAB, 0.38], colour: (i + k) % 2 ? CON2 : '#c8bfb0', need });
      for (let i = a; i < b; i++) for (let k = 0; k < NZ; k++) if (!(f === 1 && i === (half ? 0 : NX - 1) && k === 0)) put(`floor/${f}/${i},${k}`, 'slab', { x: col(i + 0.5), z: row(k + 0.5), y: y + STOREY - SLAB, s: [BAY + (i === a || i === b - 1 ? 0.25 : 0), SLAB, BAY + 0.12], colour: (i + k) % 2 ? CON : '#dcd5c8', need });
      if (rich >= need && !(rich >= [0, 0.35, 0.72, 9][f])) for (let i = a; i <= b; i++) for (let k = 0; k <= NZ; k++) put(`rebar/${f}/${i},${k}`, 'rebar', { x: col(i), z: row(k), y: y + STOREY });
    }
    // walls begun between the columns, at the back and upstairs
    for (const [n, f, i, need] of [[0, 0, 0, 0.1], [1, 0, 1, 0.3], [2, 0, 2, 0.5], [3, 1, 1, 0.4], [4, 1, 2, 0.6], [5, 2, 1, 0.8]]) put('brickwork/' + n, 'brickwork', { x: col(i + 0.5), z: row(NZ), y: UP + f * STOREY, turn: d(10 + n) > 0.5 ? PI : 0, need, v: d(20 + n) > 0.4 ? 1 : 0 });
    put('brickwork/f', 'brickwork', { x: col(1.5), z: row(0), y: UP + STOREY, need: 0.45, v: 1 });
    // two ramps: up at the front, down at the side
    put('ramp/up', 'gangway', { x: L.rx, z: front - 0.3 - L.long / 2 + 0.01, y: -0.01, on: [bx, bz], s: [1.7, UP + 0.01, L.long], colour: C.mustard });
    put('ramp/down', 'gangway', { x: bx - side * (hx + 0.29 + L.long / 2), z: L.out.z, y: -0.01, on: [bx, bz], turn: side * PI / 2, s: [1.7, UP + 0.01, L.long], colour: C.mustard });
    // scaffolding along the other side, its lower boards level with the slab: the narrow way round, and a board down to the ground
    const sx = bx + side * (hx + 0.92); for (let i = 0; i < 2; i++) { const z = row(i + 0.5); put('scaffold/' + i, 'scaffold', { x: sx, z, turn: side > 0 ? 0 : PI, on: [bx, bz], need: 0.1 * i }); put('tarp/' + i, 'tarp', { x: sx + side * 0.6, z: z + 0.3, y: i ? 0.55 : 2.75, turn: PI / 2, on: [bx, bz], need: 0.25 + 0.2 * i, colour: i % 2 ? C.teal : C.coral }); }
    put('boards/low', 'plank', { x: sx, z: bz - hz + 3.25, y: UP - 0.07, on: [bx, bz], s: [lerp(1.1, 0.88, hard), 0.07, 6.7], colour: C.mustard });
    { const len = 3.4, a = Math.asin(UP / len), z1 = bz - hz - 0.08; put('boards/down', 'plank', { x: sx, z: z1 - cos(a) * len / 2, y: UP / 2 - 0.068, on: [bx, bz], lean: [-a, 0], s: [lerp(0.9, 0.62, hard), 0.07, len], colour: C.mustard }); }
    // the trench: a plank across it, barriers beside it, but never in the way
    put('plank', 'plank', { x: px, z: L.cross.z, y: 0.005, on: [px, L.cross.z - 1.5], s: [wide, 0.07, 2.6], colour: C.mustard }); put('plank2', 'plank', { x: px + side * 0.95, z: L.cross.z + 0.1, y: 0.005, turn: 0.12, on: [px + side * 0.95, L.cross.z - 1.5], s: [0.32, 0.06, 2.5], colour: C.wood, need: 0.3 });
    for (let i = 0; i < 12; i++) { const e = p.dice('barrier', i), a = trench.at(0.06 + i * 0.08), k = i % 2 ? 1 : -1, x = a.x, z = a.z + k * 1.75; if (abs(x - px) > 1.7 && abs(x) < 9.6) put('barrier/' + i, 'barrier', { x, z, turn: a.turn + PI / 2 + e.range(0, -0.12, 0.12), need: 0.08 + 0.75 * e(1) }); }
    for (const k of [-1, 1]) put('mark/' + k, 'cone', { x: px + k * 0.85, z: L.cross.z - 1.75 });
    // the big things around it
    const h = L.heap; put('digger', 'digger', { x: h.x - side * 2.4, z: h.z - 1.2, turn: atan2(side * 2.6, 0.6) , size: 0.95 });
    put('cabin', 'cabin', { x: side * 11.2, z: -12.6, turn: side > 0 ? -0.05 : 0.05 }); put('toilet', 'toilet', { x: side * 7.6, z: -13.2, turn: 0.1, need: 0.15 }); put('name', 'sign', { x: side * 12, z: -11.38, y: 2.0, turn: side > 0 ? -0.05 : 0.05, s: [1.5, 0.36], text: 'SITE OFFICE', colour: C.teal, on: [side * 11.2, -12.6] });
    const e = p.dice('stuff'), wx = side * 11.6; put('pipe_gate', 'pipe_gate', { x: side * e.range(0, 7.6, 8.4), z: -2.4, turn: e.range(1, -0.15, 0.15) });
    for (const [i, x, y, z, need] of [[0, 0, 0, 0, 0.1], [1, 1.15, 0, 0, 0.1], [2, 0.57, 0.98, 0, 0.3], [3, 0.4, 0, 2.6, 0.55]]) put('ring/' + i, 'pipe_ring', { x: wx + side * (x - 0.3), z: 1.5 + z, y, turn: i === 3 ? 0.6 : 0, need, on: [wx, 1.5] });
    put('mixer', 'mixer', { x: h.x + side * 3.3, z: h.z + 1.4, turn: e.range(3, -1, 1), need: 0.2 }); put('barrow', 'barrow', { x: h.x + side * 2.6, z: h.z - 1.7, turn: e(4) * 6, need: 0.3 }); put('barrow2', 'barrow', { x: col(2) - 0.9 * side, z: row(1) + 0.9, y: UP, turn: 1, on: [bx, bz], need: 0.65 });
    // little walls of loose bricks: walk into them and they go down
    for (let s = 0; s < 4; s++) { const [x, z, y, on] = [[h.x + side * 1.6, h.z + 3.3, 0], [side * 5.2, -9.9, 0], [side * 11.8, -5.2, 0], [col(half ? 0.55 : NX - 0.55), row(0) + 1.1, UP, 1]][s], a = e.range(10 + s, -0.4, 0.4); for (let i = 0; i < 9; i++) { const l = floor(i / 3), u = (i % 3 - 1) * 0.42 + (l % 2 ? 0.1 : -0.1); put(`stack/${s}/${i}`, 'block', { x: x + cos(a) * u, z: z - sin(a) * u, y: y + l * 0.205, turn: a, on: on ? [bx, bz] : [x, z], need: 0.05 + s * 0.22 + (l === 2 ? 0.1 : 0) }); } }
    // the fence, open where the lorries come in and low at the front, so that you can see in
    for (let i = 0; i < 10; i++) for (const [k, x, z, t] of [['n', -13.2 + i * 2.95, 14.6, PI], ['w', -14.6, -13.2 + i * 2.95, PI / 2], ['e', 14.6, -13.2 + i * 2.95, -PI / 2]]) if (!(k !== 'n' && Math.sign(x) === side && abs(z + 9.6) < 2.2)) put(`fence/${k}/${i}`, 'hoarding', { x, z, turn: t, need: 0.12 });
  },
};
// metres to the trench, to the middle of the wheel tracks. Far from them the answer is just "far", which saves most of the work
const dug = (x, z, L) => (z > -3 || z < -8.5 ? 9 : L.trench.near(x, z).d), rutted = (x, z, L) => (z > -6.5 && x * -L.side < 8.5 ? 9 : L.wheels.near(x, z).d);
// free of the way through, the trench, the building, the ruts, the crane
function open(x, z, p, room) {
  const L = p.plan, R = L.route; if (max(abs(x), abs(z)) > 13.4 || dug(x, z, L) < 1.6 || max(abs(x - L.bx) - L.hx, abs(z - L.bz) - L.hz) < 1.9 || hypot(x - L.heap.x, z - L.heap.z) < 3 || abs(rutted(x, z, L)) < 1.1 && room > 1) return 0;
  let a = [0, -12.6]; for (const b of R) { const ux = b[0] - a[0], uz = b[1] - a[1], k = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1)); if (hypot(x - a[0] - ux * k, z - a[1] - uz * k) < room) return 0; a = b; } return 1;
}
