// Rooftops at dusk: a square cut into flat roofs and pulled apart, planks over the gaps, a water tower.
// There is no ground. Whoever falls between the houses starts again. `rooms` are the roofs, `links` the planks between them.
import { C, hypot, lerp, step, abs, sin, cos, PI, max, min, round, clamp, split, wall } from '../kit.js';

const DEEP = 11, HAZE = '#dc957f';
const ROOF = ['#cf8a68', '#c27a5e', '#b98a78', '#8f8a94', '#d9a07c', '#7c8a8f'], FACE = ['#b06a52', '#9a5a50', '#8f6a68', '#6a6478', '#b8785c', '#5a6a78'];
const flat = (q) => ({ x0: min(q[0][0], q[1][0]), x1: max(q[0][0], q[1][0]), z0: min(q[0][1], q[1][1]), z1: max(q[0][1], q[1][1]) });
/** metres from (x, z) to the straight line a…b */
const toLine = (x, z, a, b) => { const ux = b[0] - a[0], uz = b[1] - a[1], k = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1)); return hypot(x - a[0] - ux * k, z - a[1] - uz * k); };

export default {
  id: 'roofs', version: 1, start: (p) => p.plan.start, ground: null, fall: -4, camera: { dist: 37, pitch: 0.62, yaw: 3.62, y: 0, z: 0 }, portrait: { dist: 29, pitch: 0.42, y: 1 },
  route: (p) => p.plan.way.slice(1),

  plan(p) {
    const { rooms } = split(p.seed, 'roofs', [-14.5, -14.5, 14.5, 14.5], 8, 12.5), gap = lerp(1.2, 1.9, p.hard) / 2, links = [];
    // pull them apart. Heights differ by up to 0.25 m, only on difficult ground
    for (const r of rooms) { const d = p.dice('roof', r.id); r.y = 0.25 * p.hard * d(0); r.tone = d.int(1, 0, 5); r.wall = d.range(2, 0.45, 0.6); r.cut = { x0: r.x0 + gap, x1: r.x1 - gap, z0: r.z0 + gap, z1: r.z1 - gap }; r.taken = []; r.doors = []; }
    // which roofs lie side by side for at least 2.6 m? A plank fits there
    for (let i = 0; i < rooms.length; i++) for (let k = i + 1; k < rooms.length; k++) {
      const a = rooms[i], b = rooms[k], d = p.dice('link', a.id * 1000 + b.id), side = (lo, hi) => lerp(lo + 1.3, hi - 1.3, 0.15 + 0.7 * d(0));
      for (const [u, v] of [['x', 'z'], ['z', 'x']]) for (const [A, B] of [[a, b], [b, a]]) if (abs(A[u + '1'] - B[u + '0']) < 0.01) { const lo = max(A[v + '0'], B[v + '0']), hi = min(A[v + '1'], B[v + '1']); if (hi - lo > 2.6 + gap * 2) { const s = side(lo + gap, hi - gap), at = A[u + '1'], p1 = u === 'x' ? [at - gap, s] : [s, at - gap], p2 = u === 'x' ? [at + gap, s] : [s, at + gap]; links.push({ id: a.id + '-' + b.id, u, A, B, p1, p2, key: d(1) }); } }
    }
    // he starts on the roof in front and every roof is reached once, by the shortest chain of planks
    const first = [...rooms].sort((a, b) => a.z0 + abs(a.x) * 0.3 - b.z0 - abs(b.x) * 0.3)[0], seen = new Map([[first, null]]), queue = [first];
    while (queue.length) { const r = queue.shift(); for (const l of links) { const o = l.A === r ? l.B : l.B === r ? l.A : null; if (o && !seen.has(o)) { seen.set(o, { from: r, l }); l.on = true; queue.push(o); } } }
    const last = [...seen.keys()].sort((a, b) => b.z + b.x * 0.2 - a.z - a.x * 0.2)[0], chain = []; for (let r = last; seen.get(r); r = seen.get(r).from) chain.unshift(seen.get(r));
    // (straight at each plank: he turns well before it, not on it)
    const start = [first.x, first.cut.z0 + 1.5, 0, first.y], way = [[start[0], start[1]]], back = (l, r, m) => { const q = l.A === r ? l.p1 : l.p2, s = l.A === r ? -1 : 1; return l.u === 'x' ? [q[0] + s * m, q[1]] : [q[0], q[1] + s * m]; };
    for (const { from, l } of chain) { const to = l.A === from ? l.B : l.A; way.push(back(l, from, 1.9), back(l, from, 0.5), back(l, to, 0.5), back(l, to, 1.9)); } way.push([last.x, last.z]);
    // spots that must stay free: the way, both ends of each plank, the start
    const lines = way.slice(1).map((q, i) => [way[i], q]); for (const l of links) if (l.on) { lines.push([back(l, l.A, 1.3), back(l, l.B, 1.3)]); l.A.doors.push([l, l.p1]); l.B.doors.push([l, l.p2]); }
    const spot = (r, name, rad, edge = 0.45) => { const d = p.dice('spot' + name, r.id), c = r.cut; for (let i = 0; i < 30; i++) { const x = lerp(c.x0 + rad + edge, c.x1 - rad - edge, d(i * 2)), z = lerp(c.z0 + rad + edge, c.z1 - rad - edge, d(i * 2 + 1)); if (hypot(x - start[0], z - start[1]) < rad + 1.4 || lines.some(([a, b]) => toLine(x, z, a, b) < rad + 0.62) || r.taken.some((t) => hypot(t[0] - x, t[1] - z) < t[2] + rad + 0.1)) continue; r.taken.push([x, z, rad]); return { x, z, d }; } return null; };
    return { rooms, links, first, last, start, way, spot };
  },

  light: { sky: ['#e79a78', '#d98a86', '#8a7f9c', '#3f5f7c'], hemi: ['#c0b6cc', '#c07a5e', 2.3], sun: ['#ffb070', 3.0, 262, 23], fog: ['#e79a78', 30, 105], stars: 0.15 },
  weather: (p) => ({ count: round(6 + 16 * p.rich), colour: '#3a3346', size: [0.3, 0.09], flat: true, fall: 0.02, drift: 5, spin: 0.6, top: 9, low: 4, wide: 50 }),        // birds, far enough off

  kinds: {
    house: { unit: true, hand: false, r: 0, block: false, stage: 'paths', shadow: true, make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    roof_top: { unit: true, r: 0, block: false, stage: 'paths', shadow: false, label: 'roof slab', fresh: [4, 0.3, 4], tints: [ROOF[0]], make: (b) => b.box(1, 1, 1, 'tint', { solid: true }) },
    haze: { unit: true, hand: false, r: 0, block: false, shadow: false, clear: 0.5, stage: 'light', make: (b) => b.box(1, 1, 1, 'tint', { glow: 0.85 }) },
    window: { hand: false, r: 0, block: false, shadow: false, stage: 'small', variants: 3, make(b, d, v) { b.box(0.95, 1.3, 0.1, '#e9c4a0').box(0.75, 1.1, 0.12, ['#ffd27a', '#40506a', '#ffb765'][v], { at: [0, 0.1, 0], glow: v === 1 ? 0.1 : 0.9 }).box(0.05, 1.1, 0.14, '#e9c4a0', { at: [0, 0.1, 0] }).box(0.75, 0.05, 0.14, '#e9c4a0', { at: [0, 0.75, 0] }).box(1.15, 0.1, 0.25, '#e9c4a0', { at: [0, -0.08, 0.05] }); } },
    plank: { r: 0, stage: 'big', make(b) { for (const x of [-0.375, -0.125, 0.125, 0.375]) b.box(0.24, 0.07, 1, x * 8 % 2 ? C.mustard : '#e5a52a', { at: [x, 0, 0] }); for (const z of [-0.36, 0.36]) b.box(1.04, 0.03, 0.05, C.wood, { at: [0, 0.07, z] }); b.solids.push(...solid(1, 0.07, 1)); }, unit: true, fresh: [0.9, 1, 2.4], tints: [C.mustard] },
    water_tower: { r: 1.5, make(b) { // the landmark
      for (const x of [-0.85, 0.85]) for (const z of [-0.85, 0.85]) b.box(0.16, 2.5, 0.16, C.ink, { at: [x, 0, z], solid: true }); for (const s of [-0.85, 0.85]) b.box(2.35, 0.08, 0.08, C.ink, { at: [0, 1.15, s], lean: [0, 0] }).box(0.08, 0.08, 1.8, C.ink, { at: [s, 1.15, 0] }).box(0.07, 2.5, 0.07, C.ink, { at: [-0.85, 0.2, s], lean: [0, -0.75] }).box(0.07, 2.5, 0.07, C.ink, { at: [s, 0.2, -0.85], lean: [0.75, 0] });
      b.box(2.5, 0.14, 2.5, C.bark, { at: [0, 2.45, 0] }).post(1.2, 1.12, 2.1, C.teal, { at: [0, 2.6, 0], sides: 12 }).cone(1.4, 0.85, C.coral, { at: [0, 4.7, 0], sides: 12 }).ball(0.12, C.mustard, { at: [0, 5.6, 0] }); for (const y of [2.9, 3.6, 4.35]) b.post(1.22, 1.22, 0.08, C.mustard, { at: [0, y, 0], sides: 12 });
      for (const x of [-0.2, 0.2]) b.box(0.05, 4.4, 0.05, C.cream, { at: [x, 0, 1.3] }); for (let i = 0; i < 12; i++) b.box(0.4, 0.04, 0.05, C.cream, { at: [0, 0.3 + i * 0.35, 1.3] });
    } },
    stair_hut: { r: 1.45, label: 'stair hut', tints: ['#e9c4a0', '#c98a72', '#9a8f98'], make: (b) => b.box(1.9, 2.2, 2.2, 'tint', { solid: true }).box(2.15, 0.16, 2.45, '#5f6f86', { at: [0, 2.2, 0], lean: [0.09, 0] }).box(1.0, 1.95, 0.08, C.ink, { at: [0, 0, 1.1] }).box(0.85, 1.85, 0.08, C.teal, { at: [0, 0, 1.13] }).box(0.35, 0.4, 0.04, '#ffd27a', { at: [0, 1.25, 1.17], glow: 1 }).box(0.26, 0.16, 0.16, '#ffe3a4', { at: [0, 2.0, 1.18], glow: 1 }).box(0.06, 0.06, 0.06, C.mustard, { at: [0.3, 0.95, 1.2] }) },
    air_unit: { r: 0.65, label: 'air unit', tints: ['#c9c4bd', '#a8b0b4', C.sand], make: (b) => { b.box(1.05, 0.08, 0.75, C.ink, { solid: true }).box(1, 0.72, 0.7, 'tint', { at: [0, 0.08, 0], solid: true }).post(0.27, 0.27, 0.04, C.ink, { at: [-0.16, 0.44, 0.34], lean: [PI / 2, 0], sides: 10 }).post(0.08, 0.08, 0.06, C.stone, { at: [-0.16, 0.44, 0.35], lean: [PI / 2, 0], sides: 6 }); for (let i = 0; i < 4; i++) b.box(0.22, 0.03, 0.03, C.slate, { at: [0.32, 0.25 + i * 0.12, 0.36] }); } },
    pipe: { r: 0.3, make: (b) => b.post(0.14, 0.14, 0.85, C.stone, { sides: 7, solid: true }).post(0.24, 0.24, 0.05, C.slate, { at: [0, 0.95, 0], sides: 8 }).post(0.05, 0.05, 0.12, C.slate, { at: [0, 0.84, 0], sides: 4 }).post(0.08, 0.08, 0.5, '#b86a52', { at: [0.3, 0, 0.1], sides: 6 }) },
    antenna: { r: 0.35, make: (b) => { b.post(0.03, 0.02, 3, C.ink, { sides: 4, solid: true }); for (let i = 0; i < 4; i++) b.box(1.1 - i * 0.2, 0.03, 0.03, C.ink, { at: [0, 1.7 + i * 0.35, 0] }); b.box(0.03, 0.03, 0.7, C.ink, { at: [0, 2.4, 0] }).post(0.42, 0.1, 0.12, C.cream, { at: [0.12, 1.0, 0.1], lean: [-1.0, 0], sides: 9 }).box(0.09, 0.09, 0.09, C.coral, { at: [0, 3, 0], glow: 1 }); } },
    skylight: { r: 0.85, make: (b) => { b.box(1.3, 0.28, 1.1, C.ink, { solid: true }).roof(1.2, 0.36, 1.0, '#ffd27a', { at: [0, 0.28, 0], glow: 0.85 }); for (const z of [-0.5, 0, 0.5]) b.box(0.05, 0.4, 0.04, C.ink, { at: [0, 0.28, z] }).box(0.7, 0.05, 0.05, C.ink, { at: [-0.3, 0.44, z], lean: [0, 0.55] }).box(0.7, 0.05, 0.05, C.ink, { at: [0.3, 0.44, z], lean: [0, -0.55] }); } },
    washing_line: { r: 1.3, label: 'washing poles', make: (b) => { for (const x of [-1.5, 1.5]) b.post(0.13, 0.13, 0.12, C.slate, { at: [x, 0, 0], sides: 6, solid: true }).box(0.06, 1.85, 0.06, C.ink, { at: [x, 0, 0], solid: true }).box(0.06, 0.05, 0.7, C.ink, { at: [x, 1.8, 0] }); b.box(3, 0.02, 0.02, C.cream, { at: [0, 1.83, -0.3] }).box(3, 0.02, 0.02, C.cream, { at: [0, 1.83, 0.3] }); } },
    washing: { hand: false, r: 0, block: false, shadow: true, stage: 'small', variants: 3, make(b, d, v) { let x = -1.3; for (let i = 0; i < 4; i++) { const w = d.range(i, 0.42, 0.7), h = d.range(i + 9, 0.55, 1.05), c = [C.cream, C.coral, C.white, C.teal, C.mustard, C.aqua, '#e79a78'][(i * 3 + v * 2) % 7]; b.box(w, h, 0.02, c, { at: [x + w / 2, -h, 0] }); if ((i + v) % 3 === 0) b.box(0.2, 0.22, 0.02, c, { at: [x - 0.05, -0.24, 0], lean: [0, -0.4] }).box(0.2, 0.22, 0.02, c, { at: [x + w + 0.05, -0.24, 0], lean: [0, 0.4] }); x += w + 0.12; } }, move: (t, o, m) => { m.tip = 0.16 + 0.2 * sin(t * 1.7 + o.x) + 0.1 * sin(t * 3.9 + o.z * 3); } },       // hangs from the line and blows about it
    planter: { r: 0.55, stage: 'small', shadow: true, variants: 2, tints: ['#4f8a55', '#6f8f4a', C.pine], make: (b, d) => { b.box(1.0, 0.36, 0.42, '#b86a52', { solid: true }).box(0.92, 0.02, 0.34, C.bark, { at: [0, 0.35, 0] }); for (let i = 0; i < 5; i++) b.ball(d.range(i, 0.13, 0.22), 'tint', { at: [-0.38 + i * 0.19, 0.47 + 0.08 * (i % 2), 0], rough: 0.15, sway: 0.1 }); for (let i = 0; i < 3; i++) b.ball(0.06, i % 2 ? C.mustard : C.coral, { at: [-0.3 + i * 0.3, 0.68, 0.08] }); } },
    palm_pot: { r: 0.35, stage: 'small', shadow: true, label: 'potted palm', tints: [C.pine, '#6f9f4f'], make: (b, d) => { b.post(0.17, 0.23, 0.36, C.teal, { sides: 7, solid: true }).post(0.04, 0.03, 0.6, C.bark, { at: [0, 0.34, 0], sides: 4 }); for (let i = 0; i < 7; i++) b.sheet(0.17, d.range(i, 0.6, 0.85), 'tint', { at: [0, 0.9, 0], turn: i * 0.9, lean: [1.0, 0], tip: 0.1, sway: 0.15 }); } },
    deck_chair: { r: 0.65, stage: 'small', shadow: true, tints: [C.coral, C.teal, C.mustard], make: (b) => b.box(0.55, 0.05, 0.8, 'tint', { at: [0, 0.28, 0.2], lean: [-0.12, 0], solid: true }).box(0.55, 0.75, 0.05, 'tint', { at: [0, 0.27, -0.18], lean: [-0.5, 0] }).box(0.05, 0.32, 0.05, C.wood, { at: [-0.27, 0, 0.5] }).box(0.05, 0.32, 0.05, C.wood, { at: [0.27, 0, 0.5] }).box(0.05, 0.3, 0.05, C.wood, { at: [-0.27, 0, -0.15] }).box(0.05, 0.3, 0.05, C.wood, { at: [0.27, 0, -0.15] }) },
    parasol: { r: 0.5, tints: [C.coral, C.mustard, C.cream], make: (b) => b.post(0.2, 0.18, 0.1, C.slate, { sides: 7, solid: true }).post(0.03, 0.03, 2.2, C.bark, { sides: 4, solid: true }).cone(1.15, 0.45, 'tint', { at: [0, 1.95, 0], sides: 8, sway: 0.05 }) },
    tower: { hand: false, r: 0, stage: 'big', shadow: false, block: false, variants: 4, tints: ['#7f6478', '#8f6a74', '#6f6480', '#9a7074'], make(b, d, v) { const h = [17, 21, 14, 25][v], w = [6, 5, 8, 4.5][v]; b.box(w, h, 5, 'tint'); if (v === 3) b.cone(1.6, 3, 'tint', { at: [0, h, 0], sides: 4 }); if (v === 1) b.box(w * 0.6, 1.8, 3, 'tint', { at: [0, h, 0] }); for (let i = 0; i < 4; i++) for (let k = 0; k * 1.7 < h - 5; k++) if (d(i * 30 + k) < 0.5) b.sheet(0.6, 0.85, d(i * 30 + k + 200) < 0.75 ? '#ffd27a' : '#ffb765', { at: [(i - 1.5) * w / 4.6, h - 2 - k * 1.7, 2.55], glow: 0.9 }); } },
  },

  pieces(p, put) {
    const { rooms, links, first, last, spot, start } = p.plan, { hard } = p;
    for (const r of rooms) r.taken = [];                      // (after a hand edit the pieces are worked out again, the plan is not)
    // the water tower gets the first free spot, looking from the back
    let tank = null, tall = null; for (const r of [...rooms].sort((a, b) => b.z + b.x * 0.3 - a.z - a.x * 0.3)) if (r !== first && (tank = spot(r, 'tank', 1.55))) { tall = r; break; }
    for (const r of rooms) {
      const { x0, x1, z0, z1 } = r.cut, w = x1 - x0, l = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, d = p.dice('face', r.id);
      put('body/' + r.id, 'house', { x, z, y: r.y - DEEP - 0.3, s: [w - 0.2, DEEP, l - 0.2], colour: FACE[r.tone] }); put('top/' + r.id, 'roof_top', { x, z, y: r.y - 0.3, s: [w, 0.3, l], colour: ROOF[r.tone] });
      put('patch/' + r.id, 'mat', { x: x + d.range(0, -0.1, 0.1) * w, z: z + d.range(1, -0.1, 0.1) * l, y: r.y, s: [w * 0.55, 0.006, l * 0.45], colour: '#a9705c', need: 0.2 });
      // a low wall round the edge, open where a plank arrives. Higher on difficult ground
      const high = lerp(r.wall, r.wall + 0.3, hard), T = 0.2, gaps = (at, from, u) => r.doors.filter(([q, e]) => q.u === u && abs((u === 'x' ? e[0] : e[1]) - at) < 0.01).map(([, e]) => ({ at: (u === 'x' ? e[1] : e[0]) - from, wide: 1.5, from: 0, to: 0 }));
      const side = (id, a, b, c, e, g) => { wall(put, `edge/${r.id}/${id}`, { x0: a, z0: b, x1: c, z1: e, y: r.y, high, thick: T, colour: FACE[r.tone], kind: 'box', gaps: g.map((k) => ({ ...k, to: high + 1 })) }); };
      side('w', x0 + T / 2, z0, x0 + T / 2, z1, gaps(x0, z0, 'x')); side('e', x1 - T / 2, z0, x1 - T / 2, z1, gaps(x1, z0, 'x')); side('s', x0 + T, z0 + T / 2, x1 - T, z0 + T / 2, gaps(z0, x0 + T, 'z')); side('n', x0 + T, z1 - T / 2, x1 - T, z1 - T / 2, gaps(z1, x0 + T, 'z'));
      // windows on the two sides the camera sees first
      const nx = max(2, round(w / 2)), nz = max(2, round(l / 2)); for (let f = 0; f < 3; f++) { for (let i = 0; i < nx; i++) put(`win/${r.id}/s/${f}/${i}`, 'window', { x: x0 + (i + 0.5) * w / nx, z: z0 + 0.1, y: r.y - 2.4 - f * 2.3, turn: PI, need: f * 0.12 }); for (let i = 0; i < nz; i++) put(`win/${r.id}/w/${f}/${i}`, 'window', { x: x0 + 0.1, z: z0 + (i + 0.5) * l / nz, y: r.y - 2.4 - f * 2.3, turn: -PI / 2, need: f * 0.12 }); }
      // what stands on it. The place is taken even while the thing is not shown yet, so that nothing jumps
      const add = (kind, rad, need, more = {}, name = kind) => { const s = spot(r, name, rad); if (s) put(`${name}/${r.id}`, kind, { x: s.x, z: s.z, y: r.y, turn: round(s.d(90) * 4) * PI / 2, need, ...more }); return s; }, luck = (n) => d(20 + n);
      if (r === tall) put('water_tower', 'water_tower', { x: tank.x, z: tank.z, y: r.y, turn: 0 });
      if (r !== tall) add('stair_hut', 1.4, r === first ? 0 : luck(0) * 0.35, { turn: d.pick(3, [PI, -PI / 2]) });
      const s = r !== tall ? spot(r, 'line', 1.7, 0.25) : null; add('air_unit', 0.7, luck(1) * 0.6);
      if (s) { const t = -0.3 + 0.6 * d(4), need = r === last ? 0 : luck(3) * 0.75; put('line/' + r.id, 'washing_line', { x: s.x, z: s.z, y: r.y, turn: t, need }); for (const k of [-1, 1]) put(`washing/${r.id}/${k}`, 'washing', { x: s.x + k * 0.3 * sin(t), z: s.z + k * 0.3 * cos(t), y: r.y + 1.83, turn: t, need: max(need, k > 0 ? 0.5 : 0) }); }
      add('skylight', 0.85, luck(4) * 0.7); add('planter', 0.6, 0.05 + luck(5) * 0.7); add('pipe', 0.35, luck(6) * 0.8); add('antenna', 0.4, 0.1 + luck(7) * 0.8); const c = add('deck_chair', 0.6, 0.15 + luck(8) * 0.7, { turn: PI + d(5) }); if (c) { const q = spot(r, 'shade', 0.35); if (q) put('parasol/' + r.id, 'parasol', { x: q.x, z: q.z, y: r.y, need: 0.2 + luck(8) * 0.7 }); }
      add('palm_pot', 0.35, 0.2 + luck(9) * 0.7); add('planter', 0.6, 0.35 + luck(10) * 0.6, {}, 'planter2'); add('air_unit', 0.7, 0.4 + luck(11) * 0.6, {}, 'unit2'); add('crate', 0.4, 0.1 + luck(12) * 0.8); add('palm_pot', 0.35, 0.5 + luck(13) * 0.5, {}, 'palm2'); add('skylight', 0.85, 0.4 + luck(16) * 0.5, {}, 'sky2'); add('planter', 0.6, 0.6 + luck(17) * 0.4, {}, 'planter3');
      // a loose piece of wall to vault, 0.45 to 0.9 m
      const v = spot(r, 'low', 1.05); if (v) put('low/' + r.id, 'box', { x: v.x, z: v.z, y: r.y, turn: luck(14) < 0.5 ? 0 : PI / 2, s: [2, lerp(0.45, 0.9, hard), 0.3], colour: C.cream, need: 0.1 + 0.6 * luck(15) });
    }
    // planks: they lie on both roofs and lean when the roofs differ in height. Narrower on difficult ground
    for (const l of links) if (l.on) { const [ax, az] = l.p1, [bx, bz] = l.p2, long = hypot(bx - ax, bz - az), rise = l.B.y - l.A.y, wide = lerp(1.0, 0.5, hard); put('plank/' + l.id, 'plank', { x: (ax + bx) / 2, z: (az + bz) / 2, y: (l.A.y + l.B.y) / 2 + 0.005, turn: l.u === 'x' ? PI / 2 : 0, lean: [-Math.atan2(rise, long), 0], s: [wide, 1, hypot(long, rise) + 0.9] }); }
    // the city: haze between the houses, a dark street far below, towers with lit windows all round
    put('street', 'house', { x: 0, z: 0, y: -DEEP - 0.6, s: [130, 0.2, 130], colour: '#5a4458' }); [-3.4, -5.6, -7.8, -9.6].forEach((y, i) => put('haze/' + i, 'haze', { x: 0, z: 0, y, s: [150 + i, 0.02, 150 + i], colour: HAZE }));
    for (let i = 0; i < 30; i++) { const d = p.dice('tower', i), a = i / 30 * 2 * PI + d.range(0, -0.08, 0.08), r = d.range(1, 27, 46), front = cos(a) < -0.2 || sin(a) < -0.75; put('tower/' + i, 'tower', { x: r * sin(a), z: r * cos(a), y: front ? -23 - 4 * d(2) : -14 - 5 * d(2), turn: a + PI + d.range(3, -0.25, 0.25), need: i % 3 ? 0 : 0.3 }); }
  },
};

/** a plain solid box w × h × d, for a collider that is simpler than the picture */
function solid(w, h, d) { const c = (a, b, e) => [a * w / 2, b * h, e * d / 2], Q = [[[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]]]; return [{ type: 'box', half: [w / 2, h / 2, d / 2], at: [0, h / 2, 0], q: [0, 0, 0, 1], straight: true, hull: Q.flatMap(([a, b, e, f]) => [a, b, e, a, e, f].flatMap((k) => c(...k))) }]; }
