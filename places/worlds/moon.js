// Moon base: craters pressed into pale dust, domes joined by tubes, a black sky with the Earth in it. He walks in through the airlock.
// The craters are a fixed list; the difficulty slider uncovers them one by one and makes them deeper. Gravity stays as on Earth: his balance is made for it.
import { C, line, hypot, lerp, step, clamp, abs, max, min, sin, cos, atan2, floor, PI, TAU, deg } from '../kit.js';

const BIG = 3.4, SMALL = 2.5, SHELL = '#f4efe6', SHELL2 = '#ddd8d2', FOIL = '#d9a03f', STEEL = '#8b8f9c', DARK = '#3a3a48';
const bar = (b, A, B, w, colour, o = {}) => { const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], l = hypot(x, y, z); return b.box(w, l, w, colour, { at: A, turn: atan2(x, z), lean: [Math.acos(y / l), 0], ...o }); };
/** A dome from twelve segments, seen and touched from both sides, with a doorway to each side. high: where the first ring ends (degrees) */
const shell = (b, R, rings, lit) => {
  const P = (e, a, r = R) => [r * cos(e * deg) * sin(a), r * sin(e * deg), r * cos(e * deg) * cos(a)], w = TAU / 12;
  for (let k = 0; k < 12; k++) for (let i = 0; i < rings.length - 1; i++) {
    if (i === 0 && k % 3 === 0) continue; const a = (k - 0.5) * w, e = (k + 0.5) * w, [lo, hi] = [rings[i], rings[i + 1]], A = P(lo, a), B = P(lo, e), D = P(hi, e), E = P(hi, a), last = hi >= 90, glass = i === 1 && lit.includes(k);
    b.tris((last ? [A, B, D] : [A, B, D, A, D, E]).flat(), glass ? '#ffdf9e' : (k + i) % 2 ? SHELL : SHELL2, { solid: true, glow: glass ? 0.5 : 0 }); b.tris((last ? [B, A, D] : [B, A, D, D, A, E]).flat(), glass ? '#ffdf9e' : '#aeb7c4', { glow: glass ? 0.6 : 0.12 });
  }
  for (let k = 0; k < 12; k++) { const a = (k - 0.5) * w; for (let i = 0; i < rings.length - 2; i++) bar(b, P(rings[i], a, R + 0.02), P(rings[i + 1], a, R + 0.02), 0.09, STEEL); if (k % 3) { const m = k * w; b.box(2 * R * sin(w / 2) + 0.1, 0.32, 0.26, C.coral, { at: [R * cos(w / 2) * sin(m), 0, R * cos(w / 2) * cos(m)], turn: m }); } }
  b.post(R * 0.985, R * 0.985, 0.02, '#77808f', { sides: 12, turn: w / 2 }).post(0.35, 0.25, 0.3, C.coral, { at: [0, R - 0.03, 0], sides: 8 }).box(0.14, 0.14, 0.14, '#ff7a5c', { at: [0, R + 0.27, 0], glow: 1 });
};

export default {
  id: 'moon', version: 1, start: [0, -12, 0], camera: { dist: 31, pitch: 0.31, yaw: 3.32, x: 0, y: 2.6, z: 0 }, portrait: { dist: 27, pitch: 0.24, yaw: 3.3 },
  route: (p) => p.plan.route,

  plan(p) {
    const d = p.dice('base'), side = d(0) < 0.5 ? -1 : 1, pads = d(9) < 0.5 ? side : -side, x = d.range(1, -1.3, 1.3), z = 6.6, gap = 2.1, far = BIG + SMALL + gap;
    // four domes on a cross, so that every tube is straight. The first always stands
    const domes = [{ id: 'a', x, z, r: BIG, need: 0 }, { id: 'b', x: x + side * far, z, r: SMALL, need: 0.25 }, { id: 'c', x: x - side * far, z, r: SMALL, need: 0.52 }, { id: 'd', x: x + side * far, z: z - 2 * SMALL - gap, r: SMALL, need: 0.78 }];
    const [a, b, c, e] = domes, tube = (id, m, n, need) => ({ id, m, n, need, turn: atan2(n.x - m.x, n.z - m.z), from: m.r * 0.9, to: hypot(n.x - m.x, n.z - m.z) - n.r * 0.88 }), door = { x, z: z - BIG - 3.1, r: 0 };
    const tubes = [{ id: 'in', m: a, n: door, need: 0, turn: PI, from: BIG * 0.9, to: BIG + 3.1 }, tube('ab', a, b, b.need), tube('ac', a, c, c.need), tube('bd', b, e, e.need)];
    const lander = { x: pads * d.range(3, 7.6, 9), z: d.range(4, -8.2, -6.6) }, solar = { x: -pads * d.range(5, 8.4, 9.2), z: -8.6 }, dish = { x: -side * d.range(6, 7.4, 8.6), z: d.range(7, -1.2, 0) };
    const path = line([[0, -16], [0, -12], [d.range(8, -1.6, 1.6), -7.5], [x, -3.6], [x, z - BIG - 3.1], [x, z]]), wheels = line([[side * 26, -2], [side * 15, -4.6], [side * 6, -5.2], [side * 2, -8.6], [-side * 4, -10.2], [-side * 14, -12], [-side * 26, -9]]);
    const craters = []; for (let i = 0; i < 25; i++) { const q = p.dice('crater', i); let best = null, room = -9; for (let k = 0; k < 8; k++) { const cx = q.range(k * 2, -14, 14), cz = q.range(k * 2 + 1, -14.5, 13), g = Math.min(...craters.map((o) => hypot(o.x - cx, o.z - cz) - o.r), 6) + (i < 2 ? step(3, 6, path.near(cx, cz).d) * 6 : 0); if (g > room) { room = g; best = { x: cx, z: cz }; } } craters.push({ ...best, r: q.range(20, 1, 1.5) * (i % 5 === 0 ? 2.1 : i % 5 === 1 ? 1.5 : 1.05), i }); }
    return { side, pads, domes, tubes, lander, solar, dish, path, wheels, craters, x, z, door, bumps: p.hills('dust'), far: p.hills('far'), many: 2 + 23 * p.hard, route: [[path.at(0.33).x, path.at(0.33).z], [path.at(0.5).x, path.at(0.5).z], [x, door.z - 1.1], [x, door.z + 1], [x, z - BIG + 0.4], [x, z - 1.7]] };
  },

  ground: {
    paints: [{ name: 'dust', colour: '#bdb6b2', vary: 0.045 }, { name: 'dark dust', colour: '#9d9699', vary: 0.05 }, { name: 'bright rim', colour: '#d6cfc9', vary: 0.04 }],
    height(x, z, p) {
      const L = p.plan, { hard } = p, r = max(abs(x), abs(z)); let h = L.bumps(x / 6, z / 6) * lerp(0.03, 0.13, hard);
      if (r < 17) { const deep = lerp(0.07, 0.4, hard); for (const c of L.craters) { const grown = clamp(L.many - c.i); if (!grown) continue; const q = hypot(x - c.x, z - c.z) / c.r; if (q < 1.6) h += grown * bowl(q, min(deep, 0.14 * c.r)); } h *= clamp(built(x, z, L) / 1.4); }
      else { const i = p.cells('far craters')(x / 13, z / 13), q = hypot(i.x - x / 13, i.z - z / 13) / 0.42; h += step(17, 24, r) * bowl(q, 1.3); }        // the land outside has its own, bigger ones
      const l = hypot(x, z); return h + step(20, 62, l) * (1.3 + 3 * abs(L.far(x / 22, z / 22))) * (1 - 0.45 * step(70, 150, l));
    },
    paint(x, z, h, slope, p) {
      const L = p.plan;
      for (const c of L.craters) { if (L.many <= c.i) break; const q = hypot(x - c.x, z - c.z) / c.r; if (q < 0.72) return built(x, z, L) > 0.7 ? 'dark dust' : 'dust'; if (q < 1.25 && q > 0.95 && built(x, z, L) > 0.7) return 'bright rim'; }
      return L.bumps(x / 4 + 20, z / 4) > 0.45 ? 'dark dust' : 'dust';
    },
    far: (x, z, h, p) => (p.plan.bumps(x / 12, z / 12) > 0.3 ? 'dark dust' : 'dust'),
  },

  light: (p) => ({ sky: ['#0d0c14', '#100f19', '#12111d', '#0b0a12'], hemi: ['#969dc4', '#6a6370', 1.4], sun: ['#fffaf0', 4.1, 236, 31], fog: ['#0d0c14', 170, 900], stars: 1,
    lamps: [{ x: p.plan.x, y: 2.3, z: p.plan.z, colour: '#ffcf8a', power: 20, range: 9 }, ...(p.rich >= 0.25 ? [{ x: p.plan.domes[1].x, y: 1.8, z: p.plan.z, colour: '#b8f0c8', power: 12, range: 6 }] : [])] }),

  kinds: {
    dome: { r: BIG, make: (b) => shell(b, BIG, [0, 41, 64, 82, 90], [1, 2, 4, 5, 7, 8, 10, 11]) },
    small_dome: { r: SMALL, make: (b) => shell(b, SMALL, [0, 60, 78, 90], [2, 5, 8, 11]) },
    tube: { unit: true, r: 1, fresh: [1, 1, 3], label: 'corridor', tints: [SHELL], make(b) { // 1.7 m wide and 2.2 m high inside; stretched along z
      b.box(2, 0.03, 1, '#77808f'); for (const s of [-1, 1]) { b.box(0.12, 1.55, 1, 'tint', { at: [s * 0.94, 0, 0], solid: true }).box(0.13, 0.3, 0.9, '#ffdf9e', { at: [s * 0.95, 1.1, 0], glow: 0.7 }).box(0.14, 0.24, 1, C.coral, { at: [s * 0.95, 0, 0] }).box(0.12, 0.92, 1, SHELL2, { at: [s * 0.95, 1.5, 0], lean: [0, s * 0.82], solid: true }); for (const z of [-0.33, 0, 0.33]) b.box(0.2, 1.6, 0.035, STEEL, { at: [s * 0.95, 0, z] }).box(0.18, 0.95, 0.035, STEEL, { at: [s * 0.97, 1.52, z], lean: [0, s * 0.82] }); } b.box(0.72, 0.12, 1, 'tint', { at: [0, 2.1, 0], solid: true });
    } },
    airlock: { r: 0, block: false, label: 'airlock frame', stage: 'big', make(b) { for (const s of [-1, 1]) b.box(0.3, 2.25, 0.34, C.mustard, { at: [s * 0.94, 0, 0], solid: true }).box(0.1, 0.5, 0.36, C.ink, { at: [s * 0.94, 1.3, 0] }).box(0.12, 0.12, 0.4, s > 0 ? '#8ff0b4' : '#ff7a5c', { at: [s * 0.94, 1.0, 0], glow: 1 }); b.box(2.2, 0.35, 0.36, C.mustard, { at: [0, 2.1, 0], solid: true }); for (let i = 0; i < 5; i++) b.box(0.2, 0.2, 0.38, C.ink, { at: [-0.8 + i * 0.4, 2.18, 0], lean: [0, 0.5] }); } },
    hatch: { r: 0.6, make: (b) => b.box(1.8, 2.15, 0.5, SHELL2, { solid: true, top: [0.92, 0.8] }).box(1.3, 1.8, 0.08, STEEL, { at: [0, 0.12, 0.24] }).post(0.24, 0.24, 0.06, C.coral, { at: [0, 1.1, 0.27], lean: [PI / 2, 0], sides: 8 }).box(1.35, 0.12, 0.1, C.coral, { at: [0, 0.3, 0.25] }) },
    // ── outside ──
    lander: { r: 2, make(b) {
      b.post(1.25, 1.25, 1.05, FOIL, { at: [0, 1.0, 0], sides: 8, solid: true }).post(1.3, 1.3, 0.1, C.ink, { at: [0, 1.5, 0], sides: 8 }).post(0.95, 0.75, 1.15, SHELL, { at: [0, 2.05, 0], sides: 8, solid: true }).post(0.76, 0.3, 0.45, SHELL2, { at: [0, 3.2, 0], sides: 8 }).box(0.6, 0.45, 0.1, '#ffdf9e', { at: [0, 2.45, 0.83], glow: 0.7, lean: [-0.15, 0] }).box(1.1, 0.16, 0.1, C.coral, { at: [0, 2.15, 0.87] }).post(0.5, 0.3, 0.5, DARK, { at: [0, 0.52, 0], sides: 8 }).box(0.04, 1.1, 0.04, STEEL, { at: [0.3, 3.5, 0] }).ball(0.1, C.coral, { at: [0.3, 4.65, 0], glow: 0.8 });
      for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, s = sin(a), c = cos(a); bar(b, [s * 1.1, 1.8, c * 1.1], [s * 2.1, 0.1, c * 2.1], 0.11, FOIL, { solid: true }); bar(b, [s * 1.1, 1.05, c * 1.1], [s * 1.75, 0.7, c * 1.75], 0.07, STEEL); b.post(0.32, 0.26, 0.1, STEEL, { at: [s * 2.1, 0, c * 2.1], sides: 8 }); }
      for (const x of [-0.22, 0.22]) bar(b, [x, 0, 1.8], [x, 1.9, 1.25], 0.05, STEEL); for (let i = 0; i < 5; i++) b.box(0.46, 0.04, 0.06, STEEL, { at: [0, 0.3 + i * 0.32, 1.72 - i * 0.092] });
    } },
    landing_pad: { r: 0, block: false, stage: 'paths', shadow: false, make: (b) => { b.post(2.75, 2.65, 0.05, '#565a69', { sides: 16, solid: true }).post(2.4, 2.4, 0.012, C.mustard, { at: [0, 0.05, 0], sides: 16 }).post(2.15, 2.15, 0.03, '#666a79', { at: [0, 0.05, 0], sides: 16 }); for (let i = 0; i < 8; i++) b.box(0.14, 0.1, 0.14, '#ffb35c', { at: [2.58 * sin(i * PI / 4 + 0.2), 0.05, 2.58 * cos(i * PI / 4 + 0.2)], glow: 1 }); } },
    rover: { r: 1.5, make(b) { b.box(1.5, 0.22, 2.5, SHELL, { at: [0, 0.55, 0], solid: true }).box(1.3, 0.25, 0.7, C.coral, { at: [0, 0.77, -0.8] }).box(1.4, 0.35, 0.08, STEEL, { at: [0, 0.77, 1.15], lean: [-0.3, 0] }); for (const x of [-0.36, 0.36]) b.box(0.55, 0.12, 0.5, C.teal, { at: [x, 0.77, 0.1], solid: true }).box(0.55, 0.55, 0.1, C.teal, { at: [x, 0.85, -0.18], lean: [-0.15, 0] }); for (const x of [-0.88, 0.88]) for (const z of [-0.85, 0.85]) b.post(0.42, 0.42, 0.3, DARK, { at: [x + 0.15, 0.42, z], lean: [0, PI / 2], sides: 10, solid: true }).post(0.2, 0.2, 0.32, STEEL, { at: [x + 0.16, 0.42, z], lean: [0, PI / 2], sides: 8 }).box(0.36, 0.06, 0.9, C.mustard, { at: [x, 0.88, z] }); b.box(0.04, 1.4, 0.04, STEEL, { at: [0.6, 0.8, -1.05] }).post(0.05, 0.42, 0.18, SHELL, { at: [0.6, 2.1, -1.05], lean: [0.7, 0], sides: 8 }).box(0.16, 0.12, 0.08, '#ffdf9e', { at: [-0.5, 0.6, 1.26], glow: 1 }).box(0.16, 0.12, 0.08, '#ffdf9e', { at: [0.5, 0.6, 1.26], glow: 1 }); } },
    solar_panel: { r: 1.2, make: (b) => { b.box(0.12, 1.1, 0.12, STEEL, { solid: true }).box(0.7, 0.08, 0.7, STEEL); const o = (y, z, w, h, c, g = 0) => b.box(w, h, 0.06, c, { at: [0, 1.15 + y * cos(0.75) - z * sin(0.75) - 0.55, -y * sin(0.75) + 0.45 + z], lean: [-0.75, 0], solid: !g && w > 2, glow: g }); o(0, 0, 2.3, 1.45, SHELL); for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { const y = 0.08 + k * 0.68, s = sin(0.75), c = cos(0.75); b.box(0.5, 0.62, 0.03, i + k & 1 ? '#2a5a86' : '#234a74', { at: [-0.81 + i * 0.54, 1.15 + y * c - 0.55 + 0.045 * s, -y * s + 0.45 + 0.045 * c], lean: [-0.75, 0], glow: 0.15 }); } } },
    mast: { r: 0.9, label: 'antenna mast', make(b) { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, s = sin(a) * 0.75, c = cos(a) * 0.75, e = a + TAU / 3; bar(b, [s, 0, c], [s * 0.2, 4.2, c * 0.2], 0.09, STEEL, { solid: true }); for (let k = 0; k < 3; k++) { const f = 1 - k * 0.27, g = 1 - (k + 1) * 0.27; bar(b, [s * f, k * 1.42, c * f], [sin(e) * 0.75 * g, (k + 1) * 1.42, cos(e) * 0.75 * g], 0.05, C.coral); } } b.post(0.22, 0.22, 0.3, C.ink, { at: [0, 4.1, 0], sides: 8 }); } },
    dish: { r: 0, block: false, shadow: false, stage: 'big', label: 'turning dish', move: (t, o, m) => { m.turn = 1.1 * sin(t * 0.22); }, make(b) { b.box(0.16, 0.5, 0.16, STEEL).post(0.25, 1.35, 0.5, SHELL, { at: [0, 0.6, 0.1], lean: [0.95, 0], sides: 12 }).post(1.2, 1.2, 0.02, '#b7bccb', { at: [0, 0.895, 0.51], lean: [0.95, 0], sides: 12 }); bar(b, [0, 0.9, 0.5], [0, 1.5, 1.35], 0.05, C.ink); b.box(0.18, 0.18, 0.18, C.coral, { at: [0, 1.45, 1.35], glow: 0.7 }); } },
    flag: { r: 0.2, stage: 'small', shadow: true, tints: [C.coral, C.teal], make: (b) => b.post(0.03, 0.03, 2, SHELL, { sides: 5, solid: true }).box(0.9, 0.03, 0.03, SHELL, { at: [0.45, 1.94, 0] }).box(0.86, 0.56, 0.025, 'tint', { at: [0.46, 1.38, 0] }).box(0.3, 0.2, 0.035, C.cream, { at: [0.46, 1.56, 0] }) },
    supply: { r: 0.8, label: 'supply box', tints: [SHELL2, C.teal, '#c9c3bd'], make: (b) => b.box(1.3, 0.6, 0.9, 'tint', { solid: true }).box(1.36, 0.1, 0.2, C.ink, { at: [0, 0.25, 0] }).box(0.12, 0.62, 0.94, C.coral, { at: [-0.4, 0, 0] }).box(0.12, 0.62, 0.94, C.coral, { at: [0.4, 0, 0] }) },
    boulder: { r: 0.6, variants: 3, tints: ['#a69fa0', '#c2bbb6', '#8d878d'], label: 'moon rock', make: (b, d) => b.ball(0.55, 'tint', { at: [0, 0.16, 0], squash: [1.15, d.range(1, 0.6, 0.95), 0.9], rough: 0.26, solid: true }).ball(0.24, 'tint', { at: [0.5, 0.06, 0.25], rough: 0.3 }) },
    stone: { r: 0.2, stage: 'small', shadow: true, loose: 2.5, variants: 2, tints: ['#a69fa0', '#8d878d', '#c2bbb6'], label: 'loose stone', make: (b, d) => b.ball(0.17, 'tint', { at: [0, 0.12, 0], squash: [1.2, 0.8, 1], rough: 0.25, solid: true }) },
    pebble: { r: 0, stage: 'small', tints: ['#a69fa0', '#8d878d', '#cfc8c2'], make: (b, d) => { for (let i = 0; i < 3; i++) b.ball(d.range(i, 0.03, 0.08), 'tint', { at: [d.range(i + 4, -0.25, 0.25), 0.02, d.range(i + 8, -0.25, 0.25)], rough: 0.2 }); } },
    // ── inside ──
    planet_table: { r: 0.6, label: 'table with a globe', make: (b) => b.post(0.28, 0.2, 0.62, STEEL, { sides: 8, solid: true }).post(0.62, 0.62, 0.08, SHELL, { at: [0, 0.62, 0], sides: 10, solid: true }).post(0.4, 0.4, 0.02, '#7fe0d8', { at: [0, 0.7, 0], sides: 10, glow: 0.8 }).ball(0.24, '#4fa3c7', { at: [0, 1.08, 0], detail: 1, glow: 0.7 }) },
    console: { r: 0.7, label: 'control desk', make: (b) => b.box(1.2, 0.75, 0.45, SHELL2, { solid: true }).box(1.2, 0.08, 0.6, STEEL, { at: [0, 0.75, 0.05] }).box(1.1, 0.55, 0.06, DARK, { at: [0, 0.9, -0.12], lean: [-0.15, 0] }).box(0.46, 0.4, 0.03, '#7fe0d8', { at: [-0.26, 0.97, -0.09], lean: [-0.15, 0], glow: 0.9 }).box(0.46, 0.4, 0.03, '#ffb070', { at: [0.26, 0.97, -0.09], lean: [-0.15, 0], glow: 0.8 }) },
    garden: { r: 0.7, label: 'plant tray', make: (b, d) => { b.box(1.3, 0.45, 0.55, SHELL2, { solid: true }).box(1.2, 0.03, 0.45, '#5a4038', { at: [0, 0.45, 0] }).box(1.3, 0.05, 0.12, '#d6ffd0', { at: [0, 1.35, -0.2], glow: 1 }).box(0.05, 1.35, 0.05, STEEL, { at: [-0.62, 0, -0.22] }).box(0.05, 1.35, 0.05, STEEL, { at: [0.62, 0, -0.22] }); for (let i = 0; i < 7; i++) b.sheet(0.17, d.range(i, 0.25, 0.5), i % 2 ? '#6fb35c' : '#4f9a5e', { at: [-0.5 + i * 0.165, 0.46, d.range(i + 9, -0.1, 0.1)], turn: i, lean: [0.25, 0], tip: 0.2 }); for (const x of [-0.3, 0.25]) b.ball(0.06, C.coral, { at: [x, 0.7, 0.05] }); } },
    bunk: { r: 1, label: 'bunk', tints: [C.teal, C.coral], make: (b) => b.box(0.85, 0.35, 1.9, SHELL2, { solid: true }).box(0.78, 0.12, 1.8, 'tint', { at: [0, 0.35, 0] }).box(0.6, 0.1, 0.35, C.white, { at: [0, 0.46, -0.68] }) },
    // ── the Earth: a shining ball, and a black one in front of it for its night side ──
    earth: { r: 0, block: false, shadow: false, hand: false, stage: 'light', make(b, d) {
      b.ball(1, '#4c9ccf', { detail: 1, glow: 1 }); for (const [x, y, z, r, s, c] of [[-0.35, 0.3, -0.78, 0.36, [1.2, 0.9, 0.5], '#8fc07a'], [0.05, -0.25, -0.85, 0.34, [0.8, 1.3, 0.5], '#b5b46a'], [-0.62, -0.32, -0.6, 0.3, [1, 0.7, 0.7], '#8fc07a'], [0.4, 0.45, -0.7, 0.26, [1.3, 0.7, 0.5], '#a5bd72'], [0, 0.93, -0.12, 0.34, [1.3, 0.3, 1.2], '#f7fbfb'], [0, -0.93, -0.12, 0.34, [1.3, 0.3, 1.2], '#f7fbfb'], [-0.2, 0.03, -0.97, 0.28, [1.9, 0.22, 0.3], '#eef8fa'], [-0.5, 0.62, -0.62, 0.22, [1.7, 0.3, 0.5], '#eef8fa'], [0.35, -0.55, -0.78, 0.24, [1.7, 0.28, 0.4], '#eef8fa']]) b.ball(r, c, { at: [x, y, z], squash: s, glow: 1, detail: 1 });
      b.ball(1.12, '#0d0c14', { at: [0.95, -0.3, -0.3], detail: 1, glow: 1 });
    } },
  },

  scatter: [
    { kind: 'boulder', step: 3, min: 0.08, most: 0.5, size: [0.5, 1.5], sink: 0.1, where: (x, z, p) => (built(x, z, p.plan) > 1 && p.plan.path.near(x, z).d > 1.7 ? 1 : 0) },
    { kind: 'boulder', name: 'far', reach: 60, step: 7, min: 0.4, most: 0.6, size: [1, 3.4], sink: 0.15, where: (x, z) => (hypot(x, z) > 22 ? 1 : 0) },
    { kind: 'stone', step: 1.9, min: 0.03, most: 0.4, size: [0.7, 1.4], where: (x, z, p) => (built(x, z, p.plan) > 0.5 && p.plan.path.near(x, z).d > lerp(1.1, 0.7, p.hard) ? lerp(0.5, 1, p.hard) : 0) },
    { kind: 'pebble', step: 1.1, min: 0.1, most: 0.6, size: [0.7, 1.6], where: (x, z, p) => (built(x, z, p.plan) > 0.2 ? 1 : 0) },
  ],

  pieces(p, put) {
    const { side, pads, domes, tubes, lander, solar, dish, path, wheels, door, x, z } = p.plan, { rich, hard } = p, sill = lerp(0.1, 0.15, hard);
    for (const o of domes) {
      put('dome/' + o.id, o.r === BIG ? 'dome' : 'small_dome', { x: o.x, z: o.z, need: o.need });
      for (let k = 0; k < 4; k++) { // every doorway without a tube has a shut hatch
        const t = k * PI / 2, used = tubes.some((q) => rich >= q.need && (q.m === o && turned(q.turn, t) || q.n === o && turned(q.turn + PI, t))); if (!used) put(`hatch/${o.id}/${k}`, 'hatch', { x: o.x + sin(t) * o.r * 0.94, z: o.z + cos(t) * o.r * 0.94, turn: t, size: o.r === BIG ? 1.06 : 0.98, need: o.need });
      }
    }
    for (const q of tubes) {
      const at = (s) => ({ x: q.m.x + sin(q.turn) * s, z: q.m.z + cos(q.turn) * s }); put('tube/' + q.id, 'tube', { ...at((q.from + q.to) / 2), turn: q.turn, s: [1, 1, q.to - q.from], colour: SHELL, need: q.need });
      const ends = q.id === 'in' ? [q.to - 0.05, q.from + 0.55] : [(q.from + q.to) / 2]; ends.forEach((s, i) => { put(`airlock/${q.id}/${i}`, 'airlock', { ...at(s), turn: q.turn, need: q.need }); put(`sill/${q.id}/${i}`, 'box', { ...at(s), turn: q.turn, s: [1.6, sill, 0.22], colour: C.mustard, need: q.need }); });
    }
    // furniture stands between the doorways
    const inside = (o, id, kind, k, r, need, turn = PI) => { const a = PI / 4 + k * PI / 2; put(`${id}/${o.id}/${k}`, kind, { x: o.x + sin(a) * r, z: o.z + cos(a) * r, y: 0.02, turn: a + turn, need: max(need, o.need) }); }, [a, b, c, e] = domes;
    put('globe', 'planet_table', { x, z: z + 0.3, y: 0.02 }); inside(a, 'desk', 'console', 0, 2.35, 0.1); inside(a, 'desk', 'console', 3, 2.35, 0.2); inside(a, 'tray', 'garden', 1, 2.4, 0.3); inside(a, 'box', 'supply', 2, 2.3, 0.4, PI + 0.3);
    for (let k = 0; k < 4; k++) inside(b, 'tray', 'garden', k, 1.62, 0.25 + k * 0.05); inside(c, 'bunk', 'bunk', 0, 1.35, 0.52, PI / 2); inside(c, 'bunk', 'bunk', 1, 1.35, 0.6, PI / 2); inside(c, 'desk', 'console', 2, 1.6, 0.6); inside(e, 'box', 'supply', 0, 1.5, 0.78); inside(e, 'box', 'supply', 1, 1.5, 0.8); inside(e, 'desk', 'console', 2, 1.6, 0.85);
    // outside
    const d = p.dice('outside'); put('landing_pad', 'landing_pad', { ...lander, y: -0.01 }); put('lander', 'lander', { ...lander, y: 0.04, turn: atan2(-lander.x, 3) + d.range(0, -0.3, 0.3) }); put('mast', 'mast', { ...dish }); put('dish', 'dish', { ...dish, y: 4.35, turn: d.range(1, 2.2, 4) });
    put('rover', 'rover', { x: -pads * 5.2, z: -4.4, turn: pads * 1.9, need: 0.08 }); for (let i = 0; i < 5; i++) put('solar/' + i, 'solar_panel', { x: solar.x - pads * (i % 2) * 2.9 + pads * 1.2, z: solar.z - 2.6 + floor(i / 2) * 2.5, turn: PI + 0.55, need: [0, 0.1, 0.3, 0.5, 0.7][i] });
    put('flag', 'flag', { x: lander.x - pads * 3, z: lander.z + 1.4, turn: -0.3, colour: C.coral }); for (let i = 0; i < 5; i++) put('supply/' + i, i % 2 ? 'supply' : 'crate', { x: x + side * (2 + (i % 3) * 0.95), z: door.z + 0.9 - floor(i / 3) * 1.15, turn: d.range(5 + i, -0.3, 0.3), need: 0.1 + i * 0.15 });
    // footprints: left, right, left … from the start to the airlock
    const press = (id, q, k, w, l) => { const x = q.x + cos(q.turn) * k, z = q.z - sin(q.turn) * k, fx = sin(q.turn) * 0.2, fz = cos(q.turn) * 0.2; put(id, 'mat', { x, z, y: -0.002, turn: q.turn, lean: [-atan2(p.H(x + fx, z + fz) - p.H(x - fx, z - fz), 0.4), 0], s: [w, 0.014, l], colour: '#87808a' }); };
    for (let i = 0; i < path.length * 0.7 / 0.36; i++) { const q = path.at(0.08 + i * 0.36 / path.length); if (q.z < door.z - 0.3) press('step/' + i, q, (i % 2 ? 1 : -1) * 0.13, 0.13, 0.29); }
    for (let i = 0; i < wheels.length / 0.42; i++) { const q = wheels.at(i * 0.42 / wheels.length); if (max(abs(q.x), abs(q.z)) < 14.8 && hypot(q.x - lander.x, q.z - lander.z) > 3.4) for (const k of [-0.75, 0.75]) press(`wheel/${i}/${k}`, q, k, 0.26, 0.2); }
    put('earth', 'earth', { x: sin(0.05) * 150, z: cos(0.05) * 150, y: 13.5, on: [0, 0], size: 10 });
  },
};
const turned = (a, b) => cos(a - b) > 0.9;
// the shape of a crater: q = 0 in the middle, 1 at the edge, then a low rim
const bowl = (q, D) => (q < 1 ? -D * (1 - q * q) * (1 - 0.25 * q) : 0) + 0.32 * D * step(0.55, 0, abs(q - 1.08));
// metres to the nearest thing that needs level ground
function built(x, z, L) {
  let d = min(hypot(x - L.lander.x, z - L.lander.z) - 2.6, hypot(x - L.dish.x, z - L.dish.z) - 0.8, max(abs(x - L.x) - 1.1, abs(z - (L.z + L.door.z) / 2) - (L.z - L.door.z) / 2 - 0.4), max(min(abs(x - L.domes[1].x), abs(x - L.domes[2].x), abs(x - L.x)) - 3, abs(z - L.z) - 1.2), hypot(x, z + 12) - 0.8);
  for (const o of L.domes) d = min(d, hypot(x - o.x, z - o.z) - o.r); return max(0, d);
}
