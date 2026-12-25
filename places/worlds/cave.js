// Crystal cave: fat tubes round a few lines are the air, everything else is rock. The rock is cut off at 2 m, so that you can look in from above.
import { C, lerp, step, line, hypot, sin, cos, PI, max, min, round, abs } from '../kit.js';

const START = [0, -12.3, 0], GLOW = '#7fe0d8', GLOWS = [GLOW, GLOW, '#5fcbd6', '#a6f2df'], ROCK = ['#5f6470', '#6b6a78', '#545a68'], HIGH = 1.95;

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
    paints: [{ name: 'cave floor', colour: '#6d6876' }, { name: 'gravel', colour: '#8a7f82' }, { name: 'damp', colour: '#3f6f78' }, { name: 'rock wall', colour: '#5f6470' }, { name: 'rock top', colour: '#3a3d4a' }, { name: 'deep rock', colour: '#1a1f29' }],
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
  weather: (p) => ({ count: round(30 + 110 * p.rich), colour: '#b9fff2', size: [0.035, 0.035, 0.035], fall: -0.05, drift: 0.5, top: 3.4, low: 0.1, blink: 0.9, wide: 28 }),

  kinds: {
    giant: { r: 1.5, label: 'giant crystal', tints: [GLOW], make(b, d) { // the landmark: 4.5 m of light
      b.post(1.7, 1.3, 0.3, '#5f6470', { sides: 9, solid: true });
      for (const [x, z, r, h, a, c] of [[0, 0, 0.52, 3.6, [0.05, 0.08], 'tint'], [0.62, 0.15, 0.32, 2.3, [0.12, -0.38], '#5fcbd6'], [-0.62, 0.1, 0.34, 2.5, [0.05, 0.36], '#a6f2df'], [0.1, -0.68, 0.28, 1.7, [-0.42, 0.05], 'tint'], [-0.1, 0.66, 0.3, 1.9, [0.4, 0.06], '#5fcbd6'], [0.85, -0.55, 0.18, 0.9, [-0.4, -0.5], '#a6f2df'], [-0.9, -0.5, 0.2, 1.0, [-0.35, 0.5], 'tint']]) gem(b, x, 0.2, z, r, h, a, c, 0.72, true);
    } },
    crystal: { r: 0.32, variants: 4, stage: 'small', label: 'crystals', tints: GLOWS, make(b, d, v) { const n = [3, 4, 5, 2][v]; for (let i = 0; i < n; i++) { const a = i * 2.4 + d(i), r = i ? 0.14 + 0.08 * d(i + 5) : 0; gem(b, r * sin(a), -0.05, r * cos(a), d.range(i + 10, 0.05, 0.1), d.range(i + 20, 0.25, 0.65) * (i ? 0.8 : 1.2), [0.9 * r / 0.2 * cos(a) * 0.5, -0.9 * r / 0.2 * sin(a) * 0.5], i % 3 === 1 ? '#a6f2df' : 'tint', 0.8, false); } } },
    spike: { r: 0.4, variants: 3, label: 'standing spike', tints: ROCK, make(b, d) { b.cone(0.3, d.range(0, 0.9, 1.9), 'tint', { sides: 6, solid: true }).cone(0.2, d.range(1, 0.4, 0.9), '#4a4d5a', { at: [0.28, 0, 0.08], sides: 5 }).cone(0.14, d.range(2, 0.3, 0.6), 'tint', { at: [-0.2, 0, 0.2], sides: 5 }); } },
    bridge: { r: 0.3, block: false, label: 'rock bridge', tints: ['#565a68'], make(b, d) { // spans the way, 2.1 m of room below it, spikes hang from it
      const n = 7; for (let i = 0; i < n; i++) { const x = (i - 3) * 0.78, y = 2.75 - 0.075 * (i - 3) ** 2; b.ball(d.range(i, 0.5, 0.62), i % 2 ? 'tint' : '#4a4d5a', { at: [x, y, 0.1 * (d(i + 9) - 0.5)], squash: [1.1, 0.8, 1.15], rough: 0.2, solid: true }); }
      for (let i = 0; i < 9; i++) { const x = -1.9 + i * 0.47, l = abs(x) < 0.9 ? 0.3 : 0.45 + 0.5 * d(i + 20); b.cone(0.12, l, i % 2 ? '#6b6a78' : 'tint', { at: [x, 2.42 - 0.06 * x * x, 0.4 * (d(i + 30) - 0.5)], lean: [PI, 0], sides: 5 }); }
      gem(b, 1.5, 2.95, 0.1, 0.09, 0.5, [0.2, -0.3], GLOW, 0.8, false); gem(b, 1.7, 2.9, -0.1, 0.07, 0.35, [-0.2, -0.6], '#a6f2df', 0.8, false);
    } },
    support: { r: 0.3, block: false, label: 'mine support', make(b) { for (const k of [-1, 1]) b.box(0.18, 2.12, 0.18, C.bark, { at: [k * 1.08, 0, 0], solid: true }).box(0.12, 0.62, 0.1, C.wood, { at: [k * 0.88, 1.6, 0], lean: [0, k * 0.75] }); b.box(2.6, 0.2, 0.2, C.wood, { at: [0, 2.12, 0], solid: true }).box(0.02, 0.18, 0.02, C.ink, { at: [0.55, 1.95, 0.14] }).box(0.16, 0.2, 0.16, C.mustard, { at: [0.55, 1.75, 0.14], glow: 1 }).box(0.2, 0.04, 0.2, C.ink, { at: [0.55, 1.95, 0.14] }); } },
    lowbeam: { r: 0.3, block: false, label: 'low beam', make(b) { for (const k of [-1, 1]) b.box(0.2, 1.75, 0.2, C.bark, { at: [k * 0.98, 0, 0], solid: true }); b.box(2.3, 0.2, 0.22, C.wood, { at: [0, 1.55, 0], lean: [0, 0.03], solid: true }).box(0.16, 0.12, 0.24, C.mustard, { at: [0.3, 1.58, 0] }).box(0.16, 0.12, 0.24, C.mustard, { at: [-0.3, 1.6, 0] }); } },       // duck
    track: { r: 0, stage: 'paths', shadow: false, label: 'mine rails', make(b) { for (let i = 0; i < 4; i++) b.box(1.05, 0.05, 0.16, C.bark, { at: [0, 0, (i - 1.5) * 0.5] }); for (const k of [-1, 1]) b.box(0.05, 0.07, 2, '#9aa0ac', { at: [k * 0.36, 0.05, 0] }); } },
    buffer: { r: 0.5, label: 'rail stop', make: (b) => b.box(0.12, 0.7, 0.4, C.bark, { at: [-0.4, 0, 0], solid: true }).box(0.12, 0.7, 0.4, C.bark, { at: [0.4, 0, 0], solid: true }).box(1.1, 0.22, 0.16, C.coral, { at: [0, 0.45, -0.18], solid: true }) },
    cart: { r: 0.7, hand: false, make(b) { b.box(0.78, 0.5, 1.15, '#8a4f3a', { at: [0, 0.32, 0], solid: true, top: [1.18, 1.12] }).box(0.98, 0.07, 1.36, C.ink, { at: [0, 0.8, 0] }).box(0.6, 0.12, 1.2, C.ink, { at: [0, 0.22, 0] }); for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) b.post(0.16, 0.16, 0.07, '#9aa0ac', { at: [x + 0.035, 0.28, z], lean: [0, PI / 2], sides: 8 }); for (const [x, z, h] of [[0, 0, 0.55], [0.2, 0.3, 0.4], [-0.2, 0.25, 0.45], [0.15, -0.3, 0.5], [-0.22, -0.22, 0.38]]) gem(b, x, 0.75, z, 0.1, h, [z * 1.2, -x * 1.6], h > 0.45 ? GLOW : '#a6f2df', 0.8, false); },
      move(t, o, m) { m.z = 5 * sin(t * 0.17); } },                                                       // to and fro along z, 0.85 m/s at most
    boulder: { r: 0.5, variants: 3, label: 'cave rock', tints: ROCK, make: (b, d) => b.ball(0.5, 'tint', { at: [0, 0.18, 0], squash: [1.1, d.range(1, 0.6, 0.85), 0.95], rough: 0.24, solid: true }).ball(0.2, '#4a4d5a', { at: [0.45, 0.08, 0.2], rough: 0.2 }) },
    shroom: { r: 0, stage: 'small', label: 'glowing mushrooms', tints: ['#a6f2df', GLOW, C.mustard], make(b) { for (const [x, z, s] of [[0, 0, 1], [0.13, 0.05, 0.7], [-0.05, 0.13, 0.55]]) b.post(0.02 * s, 0.018 * s, 0.17 * s, '#cfe3d3', { at: [x, 0, z], sides: 5 }).cone(0.09 * s, 0.08 * s, 'tint', { at: [x, 0.15 * s, z], sides: 7, glow: 0.75 }); } },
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
