// Metro station: a long tiled hall, cut open towards the camera. He comes down from the street, through the ticket gates,
// along the platform and up the stairs at the far end. The train arrives, waits and leaves again.
import { C, lerp, abs, sin, cos, PI, max, min, round, stairs, wall } from '../kit.js';

const TOP = 0.9, SIDE = 7.7, HALL = 5.4, EDGE = 1.6;         // height of the platforms, half the width of the hall, its height, platform edge
const STEEL = '#8b98a0', TILE = ['#fff3df', '#f7ead2', '#fbefda', '#f1e2c8'], WAITS = 9, CYCLE = 32;
const steps = (p) => round(lerp(8, 14, p.hard)), up = (p) => round(lerp(6, 11, p.hard));

export default {
  id: 'metro', version: 1, start: (p) => [5.6, -13.6, 0, TOP + steps(p) * 0.15], camera: { dist: 33, pitch: 0.72, yaw: 3.95, y: 1.2, x: 1.5, z: 0 }, portrait: { dist: 22, pitch: 0.5, yaw: 3.98, x: 2.4, z: 0 },
  route: (p) => [[5.6, -12.4], [5.6, -11.8 + steps(p) * 0.42], [4.6, -6], [4.6, -4], [3.4, -1.5], [3.4, 2], [3.4, 7.2], [5.6, 8.9], [5.6, 9.8 + up(p) * 0.42]],
  plan: (p) => ({ hue: p.dice('look').int(0, 0, 2), name: p.dice('look').pick(1, ['HARBOUR STREET', 'OLD MILL', 'LONG LANE', 'GLASS HILL', 'NORTH GATE']) }),

  ground: {
    paints: [{ name: 'rock', colour: '#2b2934', vary: 0.12 }, { name: 'gravel', colour: '#57515a', vary: 0.3 }],
    height: () => 0, paint: (x, z) => (abs(x) < SIDE && abs(z) < 15.2 ? 'gravel' : 'rock'), far: () => 'rock',
  },
  light: { sky: ['#1d1c27', '#1a1923', '#15141d', '#101018'], hemi: ['#fff4e0', '#4a7f88', 2.2], sun: ['#fff3df', 1.35, 236, 62], fog: ['#1d1c27', 28, 85], stars: 0, lamps: [{ x: 4.4, y: 4, z: -3, colour: '#ffe7bd', power: 12, range: 10 }, { x: 4.4, y: 4, z: 6, colour: '#ffe7bd', power: 12, range: 10 }] },

  kinds: {
    floor: { unit: true, r: 0, block: false, shadow: false, stage: 'paths', label: 'platform', fresh: [3, 0.9, 3], tints: [C.stone], make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    paving: { hand: false, r: 0, block: false, shadow: false, stage: 'paths', variants: 3, make(b, d) { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const x = -1 + i * 0.5, z = -1 + k * 0.5, e = 0.485; b.tris([x, 0, z, x, 0, z + e, x + e, 0, z + e, x, 0, z, x + e, 0, z + e, x + e, 0, z], ['#dccbb0', '#d3c0a4', '#e2d3ba', '#cdbca4'][d.int(i * 4 + k, 0, 3)]); } } },
    tiles: { hand: false, r: 0, block: false, stage: 'big', variants: 2, make(b, d) { // two metres of tiled wall with the teal band. Cut open when it is in the way
      b.box(2, HALL, 0.2, '#c9b79c', { at: [0, 0, -0.1], solid: true, cut: true }); const row = 0.45; for (let k = 0; k < 12; k++) for (let i = 0; i < 4; i++) { const x = -1 + i * 0.5, y = k * row, band = k === 7 || k === 8, c = band ? (d(i + k * 4) < 0.5 ? C.teal : '#25808a') : k < 2 ? '#7d9ba0' : TILE[d.int(i + k * 4, 0, 3)], w = 0.475, h = row - 0.03; b.tris([x, y, 0.015, x + w, y, 0.015, x + w, y + h, 0.015, x, y, 0.015, x + w, y + h, 0.015, x, y + h, 0.015], c, { cut: true }); }
    } },
    track: { r: 0, block: false, shadow: false, stage: 'paths', label: 'rails', make(b) { for (let i = 0; i < 4; i++) b.box(2.3, 0.07, 0.24, '#4a3a38', { at: [0, 0, -1.125 + i * 0.75] }); for (const s of [-1, 1]) b.box(0.09, 0.13, 3, STEEL, { at: [s * 0.75, 0.06, 0] }); } },
    train: { r: 0, hand: false, block: false, stage: 'big', shadow: false, make(b) { // 16 m, two coaches. Its door side stops flush with the platform
      for (const s of [-1, 1]) {
        const z = s * 4.05; b.box(2.4, 0.35, 7.6, '#2b2a35', { at: [0, 0.2, z] }).box(2.6, 1.15, 7.9, C.coral, { at: [0, 0.5, z], solid: true }).box(2.56, 1.0, 7.9, C.cream, { at: [0, 1.65, z], solid: true }).box(2.6, 0.34, 7.9, C.coral, { at: [0, 2.65, z], top: [0.8, 1], solid: true }).box(1.5, 0.16, 5, STEEL, { at: [0, 2.99, z] }).box(2.63, 0.12, 7.92, C.cream, { at: [0, 1.05, z] });
        for (const x of [-1, 1]) for (let i = 0; i < 4; i++) { const w = z - 2.95 + i * 1.95; if (i % 2) b.box(0.05, 0.75, 1.25, '#ffe3a4', { at: [x * 1.29, 1.78, w], glow: 0.75 }); else { b.box(0.06, 1.85, 1.3, C.mustard, { at: [x * 1.295, 0.72, w] }); for (const q of [-0.3, 0.3]) b.box(0.05, 0.85, 0.42, '#ffe3a4', { at: [x * 1.315, 1.55, w + q], glow: 0.75 }); b.box(0.07, 1.85, 0.04, '#2b2a35', { at: [x * 1.3, 0.72, w] }); } }
        const e = s * 8.02; b.box(2.1, 0.95, 0.06, '#26323e', { at: [0, 1.66, e] }).box(2.3, 0.12, 0.08, C.mustard, { at: [0, 1.42, e] }); for (const x of [-0.85, 0.85]) b.box(0.32, 0.2, 0.08, s > 0 ? '#fff6d8' : '#ff5a44', { at: [x, 0.85, e], glow: 1 }); b.box(1.1, 0.24, 0.08, '#ffc46b', { at: [0, 2.68, e], glow: 0.9 });
      }
      b.box(1.9, 2, 0.4, '#2b2a35', { at: [0, 0.6, 0] });
    }, move(t, o, m) { // waits, leaves into the tunnel, turns round out of sight far below, arrives again
      const k = t % CYCLE, away = WAITS + 7, back = CYCLE - 11; if (k > WAITS && k < away) m.z = 25 * ((k - WAITS) / 7) ** 2; else if (k >= back) m.z = -25 * max(0, 1 - (k - back) / 8) ** 2; else if (k >= away) { m.z = k < away + 1 ? 25 : lerp(25, -25, min(1, (k - away - 1) / 3)); m.y = k < back - 0.2 ? -14 : 0; }
    } },
    column: { r: 0.4, tints: [C.teal, C.teal, '#2a7d86'], make: (b) => b.post(0.36, 0.32, 0.4, C.stone, { sides: 8, solid: true }).post(0.25, 0.25, 3.1, C.cream, { sides: 8, solid: true, at: [0, 0.3, 0] }).post(0.262, 0.262, 0.8, 'tint', { at: [0, 0.4, 0], sides: 8 }).post(0.27, 0.27, 0.08, C.mustard, { at: [0, 1.2, 0], sides: 8 }).post(0.25, 0.46, 0.34, 'tint', { at: [0, 3.2, 0], sides: 8 }) },
    strip_light: { r: 0, block: false, shadow: false, stage: 'light', label: 'strip light', make: (b) => b.box(0.34, 0.09, 2.3, '#fff6dc', { glow: 1 }).box(0.4, 0.06, 2.4, STEEL, { at: [0, 0.09, 0] }) },
    bench: { r: 0.9, tints: [C.wood], make: (b) => { for (let i = 0; i < 3; i++) b.box(1.8, 0.06, 0.13, 'tint', { at: [0, 0.42, -0.17 + i * 0.17] }); for (let i = 0; i < 2; i++) b.box(1.8, 0.13, 0.05, 'tint', { at: [0, 0.6 + i * 0.18, -0.29] }); for (const x of [-0.75, 0.75]) b.box(0.07, 0.42, 0.42, C.ink, { at: [x, 0, 0] }).box(0.07, 0.5, 0.05, C.ink, { at: [x, 0.42, -0.25] }); b.solids.push(...solid(1.8, 0.48, 0.5)); } },
    ticket_gate: { r: 0.6, label: 'ticket gate', make: (b) => b.box(0.36, 0.95, 1.5, STEEL, { solid: true }).box(0.38, 0.05, 1.52, C.ink, { at: [0, 0.95, 0], solid: true }).box(0.37, 0.5, 1.1, C.teal, { at: [0, 0.2, 0] }).box(0.22, 0.02, 0.3, '#8fe8a8', { at: [0, 1.0, -0.5], glow: 1 }).box(0.2, 0.2, 0.03, '#8fe8a8', { at: [0, 0.65, -0.76], glow: 1 }).box(0.04, 0.55, 0.3, C.mustard, { at: [0.2, 0.3, 0.1] }).box(0.04, 0.55, 0.3, C.mustard, { at: [-0.2, 0.3, 0.1] }) },
    machine: { r: 0.6, label: 'ticket machine', variants: 2, tints: [C.coral, C.teal], make: (b, d, v) => { b.box(0.95, 1.85, 0.6, 'tint', { solid: true }).box(0.8, v ? 1.0 : 0.5, 0.04, v ? '#ffe3a4' : '#9be0e6', { at: [v ? -0.05 : 0, v ? 0.65 : 1.1, 0.3], glow: 0.9 }).box(0.5, 0.14, 0.05, C.ink, { at: [0, 0.3, 0.3] }); if (v) for (let i = 0; i < 9; i++) b.box(0.13, 0.22, 0.04, [C.coral, C.mustard, C.aqua, '#8fae5d'][i % 4], { at: [-0.3 + (i % 3) * 0.24, 0.7 + ((i / 3) | 0) * 0.32, 0.33], glow: 0.35 }); else b.box(0.3, 0.2, 0.05, C.cream, { at: [-0.2, 0.72, 0.31] }).box(0.12, 0.2, 0.05, C.mustard, { at: [0.22, 0.72, 0.31] }); } },
    poster: { r: 0, block: false, shadow: false, stage: 'small', variants: 4, make(b, d, v) { b.box(1.3, 1.7, 0.06, C.ink, { cut: true }).box(1.16, 1.56, 0.03, ['#f3b229', '#6fbcc4', '#e79a78', '#1f6f78'][v], { cut: true, at: [0, 0.07, 0.03], glow: 0.35 }); if (v === 0) b.cone(0.42, 0.75, C.coral, { cut: true, at: [0, 0.35, 0.08], sides: 3 }).ball(0.17, C.cream, { cut: true, at: [0.3, 1.3, 0.06], squash: [1, 1, 0.2], detail: 1 }); if (v === 1) b.ball(0.4, C.cream, { cut: true, at: [0, 0.85, 0.05], squash: [1, 1, 0.15], detail: 1, glow: 0.3 }).box(0.8, 0.12, 0.03, C.ink, { cut: true, at: [0, 0.2, 0.06] }); if (v === 2) for (let i = 0; i < 4; i++) b.box(0.18, 0.3 + i * 0.22, 0.03, [C.teal, C.cream, C.brick, C.mustard][i], { cut: true, at: [-0.36 + i * 0.24, 0.2, 0.06] }); if (v === 3) b.box(0.9, 0.05, 0.03, C.coral, { cut: true, at: [0, 0.6, 0.06], lean: [0, 0.3] }).box(0.9, 0.05, 0.03, C.mustard, { cut: true, at: [0, 0.95, 0.06], lean: [0, -0.2] }).box(0.05, 1.1, 0.03, C.cream, { cut: true, at: [0.1, 0.3, 0.06] }); } },
    wall_light: { r: 0, block: false, shadow: false, stage: 'light', label: 'wall light', make: (b) => b.box(2.4, 0.1, 0.12, '#fff6dc', { glow: 1, cut: true }) },
    daylight: { r: 0, hand: false, block: false, shadow: false, stage: 'light', make: (b) => b.box(2.2, 2.2, 0.06, '#bfe3ea', { glow: 1, cut: true }) },
    tunnel: { r: 0, hand: false, block: false, shadow: false, stage: 'paths', make: (b) => { b.box(3.3, 3.9, 20, '#2b2934', { solid: true }); for (const s of [-1, 1]) b.box(3.2, 3.8, 0.04, '#0b0a10', { at: [0, 0, s * 10] }); } },
    clock: { r: 0, block: false, shadow: false, stage: 'small', label: 'hanging clock', make: (b) => { b.box(0.05, 0.5, 0.05, C.ink, { at: [0, 0.75, 0] }); for (const s of [-1, 1]) b.post(0.4, 0.4, 0.07, C.ink, { at: [0, 0.4, 0], lean: [s * PI / 2, 0], sides: 14 }).post(0.34, 0.34, 0.09, '#fff6dc', { at: [0, 0.4, 0], lean: [s * PI / 2, 0], sides: 14, glow: 0.9 }); for (const s of [-1, 1]) b.box(0.035, 0.2, 0.02, C.ink, { at: [0, 0.4, s * 0.1], lean: [0, s * 1.1] }); } },
    clock_hand: { r: 0, hand: false, block: false, shadow: false, stage: 'small', make: (b) => { for (const z of [-0.115, 0.115]) b.box(0.03, 0.29, 0.02, C.coral, { at: [0, 0, z] }); }, move: (t, o, m) => { m.roll = Math.floor(t) * PI / 30; } },
    suitcase: { r: 0.32, stage: 'small', shadow: true, loose: 7, variants: 2, tints: [C.teal, C.coral, C.mustard, '#6a5a78', C.brick], make: (b, d, v) => { const h = v ? 0.68 : 0.5; b.box(0.46, h, 0.26, 'tint', { at: [0, 0.04, 0], solid: true }).box(0.48, 0.04, 0.27, C.ink, { at: [0, 0.04 + h * 0.3, 0] }).box(0.48, 0.04, 0.27, C.ink, { at: [0, 0.04 + h * 0.7, 0] }).box(0.2, 0.05, 0.04, C.ink, { at: [0, h + (v ? 0.3 : 0.07), 0] }); for (const x of [-0.09, 0.09]) b.box(0.025, v ? 0.3 : 0.07, 0.025, C.ink, { at: [x, h + 0.03, 0] }); for (const x of [-0.17, 0.17]) b.box(0.07, 0.05, 0.2, C.ink, { at: [x, 0, 0] }); } },
    bin: { r: 0.32, stage: 'small', shadow: true, tints: [C.teal], make: (b) => b.post(0.22, 0.27, 0.75, 'tint', { sides: 8, solid: true }).post(0.3, 0.3, 0.07, C.ink, { at: [0, 0.75, 0], sides: 8 }) },
    paper: { r: 0, block: false, shadow: false, stage: 'small', label: 'litter', variants: 3, tints: [C.cream, C.white, '#e79a78', C.mustard], make: (b, d, v) => (v === 2 ? b.post(0.04, 0.05, 0.12, 'tint', { at: [0, 0.045, 0], lean: [PI / 2, 0.3], sides: 6 }) : b.box(0.24, 0.012, 0.17, 'tint', { lean: [0.05, 0.04] }).box(0.12, 0.014, 0.16, 'tint', { at: [0.13, 0.01, 0.03], lean: [0, 0.5], turn: 0.3 })) },
    broken_tile: { r: 0.35, stage: 'small', block: false, shadow: true, label: 'broken tiles', variants: 2, make: (b, d) => { b.box(0.95, 0.012, 0.95, '#6d625e'); for (let i = 0; i < 5; i++) b.box(d.range(i, 0.24, 0.4), d.range(i + 5, 0.03, 0.09), d.range(i + 10, 0.24, 0.4), ['#dccbb0', '#c9b79c'][i % 2], { at: [[-0.25, 0.25, 0, -0.28, 0.27][i], 0, [-0.25, -0.22, 0.03, 0.26, 0.27][i]], turn: d(i + 15), lean: [0.06, -0.05], solid: true }); } },
    barrier: { r: 0.9, make: (b) => { for (const x of [-0.7, 0.7]) b.box(0.07, 0.78, 0.07, C.ink, { at: [x, 0, 0] }).box(0.08, 0.05, 0.5, C.ink, { at: [x, 0, 0] }); for (const y of [0.32, 0.6]) for (let i = 0; i < 6; i++) b.box(0.27, 0.2, 0.05, i % 2 ? C.cream : C.coral, { at: [-0.675 + i * 0.27, y, 0] }); b.solids.push(...solid(1.62, 0.8, 0.14)); } },
  },

  pieces(p, put) {
    const { hard } = p, { hue, name } = p.plan, n = steps(p), high = TOP + n * 0.15, m = up(p), far = TOP + m * 0.15, foot = -12.4 + n * 0.42;
    // ── the shell: tracks, platforms, tiled walls. The second platform is built over the second track ──
    for (const [k, x] of [['a', 0], ['b', -4.6]]) { for (let i = 0; i < 10; i++) put(`track/${k}/${i}`, 'track', { x, z: -13.5 + i * 3 }); for (const s of [-1, 1]) put(`tunnel/${k}/${s}`, 'tunnel', { x, z: s * 25.15 }); }
    const deck = (k, x0, x1, need) => {
      const x = (x0 + x1) / 2, e = k === 'a' ? x0 : x1, s = k === 'a' ? 1 : -1; put('platform/' + k, 'floor', { x, z: 0, s: [x1 - x0, TOP, 30], colour: '#9a8f88', need }); put('lip/' + k, 'mat', { x: e + s * 0.1, z: 0, y: TOP - 0.1, s: [0.3, 0.115, 30], colour: C.cream, need }); put('line/' + k, 'mat', { x: e + s * 0.52, z: 0, y: TOP + 0.006, s: [0.3, 0.012, 30], colour: C.mustard, need });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 15; j++) put(`paving/${k}/${i}/${j}`, 'paving', { x: x0 + 1 + i * 2, z: -14 + j * 2, y: TOP + 0.004, v: (i + j * 2) % 3, need });
    };
    deck('a', EDGE, SIDE, 0); deck('b', -SIDE, -EDGE, 0.5);
    for (const s of [-1, 1]) for (let i = 0; i < 15; i++) put(`tiles/${s}/${i}`, 'tiles', { x: s * SIDE, z: -14 + i * 2, turn: -s * PI / 2, v: i % 2 });
    const end = (id, z, door, level) => wall(put, 'end/' + id, { x0: -SIDE, z0: z, x1: SIDE, z1: z, high: HALL, thick: 0.24, colour: '#efe0c6', gaps: [{ at: SIDE - 4.6, wide: 3.1, from: 0, to: 3.7 }, { at: SIDE, wide: 3.1, from: 0, to: 3.7 }, { at: SIDE + 5.6, wide: 2.2, from: level, to: level + 2.2 }] });
    end('s', -15, 1, high); end('n', 15, 1, far); for (const [k, z, y] of [['s', -15.05, high], ['n', 15.05, far]]) { put('day/' + k, 'daylight', { x: 5.6, z, y }); for (const s of [-1, 1]) put(`frame/${k}/${s}`, 'mat', { x: 5.6 + s * 1.16, z: z * 0.99, y, s: [0.14, 2.3, 0.14], colour: C.mustard }); }
    // ── down from the street, and up again at the far end ──
    const flight = (id, z, turn, count, y0, land) => {
      const colour = '#d8c4a4'; stairs(put, id, { x: 5.6, z, y: TOP, turn, wide: 3, steps: count, rise: 0.15, colour, other: '#c7b08e' }); const s = cos(turn), long = count * 0.42, top = z + s * long, deep = abs(s * 14.98 - top); put(id + '/landing', 'floor', { x: 5.6, z: top + s * deep / 2, y: TOP, s: [4, count * 0.15, deep], colour });
      for (const k of [-1, 1]) { put(`${id}/rail/${k}`, 'mat', { x: 5.6 + k * 1.44, z: z + s * long / 2, y: TOP + count * 0.075 + 0.85, lean: [-s * Math.atan2(0.15, 0.42), 0], s: [0.09, 0.09, Math.hypot(long, count * 0.15)], colour: C.mustard }); for (let i = 0; i <= 3; i++) put(`${id}/rod/${k}/${i}`, 'mat', { x: 5.6 + k * 1.44, z: z + s * long * (0.05 + i * 0.3), y: TOP, s: [0.05, count * 0.15 * (0.05 + i * 0.3) + 0.88, 0.05], colour: STEEL }); }
    };
    flight('down', foot, PI, n); flight('up', 9.6, 0, m);
    put('train', 'train', { x: 0, z: 0 });

    // ── ticket gates across the platform: three ways of one metre ──
    [2.5, 3.9, 5.3, 6.7].forEach((x, i) => put('gate/' + i, 'ticket_gate', { x, z: -5, y: TOP })); for (const [i, x, w] of [[0, 1.95, 0.7], [1, 7.29, 0.8]]) put('screen/' + i, 'glass', { x, z: -5, y: TOP, s: [w, 1.1, 0.06], colour: C.aqua });
    // ── columns carry a beam with strip lights ──
    const line = (k, x, need) => { for (let i = 0; i < 4; i++) { const z = -2.6 + i * 3.2; put(`column/${k}/${i}`, 'column', { x, z, y: TOP, colour: [C.teal, '#2a7d86', '#8a4a4a'][hue], need: i % 2 ? max(need, 0.25) : need }); } put('beam/' + k, 'mat', { x, z: 2.2, y: TOP + 3.5, s: [0.2, 0.22, 11.4], colour: STEEL, need }); for (let i = 0; i < 4; i++) put(`strip/${k}/${i}`, 'strip_light', { x, z: -1.9 + i * 2.75, y: TOP + 3.38, need }); };
    line('a', 5.4, 0); line('b', -5.4, 0.5);
    for (let i = 0; i < 9; i++) put('wallstrip/' + i, 'wall_light', { x: SIDE - 0.08, z: -13 + i * 3.25, y: HALL - 0.55, turn: -PI / 2 });
    put('clock', 'clock', { x: 5.4, z: 1.0, y: TOP + 2.35 }); put('clock/hand', 'clock_hand', { x: 5.4, z: 1.0, y: TOP + 2.75 });
    put('name', 'sign', { x: SIDE - 0.06, z: 1.4, y: 3.15, turn: -PI / 2, s: [4.6, 0.82], text: name, colour: '#1f6f78', ink: '#fff3df', glow: true }); put('way', 'sign', { x: 5.6, z: 14.8, y: far + 2.3, turn: PI, s: [2.6, 0.42], text: 'WAY OUT', colour: C.ink, ink: '#f3b229', glow: true });
    // ── along the wall ──
    // (the seed shuffles what stands there; everything keeps its room even before the slider shows it)
    let z0 = -3.75; const benches = [], row = [['bench', 0, 1.8, 0], ['bench', 1, 1.8, 0.2], ['bench', 2, 1.8, 0.6], ['machine', 0, 0.95, 0.1], ['machine', 1, 0.95, 0.3], ['bin', 0, 0.6, 0.15], ['bin', 1, 0.6, 0.45]].map((q) => [...q, p.dice('wall row', q[0] + q[1])(0)]).sort((a, b) => a[4] - b[4]);
    for (const [kind, i, wide, need] of row) { const z = z0 + wide / 2; z0 += wide + 0.42; put(`${kind}/${i}`, kind, { x: kind === 'bench' ? 7.25 : 7.3, z, y: TOP, turn: -PI / 2, v: kind === 'machine' ? i : 0, need }); if (kind === 'bench') { benches.push(z); put('bench/b' + i, 'bench', { x: -7.25, z: 6 - z, y: TOP, turn: PI / 2, need: max(0.5, need) }); } }
    put('machine/2', 'machine', { x: -7.3, z: -5, y: TOP, turn: PI / 2, v: 1, need: 0.5 }); put('bin/2', 'bin', { x: -7.2, z: -6, y: TOP, need: 0.7 });
    [...benches, -8, -10.6].forEach((z, i) => put('poster/' + i, 'poster', { x: SIDE - 0.05, z, y: i < 3 ? 1.95 : 2.4, turn: -PI / 2, v: (i + hue) % 4, need: i * 0.15 })); [-6, 0, 6, 11].forEach((z, i) => put('poster/b' + i, 'poster', { x: 0.05 - SIDE, z, y: 1.9, turn: PI / 2, v: (i + hue + 1) % 4, need: 0.2 + i * 0.15 }));
    // ── left lying about. Luggage keeps to the sides of the way (x = 3.4) and comes closer when it is difficult ──
    for (let i = 0; i < 14; i++) { const d = p.dice('case', i), b = i > 9, z = d.range(0, -2.4, 7.4), side = d(1) < 0.45 ? -1 : 1, x = b ? -d.range(2, 3, 6.6) : 3.4 + side * lerp(d.range(2, 0.95, 1.0) + (side > 0 ? d.range(3, 0, 1.7) : 0), side > 0 ? 0.72 : 0.8, hard); if (!b && side > 0 && abs(((z + 2.6 + 1.6) % 3.2) - 1.6) < 0.7 && x > 4.5) continue; put('case/' + i, 'suitcase', { x, z, y: TOP, turn: d(4) * 6.3, v: d.int(5, 0, 1), need: b ? 0.55 + (i - 10) * 0.1 : 0.12 + i * 0.09 }); }
    for (let i = 0; i < 34; i++) { const d = p.dice('paper', i), b = i % 3 === 2; put('paper/' + i, 'paper', { x: b ? -d.range(0, 2.4, 7) : d.range(0, 2.4, 7), z: b ? d.range(1, -13, 13) : d.range(1, -4, 8.8), y: TOP + 0.012, turn: d(2) * 6.3, need: b ? 0.5 + 0.4 * d(3) : 0.1 + 0.85 * d(3) }); }
    // difficult: broken floor on the way, barriers to go round or vault
    for (let i = 0; i < 9; i++) if (hard > 0.12 + i * 0.09) { const d = p.dice('broken', i); put('broken/' + i, 'broken_tile', { x: [3.4, 4.4, 2.8, 3.6, 5.9, 3.2, 4.2, 6.3, 3.7][i] + d.range(0, -0.2, 0.2), z: [1, 4.6, -2.9, 5.9, 0.5, 3.4, -0.4, 5.6, 7.4][i], y: TOP + 0.006, turn: round(d(1) * 4) * PI / 2 }); }
    if (hard > 0.3) put('barrier/0', 'barrier', { x: 3.2, z: -3.5, y: TOP, turn: 0.1 }); if (hard > 0.45) put('barrier/1', 'barrier', { x: 5.0, z: 2.9, y: TOP, turn: -0.08 }); if (hard > 0.6) put('barrier/2', 'barrier', { x: 4.9, z: 6.6, y: TOP, turn: 0.12 }); if (hard > 0.75) put('barrier/3', 'barrier', { x: 6.0, z: -3.6, y: TOP });
  },
};

/** a plain solid box w × h × d, for a collider that is simpler than the picture */
function solid(w, h, d) { const c = (a, b, e) => [a * w / 2, b * h, e * d / 2], Q = [[[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]]]; return [{ type: 'box', half: [w / 2, h / 2, d / 2], at: [0, h / 2, 0], q: [0, 0, 0, 1], straight: true, hull: Q.flatMap(([a, b, e, f]) => [a, b, e, a, e, f].flatMap((k) => c(...k))) }]; }
