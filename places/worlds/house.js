// House at dusk: rooms cut from a rectangle, a door in every wall between them, furniture that keeps the doors free.
// The example for places put together from pieces on flat ground.
import { C, split, wall, stairs, hypot, lerp, clamp, abs, PI, step } from '../kit.js';

const X = 7.5, Z = 6, HIGH = 2.6, T = 0.16;
const ROOMS = ['living', 'kitchen', 'bedroom', 'study', 'bath', 'kids'];
const FLOOR = { living: '#c08a5e', kitchen: '#efe1c8', bedroom: '#cf9f78', study: '#a86f4c', bath: '#9cc9c6', kids: '#e7bd8f' };

export default {
  id: 'house', version: 1, start: [0, -10.5, 0], camera: { dist: 28, pitch: 0.75, y: 0 },
  route: (p) => [[p.plan.front, -8], [p.plan.front, -4.6]],

  plan(p) {
    const { rooms, cuts } = split(p.seed, 'rooms', [-X, -Z, X, Z], 3.4, 6.5), doors = [], walls = [];
    // where do other walls run into this one? A door keeps clear of them
    const door = (id, along, at, from, to) => {
      const d = p.dice('door', id), hits = [from, to, ...cuts.filter((c) => c.along !== along && c.at > from && c.at < to && (abs(c.from - at) < 0.1 || abs(c.to - at) < 0.1)).map((c) => c.at)];
      let best = (from + to) / 2, room = -1; for (let i = 0; i < 9; i++) { const s = lerp(from + 0.9, to - 0.9, d(i)), k = Math.min(...hits.map((h) => abs(h - s))); if (k > 1 ? room < 1 : k > room) { best = s; room = k; } }
      doors.push(along === 'x' ? { id, x: best, z: at, turn: 0 } : { id, x: at, z: best, turn: PI / 2 }); return best;
    };
    for (const c of cuts) walls.push({ ...c, door: door(c.id, c.along, c.at, c.from, c.to) });
    const front = door('front', 'x', -Z, -3, 3);
    const sorted = [...rooms].sort((a, b) => b.w * b.d - a.w * a.d); sorted.forEach((r, i) => { r.use = ROOMS[i % ROOMS.length]; });
    return { rooms, walls, doors, front };
  },

  ground: {
    paints: [{ name: 'lawn', colour: '#7a9358' }, { name: 'path', colour: C.earth }, { name: 'bed', colour: '#7a4a3a' }],
    height: (x, z, p) => 3.5 * step(22, 60, hypot(x, z)) * (1 + 0.5 * p.hills('far')(x / 16, z / 16)),
    paint(x, z, h, slope, p) { if (z < -Z && abs(x - p.plan.front * step(-Z - 4, -Z, z)) < 0.9) return 'path'; const e = Math.max(abs(x) - X, abs(z) - Z); return e > 0.2 && e < 1 && p.rich > 0.2 ? 'bed' : 'lawn'; },
  },

  light: (p) => {
    const rooms = [...p.plan.rooms].sort((a, b) => b.w * b.d - a.w * a.d);
    return { sky: ['#f0a878', '#d98f86', '#6b7f9c', '#33506b'], hemi: ['#8fa3c0', '#a0674a', 1.6], sun: ['#ff9f66', 1.3, 250, 24], fog: ['#e09a7c', 30, 120],
      lamps: rooms.slice(0, 3).map((r) => ({ x: r.x, y: 2.1, z: r.z, colour: '#ffcf8a', power: 11, range: 7 })) };
  },
  weather: (p) => ({ count: Math.round(10 + 40 * p.rich), colour: '#ffe28a', size: [0.05, 0.05, 0.05], fall: 0.05, drift: 0.8, top: 2.2, low: 0.3, blink: 1.4, wide: 30 }),        // fireflies

  kinds: {
    floor: { unit: true, r: 0, block: false, shadow: false, stage: 'paths', make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    sofa: { r: 1, tints: [C.teal, C.coral], make: (b) => b.box(1.9, 0.4, 0.8, 'tint', { solid: true }).box(1.9, 0.45, 0.2, 'tint', { at: [0, 0.4, -0.3], solid: true }).box(0.2, 0.22, 0.8, 'tint', { at: [-0.85, 0.4, 0] }).box(0.2, 0.22, 0.8, 'tint', { at: [0.85, 0.4, 0] }).box(0.7, 0.1, 0.5, C.cream, { at: [-0.37, 0.4, 0.07] }).box(0.7, 0.1, 0.5, C.cream, { at: [0.37, 0.4, 0.07] }) },
    table: { r: 0.9, make: (b) => { b.box(1.5, 0.07, 0.8, C.wood, { at: [0, 0.68, 0], solid: true }); for (const x of [-0.65, 0.65]) for (const z of [-0.3, 0.3]) b.box(0.07, 0.68, 0.07, C.bark, { at: [x, 0, z], solid: true }); b.post(0.1, 0.07, 0.16, C.coral, { at: [0.3, 0.75, 0], sides: 6 }).box(0.3, 0.02, 0.22, C.cream, { at: [-0.3, 0.75, 0.05], turn: 0.3 }); } },
    chair: { r: 0.35, loose: 5, tints: [C.mustard, C.mustard, C.coral], make: (b) => { b.box(0.42, 0.06, 0.42, 'tint', { at: [0, 0.42, 0], solid: true }).box(0.42, 0.42, 0.05, 'tint', { at: [0, 0.48, -0.19], solid: true }); for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) b.box(0.05, 0.42, 0.05, C.bark, { at: [x, 0, z], solid: true }); } },
    bed: { r: 1.1, tints: [C.teal, C.coral, '#8fae5d'], make: (b) => b.box(1.5, 0.3, 2.05, C.wood, { solid: true }).box(1.42, 0.2, 1.95, C.cream, { at: [0, 0.3, 0], solid: true }).box(1.5, 0.08, 1.25, 'tint', { at: [0, 0.48, 0.36] }).box(0.55, 0.12, 0.35, C.white, { at: [-0.35, 0.5, -0.72] }).box(0.55, 0.12, 0.35, C.white, { at: [0.35, 0.5, -0.72] }).box(1.6, 0.9, 0.08, C.bark, { at: [0, 0, -1.03], solid: true }) },
    shelf: { r: 0.6, variants: 2, make: (b, d) => { b.box(1.2, 1.9, 0.34, C.bark, { solid: true }); for (let i = 0; i < 4; i++) { b.box(1.08, 0.36, 0.3, '#5a382d', { at: [0, 0.1 + i * 0.45, 0.03] }); let x = -0.5; for (let k = 0; k < 9 && x < 0.44; k++) { const w = d.range(i * 20 + k, 0.05, 0.1); b.box(w, d.range(i * 20 + k + 10, 0.2, 0.32), 0.2, d.pick(100 + i * 9 + k, [C.coral, C.teal, C.mustard, C.cream, C.sand]), { at: [x + w / 2, 0.1 + i * 0.45, 0.1] }); x += w + (d(200 + i * 9 + k) > 0.8 ? 0.12 : 0.005); } } } },
    counter: { r: 0.9, make: (b) => b.box(1.8, 0.86, 0.6, C.teal, { solid: true }).box(1.86, 0.05, 0.66, C.cream, { at: [0, 0.86, 0], solid: true }).box(0.5, 0.02, 0.4, C.ink, { at: [-0.5, 0.91, 0] }).box(0.5, 0.04, 0.36, C.stone, { at: [0.45, 0.89, 0] }).box(0.04, 0.22, 0.04, C.ink, { at: [0.45, 0.91, -0.22] }).box(0.8, 0.7, 0.02, '#2a7d86', { at: [-0.42, 0.08, 0.3] }).box(0.8, 0.7, 0.02, '#2a7d86', { at: [0.42, 0.08, 0.3] }) },
    fridge: { r: 0.45, make: (b) => b.box(0.7, 1.75, 0.66, C.cream, { solid: true }).box(0.72, 0.02, 0.68, C.stone, { at: [0, 1.15, 0] }).box(0.04, 0.4, 0.04, C.ink, { at: [-0.25, 0.7, 0.35] }) },
    tub: { r: 0.9, make: (b) => b.box(1.7, 0.55, 0.8, C.white, { solid: true, top: [1.06, 1.08] }).box(1.5, 0.02, 0.62, C.aqua, { at: [0, 0.55, 0] }).box(0.05, 0.3, 0.05, C.ink, { at: [-0.78, 0.55, 0] }) },
    desk: { r: 0.8, make: (b) => b.box(1.4, 0.06, 0.65, C.wood, { at: [0, 0.7, 0], solid: true }).box(0.06, 0.7, 0.6, C.bark, { at: [-0.65, 0, 0], solid: true }).box(0.4, 0.7, 0.6, C.bark, { at: [0.48, 0, 0], solid: true }).box(0.6, 0.36, 0.04, C.ink, { at: [-0.1, 0.84, -0.15] }).box(0.54, 0.3, 0.02, C.aqua, { at: [-0.1, 0.87, -0.12], glow: 0.8 }).box(0.1, 0.1, 0.1, C.ink, { at: [-0.1, 0.76, -0.15] }) },
    lamp: { r: 0.25, make: (b) => b.post(0.17, 0.15, 0.04, C.ink, { sides: 8, solid: true }).post(0.02, 0.02, 1.4, C.ink, { sides: 5, solid: true }).post(0.24, 0.13, 0.28, '#ffd998', { at: [0, 1.35, 0], sides: 8, glow: 1 }) },
    plant: { r: 0.3, stage: 'small', shadow: true, tints: ['#2c7f6f', '#6f9f4f'], make: (b, d) => { b.post(0.13, 0.17, 0.3, C.coral, { sides: 7, solid: true }); for (let i = 0; i < 7; i++) b.sheet(0.16, d.range(i, 0.5, 0.85), 'tint', { at: [0, 0.28, 0], turn: i * 0.9, lean: [0.45, 0], tip: 0.2, sway: 0.1 }); } },
    clock: { r: 0, shadow: false, make: (b) => b.box(0.34, 1.0, 0.14, C.bark).post(0.13, 0.13, 0.03, C.cream, { at: [0, 0.8, 0.07], lean: [PI / 2, 0], sides: 12 }).box(0.02, 0.1, 0.02, C.ink, { at: [0, 0.8, 0.1] }) },
    pendulum: { r: 0, shadow: false, make: (b) => b.box(0.02, 0.42, 0.02, C.mustard, { at: [0, -0.42, 0] }).post(0.07, 0.07, 0.02, C.mustard, { at: [0, -0.46, -0.01], lean: [PI / 2, 0], sides: 10 }), move: (t, o, m) => { m.roll = 0.32 * Math.sin(t * 3.1); } },     // the thing that moves
    block: { r: 0.12, stage: 'small', loose: 0.3, tints: [C.coral, C.teal, C.mustard, C.cream], make: (b) => b.box(0.16, 0.16, 0.16, 'tint', { solid: true }) },
    toyball: { r: 0.15, stage: 'small', loose: 0.4, tints: [C.coral, C.teal, C.mustard], make: (b) => b.ball(0.14, 'tint', { at: [0, 0.14, 0], detail: 1, solid: true }) },
    bush: { r: 0.6, tints: ['#4f8a55', '#6f8f4a'], make: (b) => b.ball(0.55, 'tint', { at: [0, 0.35, 0], squash: [1.1, 0.8, 1], rough: 0.15, sway: 0.15 }).ball(0.35, 'tint', { at: [0.4, 0.25, 0.1], rough: 0.15 }) },
    flower: { r: 0, stage: 'small', tints: [C.coral, C.mustard, C.cream, '#e79a78'], make: (b) => b.sheet(0.02, 0.3, C.moss, { sway: 0.4 }).ball(0.07, 'tint', { at: [0, 0.32, 0], squash: [1, 0.6, 1], sway: 0.4 }) },
    tree: { r: 1.2, tints: ['#6f9f4f', '#c9a04a', '#4f8a55'], make: (b, d) => { b.post(0.2, 0.13, 2.1, C.bark, { sides: 6, solid: true }); for (let i = 0; i < 4; i++) b.ball(d.range(i, 0.8, 1.15), 'tint', { at: [i ? Math.sin(i * 2.1) * 0.8 : 0, i ? 2.7 : 3.4, i ? Math.cos(i * 2.1) * 0.8 : 0], squash: [1, 0.85, 1], rough: 0.14, sway: 0.3 }); } },
    fence: { r: 0.5, make: (b) => { for (let i = 0; i < 5; i++) b.box(0.1, 0.8, 0.03, C.cream, { at: [-0.8 + i * 0.4, 0, 0], top: [0.5, 1] }); b.box(2, 0.06, 0.05, C.cream, { at: [0, 0.2, -0.03], solid: true }).box(2, 0.06, 0.05, C.cream, { at: [0, 0.55, -0.03], solid: true }); } },
  },

  scatter: [
    { kind: 'tree', step: 4.5, min: 0.1, most: 0.6, size: [0.8, 1.2], where: (x, z) => (Math.max(abs(x) - X, abs(z) - Z) > 2.6 && Math.max(abs(x), abs(z)) < 13.4 && abs(x) > 2 ? 1 : 0) },
    { kind: 'tree', name: 'far', reach: 40, step: 6, min: 0.4, most: 0.6, size: [1.2, 2], where: (x, z) => (hypot(x, z) > 23 ? 1 : 0) },
    { kind: 'bush', step: 1.6, min: 0, most: 0.55, size: [0.6, 1.1], where: (x, z, p) => { const e = Math.max(abs(x) - X, abs(z) - Z); return e > 0.5 && e < 1.2 && abs(x - p.plan.front) > 1.6 ? 1 : 0; } },
    { kind: 'flower', step: 0.45, min: 0, most: 0.6, where: (x, z, p) => (p.on(x, z) === 'bed' && Math.max(abs(x) - X, abs(z) - Z) > 0.25 ? 1 : 0) },
  ],

  pieces(p, put) {
    const { rooms, walls, doors, front } = p.plan, { rich, hard } = p;
    // floors: thin slabs, 2 cm up, one per room
    for (const r of rooms) put('floor/' + r.id, 'floor', { x: r.x, z: r.z, y: -0.1, s: [r.w, 0.12, r.d], colour: FLOOR[r.use] });
    // walls between the rooms, each with one door
    const gap = (at) => ({ at, wide: 1.15, from: 0, to: 2.1 }), glass = (at) => ({ at, wide: 1.2, from: 0.9, to: 2 });
    for (const w of walls) { const e = w.along === 'x' ? { x0: w.from, z0: w.at, x1: w.to, z1: w.at } : { x0: w.at, z0: w.from, x1: w.at, z1: w.to }; wall(put, 'in/' + w.id, { ...e, high: HIGH, thick: 0.12, colour: w.id % 2 ? '#f2dfc0' : C.cream, gaps: [gap(w.door - w.from)] }); }
    // outer walls: windows in every room that has one, and the front door
    const side = (id, x0, z0, x1, z1, colour, at, gaps = []) => {
      const long = hypot(x1 - x0, z1 - z0); const holes = [...gaps];
      for (const r of rooms) { const s = at(r); if (s !== null && !holes.some((g) => abs(g.at - s) < 1.6)) { holes.push(glass(s)); const k = s / long, along = abs(x1 - x0) > 1; put(`pane/${id}/${r.id}`, 'glass', { x: lerp(x0, x1, k), z: lerp(z0, z1, k), y: 0.9, s: along ? [1.2, 1.1, 0.03] : [0.03, 1.1, 1.2], colour: '#ffdf9e' }); put(`sill/${id}/${r.id}`, 'mat', { x: lerp(x0, x1, k), z: lerp(z0, z1, k), y: 0.84, s: along ? [1.35, 0.06, 0.32] : [0.32, 0.06, 1.35], colour: C.coral }); } }
      wall(put, 'out/' + id, { x0, z0, x1, z1, high: HIGH, thick: T, colour, gaps: holes });
    };
    side('s', -X, -Z, X, -Z, '#e9b98d', (r) => (r.z0 < -Z + 0.1 ? r.x + X : null), [gap(front + X)]); side('n', -X, Z, X, Z, '#e9b98d', (r) => (r.z1 > Z - 0.1 ? r.x + X : null));
    side('w', -X, -Z, -X, Z, '#e2ab7e', (r) => (r.x0 < -X + 0.1 ? r.z + Z : null)); side('e', X, -Z, X, Z, '#e2ab7e', (r) => (r.x1 > X - 0.1 ? r.z + Z : null));
    // door frames in mustard: here you can go through. A sill to step over on difficult ground
    for (const d of doors) {
      const c = Math.cos(d.turn), s = Math.sin(d.turn); for (const k of [-1, 1]) put(`frame/${d.id}/${k}`, 'mat', { x: d.x + c * k * 0.58, z: d.z - s * k * 0.58, turn: d.turn, y: 0, s: [0.07, 2.1, 0.22], colour: C.mustard }); put(`frame/${d.id}/top`, 'mat', { x: d.x, z: d.z, turn: d.turn, y: 2.08, s: [1.23, 0.08, 0.22], colour: C.mustard });
      if (hard > 0.3) put(`sillbar/${d.id}`, 'box', { x: d.x, z: d.z, turn: d.turn, y: 0, s: [1.1, lerp(0.03, 0.11, (hard - 0.3) / 0.7), 0.2], colour: C.wood });
    }
    put('step', 'box', { x: front, z: -Z - 0.5, y: -0.1, s: [1.8, lerp(0.12, 0.2, hard), 1], colour: C.stone });
    put('roofline/s', 'wall', { x: 0, z: -Z, y: HIGH, s: [X * 2 + 0.3, 0.1, 0.3], colour: C.coral }); put('roofline/n', 'wall', { x: 0, z: Z, y: HIGH, s: [X * 2 + 0.3, 0.1, 0.3], colour: C.coral });
    put('roofline/w', 'wall', { x: -X, z: 0, y: HIGH, s: [0.3, 0.1, Z * 2 + 0.3], colour: C.coral }); put('roofline/e', 'wall', { x: X, z: 0, y: HIGH, s: [0.3, 0.1, Z * 2 + 0.3], colour: C.coral });

    // ── furniture. Try spots along the walls until one is free of doors and of what already stands there ──
    const taken = doors.map((d) => ({ x: d.x, z: d.z, a: 0.95, b: 0.95 }));
    const fits = (x, z, a, b) => !taken.some((t) => abs(t.x - x) < t.a + a && abs(t.z - z) < t.b + b);
    const against = (r, id, w, d) => { // → a spot with its back to a wall
      const dice = p.dice('spot', r.id + id);
      for (let i = 0; i < 24; i++) { const s = dice.int(i * 2, 0, 3), k = dice(i * 2 + 1), flat = s < 2, a = (flat ? w : d) / 2, b = (flat ? d : w) / 2, m = 0.1, x = flat ? lerp(r.x0 + a + m, r.x1 - a - m, k) : s === 2 ? r.x0 + a + m : r.x1 - a - m, z = !flat ? lerp(r.z0 + b + m, r.z1 - b - m, k) : s === 0 ? r.z0 + b + m : r.z1 - b - m; if (r.x1 - r.x0 < 2 * a + 0.3 || r.z1 - r.z0 < 2 * b + 0.3 || !fits(x, z, a, b)) continue; taken.push({ x, z, a, b }); return { x, z, turn: [0, PI, PI / 2, -PI / 2][s] }; }
      return null;
    };
    const furnish = (r, id, kind, w, d, need = 0) => { const s = against(r, id, w, d); if (s) put(`${id}/${r.id}`, kind, { ...s, y: 0.02, need }); return s; };        // (the spot is taken even while it is still empty, so that nothing jumps when the slider moves)
    const middle = (r, a, b) => { if (!fits(r.x, r.z, a, b)) return false; taken.push({ x: r.x, z: r.z, a, b }); return true; };
    for (const r of rooms) {
      const rug = (colour) => put('rug/' + r.id, 'mat', { x: r.x, z: r.z, y: 0.02, s: [min(r.w - 1.4, 2.6), 0.012, min(r.d - 1.4, 2)], colour, need: 0.15 }), min = Math.min, d = p.dice('room', r.id);
      if (r.use === 'living') {
        // a raised corner with steps: one step on easy ground, up to six on difficult ground
        const n = Math.round(lerp(1, 6, hard)), long = n * 0.42, along = r.w >= r.d, right = d(0) > 0.5 ? 1 : -1, deep = 1.5;
        const spot = along ? { x: right > 0 ? r.x1 - deep / 2 - 0.08 : r.x0 + deep / 2 + 0.08, z: r.z, s: [deep, n * 0.15, r.d - 0.14] } : { x: r.x, z: right > 0 ? r.z1 - deep / 2 - 0.08 : r.z0 + deep / 2 + 0.08, s: [r.w - 0.14, n * 0.15, deep] };
        const sx = along ? (right > 0 ? r.x1 - deep - long : r.x0 + deep + long) : r.x, sz = along ? r.z : right > 0 ? r.z1 - deep - long : r.z0 + deep + long, near = doors.some((q) => abs(q.x - spot.x) < spot.s[0] / 2 + 0.5 && abs(q.z - spot.z) < spot.s[2] / 2 + 0.5);
        if (!near && (along ? r.w : r.d) > deep + long + 1.2) { put('deck/' + r.id, 'box', { ...spot, y: 0.02, colour: C.wood }); taken.push({ x: spot.x, z: spot.z, a: spot.s[0] / 2, b: spot.s[2] / 2 }); stairs(put, 'stair/' + r.id, { x: sx, z: sz, y: 0.02, turn: along ? (right > 0 ? PI / 2 : -PI / 2) : right > 0 ? 0 : PI, wide: 1.5, steps: n, colour: C.mustard, other: C.sand }); taken.push({ x: along ? (sx + spot.x) / 2 : sx, z: along ? sz : (sz + spot.z) / 2, a: along ? long / 2 + 0.5 : 0.8, b: along ? 0.8 : long / 2 + 0.5 }); }
        rug(C.coral); furnish(r, 'sofa', 'sofa', 1.9, 0.9); furnish(r, 'shelf', 'shelf', 1.2, 0.4, 0.2); furnish(r, 'lamp', 'lamp', 0.5, 0.5, 0.1); furnish(r, 'plant', 'plant', 0.5, 0.5, 0.35); furnish(r, 'sofa2', 'sofa', 1.9, 0.9, 0.7);
        const c = against(r, 'clock', 0.4, 0.16); if (c) { put('clock/' + r.id, 'clock', { ...c, y: 1.1, need: 0.1 }); put('pendulum/' + r.id, 'pendulum', { x: c.x + Math.sin(c.turn) * 0.09, z: c.z + Math.cos(c.turn) * 0.09, turn: c.turn, y: 1.72, need: 0.1 }); }
      }
      if (r.use === 'kitchen') { furnish(r, 'counter', 'counter', 1.86, 0.66); furnish(r, 'fridge', 'fridge', 0.7, 0.7, 0.1); if (middle(r, 1.15, 0.85)) { put('table/' + r.id, 'table', { x: r.x, z: r.z, y: 0.02 }); for (const [i, x, z, t] of [[0, -0.4, -0.62, 0], [1, 0.4, -0.62, 0], [2, -0.4, 0.62, PI], [3, 0.4, 0.62, PI]]) put(`chair/${r.id}/${i}`, 'chair', { x: r.x + x, z: r.z + z, y: 0.02, turn: t + p.dice('chair', i).range(0, -0.3, 0.3), need: 0.1 + i * 0.2 }); } furnish(r, 'counter2', 'counter', 1.86, 0.66, 0.45); furnish(r, 'plant', 'plant', 0.5, 0.5, 0.6); }
      if (r.use === 'bedroom') { rug(C.teal); furnish(r, 'bed', 'bed', 1.6, 2.15); furnish(r, 'shelf', 'shelf', 1.2, 0.4, 0.3); furnish(r, 'lamp', 'lamp', 0.5, 0.5, 0.2); furnish(r, 'plant', 'plant', 0.5, 0.5, 0.55); }
      if (r.use === 'study') { rug(C.mustard); const s = furnish(r, 'desk', 'desk', 1.4, 0.7); if (s) put('chair/' + r.id, 'chair', { x: s.x + Math.sin(s.turn) * 0.65, z: s.z + Math.cos(s.turn) * 0.65, y: 0.02, turn: s.turn + PI, need: 0.15 }); furnish(r, 'shelf', 'shelf', 1.2, 0.4, 0.2); furnish(r, 'shelf2', 'shelf', 1.2, 0.4, 0.5); furnish(r, 'lamp', 'lamp', 0.5, 0.5, 0.3); }
      if (r.use === 'bath') { furnish(r, 'tub', 'tub', 1.8, 0.9); furnish(r, 'plant', 'plant', 0.5, 0.5, 0.3); }
      if (r.use === 'kids') { rug(C.aqua); furnish(r, 'bed', 'bed', 1.6, 2.15); furnish(r, 'shelf', 'shelf', 1.2, 0.4, 0.4); }
      // toys to stumble over
      for (let i = 0; i < 7; i++) { const e = p.dice('toy', r.id * 10 + i), x = e.range(0, r.x0 + 0.4, r.x1 - 0.4), z = e.range(1, r.z0 + 0.4, r.z1 - 0.4), k = r.use === 'kids' || r.use === 'living' ? 1 : 0.35; if (e(2) < rich * k && !taken.some((t) => abs(t.x - x) < t.a + 0.15 && abs(t.z - z) < t.b + 0.15)) put(`toy/${r.id}/${i}`, e(3) > 0.6 ? 'toyball' : 'block', { x, z, y: 0.02, turn: e(4) * 3 }); }
    }
    // garden fence with an opening for the path
    for (let i = 0; i < 14; i++) for (const [k, x, z, t] of [['s', -13 + i * 2, -13.8, 0], ['n', -13 + i * 2, 13.8, 0], ['w', -13.8, -13 + i * 2, PI / 2], ['e', 13.8, -13 + i * 2, PI / 2]]) if (!(k === 's' && abs(x) < 1.6)) put(`fence/${k}/${i}`, 'fence', { x, z, turn: t, need: 0.25 });
  },
};
