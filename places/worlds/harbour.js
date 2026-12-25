// Harbour in the fog: three rows of containers with one way through each, under a gantry crane that never stops working.
// plan(p) puts the way through first and stacks the containers round it, so the maze can always be solved.
import { C, hypot, lerp, step, clamp, abs, max, sin, cos, atan2, PI, TAU } from '../kit.js';

const L = 6, W = 2.4, H = 2.5, ROW = -1.2, QUAY = 9.7, SEA = -0.95, RAILS = [-11.5, 8.7], HOOK = 8.2;            // m: a container, middle of the yard, edge of the quay, water, crane rails, height the crane carries at
const TONES = [C.coral, C.teal, C.mustard, C.cream, C.coral, C.teal, '#8c5a49', '#8fb3ae'];
const bar = (b, A, B, w, colour, o = {}) => { const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], l = hypot(x, y, z); return b.box(w, l, w, colour, { at: A, turn: atan2(x, z), lean: [Math.acos(y / l), 0], ...o }); };
// one rib of a container's side: only the faces that can be seen (a box would cost twice as much, and there are 900 of them)
const rib = (b, x, y, z, h) => { const s = z < 0 ? -1 : 1, o = z + s * 0.05, i = z - s * 0.01, l = x - 0.13 * s, r = x + 0.13 * s, k = 0.03 * s, Q = (A, B, D, E) => [A, B, D, A, D, E], v = (a, c) => [[a, y, c], [a, y + h, c]], [a0, a1] = v(l, i), [b0, b1] = v(l + k, o), [c0, c1] = v(r - k, o), [d0, d1] = v(r, i); b.tris([Q(a0, b0, b1, a1), Q(b0, c0, c1, b1), Q(c0, d0, d1, c1)].flat(2), 'tint'); };
const travel = (t, o) => 4.5 + 9 * sin(t * 0.16 + o.dice * 6);                                     // where on its beam the crane is

export default {
  id: 'harbour', version: 1, start: (p) => [0, -13, atan2(p.plan.rows[0].way, 3.4) * 0.8], camera: { dist: 34, pitch: 0.56, yaw: 3.5, x: 0, y: 1.6, z: 0.5 }, portrait: { dist: 29, pitch: 0.4, yaw: 3.62 },
  route: (p) => p.plan.route,

  plan(p) {
    const d = p.dice('yard'), aisle = lerp(4, 1.7, p.hard), pass = lerp(3, 1.7, p.hard), rows = [], gapAt = [];
    for (let r = 0; r < 3; r++) { // four containers to a row, one wide gap to walk through, never at the same place twice running
      let g = d.int(r, 0, 2); if (r && g === gapAt[r - 1]) g = (g + 1 + (d(r + 5) > 0.5 ? 1 : 0)) % 3; gapAt.push(g);
      const wide = 4 * L + 2 * 0.3 + pass, slots = []; let x = -wide / 2 + d.range(r + 10, -0.5, 0.5) * (29 - wide), way = 0; for (let j = 0; j < 4; j++) { slots.push(x + L / 2); x += L; if (j === g) { way = x + pass / 2; x += pass; } else x += 0.3; }
      rows.push({ z: ROW + (r - 1) * (W + aisle), slots, way });
    }
    // who stands where: a shuffled order, so that four containers already look spread out
    const all = []; for (let r = 0; r < 3; r++) for (let j = 0; j < 4; j++) { const e = p.dice('slot', r * 4 + j); all.push({ id: r + '/' + j, r, x: rows[r].slots[j], z: rows[r].z, key: e(0), high: 1 + (e(1) > 0.25) + (e(2) > 0.5) }); }
    all.sort((a, b) => a.key - b.key).forEach((o, i) => { o.need = i < 4 ? 0 : 0.06 + 0.055 * (i - 4); });
    const [a, b, c] = rows, s = c.way > 0 ? -1 : 1, mid = (q, w) => (q.z + w.z) / 2, dock = { side: s, x: s * 12.1, z: 7.55, high: 0.6, long: 0.6 / 0.15 };
    const foot = dock.x - s * (1.5 + dock.long);
    let gx = 0, room = -1; for (let i = 0; i < 9; i++) { const x = -5 + i * 1.25, k = Math.min(1.9, abs(abs(x) - 3.7), abs(abs(x - a.way * 0.5) - 3.7), abs(abs(x - a.way) - 3.7) + 0.4) + 0.3 * d(20 + i); if (k > room) { room = k; gx = x; } }          // its feet stay out of the way
    return { aisle, pass, rows, all, dock, gx, foot, 
      route: [[a.way, a.z - W / 2 - 1.2], [a.way, a.z], [a.way, mid(a, b)], [b.way, mid(a, b)], [b.way, b.z], [b.way, mid(b, c)], [c.way, mid(b, c)], [c.way, c.z], [c.way, dock.z], [foot - s * 0.5, dock.z], [dock.x - s * 0.4, dock.z]] };
  },

  ground: {
    cell: 0.25,
    paints: [{ name: 'concrete', colour: '#b3b1a8', vary: 0.05 }, { name: 'asphalt', colour: '#8f908c', vary: 0.05 }, { name: 'wet', colour: '#7c8785', vary: 0.03 }, { name: 'sand', colour: '#c4ad8a' }, { name: 'sea, falls in', colour: '#2f4c52', hot: true }],
    height: (x, z, p) => (z > QUAY + 0.05 ? -1.7 : 0),
    paint(x, z, h, slope, p) { if (h < -0.5) return 'sea, falls in'; const n = p.plan.n ??= p.hills('damp'), k = n(x / 3.2, z / 2.4); if (k > 0.42) return 'wet'; const A = p.plan.rows; return z > A[0].z - 1.6 && z < A[2].z + 1.6 ? 'asphalt' : k < -0.6 ? 'sand' : 'concrete'; },
    far: (x, z, h) => (h < -0.5 ? 'sea, falls in' : 'concrete'),
  },
  water: { y: SEA, colour: '#4c6f74', clear: 0.12, wave: 0.045, glow: 0.05, area: [0, QUAY + 38, 170, 76] },

  light: (p) => ({ sky: ['#c6d0ce', '#ccd5d2', '#b4c3c4', '#9fb2b6'], hemi: ['#eaf0ee', '#8a8378', 2.7], sun: ['#fff6e6', 0.95, 236, 58], fog: ['#c6d0ce', lerp(9, 5, p.rich), lerp(50, 38, p.rich)],
    lamps: [[-13.6, -9.6], [13.6, -9.6], [p.plan.dock.side * 13.6, 8.6]].map(([x, z]) => ({ x: x * 0.95, y: 4, z, colour: '#ffcf8a', power: 16, range: 11 })) }),
  weather: (p) => ({ count: Math.round(30 + 110 * p.rich), colour: '#eef3f1', size: [0.018, 0.16, 0.018], fall: 1.6, drift: 0.2, top: 8, opacity: 0.5 }),       // drizzle

  kinds: {
    container: { r: 1.6, variants: 3, tints: TONES, make(b, d, v) {
      b.box(L, H - 0.1, W, 'tint', { at: [0, 0.05, 0], solid: true }); for (const x of [-L / 2 + 0.08, L / 2 - 0.08]) for (const z of [-W / 2 + 0.08, W / 2 - 0.08]) b.box(0.18, H, 0.18, 'tint', { at: [x, 0, z] });
      for (const z of [-W / 2, W / 2]) { b.box(L, 0.14, 0.08, 'tint', { at: [0, H - 0.14, z] }); for (let i = 0; i < 11; i++) { const x = -2.6 + i * 0.52; if (v === 1 && i > 3 && i < 8) continue; rib(b, x, 0.18, z, H - 0.36); } }
      if (v === 1) for (const k of [-1, 1]) b.box(1.9, 0.9, 0.05, C.cream, { at: [0.26, 0.95, k * (W / 2 + 0.02)] }).box(1.5, 0.22, 0.03, C.ink, { at: [0.26, 1.42, k * (W / 2 + 0.05)] }).box(0.9, 0.12, 0.03, C.coral, { at: [-0.04, 1.14, k * (W / 2 + 0.05)] });
      for (const z of [-0.56, 0.56]) { b.box(0.06, H - 0.3, 1.02, 'tint', { at: [L / 2 + 0.01, 0.15, z] }); b.box(0.05, H - 0.3, 0.05, C.stone, { at: [L / 2 + 0.06, 0.15, z + 0.2] }); b.box(0.06, 0.05, 0.36, C.stone, { at: [L / 2 + 0.08, 0.9, z] }); }
      if (v === 2) for (let i = 0; i < 4; i++) b.box(d.range(i, 0.3, 0.8), d.range(i + 4, 0.1, 0.3), 0.02, '#9c5a3c', { at: [d.range(i + 8, -2.4, 2.4), d.range(i + 12, 0.15, 0.5), (i % 2 ? 1 : -1) * (W / 2 + 0.055)] });
    } },
    open_container: { r: 1.6, tints: ['#8fb3ae', C.coral, C.teal], label: 'container, open', make(b) { // doors open at both ends: walk through it
      b.box(L, 0.12, W, C.wood, { solid: true }).box(L, 0.1, W, 'tint', { at: [0, H - 0.1, 0], solid: true }); for (const z of [-W / 2 + 0.05, W / 2 - 0.05]) { b.box(L, H - 0.2, 0.08, 'tint', { at: [0, 0.1, z], solid: true }); for (let i = 0; i < 11; i++) b.box(0.24, H - 0.36, 0.16, 'tint', { at: [-2.6 + i * 0.52, 0.18, z] }); for (const x of [-L / 2, L / 2]) b.box(0.14, H, 0.14, C.mustard, { at: [x, 0, z] }); }
      for (const x of [-L / 2 + 0.55, L / 2 - 0.55]) for (const z of [-W / 2 - 0.09, W / 2 + 0.09]) b.box(1.1, H - 0.3, 0.05, C.mustard, { at: [x, 0.1, z] });        // the doors are folded back
    } },
    // ── the crane stands with one foot on each side of the yard ──
    gantry: { r: 0, block: false, label: 'gantry crane', make(b) {
      const [s, n] = RAILS, w = 3.7, top = 11.6; for (const z of [s, n]) { for (const x of [-w, w]) { bar(b, [x, 0.5, z], [x * 0.8, top, z], 0.5, C.coral, { solid: true }); b.box(1.6, 0.6, 0.7, C.ink, { at: [x, 0, z], solid: true }).box(0.7, 0.5, 0.8, C.mustard, { at: [x, 0.55, z] }); } b.box(w * 1.9, 0.4, 0.4, C.coral, { at: [0, 3.4, z] }).box(w * 1.7, 0.5, 0.5, C.coral, { at: [0, top - 0.4, z] }); bar(b, [-w * 0.96, 3.6, z], [w * 0.8, top - 0.4, z], 0.22, C.coral); }
      for (const x of [-1.5, 1.5]) b.box(0.5, 0.8, 32, C.coral, { at: [x, top, 3] }).box(0.06, 0.06, 32, C.cream, { at: [x * 1.3, top + 1.6, 3] }); for (let i = 0; i < 9; i++) { b.box(3.4, 0.16, 0.2, '#b9432f', { at: [0, top + 0.5, -12.4 + i * 3.85] }); for (const x of [-1.95, 1.95]) b.box(0.05, 0.9, 0.05, C.cream, { at: [x, top + 0.75, -12.4 + i * 3.85] }); }
      for (const x of [-1.5, 1.5]) { bar(b, [x, top + 0.8, n], [x * 0.4, top + 4.6, n], 0.3, C.coral); bar(b, [x * 0.4, top + 4.5, n], [x, top + 0.7, 18.4], 0.1, C.ink); bar(b, [x * 0.4, top + 4.5, n], [x, top + 0.7, -4], 0.1, C.ink); } b.box(1.4, 0.3, 0.4, C.coral, { at: [0, top + 4.4, n] }).box(0.3, 0.3, 0.3, '#ff7a5c', { at: [0, top + 4.7, n], glow: 1 });
    } },
    crane_box: { r: 0, block: false, shadow: false, hand: false, stage: 'big', tints: [C.mustard], move(t, o, m) { m.z = travel(t, o); const v = cos(t * 0.16 + o.dice * 6); m.tip = 0.03 * v + 0.012 * sin(t * 1.4); }, make(b) { // 0 = the beam it hangs from
      const y = HOOK - 11.6; b.box(3.6, 0.5, 1.8, C.ink, { at: [0, 0.85, 0] }).box(1.2, 1.2, 1.3, C.cream, { at: [2.5, -1.0, 0] }).box(1.24, 0.5, 1.0, C.teal, { at: [2.5, -0.6, 0.18] }); for (const x of [-2, 2]) for (const z of [-0.5, 0.5]) b.box(0.05, 1.2, 0.05, C.ink, { at: [x * 0.6, -0.4, z] });
      b.box(L * 0.95, 0.22, 0.5, C.coral, { at: [0, y + H + 0.02, 0] }); b.box(L, H, W, 'tint', { at: [0, y, 0] }); for (const z of [-W / 2, W / 2]) for (let i = 0; i < 11; i++) rib(b, -2.6 + i * 0.52, y + 0.18, z, H - 0.36);
    } },
    ship: { r: 0, block: false, hand: false, tints: ['#2b3f4a'], make(b) {
      b.box(46, 1.7, 9, '#a8432f', { at: [0, -1.7, 0], solid: true }).box(46.4, 3.4, 9.2, 'tint', { at: [0, 0, 0], solid: true }).box(46.6, 0.18, 9.4, C.cream, { at: [0, 3.4, 0] }); for (let i = 0; i < 16; i++) b.box(0.05, 0.9, 0.05, C.cream, { at: [-22 + i * 2.9, 3.5, -4.55] }); b.box(46, 0.05, 0.05, C.cream, { at: [0, 4.35, -4.55] });
      for (let i = 0; i < 9; i++) b.box(0.7, 0.5, 0.05, '#1f2f38', { at: [-19 + i * 4.7, 1.6, -4.62] });
      b.box(5, 6.4, 7.5, C.cream, { at: [-15.5, 3.5, 0] }).box(5.6, 0.3, 8.6, C.coral, { at: [-15.5, 9.9, 0] }); for (let i = 0; i < 3; i++) b.box(5.06, 0.7, 6.5, '#43616b', { at: [-15.5, 4.4 + i * 1.9, 0] }).box(4.2, 0.7, 7.56, '#43616b', { at: [-15.5, 4.4 + i * 1.9, 0] }); b.post(0.9, 0.8, 2.6, C.coral, { at: [-16.6, 10.2, 0.5], sides: 8 }).post(0.86, 0.84, 0.5, C.cream, { at: [-16.6, 11.4, 0.5], sides: 8 });
    } },
    kerb: { unit: true, r: 0.3, stage: 'paths', shadow: false, fresh: [3, 0.14, 0.35], tints: ['#d8d4c8'], make: (b) => { for (let i = 0; i < 9; i++) b.box(1 / 9, 1, 1, i % 2 ? '#d8d4c8' : 'tint', { at: [-0.5 + (i + 0.5) / 9, 0, 0], solid: true }); } },
    pallets: { r: 0.75, label: 'pallets to vault', make: (b) => { for (let i = 0; i < 4; i++) { const y = i * 0.125; for (const x of [-0.5, 0, 0.5]) b.box(0.1, 0.09, 1, C.bark, { at: [x, y, 0] }); for (let k = 0; k < 4; k++) b.box(1.15, 0.035, 0.2, k % 2 ? C.wood : C.dune, { at: [0, y + 0.09, -0.38 + k * 0.253], solid: i === 3 }); } b.box(1.1, 0.44, 0.96, C.bark, { at: [0, 0, 0], solid: true, top: [0.98, 0.98] }); } },
    cargo: { r: 0.75, label: 'goods on a pallet', tints: ['#c9a27c', '#8fb3ae', '#c9a27c'], make: (b) => b.box(1.15, 0.12, 1, C.wood, { solid: true }).box(1.05, 0.62, 0.92, 'tint', { at: [0, 0.12, 0], solid: true }).box(0.52, 0.45, 0.9, 'tint', { at: [-0.25, 0.74, 0], solid: true }).box(1.07, 0.06, 0.94, C.cream, { at: [0, 0.4, 0] }).box(0.06, 0.63, 0.94, C.cream, { at: [0.28, 0.12, 0] }) },
    barrel: { r: 0.32, loose: 9, tints: [C.coral, C.teal, C.mustard, '#5f7c80'], make: (b) => b.post(0.28, 0.28, 0.84, 'tint', { sides: 10, solid: true }).post(0.3, 0.3, 0.05, 'tint', { at: [0, 0.26, 0], sides: 10 }).post(0.3, 0.3, 0.05, 'tint', { at: [0, 0.54, 0], sides: 10 }).post(0.24, 0.24, 0.02, C.ink, { at: [0, 0.835, 0], sides: 10 }) },
    bollard: { r: 0.4, stage: 'small', shadow: true, make: (b) => b.post(0.3, 0.3, 0.06, C.ink, { sides: 9 }).post(0.18, 0.15, 0.4, C.ink, { sides: 9, solid: true }).post(0.16, 0.25, 0.16, C.slate, { at: [0, 0.38, 0], sides: 9, solid: true }) },
    rope_coil: { r: 0.4, stage: 'small', label: 'coil of rope', make: (b) => { for (let i = 0; i < 3; i++) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; b.box(0.27 - i * 0.02, 0.07, 0.09, i % 2 ? C.dune : C.sand, { at: [sin(a) * (0.32 - i * 0.02), i * 0.07, cos(a) * (0.32 - i * 0.02)], turn: a }); } } },
    lamp_post: { r: 0.35, make: (b) => b.box(0.5, 0.35, 0.5, C.stone, { solid: true }).post(0.08, 0.05, 4.6, C.ink, { at: [0, 0.3, 0], sides: 6, solid: true }).box(0.1, 0.1, 1.1, C.ink, { at: [0, 4.75, 0.45] }).box(0.34, 0.14, 0.6, C.ink, { at: [0, 4.7, 0.85] }).box(0.26, 0.06, 0.5, '#ffe2a6', { at: [0, 4.65, 0.85], glow: 1 }) },
    halo: { r: 0, block: false, shadow: false, clear: 0.86, stage: 'light', hand: false, make: (b) => b.ball(0.75, '#ffd998', { detail: 1, glow: 1 }) },
    forklift: { r: 1.2, make: (b) => { b.box(1.05, 0.7, 1.7, C.coral, { at: [0, 0.22, -0.2], solid: true }).box(1.0, 0.35, 0.5, '#b9432f', { at: [0, 0.9, -0.78] }).box(0.5, 0.12, 0.5, C.ink, { at: [0, 0.92, -0.25] }).box(0.5, 0.5, 0.1, C.ink, { at: [0, 1, -0.5] }); for (const x of [-0.48, 0.48]) { b.box(0.07, 1.25, 0.07, C.ink, { at: [x, 0.9, 0.45] }).box(0.07, 1.25, 0.07, C.ink, { at: [x, 0.9, -0.85] }).box(0.1, 2.5, 0.12, C.slate, { at: [x * 0.7, 0.05, 0.82], solid: true }).box(0.14, 0.05, 1.05, C.stone, { at: [x * 0.55, 0.12, 1.4], solid: true }); for (const z of [-0.75, 0.4]) b.post(0.26, 0.26, 0.2, C.ink, { at: [x - 0.1, 0.26, z], lean: [0, -PI / 2], sides: 9 }); } b.box(1.1, 0.07, 1.45, C.coral, { at: [0, 2.12, -0.2] }); } },
    buoy: { r: 0, block: false, stage: 'small', hand: false, move: (t, o, m) => { m.y = 0.06 * sin(t * 1.2 + o.x); m.tip = 0.12 * sin(t * 1.1 + o.x); m.roll = 0.1 * sin(t * 0.9); }, make: (b) => b.post(0.5, 0.5, 0.4, C.coral, { sides: 9 }).post(0.34, 0.1, 1.1, C.cream, { at: [0, 0.4, 0], sides: 6 }).box(0.18, 0.18, 0.18, '#ff7a5c', { at: [0, 1.5, 0], glow: 1 }) },
    gull: { r: 0, block: false, shadow: false, stage: 'light', hand: false, move: (t, o, m) => { const a = t * (0.3 + 0.15 * o.dice) + o.dice * 40, r = 5 + 5 * o.dice; m.x = r * sin(a); m.z = r * cos(a); m.y = sin(t * 0.7 + o.dice * 9); m.turn = a + PI / 2 - o.turn; m.roll = -0.35 + 0.12 * sin(t * 5 + o.dice * 9); }, make: (b) => b.box(0.14, 0.12, 0.5, C.white, { top: [0.6, 0.7] }).tris([[0, 0.08, 0.14], [0.75, 0.2, -0.12], [0, 0.08, -0.12], [0, 0.08, 0.14], [0, 0.08, -0.12], [0.75, 0.2, -0.12], [0, 0.08, 0.14], [0, 0.08, -0.12], [-0.75, 0.2, -0.12], [0, 0.08, 0.14], [-0.75, 0.2, -0.12], [0, 0.08, -0.12]].flat(), '#e7ecea').box(0.06, 0.05, 0.1, C.mustard, { at: [0, 0.04, 0.28] }) },
    shed: { r: 5, shadow: false, hand: false, tints: ['#a3aaa6', '#97a3a2', '#a89f98'], make: (b) => { b.box(16, 6, 10, 'tint').roof(10.6, 2.4, 16.4, '#7f8b8c', { at: [0, 6, 0], turn: PI / 2 }); for (let i = 0; i < 3; i++) b.box(3, 4, 0.1, '#6d7879', { at: [-5 + i * 5, 0, 5.02] }); } },
  },

  scatter: [
    { kind: 'barrel', step: 1.7, min: 0.02, most: 0.42, where: (x, z, p) => (z < QUAY - 0.7 && free(x, z, p, 0.4, lerp(1.2, 0.8, p.hard)) ? (abs(x) > 9 ? 1 : 0.5) : 0) },
    { kind: 'cargo', step: 2.9, min: 0.03, most: 0.4, turn: 0.12, where: (x, z, p) => (z < QUAY - 1.3 && free(x, z, p, 0.9, 1.7) && (z < -9.2 || z > 6) ? 1 : 0) },
    { kind: 'rope_coil', step: 3, min: 0, most: 0.5, where: (x, z, p) => (z > 8 && z < 9.3 && free(x, z, p, 0.5, 1) ? 1 : 0) },
  ],

  pieces(p, put) {
    const { rows, all, aisle, dock, gx, foot, route } = p.plan, { hard } = p, s = dock.side;
    put('gantry', 'gantry', { x: gx, z: 0 }); put('crane_box', 'crane_box', { x: gx, z: 0, y: 11.6 }); for (const [k, x] of [['a', gx + 38], ['b', gx - 36]]) put('gantry/' + k, 'gantry', { x, z: 0.5 });
    // containers: ground floor, then on top of each other
    for (const o of all) {
      const e = p.dice('box', o.id), through = o.id === '1/' + (s > 0 ? 3 : 0); if (through) put('box/' + o.id, 'open_container', { x: o.x, z: o.z, need: o.need });
      for (let l = through ? 1 : 0; l < o.high; l++) put(`box/${o.id}/${l}`, 'container', { x: o.x + (l ? e.range(l, -0.12, 0.12) : 0), z: o.z + (l ? e.range(l + 3, -0.06, 0.06) : 0), y: l * H, turn: e(l + 6) > 0.5 ? PI : 0, colour: e.pick(l + 9, TONES), v: e.int(l + 12, 0, 2), need: l ? Math.min(1, o.need + 0.18 * l + 0.1 * e(l + 15)) : o.need });
      for (const k of [-1, 1]) put(`line/${o.id}/${k}`, 'mat', { x: o.x, z: o.z + k * (W / 2 + 0.1), s: [L, 0.012, 0.08], colour: C.cream });                              // painted places, also the empty ones
    }
    for (const z of RAILS) put('rail/' + z, 'mat', { x: 0, z, s: [29.8, 0.03, 0.16], colour: C.slate });
    // the edge of the quay, the ship behind it and the ropes between them
    put('quay', 'box', { x: 0, z: QUAY + 0.05, y: 0, on: [0, 0], s: [98, 0.14, 0.5], colour: '#cfc9bb' }); put('quay/front', 'box', { x: 0, z: QUAY + 0.16, y: -1.75, on: [0, 0], s: [98, 1.75, 0.3], colour: '#8d8a83' }); for (let i = 0; i < 9; i++) put('fender/' + i, 'box', { x: -13.6 + i * 3.4, z: QUAY + 0.42, y: -0.85, on: [0, 0], s: [0.5, 0.75, 0.24], colour: C.ink, need: 0.05 });
    put('ship', 'ship', { x: s * 3, z: 17.2, y: SEA, on: [0, 0], turn: s > 0 ? 0 : 0 }); const e = p.dice('deck');
    for (let i = 0; i < 10; i++) for (let l = 0; l < (i < 5 ? 2 : 1); l++) put(`deck/${i}/${l}`, 'container', { x: s * 3 - 9 + (i % 5) * 6.25, z: i < 5 ? 15.2 : 17.8, y: SEA + 3.5 + l * H, on: [0, 0], colour: e.pick(i * 2 + l, TONES), v: 0, need: l ? 0.35 + 0.6 * e(i + 30) : 0.7 * e(i + 40) });
    for (let i = 0; i < 6; i++) { const x = -12.5 + i * 5; put('bollard/' + i, 'bollard', { x, z: QUAY - 0.65 }); const u = (i % 2 ? 1 : -1) * 2.2, dz = 3.55, dy = 1.9, l = hypot(u, dy, dz); put('rope/' + i, 'mat', { x: x + 0, z: QUAY - 0.65, y: 0.42, turn: atan2(u, dz), lean: [Math.acos(dy / l), 0], s: [0.06, l, 0.06], colour: C.sand, need: 0.1 * i }); }
    put('buoy', 'buoy', { x: -s * 9, z: 11.3, y: SEA - 0.2, on: [0, 0] });
    // loading ramp and dock: the way ends up here
    put('dock', 'box', { x: dock.x, z: dock.z, s: [3, dock.high, 1.9], colour: '#cfc9bb' }); put('dock/ramp', 'ramp', { x: dock.x - s * (1.5 + dock.long / 2 - 0.01), z: dock.z, turn: s * PI / 2, s: [1.7, dock.high, dock.long], colour: C.mustard }); put('dock/edge', 'mat', { x: dock.x - s * 1.4, z: dock.z, y: dock.high, s: [0.2, 0.012, 1.9], colour: C.coral }); put('dock/cargo', 'cargo', { x: dock.x + s * 0.8, z: dock.z + 0.35, y: dock.high, turn: 0.1, need: 0.2 });
    // kerbs to step over
    const k = lerp(0.04, 0.16, hard); put('kerb/s', 'kerb', { x: rows[1].way, z: rows[1].z, s: [p.plan.pass, k, 0.36], colour: C.mustard }); if (hard > 0.35) put('kerb/n', 'kerb', { x: lerp(rows[2].way, foot, 0.45), z: dock.z - 0.05, turn: PI / 2, s: [2, k * 0.8, 0.36], colour: C.mustard });
    // pallets in the aisles, where the way does not go. On difficult ground they shut the short cuts: vault them
    for (let a = 0; a < 2; a++) { const z = (rows[a].z + rows[a + 1].z) / 2, lo = Math.min(rows[a].way, rows[a + 1].way), hi = max(rows[a].way, rows[a + 1].way); for (let i = 0; i < 5; i++) { const q = p.dice('pallet', a * 9 + i), x = -12.5 + i * 6 + q.range(0, -1.4, 1.4), side = q(1) > 0.5 ? 1 : -1; if (x > lo - 1.7 && x < hi + 1.7) continue; put(`pallets/${a}/${i}`, 'pallets', { x, z: z + side * max(0, aisle / 2 - 0.75), turn: q.range(2, -0.08, 0.08), need: 0.05 + 0.6 * q(3) }); } }
    put('pallets/s', 'pallets', { x: route[0][0] + (route[0][0] > 0 ? -3 : 3), z: rows[0].z - W / 2 - 1.1, turn: 0.1 });
    put('forklift', 'forklift', { x: -s * 9.4, z: -11.2 + 0.9, turn: s * 1.2, need: 0.12 });
    for (const [i, x, z, t] of [[0, -14.2, -9.6, PI / 2], [1, 14.2, -9.6, -PI / 2], [2, s * 14.4, 8.75, s > 0 ? -PI / 2 : PI / 2], [3, -s * 14.4, 8.75, s > 0 ? PI / 2 : -PI / 2]]) { put('lamp/' + i, 'lamp_post', { x, z, turn: t }); put('halo/' + i, 'halo', { x: x + sin(t) * 0.85, z: z + cos(t) * 0.85, y: 4.65 }); }
    for (let i = 0; i < 6; i++) { const q = p.dice('gull', i); put('gull/' + i, 'gull', { x: q.range(0, -8, 8), z: q.range(1, 2, 12), y: q.range(2, 9.5, 15), need: i * 0.15 }); }
    for (const [i, x, z, t] of [[0, -22, -27, 0.1], [1, 3, -31, 0], [2, 26, -26, -0.1], [3, -38, -8, PI / 2], [4, 38, -10, -PI / 2]]) put('shed/' + i, 'shed', { x, z, turn: t });
  },
};
// room beside containers (a) and beside the way (b)?
function free(x, z, p, a, b) {
  const { all, dock, route, gx } = p.plan; if (max(abs(x), abs(z)) > 14.3 || hypot(x, z + 13) < 1.8) return false; for (const o of all) if (abs(x - o.x) < L / 2 + a && abs(z - o.z) < W / 2 + a) return false;
  if (abs(x - dock.x) < 1.5 + dock.long + a && abs(z - dock.z) < 1.1 + a) return false; for (const r of RAILS) if (abs(z - r) < 0.9 && abs(abs(x - gx) - 3.7) < 1.5) return false;
  let u = [0, -13]; for (const w of route) { const ux = w[0] - u[0], uz = w[1] - u[1], k = clamp(((x - u[0]) * ux + (z - u[1]) * uz) / (ux * ux + uz * uz || 1)); if (hypot(x - u[0] - ux * k, z - u[1] - uz * k) < b) return false; u = w; } return true;
}
