// Old dungeon: a rectangle cut into rooms, the rooms pulled apart, halls between them. One half lies higher, stairs lead up to it.
// No ceiling, and the walls nearest to you are cut low, so that you can look in.
import { C, split, lerp, hypot, sin, cos, PI, abs, max, min, round, atan2 } from '../kit.js';

const EDGE = 14, PULL = 0.95, T = 0.36, HIGH = 2, HALL = 1.2, LOW = 0.12, STEPS = 6, TREAD = 0.42;          // PULL: how far every room draws in, HALL: half the width of a hall, LOW: height of the lower floor
const WALL = ['#767486', '#6e6c7e', '#7f7b8a', '#696a7a'], FLAG = ['#8f877f', '#837c78', '#9a9087', '#77727a', '#8f8074'];

export default {
  id: 'dungeon', version: 1, camera: { dist: 35, pitch: 0.8, yaw: 3.42, x: 0, y: 0, z: -0.6 }, portrait: { dist: 23, pitch: 0.66, yaw: 3.5 },
  start: (p) => p.plan.start, route: (p) => p.plan.route,

  plan(p) {
    let { rooms: raw, cuts } = split(p.seed, 'rooms', [-EDGE, -EDGE, EDGE, EDGE], 6.2, 10.6);
    if (cuts.find((c) => c.id === 1).along === 'z') { raw = raw.map((r) => ({ id: r.id, x0: r.z0, z0: r.x0, x1: r.z1, z1: r.x1, x: r.z, z: r.x })); cuts = cuts.map((c) => ({ ...c, along: c.along === 'x' ? 'z' : 'x' })); }        // turned so that the higher half is always the far one
    const rise = lerp(0.13, 0.16, p.hard), up = rise * STEPS, root = cuts.find((c) => c.id === 1);
    const rooms = raw.map((r) => { const q = { id: r.id, x0: r.x0 + PULL, z0: r.z0 + PULL, x1: r.x1 - PULL, z1: r.z1 - PULL, x: r.x, z: r.z, doors: [] }; q.w = q.x1 - q.x0; q.d = q.z1 - q.z0; q.high = r.z > root.at; q.y = LOW + (q.high ? up : 0); return q; });
    // halls: for every cut the pair of rooms that face each other longest. That joins everything. One more makes a way round
    const links = [], pairs = (c) => { const L = [], x = c.along === 'x', at = (r) => (x ? [r.z0 - PULL, r.z1 + PULL, r.x0, r.x1] : [r.x0 - PULL, r.x1 + PULL, r.z0, r.z1]); for (const a of rooms) for (const b of rooms) { const A = at(a), B = at(b); if (abs(A[1] - c.at) > 0.01 || abs(B[0] - c.at) > 0.01) continue; const u = max(A[2], B[2], c.from), v = min(A[3], B[3], c.to); if (v - u > 2 * HALL + 0.5) L.push({ a, b, u, v, c, id: `${a.id}-${b.id}` }); } return L.sort((m, n) => n.v - n.u - m.v + m.u); };
    const join = (q) => { const d = p.dice('hall', q.id), m = HALL + 0.25, at = lerp(q.u + m, q.v - m, 0.3 + 0.4 * d(0)), x = q.c.along === 'x', climb = q.a.high !== q.b.high; const L = { id: q.id, a: q.a, b: q.b, x: x ? at : q.c.at, z: x ? q.c.at : at, turn: x ? 0 : PI / 2, climb }; links.push(L); q.a.doors.push(L); q.b.doors.push(L); };
    const spare = []; for (const c of cuts) { const L = pairs(c); if (L.length) { join(L[0]); spare.push(...L.slice(1)); } }
    // who is what
    const start = rooms.filter((r) => !r.high).sort((a, b) => a.z + 0.3 * abs(a.x) - b.z - 0.3 * abs(b.x))[0]; let away, throne;
    const walkFrom = (extra) => { // breadth first: how many halls from the start to every room, and the best room for the throne: large, high up, two to four halls away
      const W = new Map([[start, { n: 0 }]]), queue = [start], all = extra ? [...links, extra] : links; while (queue.length) { const r = queue.shift(); for (const L of all) { const o = L.a === r ? L.b : L.b === r ? L.a : null; if (o && !W.has(o)) { W.set(o, { L, from: r, n: W.get(r).n + 1 }); queue.push(o); } } }
      const good = (r) => r.w * r.d - 25 * max(0, W.get(r).n - 3) - 25 * max(0, 2 - W.get(r).n), T = rooms.filter((r) => r.high && W.has(r)).sort((a, b) => good(b) - good(a))[0]; return { W, T, score: T ? good(T) : -999 }; };
    const best0 = spare.map((q) => [walkFrom(q).score, q]).sort((a, b) => b[0] - a[0])[0]; if (best0) join(best0[1]);        // the one extra door goes where it shortens the way most
    ({ W: away, T: throne } = walkFrom()); throne.use = 'throne'; start.use = 'gate';
    const uses = ['well', 'cell', 'store', 'tomb', 'mess', 'store', 'cell', 'tomb', 'mess']; rooms.filter((r) => !r.use).sort((a, b) => (a.high - b.high) || b.w * b.d - a.w * a.d).forEach((r, i) => { r.use = uses[i % uses.length]; });
    // where the throne stands: against the wall that is furthest from the doors
    const walls = [[throne.x, throne.z1 - 0.75, PI], [throne.x, throne.z0 + 0.75, 0], [throne.x1 - 0.75, throne.z, -PI / 2], [throne.x0 + 0.75, throne.z, PI / 2]], best = walls.map((q) => [Math.min(...throne.doors.map((L) => hypot(L.x - q[0], L.z - q[1]))), q]).sort((a, b) => b[0] - a[0])[0][1], seat = { x: best[0], z: best[1], turn: best[2] };
    // the way from the start to the throne: middle of a room, before the door, behind the door, middle of the next
    const chain = []; for (let r = throne; away.get(r).L; r = away.get(r).from) chain.unshift({ ...away.get(r), to: r }); const route = [];
    for (const { L, from, to } of chain) { if (from !== start) route.push([from.x, from.z]); const fx = sin(L.turn), fz = cos(L.turn), s = (to.x - from.x) * fx + (to.z - from.z) * fz > 0 ? 1 : -1; route.push([L.x - s * fx * 2.3, L.z - s * fz * 2.3], [L.x + s * fx * 1.5, L.z + s * fz * 1.5]); }
    route.push([throne.x, throne.z], [seat.x + 1.6 * sin(seat.turn), seat.z + 1.6 * cos(seat.turn)]);
    const g = route[0]; return { rooms, links, up, rise, throne, gate: start, seat, route, start: [start.x, start.z, atan2(g[0] - start.x, g[1] - start.z), start.y] };
  },

  ground: { paints: [{ name: 'black earth', colour: '#1c1a22', vary: 0.12 }, { name: 'old mortar', colour: '#4a4752' }, { name: 'straw', colour: '#a08a5a' }], height: () => 0, far: () => 'black earth' },

  light: (p) => { const { rooms, throne, gate } = p.plan, well = rooms.find((r) => r.use === 'well') ?? rooms.find((r) => r !== throne && r !== gate); return { sky: ['#15131a', '#17151d', '#100f16', '#0b0a10'], hemi: ['#8f9ac0', '#3a2c34', 2.6], sun: ['#a9b8e0', 1.15, 218, 52], fog: ['#15131a', 22, 60],
    lamps: [throne, gate, well].filter(Boolean).map((r, i) => ({ x: r.x, y: r.y + 2.1, z: r.z, colour: '#ffb056', power: i ? 20 : 28, range: 10 })) }; },
  weather: (p) => ({ count: round(20 + 60 * p.rich), colour: '#ffcf9a', size: [0.03, 0.03, 0.03], fall: -0.06, drift: 0.4, top: 2.6, low: 0.2, blink: 0.8, wide: 28, opacity: 0.7 }),

  kinds: {
    masonry: { unit: true, variants: 4, label: 'stone wall', fresh: [T, HIGH, 1.4], tints: WALL, r: 0.5, make(b, d) { // stretched to fit: thickness, height, length
      b.box(1, 0.95, 1, 'tint', { solid: true, cut: true }).box(1.14, 0.06, 1.0, '#9a95a2', { at: [0, 0.94, 0], cut: true });
      for (let row = 0; row < 5; row++) for (const s of [-1, 1]) { const k = row * 4 + (s > 0 ? 2 : 0); if (d(k) < 0.45) continue; const w = d.range(k + 40, 0.22, 0.42); b.box(0.07, 0.15, w, d(k + 80) > 0.5 ? '#8a8694' : '#5d5b6c', { at: [s * 0.536, 0.03 + row * 0.185, (d(k + 120) - 0.5) * (1 - w)], cut: true }); }
    } },
    flag: { unit: true, label: 'floor slab', fresh: [1, 0.2, 1], tints: FLAG, r: 0, block: false, shadow: false, stage: 'paths', make: (b) => b.box(1, 1, 1, 'tint', { solid: true, top: [0.96, 0.96] }) },
    pillar: { r: 0.45, label: 'stone pillar', make: (b) => b.box(0.8, 0.22, 0.8, '#7f7b8a', { solid: true, cut: true }).post(0.3, 0.27, 1.95, '#8a8694', { at: [0, 0.22, 0], sides: 8, solid: true, cut: true }).box(0.72, 0.2, 0.72, '#9a95a2', { at: [0, 2.17, 0], cut: true }) },
    doorpost: { r: 0.2, block: false, make: (b) => b.box(0.34, 2.15, 0.5, '#8f8a98', { solid: true, cut: true }).box(0.38, 0.12, 0.54, C.mustard, { at: [0, 1.5, 0], cut: true }).box(0.44, 0.16, 0.6, '#a39eab', { at: [0, 2.15, 0], cut: true }) },
    torch: { r: 0.15, stage: 'small', block: false, label: 'wall torch', make: (b) => b.box(0.16, 0.26, 0.05, C.ink, { at: [0, -0.02, 0.02] }).post(0.035, 0.05, 0.42, C.bark, { at: [0, 0.02, 0.08], lean: [0.35, 0], sides: 5 }).post(0.06, 0.08, 0.09, C.ink, { at: [0, 0.36, 0.2], sides: 6 }).cone(0.07, 0.2, '#ff9a4a', { at: [0, 0.43, 0.2], sides: 5, glow: 1 }) },
    flame: { r: 0, stage: 'light', shadow: false, block: false, hand: false, make: (b) => b.cone(0.11, 0.38, '#ff7a30', { sides: 6, glow: 1 }).cone(0.065, 0.24, '#ffe08a', { at: [0, 0.0, 0.05], sides: 5, glow: 1 }), move: (t, o, m) => { const k = o.dice * 40; m.size = 1 + 0.2 * sin(t * 11 + k) + 0.12 * sin(t * 17.3 + 2 * k); m.tip = 0.14 * sin(t * 7 + k); m.roll = 0.14 * sin(t * 8.3 + 3 * k); m.turn = t * 2; } },
    brazier: { r: 0.45, label: 'fire bowl', make: (b) => { for (let i = 0; i < 3; i++) b.post(0.035, 0.035, 0.75, C.ink, { at: [0.22 * sin(i * 2.09), 0, 0.22 * cos(i * 2.09)], sides: 4 }); b.post(0.2, 0.38, 0.26, '#3a3640', { at: [0, 0.6, 0], sides: 8, solid: true }).post(0.33, 0.33, 0.02, '#ff9a4a', { at: [0, 0.85, 0], sides: 8, glow: 1 }).ball(0.12, '#ffc35a', { at: [0.1, 0.88, 0.05], glow: 1 }).ball(0.1, '#ff6a2a', { at: [-0.1, 0.88, -0.06], glow: 1 }); } },
    throne: { r: 1.1, label: 'throne', make(b) { // looks along +z
      const s = '#8f8a98', k = '#5d5b6c'; b.box(2.4, 0.15, 1.7, '#7f7b8a', { solid: true, at: [0, 0, 0.15] }).box(1.9, 0.15, 1.2, s, { at: [0, 0.15, 0], solid: true }).box(1.1, 0.42, 0.75, k, { at: [0, 0.3, 0], solid: true }).box(0.85, 0.08, 0.65, C.coral, { at: [0, 0.72, 0.05] }).box(1.2, 1.75, 0.22, s, { at: [0, 0.3, -0.42], solid: true, top: [0.8, 1] }).box(0.7, 0.95, 0.05, C.coral, { at: [0, 0.85, -0.3], top: [0.85, 1] });
      for (const x of [-1, 1]) b.box(0.2, 0.75, 0.75, s, { at: [x * 0.6, 0.3, 0], solid: true }).box(0.24, 0.07, 0.8, C.mustard, { at: [x * 0.6, 1.05, 0] }).cone(0.12, 0.45, C.mustard, { at: [x * 0.45, 2.02, -0.42], sides: 5 }).ball(0.13, '#e8dcc6', { at: [x * 0.6, 1.2, 0.33] }); b.cone(0.16, 0.65, C.mustard, { at: [0, 2.02, -0.42], sides: 5 }).ball(0.12, C.coral, { at: [0, 1.93, -0.3], glow: 0.6 });
    } },
    well: { r: 1, label: 'well', make(b) { for (let i = 0; i < 9; i++) { const a = i * 0.698; b.box(0.62, 0.6 + (i % 2) * 0.05, 0.26, i % 2 ? '#8f8a98' : '#7f7b8a', { at: [0.78 * sin(a), 0, 0.78 * cos(a)], turn: a, solid: true }); } b.post(0.68, 0.68, 0.04, '#2f7f8c', { at: [0, 0.38, 0], sides: 9, glow: 0.35 }); for (const x of [-0.85, 0.85]) b.box(0.12, 1.9, 0.14, C.bark, { at: [x, 0, 0], solid: true }); b.post(0.06, 0.06, 1.8, C.wood, { at: [-0.9, 1.55, 0], lean: [0, -PI / 2], sides: 6 }).box(0.02, 0.75, 0.02, C.sand, { at: [0, 0.85, 0] }).post(0.12, 0.15, 0.24, C.wood, { at: [0, 0.65, 0], sides: 7 }).roof(1.1, 0.45, 2.2, C.bark, { at: [0, 1.85, 0], turn: PI / 2 }); } },
    bars: { r: 0.4, label: 'iron bars', make(b) { for (let i = 0; i < 7; i++) b.box(0.045, 1.9, 0.045, '#4a4652', { at: [-0.45 + i * 0.15, 0, 0], solid: i % 2 === 0 }); for (const y of [0.1, 0.95, 1.85]) b.box(1.04, 0.07, 0.07, C.ink, { at: [0, y, 0], solid: true }); } },
    chain: { r: 0, stage: 'small', block: false, label: 'wall chain', make(b) { for (const x of [-0.16, 0.16]) { b.box(0.09, 0.09, 0.05, C.ink, { at: [x, 0.9, 0.02], cut: true }); for (let i = 0; i < 7; i++) b.box(i % 2 ? 0.02 : 0.05, 0.11, i % 2 ? 0.05 : 0.02, '#8a8694', { at: [x, 0.8 - i * 0.09, 0.05], cut: true }); b.box(0.13, 0.05, 0.1, C.ink, { at: [x, 0.17, 0.06], cut: true }); } } },
    barrel: { r: 0.36, loose: 14, tints: [C.wood, '#a06a48', '#8f6248'], make: (b) => b.post(0.24, 0.3, 0.36, 'tint', { sides: 9, solid: true }).post(0.3, 0.24, 0.36, 'tint', { at: [0, 0.36, 0], sides: 9, solid: true }).post(0.285, 0.3, 0.06, C.ink, { at: [0, 0.2, 0], sides: 9 }).post(0.3, 0.285, 0.06, C.ink, { at: [0, 0.48, 0], sides: 9 }) },
    chest: { r: 0.45, label: 'treasure chest', make: (b) => b.box(0.8, 0.36, 0.5, '#8f5a3c', { solid: true }).box(0.82, 0.2, 0.52, C.wood, { at: [0, 0.36, 0], top: [1, 0.55], solid: true }).box(0.09, 0.58, 0.55, C.mustard, { at: [-0.27, 0, 0], top: [1, 0.6] }).box(0.09, 0.58, 0.55, C.mustard, { at: [0.27, 0, 0], top: [1, 0.6] }).box(0.14, 0.15, 0.05, C.mustard, { at: [0, 0.28, 0.26] }) },
    tomb: { r: 0.9, label: 'stone coffin', make: (b) => b.box(1.0, 0.5, 2.1, '#7f7b8a', { solid: true }).box(1.12, 0.14, 2.2, '#a39eab', { at: [0.05, 0.5, 0], turn: 0.05, solid: true }).box(0.36, 0.1, 1.2, '#8f8a98', { at: [0, 0.64, 0.1] }).ball(0.17, '#8f8a98', { at: [0, 0.72, -0.7], squash: [1, 0.7, 1.1] }).box(0.5, 0.09, 0.3, '#8f8a98', { at: [0, 0.64, -0.3] }) },
    table: { r: 0.9, label: 'long table', make: (b) => { b.box(1.9, 0.09, 0.75, C.wood, { at: [0, 0.68, 0], solid: true }); for (const x of [-0.75, 0.75]) b.box(0.12, 0.68, 0.6, C.bark, { at: [x, 0, 0], solid: true }); b.post(0.13, 0.17, 0.05, C.stone, { at: [-0.4, 0.77, 0.05], sides: 7 }).post(0.05, 0.06, 0.15, C.mustard, { at: [0.1, 0.77, -0.12], sides: 6 }).post(0.03, 0.03, 0.14, C.cream, { at: [0.55, 0.77, 0], sides: 5 }).cone(0.025, 0.08, '#ffc35a', { at: [0.55, 0.91, 0], sides: 4, glow: 1 }); } },
    bench: { r: 0.4, make: (b) => b.box(1.5, 0.08, 0.32, C.wood, { at: [0, 0.38, 0], solid: true }).box(0.1, 0.38, 0.28, C.bark, { at: [-0.6, 0, 0], solid: true }).box(0.1, 0.38, 0.28, C.bark, { at: [0.6, 0, 0], solid: true }) },
    banner: { r: 0, stage: 'small', block: false, tints: [C.coral, C.coral, C.teal], make: (b) => b.box(0.8, 0.05, 0.05, C.mustard, { cut: true, at: [0, 1.85, 0.05] }).sheet(0.66, 1.15, 'tint', { cut: true, at: [0, 1.85, 0.06], lean: [PI, 0], sway: 0.35 }).sheet(0.66, 0.3, 'tint', { cut: true, at: [0, 0.71, 0.06], lean: [PI, 0], tip: 0, sway: 0.4 }).box(0.26, 0.26, 0.02, C.mustard, { cut: true, at: [0, 1.2, 0.08], lean: [0, 0.785] }) },
    bones: { r: 0, stage: 'small', variants: 2, make: (b, d) => { b.ball(0.12, '#e8dcc6', { at: [0, 0.1, 0], squash: [0.9, 0.9, 1.1] }).box(0.12, 0.05, 0.12, '#d8c9b0', { at: [0, 0.01, 0.08] }); for (const x of [-0.04, 0.04]) b.box(0.045, 0.045, 0.02, C.ink, { at: [x, 0.09, 0.125] }); for (let i = 0; i < 5; i++) b.box(0.05, 0.045, d.range(i, 0.25, 0.42), '#d8c9b0', { at: [0.5 * (d(i + 5) - 0.5), 0.01, -0.25 + 0.4 * (d(i + 9) - 0.5)], turn: d(i + 13) * 3 }); } },
    rubble: { r: 0.45, variants: 3, tints: ['#7f7b8a', '#8f8a98', '#6e6c7e'], make: (b, d) => { for (let i = 0; i < 6; i++) b.box(d.range(i, 0.18, 0.42), d.range(i + 7, 0.12, 0.3), d.range(i + 14, 0.18, 0.36), i % 2 ? 'tint' : '#5d5b6c', { at: [0.7 * (d(i + 21) - 0.5), i === 5 ? 0.18 : -0.02, 0.6 * (d(i + 28) - 0.5)], turn: d(i + 35) * 3, lean: [0.4 * (d(i + 42) - 0.5), 0.4 * (d(i + 49) - 0.5)], solid: i < 3 }); } },
    straw: { r: 0, stage: 'small', label: 'straw bed', make: (b, d) => { b.box(0.8, 0.07, 1.5, '#b89a5a', { top: [0.8, 0.9] }); for (let i = 0; i < 9; i++) b.box(0.03, 0.03, 0.5, '#d4b870', { at: [0.7 * (d(i) - 0.5), 0.06, 1.2 * (d(i + 9) - 0.5)], turn: d(i + 18) * 3 }); } },
    pebbles: { r: 0, stage: 'small', hand: false, tints: ['#8f8a98', '#6e6c7e'], make: (b, d) => { for (let i = 0; i < 4; i++) b.ball(d.range(i, 0.03, 0.07), 'tint', { at: [0.5 * (d(i + 5) - 0.5), 0.02, 0.5 * (d(i + 9) - 0.5)], squash: [1.2, 0.7, 1] }); } },
  },

  scatter: [], // everything here stands in a room, so pieces() places it

  pieces(p, put) {
    const { rooms, links, up, rise, seat, throne } = p.plan, { hard } = p, uneven = lerp(0.01, 0.09, hard);
    // walls stone by stone: a run is divided into lengths of about 1.4 m, some of them crumbled
    const build = (id, x0, z0, x1, z1, y, high, gaps = [], sink = 0) => {
      const long = hypot(x1 - x0, z1 - z0), turn = atan2(x1 - x0, z1 - z0), fx = sin(turn), fz = cos(turn); let from = 0, n = 0;
      for (const g of [...gaps].sort((a, b) => a - b).concat([null])) { const to = g === null ? long : g - HALL, l = to - from; if (l > 0.05) { const k = max(1, round(l / 1.4)); for (let i = 0; i < k; i++) { const m = from + (i + 0.5) * l / k, d = p.dice('wall' + id, n * 20 + i); put(`wall/${id}/${n}.${i}`, 'masonry', { x: x0 + fx * m, z: z0 + fz * m, y: y - sink, turn, s: [T, high * (d(0) > 0.84 ? 0.72 : 0.97 + 0.05 * d(1)) + sink, l / k + 0.01], colour: d.pick(2, WALL), v: d.int(3, 0, 3) }); } } from = g === null ? long : g + HALL; n++; }
    };
    const slabs = (id, x0, z0, x1, z1, y, calm = false) => { // level flagstones that have sunk a little. The gaps between them show the dark bed below
      const a = max(1, round((x1 - x0) / 1.02)), b = max(1, round((z1 - z0) / 1.02)), w = (x1 - x0) / a, l = (z1 - z0) / b; put('bed/' + id, 'box', { x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: -0.02, s: [x1 - x0, y - 0.05, z1 - z0], colour: '#3a3743' });
      for (let i = 0; i < a; i++) for (let k = 0; k < b; k++) { const d = p.dice('slab' + id, i * 40 + k), broken = !calm && d(1) < 0.1 * (hard - 0.35); if (broken) continue; const h = 0.1 + uneven * (d(0) - 0.5); put(`slab/${id}/${i}.${k}`, 'flag', { x: x0 + (i + 0.5) * w, z: z0 + (k + 0.5) * l, y: y - 0.1, s: [w - 0.05, h, l - 0.05], colour: d.pick(2, FLAG) }); }
    };
    for (const r of rooms) {
      slabs(r.id, r.x0, r.z0, r.x1, r.z1, r.y); const h = T / 2, on = (along, at) => r.doors.filter((L) => (along === 'x' ? L.turn === 0 && (L.z > r.z) === at : L.turn !== 0 && (L.x > r.x) === at)).map((L) => (along === 'x' ? L.x - r.x0 + T : L.z - r.z0));
      build(r.id + 's', r.x0 - T, r.z0 - h, r.x1 + T, r.z0 - h, r.y, HIGH, on('x', false), r.y); build(r.id + 'n', r.x0 - T, r.z1 + h, r.x1 + T, r.z1 + h, r.y, HIGH, on('x', true), r.y);
      build(r.id + 'w', r.x0 - h, r.z0, r.x0 - h, r.z1, r.y, HIGH, on('z', false), r.y); build(r.id + 'e', r.x1 + h, r.z0, r.x1 + h, r.z1, r.y, HIGH, on('z', true), r.y);
    }
    // halls
    for (const L of links) {
      const x = L.turn === 0, fx = sin(L.turn), fz = cos(L.turn), low = min(L.a.y, L.b.y), s = L.b.high ? 1 : -1, e = PULL;
      if (L.climb) { // stairs: they arrive at the upper room and begin 0.7 m inside the lower one
        const run = STEPS * TREAD, tip = e - 0.02; put('bed/' + L.id, 'box', { x: L.x, z: L.z, y: -0.02, turn: L.turn, s: [2 * HALL, low - 0.02, 2 * e], colour: '#3a3743' });
        for (let i = 0; i < STEPS; i++) { const m = s * (tip - run + (i + 0.5) * TREAD); put(`stair/${L.id}/${i}`, 'flag', { x: L.x + fx * m, z: L.z + fz * m, y: 0, turn: L.turn, s: [2 * HALL - 0.04, low + rise * (i + 1), TREAD], colour: i % 2 ? '#a39eab' : '#8f8a98' }); }
      } else { slabs(L.id, L.x - (x ? HALL : e), L.z - (x ? e : HALL), L.x + (x ? HALL : e), L.z + (x ? e : HALL), low, true); if (hard > 0.35) put('bar/' + L.id, 'box', { x: L.x, z: L.z, y: low - 0.02, turn: L.turn, s: [2 * HALL, 0.02 + lerp(0.05, 0.15, (hard - 0.35) / 0.65), 0.24], colour: '#8f8a98' }); }
      for (const k of [-1, 1]) { const m = k * (HALL + T / 2), y = max(L.a.y, L.b.y); build(L.id + (k < 0 ? 'l' : 'r'), L.x + (x ? m : -e + T), L.z + (x ? -e + T : m), L.x + (x ? m : e - T), L.z + (x ? e - T : m), y, HIGH, [], y); for (const j of [-1, 1]) { const q = k * (HALL + 0.12), r = j < 0 ? L.a : L.b; put(`post/${L.id}/${k}${j}`, 'doorpost', { x: L.x + (x ? q : j * (e - 0.17)), z: L.z + (x ? j * (e - 0.17) : q), y: r.y - 0.02, turn: L.turn }); } }
    }

    // ── what stands in the rooms. Nothing may stand between a door and the middle of the room
    const taken = [], block = (x, z, a, b) => taken.push([x, z, a, b]); for (const r of rooms) for (const L of r.doors) for (let i = 0; i <= 6; i++) block(lerp(L.x, r.x, i / 6), lerp(L.z, r.z, i / 6), i === 6 ? 0.7 : 0.85, i === 6 ? 0.7 : 0.85);
    const fits = (x, z, a, b) => !taken.some((t) => abs(t[0] - x) < t[2] + a && abs(t[1] - z) < t[3] + b);
    const against = (r, id, w, d, keep = true) => { // → a free spot with its back to a wall
      const dice = p.dice('spot', r.id + id); for (let i = 0; i < 30; i++) { const s = dice.int(i * 2, 0, 3), k = dice(i * 2 + 1), flat = s < 2, a = (flat ? w : d) / 2, b = (flat ? d : w) / 2, m = 0.03, x = flat ? lerp(r.x0 + a + 0.1, r.x1 - a - 0.1, k) : s === 2 ? r.x0 + a + m : r.x1 - a - m, z = !flat ? lerp(r.z0 + b + 0.1, r.z1 - b - 0.1, k) : s === 0 ? r.z0 + b + m : r.z1 - b - m; if (!fits(x, z, a, b)) continue; if (keep) block(x, z, a, b); return { x, z, turn: [0, PI, PI / 2, -PI / 2][s] }; }
      return null; };
    const set = (r, id, kind, w, d, need = 0, o = {}) => { const s = against(r, id, w, d); if (s) put(`${id}/${r.id}`, kind, { ...s, y: r.y + (uneven > 0.03 ? 0.01 : 0), need, ...o }); return s; };
    const hang = (r, id, kind, w, y, need = 0, o = {}) => { const s = against(r, id, w, 0.16); if (s) { const q = { ...s, x: s.x - 0.08 * sin(s.turn), z: s.z - 0.08 * cos(s.turn) }; put(`${id}/${r.id}`, kind, { ...q, y: r.y + y, need, ...o }); return q; } return null; };
    const torch = (r, id, need) => { const s = hang(r, id, 'torch', 0.4, 1.2, need); if (s) put(`${id}/${r.id}/fire`, 'flame', { x: s.x + 0.2 * sin(s.turn), z: s.z + 0.2 * cos(s.turn), y: r.y + 1.62, need, size: 1.35 }); };
    { const s = seat, fx = sin(s.turn), fz = cos(s.turn), across = abs(fx) > 0.5; put('throne', 'throne', { ...s, y: throne.y }); block(s.x, s.z, 1.2, 1.2);
      const l = max(0.8, (across ? throne.w : throne.d) / 2 - 0.6); put('carpet', 'mat', { x: s.x + fx * (1 + l / 2), z: s.z + fz * (1 + l / 2), y: throne.y + uneven / 2, turn: s.turn, s: [1.15, 0.015, l], colour: C.coral, need: 0.05 });
      for (const k of [-1, 1]) { const x = s.x + (across ? 0.2 * fx : k * 1.6), z = s.z + (across ? k * 1.6 : 0.2 * fz); if (fits(x, z, 0.3, 0.3)) { put('bowl/' + k, 'brazier', { x, z, y: throne.y }); put(`bowl/${k}/fire`, 'flame', { x, z, y: throne.y + 0.86, size: 1.5 }); block(x, z, 0.4, 0.4); } }
      for (const [i, u, v] of [[0, -1, -1], [1, 1, -1], [2, -1, 1], [3, 1, 1]]) { const x = throne.x + u * (throne.w / 2 - 1.05), z = throne.z + v * (throne.d / 2 - 1.05); if (fits(x, z, 0.42, 0.42)) { put('pillar/' + i, 'pillar', { x, z, y: throne.y, need: 0.1 }); block(x, z, 0.42, 0.42); } } }
    for (const r of rooms) if (r !== throne && min(r.w, r.d) > 5) for (const [i, u, v] of [[0, -1, -1], [1, 1, -1], [2, -1, 1], [3, 1, 1]]) { const x = r.x + u * (r.w / 2 - 1.3), z = r.z + v * (r.d / 2 - 1.3); if (r.use !== 'cell' && r.use !== 'well' && fits(x, z, 0.42, 0.42)) { put(`pillar/${r.id}/${i}`, 'pillar', { x, z, y: r.y, need: 0.25 + 0.15 * i }); block(x, z, 0.42, 0.42); } }
    for (const r of rooms) {
      const d = p.dice('room', r.id);
      if (r.use === 'well') { let best = null; for (const [i, u, v] of [[0, -1, 1], [1, 1, 1], [2, -1, -1], [3, 1, -1]]) { const x = r.x + u * (r.w / 2 - 1.15), z = r.z + v * (r.d / 2 - 1.15); if (!best && fits(x, z, 0.95, 0.95)) best = { x, z, i }; } if (best) { put('well/' + r.id, 'well', { x: best.x, z: best.z, y: r.y, turn: d(0) }); block(best.x, best.z, 1, 1); } }
      if (r.use === 'cell' || r.use === 'store') for (const [i, u, v] of [[0, -1, 1], [1, 1, 1], [2, -1, -1], [3, 1, -1]]) { // a cage in a free corner, its door open
        if (r.use === 'store') break; const cx = r.x + u * (r.w / 2 - 1.1), cz = r.z + v * (r.d / 2 - 1.1); if (!fits(cx, cz, 1.15, 1.15)) continue; const ix = cx - u * 1.1, iz = cz - v * 1.1;
        for (const k of [0, 1]) { put(`bars/${r.id}/${i}a${k}`, 'bars', { x: cx + (k - 0.5) * 1.05, z: iz, y: r.y }); if (k === 0) put(`bars/${r.id}/${i}b0`, 'bars', { x: ix, z: cz + v * 0.55, y: r.y, turn: PI / 2 }); else put(`bars/${r.id}/${i}b1`, 'bars', { x: ix - u * 0.42, z: iz + v * 0.18, y: r.y, turn: u * v * 0.45, colour: C.mustard }); }
        put(`straw/${r.id}`, 'straw', { x: cx + u * 0.6, z: cz + v * 0.2, y: r.y + 0.02 }); put(`bones/${r.id}/in`, 'bones', { x: cx - u * 0.2, z: cz + v * 0.6, y: r.y + 0.02, turn: d(4) * 6, need: 0.1 }); put(`chain/${r.id}/in`, 'chain', { x: cx, z: r.z + v * r.d / 2, y: r.y + 0.5, turn: v > 0 ? PI : 0 }); block(cx, cz, 1.2, 1.2); break; }
      torch(r, 'torch1', 0); torch(r, 'torch2', 0.3);
      if (r.use === 'gate') { set(r, 'chest', 'chest', 0.9, 0.6, 0.15); hang(r, 'banner', 'banner', 0.85, 0, 0.1); set(r, 'barrel1', 'barrel', 0.65, 0.65, 0.25); set(r, 'bench', 'bench', 1.6, 0.4, 0.4); }
      if (r.use === 'throne') { hang(r, 'banner', 'banner', 0.85, 0, 0); hang(r, 'banner2', 'banner', 0.85, 0, 0.3); set(r, 'chest', 'chest', 0.9, 0.6, 0.2); hang(r, 'banner3', 'banner', 0.85, 0, 0.6); }
      if (r.use === 'store') { for (let i = 0; i < 5; i++) set(r, 'barrel' + i, 'barrel', 0.65, 0.65, i * 0.17); for (let i = 0; i < 4; i++) set(r, 'crate' + i, 'crate', 0.6, 0.6, 0.08 + i * 0.2); set(r, 'chest', 'chest', 0.9, 0.6, 0.5); }
      if (r.use === 'tomb') { set(r, 'tomb1', 'tomb', 1.2, 2.25, 0); set(r, 'tomb2', 'tomb', 1.2, 2.25, 0.35); set(r, 'bowl', 'brazier', 0.8, 0.8, 0.5); }
      if (r.use === 'mess') { set(r, 'table', 'table', 1.9, 0.8, 0); set(r, 'bench', 'bench', 1.6, 0.4, 0.2); set(r, 'barrel1', 'barrel', 0.65, 0.65, 0.3); set(r, 'barrel2', 'barrel', 0.65, 0.65, 0.5); hang(r, 'banner', 'banner', 0.85, 0, 0.4); }
      if (r.use === 'cell') { hang(r, 'chain', 'chain', 0.6, 0.5, 0.1); hang(r, 'chain2', 'chain', 0.6, 0.5, 0.5); set(r, 'barrel1', 'barrel', 0.65, 0.65, 0.4); }
      if (r.use === 'well') { set(r, 'barrel1', 'barrel', 0.65, 0.65, 0.2); set(r, 'crate1', 'crate', 0.6, 0.6, 0.4); hang(r, 'chain', 'chain', 0.6, 0.5, 0.55); }
      set(r, 'rubble1', 'rubble', 0.9, 0.9, 0.2); set(r, 'rubble2', 'rubble', 0.9, 0.9, 0.62); hang(r, 'extra', 'banner', 0.85, 0, 0.8);
      set(r, 'more1', d(6) < 0.5 ? 'barrel' : 'crate', 0.65, 0.65, 0.45); set(r, 'more2', d(7) < 0.5 ? 'barrel' : 'crate', 0.65, 0.65, 0.7); set(r, 'more3', d(8) < 0.4 ? 'chest' : 'bench', 1.6, 0.6, 0.85); set(r, 'rubble3', 'rubble', 0.9, 0.9, 0.92); hang(r, 'links', 'chain', 0.6, 0.5, 0.72); torch(r, 'torch3', 0.75);
      const b = against(r, 'bones', 0.7, 0.7); if (b) put('bones/' + r.id, 'bones', { x: b.x, z: b.z, y: r.y + 0.02, turn: d(5) * 6, need: 0.35 });
      for (let i = 0; i < 6; i++) put(`pebbles/${r.id}/${i}`, 'pebbles', { x: d.range(20 + i, r.x0 + 0.4, r.x1 - 0.4), z: d.range(30 + i, r.z0 + 0.4, r.z1 - 0.4), y: r.y, turn: d(40 + i) * 6, need: 0.08 + i * 0.16 });
    }
  },
};
