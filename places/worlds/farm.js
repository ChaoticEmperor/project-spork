// Farm village on an autumn afternoon: windmill, red barn, cottages along a path, a wheat field behind a fence.
// A seed may also swap left and right (`m`): barn on one side of the path, wheat on the other.
import { C, hypot, lerp, step, line, clamp, abs, sin, cos, PI, TAU, max, min, round, pad } from '../kit.js';
import { scarecrow, autumn, roof, gables, pane, turned, wisps, pumpkin, cow, sheep, hen, standing, dyed, wheel as cartwheel } from '../looks-1.js';
import { broadleaf, tuft } from '../leaves.js';

const FIELD = { x0: 4.8, x1: 12.8, z0: -9.5, z1: 0.5 };       // the wheat, before left and right are swapped
const PEN = { x0: 4.4, x1: 12.4, z0: -13.6, z1: -7.6 };       // the meadow for the animals, on the barn's side
const inside = (r, x, z, more = 0) => min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z) + more;       // metres to the nearest side, negative outside
const STRAW = '#e3b04b', RED = '#b8432f';

/** a flat outline [[x, y], …] (counter-clockwise from the front) pulled from z0 to z1: gables and roof halves */
const slab = (b, P, z0, z1, colour, o) => {
  const T = [], n = P.length, at = (i, z) => [P[i % n][0], P[i % n][1], z];
  for (let i = 1; i < n - 1; i++) T.push(at(0, z1), at(i, z1), at(i + 1, z1), at(0, z0), at(i + 1, z0), at(i, z0));
  for (let i = 0; i < n; i++) T.push(at(i, z0), at(i + 1, z0), at(i + 1, z1), at(i, z0), at(i + 1, z1), at(i, z1));
  return b.tris(T.flat(), colour, o);
};
const wheel = (b, x, z, r) => b.post(r, r, 0.08, C.bark, { at: [x + 0.04, r, z], lean: [0, PI / 2], sides: 10 }).post(0.09, 0.09, 0.14, C.mustard, { at: [x + 0.07, r, z], lean: [0, PI / 2], sides: 6 });

export default {
  id: 'farm', version: 1, start: [0, -12.5, 0], camera: { dist: 36, pitch: 0.55, yaw: 3.6, y: 1.5, z: 1 }, portrait: { dist: 29, pitch: 0.36 },
  // along the path to the mill. On difficult ground a fence stands across it: the easy way goes round its open end
  route(p) {
    const { path, m, bar } = p.plan, out = []; for (const t of [0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 0.96]) { const a = path.at(t); if (a.z > -11 && (p.hard <= 0.35 || abs(a.z - bar.z) > 1.6)) out.push([a.x, a.z]); }
    if (p.hard > 0.35) { const i = out.findIndex((a) => a[1] > bar.z); out.splice(i < 0 ? out.length : i, 0, [bar.x + m * 3.2, bar.z - 1], [bar.x + m * 3.2, bar.z + 1]); }
    return out;
  },

  plan(p) {
    const d = p.dice('village'), m = d(0) < 0.5 ? 1 : -1, j = (n, a = 0.6) => d.range(n, -a, a);
    const mill = { x: m * (5.6 + j(1)), z: 9.6 + j(2), turn: PI - m * 0.35 + 0.2 }, barn = { x: m * 10.2, z: -2.2 + j(3, 0.4), turn: -m * PI / 2 };
    const path = line([[j(4), -40], [0, -16], [0, -12.5], [m * -0.8 + j(5), -6], [m * 0.6 + j(6, 0.4), -0.5], [m * -0.4 + j(7), 5], [m * 0.4, 7.4], [mill.x - m * 2.3, mill.z - 2.2]]);
    // the front doors look at the path. The first one always stands, the others move in with the slider
    const homes = [[-5.9 + j(10, 0.3), 5.4 + j(11), m, 0], [-2.4 + j(12, 0.5), 12.3 + j(13, 0.3), 0, 0.35], [-11.4 + j(14, 0.3), 9.6 + j(15), m, 0.55], [12.4, 4.6 + j(16, 0.3), -m, 0.75], [-7.6 + j(17, 0.4), 13, 0, 0.9]]
      .map(([x, z, side, need], i) => ({ i, x: m * x, z, need, turn: side ? side * PI / 2 : PI }));
    const lanes = [line([[path.at(0.72).x, barn.z], [barn.x - m * 4, barn.z]], 1), ...homes.slice(0, 2).map((h) => { const n = path.near(h.x, h.z); return line([[h.x + sin(h.turn) * 1.6, h.z + cos(h.turn) * 1.6], [n.x, n.z]], 1); })];
    let t = 0; while (t < 1 && path.at(t).z < 3.4) t += 0.005; const a = path.at(t);
    const hills = p.hills('fields'), flats = [[mill.x, mill.z, 2.6], [barn.x, barn.z, 4.6], ...homes.map((h) => [h.x, h.z, 2.5])].map(([x, z, r]) => [x, z, r, 0.55 * hills(x / 7, z / 7)]);
    return { m, mill, barn, path, homes, lanes, bar: { x: a.x, z: 3.4 }, hills, flats, plots: p.cells('plots') };
  },

  ground: {
    cell: 0.25,
    paints: [{ name: 'grass', colour: '#a9ab58', real: { stuff: 'grass', colour: '#5e6038', blades: 0.8, steep: 'path' } }, { name: 'dry grass', colour: '#c8b05e', real: { stuff: 'grass', colour: '#796d40', blades: 0.75, bladeColour: '#8a7d47' } }, { name: 'path', colour: C.earth, real: { stuff: 'soil', colour: '#83694e' } }, { name: 'wheat field', colour: '#c99a45', real: { stuff: 'straw', colour: '#7d6540', blades: 0.5, bladeColour: '#a08348' } }, { name: 'furrow', colour: '#a87740', real: { stuff: 'soil', colour: '#6a5139', blades: 0.12, bladeColour: '#94794a' } }, { name: 'yard', colour: '#d8a878', real: { stuff: 'soil', colour: '#877058' } }, { name: 'ploughed', colour: '#9a6748', real: { stuff: 'soil', colour: '#5b4533' } }],
    height(x, z, p) {
      const { m, path, hills, flats, lanes } = p.plan, r = hypot(x, z), k = lerp(0.12, 1.02, p.hard), near = r < 24 ? path.near(x, z) : null;
      let h = 0.55 * hills(x / 7, z / 7); for (const [a, c, q, level] of flats) if (abs(x - a) < q + 3 && abs(z - c) < q + 3) h = pad(h, x, z, a, c, q, level, 2.6); h *= k;
      if (near && near.d < 3) h = lerp(h * 0.6, h, step(0.6, 3, near.d));
      if (p.hard > 0.2 && r < 22) { // cart ruts in the path, furrows in the field
        const u = (p.hard - 0.2) / 0.8, w = inside(FIELD, -m * x, z); if (near.d < 1) h -= 0.07 * u * step(0.24, 0.08, abs(near.d - 0.5));
        if (w > 0) h += 0.06 * u * sin(-m * x * 2 * PI) * step(0, 0.6, w);
      }
      return h + 8 * step(19, 52, r) * (0.65 + 0.35 * hills(x / 17, z / 17)) * step(3, 11, abs(x));             // the valley stays open at both ends
    },
    paint(x, z, h, slope, p) {
      const { m, path, lanes, barn, mill, homes, hills } = p.plan, n = hills(x / 3 + 20, z / 3), w = inside(FIELD, -m * x, z);
      if (w > 0) return abs((-m * x) % 1) < 0.5 ? 'wheat field' : 'furrow';
      if (path.near(x, z).d < 0.95 + 0.18 * n) return 'path'; for (const l of lanes) if (l.near(x, z).d < 0.6 + 0.12 * n) return 'path';
      if (hypot(x - barn.x, z - barn.z) < 5.6 + 0.8 * n || hypot(x - mill.x, z - mill.z) < 2.7 + 0.5 * n) return 'yard';
      return n > 0.25 ? 'dry grass' : 'grass';
    },
    far(x, z, h, p) { if (abs(x) < 2 && z < 0) return 'path'; const c = p.plan.plots(x / 13, z / 13); return ['wheat field', 'grass', 'dry grass', 'ploughed', 'grass'][abs(c.id) % 5]; },
  },

  light: { sky: ['#ffdfb3', '#e8dcc0', '#86c0c0', '#4a9fa9'], hemi: ['#f3efe2', '#e09a70', 2.0], sun: ['#ffdca8', 2.9, 292, 36], fog: ['#ffdfb3', 35, 125] },
  // the new look (README): a warm October afternoon, dust in the air over the fields
  real: {
    air: { sun: [292, 31], haze: 2, clouds: 0.42, skylight: 1.75, fog: [22, 260, 20], ground: '#86774a', rooms: 0.6 }, grass: { tall: 0.15 },
    stuff: { [C.mustard]: 'boards', [C.cream]: 'painted', '#6a4a48': 'roof' }, colours: { [C.mustard]: '#8a7252', [C.cream]: '#b8ae98', [C.bark]: '#5f4e3e', [C.wood]: '#806a52', [C.stone]: '#80796d', [STRAW]: '#a68a50', [RED]: '#623d34' },
  },
  weather: (p) => ({ count: round(10 + 40 * p.rich), colour: '#d9762f', size: [0.09, 0.07], real: { size: [0.05, 0.035], colour: '#9a6a34' }, flat: true, fall: 0.35, drift: 1.1, spin: 1.8, top: 5 }),

  kinds: {
    windmill: { r: 1.9, tints: [C.cream], make(b) { // the landmark
      b.post(1.75, 1.55, 0.8, C.stone, { at: [0, -0.35, 0], sides: 8, solid: true, turn: PI / 8 }).post(1.55, 0.98, 5.4, 'tint', { at: [0, 0.45, 0], sides: 8, solid: true, turn: PI / 8 }).post(1.32, 1.3, 0.14, C.wood, { at: [0, 3.0, 0], sides: 8, turn: PI / 8 });
      b.cone(1.28, 1.5, C.coral, { at: [0, 5.8, 0], sides: 8, turn: PI / 8 }).box(0.24, 0.24, 1.5, C.bark, { at: [0, 5.9, 0.75] });
      b.box(1.0, 1.9, 0.3, C.bark, { at: [0, 0.1, 1.42] }).box(0.8, 1.75, 0.3, C.mustard, { at: [0, 0.1, 1.47] });
      for (const [y, z] of [[3.5, 1.13], [4.7, 0.99]]) b.box(0.5, 0.62, 0.12, C.wood, { at: [0, y, z] }).box(0.36, 0.48, 0.12, '#5d6f74', { at: [0, y + 0.07, z + 0.03] });
    }, real: { stuff: { tint: 'plaster' }, tints: ['#b5a98f'], make(b, d) { // a round tower, whitewashed long ago, a cap of old shingles, a gallery with a rail
      const n = (a, y) => 1 + 0.012 * sin(a * 3 + y * 2) + 0.01 * sin(a * 7 + y * 5); b.post(1.72, 1.6, 0.85, C.stone, { at: [0, -0.35, 0], sides: 12, stuff: 'brick' }); dyed(b, (x, y, z) => 0.82 + 0.18 * step(0.5, 2.2, y) - 0.12 * step(4.6, 5.8, y) * (0.5 + 0.5 * sin(Math.atan2(x, z) * 9)), () => standing(b, [[1.56, 0.45], [1.47, 1.2], [1.38, 2], [1.28, 2.95], [1.17, 3.9], [1.07, 4.9], [0.99, 5.85]], 'tint', n, { sides: 28 }));
      b.post(1.42, 1.42, 0.07, C.wood, { at: [0, 2.98, 0], sides: 12, stuff: 'boards' }); for (let i = 0; i < 16; i++) { const a = i * PI / 8; b.box(0.05, 0.62, 0.05, C.wood, { at: [1.36 * sin(a), 3.05, 1.36 * cos(a)], turn: a }).box(0.55, 0.045, 0.035, C.wood, { at: [1.34 * sin(a + PI / 16), 3.62, 1.34 * cos(a + PI / 16)], turn: a + PI / 16 }).box(0.08, 0.5, 0.08, C.wood, { at: [1.28 * sin(a), 2.55, 1.28 * cos(a)], turn: a, lean: [0.32, 0] }); }
      standing(b, [[1.16, 5.78], [1.2, 5.86], [1.12, 6.2], [0.92, 6.62], [0.6, 7.0], [0.24, 7.24], [0.05, 7.3]], '#6d5644', (a) => 1 + 0.12 * abs(cos(a)) ** 3, { sides: 24, stuff: 'roof' }); b.box(0.2, 0.2, 1.5, C.bark, { at: [0, 5.92, 0.75] }).ball(0.09, '#4a4440', { at: [0, 7.34, 0], stuff: 'metal' });
      b.box(1.1, 2.0, 0.24, C.stone, { at: [0, 0.05, 1.42], stuff: 'concrete' }).box(0.84, 1.8, 0.26, '#4f5a48', { at: [0, 0.08, 1.45], stuff: 'boards' }).box(0.05, 0.12, 0.05, '#2c2926', { at: [0.3, 1.0, 1.6], stuff: 'metal' }); pane(b, [0, 3.52, 1.2], 0.46, 0.6, { frame: '#7d6b55', on: 0.2 }); pane(b, [0, 4.72, 1.07], 0.4, 0.5, { frame: '#7d6b55', on: 0.2 });
    } } },
    sails: { r: 0, stage: 'big', shadow: true, block: false, make(b) { // turns about its own middle
      b.post(0.22, 0.16, 0.3, C.mustard, { at: [0, 0, -0.1], lean: [PI / 2, 0], sides: 8 });
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4, at = (u, w) => [-sin(a) * w + cos(a) * u, cos(a) * w + sin(a) * u, 0.1]; b.box(0.13, 3.7, 0.09, C.bark, { lean: [0, a], at: at(0, 0) }).box(0.72, 2.75, 0.03, C.cream, { lean: [0, a], at: at(0.42, 0.8) }); for (let k = 0; k < 4; k++) b.box(0.84, 0.06, 0.07, C.wood, { lean: [0, a], at: at(0.4, 0.8 + k * 0.89) }); }
    }, real: { make(b) { // a lattice of slats, linen on the outer half of it
      b.post(0.2, 0.15, 0.32, '#4a433c', { at: [0, 0, -0.1], lean: [PI / 2, 0], sides: 8, stuff: 'metal' }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4, at = (u, w, z = 0.1) => [-sin(a) * w + cos(a) * u, cos(a) * w + sin(a) * u, z], W = '#77644f'; b.box(0.11, 3.7, 0.1, C.bark, { lean: [0, a], at: at(0, 0) }); for (let k = 0; k < 9; k++) b.box(0.84, 0.03, 0.035, W, { lean: [0, a], at: at(0.4, 0.74 + k * 0.345) }); for (const u of [0.42, 0.8]) b.box(0.03, 2.8, 0.03, W, { lean: [0, a], at: at(u, 0.76, 0.12) }); b.box(0.72, 2.45, 0.012, '#b3a88f', { lean: [0, a], at: at(0.44, 1.05, 0.085), stuff: 'cloth' }); }
    } }, move: (t, o, m) => { m.roll = -t * 0.55; } },
    barn: { r: 4, tints: [RED], make(b) { // open in front, floor 0.3 m up, with a ramp of 1 in 10
      const G = [[-3.1, 2.7], [3.1, 2.7], [2.15, 4.15], [0, 4.95], [-2.15, 4.15]], roof = '#6a4a48', w = '#a83a2a';
      b.box(6.4, 0.7, 7.4, C.stone, { at: [0, -0.42, 0], solid: true }).box(5.9, 0.03, 7, C.wood, { at: [0, 0.27, 0], solid: true }).ramp(2.6, 0.3, 3, C.mustard, { at: [0, 0, 5.15], turn: PI, solid: true });
      for (const s of [-1, 1]) {
        b.box(0.18, 2.45, 7.2, 'tint', { at: [s * 3, 0.28, 0], solid: true }).box(1.72, 2.45, 0.18, 'tint', { at: [s * 2.15, 0.28, 3.55], solid: true });
        for (let i = 0; i < 6; i++) b.box(0.05, 2.4, 0.08, w, { at: [s * 3.09, 0.3, -3 + i * 1.2] });
        b.box(0.16, 2.6, 0.12, C.cream, { at: [s * 1.38, 0.3, 3.64] }).box(0.2, 2.45, 0.2, C.cream, { at: [s * 3.02, 0.28, 3.58] });
        b.box(1.25, 2.4, 0.09, 'tint', { at: [s * 2.15, 0.3, 3.72] }).box(1.2, 0.12, 0.05, C.cream, { at: [s * 2.15, 0.4, 3.78] }).box(1.2, 0.12, 0.05, C.cream, { at: [s * 2.15, 2.5, 3.78] }).box(0.12, 2.5, 0.05, C.cream, { at: [s * 2.15 + 0.55, 0.42, 3.78], lean: [0, 0.48] });      // the doors stand open
        slab(b, [[s * 3.35, 2.45], [s * 2.2, 4.2], [s * 2.2, 4.36], [s * 3.5, 2.45]][s > 0 ? 'reverse' : 'slice'](), -3.9, 3.9, roof); slab(b, [[s * 2.2, 4.2], [0, 5.0], [0, 5.18], [s * 2.25, 4.38]][s > 0 ? 'reverse' : 'slice'](), -3.9, 3.9, roof);
      }
      b.box(6, 2.45, 0.18, 'tint', { at: [0, 0.28, -3.55], solid: true }); for (const s of [-1, 1]) b.box(0.14, 2.45, 0.06, C.cream, { at: [s * 1.2, 0.3, -3.66] }).box(0.12, 3.3, 0.05, C.cream, { at: [-s * 1.15, 0.34, -3.67], lean: [0, -s * 0.78] }).box(0.2, 2.45, 0.2, C.cream, { at: [s * 3.02, 0.28, -3.58] }).box(0.06, 0.7, 0.8, C.cream, { at: [s * 3.12, 1.35, 0.6] }).box(0.06, 0.54, 0.64, C.bark, { at: [s * 3.14, 1.43, 0.6] });
      b.box(6.2, 0.16, 0.1, C.cream, { at: [0, 2.72, -3.67] }).box(1.05, 1.0, 0.1, C.cream, { at: [0, 3.2, -3.66] }).box(0.82, 0.78, 0.1, C.bark, { at: [0, 3.31, -3.69] }); slab(b, G, 3.46, 3.64, RED); slab(b, G, -3.64, -3.46, RED);
      b.box(2.9, 0.16, 0.12, C.cream, { at: [0, 2.72, 3.68] }).box(1.05, 1.0, 0.1, C.cream, { at: [0, 3.2, 3.66] }).box(0.82, 0.78, 0.1, C.bark, { at: [0, 3.31, 3.69] });
      b.box(1.7, 0.95, 1.2, STRAW, { at: [-1.9, 0.3, -2.6], solid: true }).box(1.5, 0.8, 1.1, '#d39c3c', { at: [-1.95, 1.25, -2.7] }).box(1.5, 0.95, 1.1, '#d39c3c', { at: [1.9, 0.3, -2.7], solid: true });
    }, real: { stuff: { tint: 'boards', [RED]: 'boards', '#a83a2a': 'painted', '#6a4a48': 'metal', [STRAW]: 'straw', '#d39c3c': 'straw', [C.stone]: 'brick' }, colours: { '#a83a2a': '#6a2e26', '#6a4a48': '#655a52', '#d39c3c': '#9c8049' }, tints: ['#623d34'] } },
    cottage: { r: 2.3, variants: 3, tints: [C.cream, '#f2dcb6', '#e9c4a0', '#dfe3cc'], make(b, d, v) { // door on +z
      const w = [4.4, 4.9, 4.0][v], q = [3.3, 3.2, 3.5][v], h = [2.35, 2.2, 2.7][v], top = [C.coral, '#b98246', '#5f6f78'][v], door = [C.teal, C.coral, C.mustard][v];
      b.box(w + 0.14, 0.75, q + 0.14, C.stone, { at: [0, -0.5, 0], solid: true }).box(w, h, q, 'tint', { at: [0, 0.2, 0], solid: true }).roof(q + 0.9, [1.7, 2.1, 1.9][v], w + 0.7, top, { at: [0, h + 0.1, 0], turn: PI / 2 });
      b.roof(q - 0.02, [1.35, 1.7, 1.55][v], w, 'tint', { at: [0, h + 0.19, 0], turn: PI / 2 }).box(0.5, 1.6, 0.5, '#a8654a', { at: [w * 0.3, h + 0.75, -0.5] }).box(0.6, 0.12, 0.6, C.stone, { at: [w * 0.3, h + 2.35, -0.5] });
      const dx = [-0.2, -1.3, 0.75][v], f = q / 2; b.box(1.06, 2.0, 0.1, C.bark, { at: [dx, 0.2, f] }).box(0.86, 1.86, 0.1, door, { at: [dx, 0.2, f + 0.04] }).box(0.07, 0.07, 0.07, C.ink, { at: [dx + 0.3, 1.05, f + 0.11] }).box(1.3, 0.16, 0.6, C.stone, { at: [dx, 0, f + 0.35], solid: true }).box(1.5, 0.08, 0.7, top, { at: [dx, 2.27, f + 0.25], lean: [0.25, 0] });
      const pane = (x, z, t) => { const o = (a, y, c) => [x + cos(t) * a + sin(t) * c, y, z - sin(t) * a + cos(t) * c]; b.box(0.86, 0.9, 0.08, C.white, { at: o(0, 1.0, 0), turn: t }).box(0.72, 0.76, 0.08, '#ffd98c', { at: o(0, 1.07, 0.02), turn: t, glow: 0.45 }).box(0.05, 0.76, 0.1, C.white, { at: o(0, 1.07, 0.02), turn: t }).box(0.72, 0.05, 0.1, C.white, { at: o(0, 1.43, 0.02), turn: t }); for (const s of [-1, 1]) b.box(0.26, 0.92, 0.05, door, { at: o(s * 0.58, 0.99, 0.03), turn: t }); b.box(0.95, 0.16, 0.2, C.wood, { at: o(0, 0.8, 0.11), turn: t }); for (let i = 0; i < 4; i++) b.ball(0.09, i % 2 ? C.coral : C.mustard, { at: o(-0.33 + i * 0.22, 1.0, 0.12) }); };
      for (const x of v === 0 ? [-1.5, 1.2] : v === 1 ? [0.3, 1.7] : [-0.9]) pane(x, f, 0); pane(-w / 2, 0, -PI / 2); pane(w / 2, 0.2, PI / 2);
      if (v === 1) for (const x of [-w / 2, -0.55, w / 2]) b.box(0.14, h, 0.06, C.bark, { at: [x * 0.98, 0.2, f] }); if (v === 1) b.box(w, 0.14, 0.06, C.bark, { at: [0, h, f] });
    }, real: { stuff: { tint: 'plaster' }, tints: ['#b7ab93', '#ad9876', '#a58a6c', '#a59c89'], make(b, d, v) { // clay tiles, thatch or slate, thick walls, a chimney with pots
      const w = [4.4, 4.9, 4.0][v], q = [3.3, 3.2, 3.5][v], h = [2.35, 2.2, 2.7][v], top = ['#7f4735', '#83704f', '#53585b'][v], door = ['#3f5552', '#6e3a2d', '#6b5a35'][v], rise = [1.7, 2.1, 1.9][v], f = q / 2, dx = [-0.2, -1.3, 0.75][v], trim = '#aaa08c';
      b.box(w + 0.12, 0.78, q + 0.12, C.stone, { at: [0, -0.5, 0], stuff: 'brick' }).box(w, h - 0.05, q, 'tint', { at: [0, 0.25, 0] }); gables(b, { x: w / 2, half: f, y0: h + 0.19, y1: h + 0.19 + rise * f / (f + 0.45) + 0.05, colour: 'tint', stuff: 'plaster' });
      turned(b, () => roof(b, { w: w + 0.7, half: f + 0.45, y0: h + 0.02, y1: h + 0.1 + rise, thick: v === 1 ? 0.3 : 0.1, colour: top, stuff: v === 1 ? 'straw' : 'roof', soft: v === 1, sag: 0.07 })); if (v !== 1) b.post(0.09, 0.09, w + 0.7, top, { at: [-(w + 0.7) / 2, h + 0.17 + rise, 0], lean: [0, -PI / 2], sides: 8, stuff: 'roof' }); else b.box(w + 0.6, 0.16, 0.42, '#6f5d42', { at: [0, h + 0.27 + rise, 0], top: [1, 0.4], stuff: 'straw' });
      b.box(0.52, 1.75, 0.52, '#7d4c3a', { at: [w * 0.3, h + 0.75, -0.5], stuff: 'brick' }).box(0.64, 0.1, 0.64, '#85796a', { at: [w * 0.3, h + 2.4, -0.5], stuff: 'concrete' }).lathe([[0.1, 0], [0.085, 0.28], [0.1, 0.3], [0.07, 0.3]], '#7f4735', { at: [w * 0.3, h + 2.5, -0.5], sides: 10, stuff: 'plaster' });
      if (v !== 1) for (const s of [-1, 1]) b.limb([[-(w + 0.7) / 2, h + 0.03, s * (f + 0.51)], [(w + 0.7) / 2, h + 0.0, s * (f + 0.51)]], 0.055, 0.055, '#5c5f5e', { sides: 8, stuff: 'metal' });      // gutters
      b.box(1.1, 2.06, 0.08, trim, { at: [dx, 0.2, f], stuff: 'painted' }).box(0.88, 1.9, 0.1, door, { at: [dx, 0.2, f + 0.015], stuff: 'boards' }).ball(0.028, '#2c2926', { at: [dx + 0.33, 1.13, f + 0.09], stuff: 'metal' }).box(1.3, 0.16, 0.6, C.stone, { at: [dx, 0, f + 0.35], stuff: 'concrete' }).box(1.4, 0.05, 0.6, '#6b5946', { at: [dx, 2.3, f + 0.24], lean: [0.3, 0], stuff: 'boards' }); for (const s of [-1, 1]) b.box(0.06, 0.06, 0.55, '#5f4e3e', { at: [dx + s * 0.58, 2.1, f + 0.2], lean: [-0.7, 0], stuff: 'wood' });
      const win = (x, z, t) => { pane(b, [x, 1.0, z], 0.82, 0.92, { turn: t, frame: trim, shutters: door }); const o = (a, y, c) => [x + cos(t) * a + sin(t) * c, y, z - sin(t) * a + cos(t) * c]; b.box(0.9, 0.17, 0.19, '#6b5946', { at: o(0, 0.78, 0.14), turn: t, stuff: 'boards' }); for (let i = 0; i < 6; i++) { const a = -0.36 + i * 0.145; b.card('herb', 0.24, 0.26, i % 2 ? '#8c3d2c' : '#5a6636', { at: o(a, 0.92, 0.15), turn: i * 1.3, lean: [0.25, 0], round: o(a, 0.7, 0.1), shade: 0.95 }); } };
      for (const x of v === 0 ? [-1.5, 1.2] : v === 1 ? [0.3, 1.7] : [-0.9]) win(x, f, 0); win(-w / 2, 0, -PI / 2); win(w / 2, 0.2, PI / 2); if (v === 1) { for (const x of [-w / 2, -0.55, w / 2]) b.box(0.15, h, 0.06, '#4f4033', { at: [x * 0.98, 0.2, f], stuff: 'wood' }); b.box(w, 0.15, 0.065, '#4f4033', { at: [0, h - 0.02, f], stuff: 'wood' }).box(0.12, 1.5, 0.05, '#4f4033', { at: [-w * 0.44, 0.3, f], lean: [0, -0.35], stuff: 'wood' }); }
      for (let i = 0; i < 5; i++) b.card('ivy', 0.8, 0.85, '#6c5a33', { at: [-w * 0.42 + 0.42 + 0.1 * d(i), 0.1 + i * 0.42, -f - 0.04 - 0.02 * i], turn: PI, lean: [-0.05, 0.6 * (d(i + 9) - 0.5)], shade: 0.7 + 0.06 * i });
    } } },
    fence: { r: 0.5, stage: 'big', make(b) { // two metres long, 0.9 m high: he can vault it
      for (const x of [-1, 0, 1]) b.box(0.12, 1.12, 0.12, C.bark, { at: [x * 0.98, -0.2, 0] }); b.box(2, 0.13, 0.06, C.wood, { at: [0, 0.3, 0.03] }).box(2, 0.13, 0.12, C.wood, { at: [0, 0.74, 0.03] }).box(0.1, 0.02, 0.1, C.wood, { at: [0, 0.88, 0] }); b.solids.push({ type: 'box', half: [1, 0.45, 0.08], at: [0, 0.45, 0], q: [0, 0, 0, 1], straight: true, hull: hull(1, 0.9, 0.08) });
    }, real: { make(b, d) { // split rails, grey from the rain, none of them quite level
      for (const x of [-1, 0, 1]) b.post(0.066, 0.056, 1.14, '#6a5b4b', { at: [x * 0.98, -0.2, 0], sides: 6, stuff: 'wood', lean: [0.03 * x, 0.02], turn: x * 2 }); for (const [y, e] of [[0.36, 0.02], [0.6, -0.025], [0.82, 0.012]]) b.limb([[-1.04, y - e, 0.05], [-0.4, y + 0.012, 0.062], [0.3, y - 0.01, 0.055], [1.04, y + e, 0.05]], 0.042, 0.036, '#7a6a57', { sides: 6, knob: 0.12, stuff: 'wood' });
    } } },
    gate: { r: 0.6, make(b) { for (const y of [0.25, 0.55, 0.85]) b.box(1.5, 0.12, 0.06, C.mustard, { at: [0.8, y, 0] }); b.box(1.5, 0.1, 0.07, C.mustard, { at: [0.8, 0.5, 0.01], lean: [0, 0.4] }).box(0.1, 0.85, 0.08, C.mustard, { at: [0.1, 0.18, 0] }).box(0.1, 0.85, 0.08, C.mustard, { at: [1.5, 0.18, 0] }).box(0.2, 1.4, 0.2, C.bark, { at: [-0.06, -0.15, 0], solid: true }); b.solids.push({ type: 'box', half: [0.75, 0.48, 0.06], at: [0.8, 0.48, 0], q: [0, 0, 0, 1], straight: true, hull: hull(0.75, 0.96, 0.06, 0.8) }); }, real: { make(b) { const W = '#7d6d5a'; for (const y of [0.2, 0.4, 0.61, 0.85]) b.box(1.5, 0.085, 0.03, W, { at: [0.8, y, 0], stuff: 'wood' }); b.box(1.55, 0.08, 0.03, W, { at: [0.8, 0.52, 0.025], lean: [0, 0.42], stuff: 'wood' }); for (const x of [0.1, 1.5]) b.box(0.08, 0.86, 0.05, W, { at: [x, 0.16, -0.02], stuff: 'wood' }); b.post(0.1, 0.09, 1.42, '#6a5b4b', { at: [-0.06, -0.15, 0], sides: 8, stuff: 'wood' }); for (const y of [0.3, 0.86]) b.box(0.3, 0.035, 0.05, '#3f3a36', { at: [0.1, y, 0], stuff: 'rust' }); } } },
    bale: { r: 0.6, tints: [STRAW, '#d9a243'], make: (b) => b.box(1.1, 0.5, 0.6, 'tint', { solid: true }).box(0.05, 0.52, 0.62, C.bark, { at: [-0.28, 0, 0] }).box(0.05, 0.52, 0.62, C.bark, { at: [0.28, 0, 0] }), real: { tints: ['#a58b52', '#998049'], stuff: { tint: 'straw' }, make(b, d) { b.box(1.09, 0.49, 0.59, 'tint'); for (const x of [-0.28, 0.28]) b.box(0.014, 0.505, 0.605, '#7a4a35', { at: [x, 0, 0], stuff: 'cloth' }); wisps(b, d, 10, (i) => [1.0 * (d(i) - 0.5), i % 3 ? 0.44 : 0.1, (i % 2 ? 1 : -1) * 0.27, i % 2 ? 0 : PI, 0.6 + d(i + 20)], { size: 0.16 }); } } },
    hay_roll: { r: 0.8, label: 'hay roll', tints: [STRAW, '#d9a243'], make: (b) => { b.post(0.62, 0.62, 1.1, 'tint', { at: [0.55, 0.6, 0], lean: [0, PI / 2], sides: 10, solid: true }); for (const s of [-1, 1]) b.post(0.34, 0.34, 0.03, '#c98f36', { at: [s * 0.56 + 0.015, 0.6, 0], lean: [0, PI / 2], sides: 7 }); }, real: { tints: ['#a08750', '#957c49'], stuff: 'straw', make(b, d) { b.post(0.62, 0.62, 1.1, 'tint', { at: [0.55, 0.6, 0], lean: [0, PI / 2], sides: 12 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.lathe([[0.1 * i, 0], [0.1 * i + 0.055, 0.022], [0.1 * i + 0.1, 0]], i % 2 ? '#7d673c' : '#8f7845', { at: [s * 0.55, 0.6, 0], lean: [0, -s * PI / 2], sides: 20 }); wisps(b, d, 9, (i) => { const a = i * 0.7 + d(i); return [0.9 * (d(i + 9) - 0.5), 0.6 + 0.6 * cos(a), 0.6 * sin(a), a > PI ? PI : 0, abs(a > PI ? TAU - a : a)]; }, { size: 0.2 }); } } },
    cart: { r: 1.2, make(b) { b.box(1.3, 0.12, 2.2, C.wood, { at: [0, 0.55, 0], solid: true }); for (const s of [-1, 1]) { b.box(0.07, 0.42, 2.2, C.teal, { at: [s * 0.66, 0.62, 0], solid: true }); wheel(b, s * 0.78, 0.1, 0.5); b.box(0.08, 0.08, 1.7, C.bark, { at: [s * 0.42, 0.42, 1.85], lean: [0.2, 0] }); } b.box(1.3, 0.42, 0.07, C.teal, { at: [0, 0.62, -1.08], solid: true }).ball(0.62, STRAW, { at: [0, 0.8, -0.15], squash: [0.95, 0.75, 1.5], rough: 0.15 }).post(0.025, 0.025, 1.5, C.wood, { at: [0.2, 0.9, -0.3], lean: [0.4, 0.3], sides: 4 }); }, real: { make(b, d) {
      const W = '#75654f', D = '#5b4d3f'; for (let i = 0; i < 6; i++) b.box(0.205, 0.05, 2.2, i % 2 ? W : '#7d6c56', { at: [-0.54 + i * 0.216, 0.61, 0], stuff: 'wood' }); for (const s of [-1, 1]) { for (const y of [0.68, 0.86]) b.box(0.045, 0.16, 2.2, y > 0.7 ? W : D, { at: [s * 0.66, y, 0], stuff: 'wood' }); for (const z of [-0.95, 0, 0.95]) b.box(0.05, 0.5, 0.07, D, { at: [s * 0.7, 0.55, z], stuff: 'wood' }); cartwheel(b, s * 0.82, 0.52, 0.1, 0.52); b.limb([[s * 0.42, 0.58, 0.9], [s * 0.42, 0.52, 1.7], [s * 0.4, 0.3, 2.65]], 0.045, 0.03, W, { stuff: 'wood', sides: 7 }).box(0.08, 0.12, 2.1, D, { at: [s * 0.42, 0.48, 0], stuff: 'wood' }); }
      b.box(1.3, 0.38, 0.05, W, { at: [0, 0.64, -1.08], stuff: 'wood' }).post(0.04, 0.04, 1.75, '#3f3a36', { at: [0.875, 0.52, 0.1], lean: [0, PI / 2], sides: 7, stuff: 'rust' }).stone(0.62, '#a08750', { at: [0, 0.76, -0.15], squash: [0.94, 0.66, 1.45], rough: 0.2, stuff: 'straw' }); wisps(b, d, 26, (i) => { const u = i * 2.4, k = 0.2 + 0.75 * d(i); return [0.5 * k * sin(u), 0.76 + 0.4 * Math.sqrt(1 - k * k * 0.8), -0.15 + 0.8 * k * cos(u), u, 0.5 + k]; }, { size: 0.2, colour: '#947c48' });
      b.limb([[0.2, 0.9, -0.3], [0.42, 1.6, 0.05], [0.55, 2.0, 0.24]], 0.017, 0.015, W, { stuff: 'wood', sides: 6 }); for (const u of [-1, 0, 1]) b.limb([[0.55, 2.0, 0.24], [0.56 + 0.07 * u, 2.08, 0.28 - 0.06 * u], [0.6 + 0.07 * u, 2.28, 0.4 - 0.06 * u]], 0.008, 0.004, '#4a4642', { stuff: 'metal', sides: 4 });
    } } },
    pumpkin: { r: 0.24, stage: 'small', shadow: true, loose: 2.5, tints: ['#e07b2c', '#d9632b', '#e89a3a'], make(b) { b.post(0.15, 0.24, 0.13, 'tint', { sides: 8, solid: true }).post(0.24, 0.13, 0.14, 'tint', { at: [0, 0.13, 0], sides: 8, solid: true }).post(0.035, 0.02, 0.1, '#6f7f3a', { at: [0, 0.26, 0], sides: 4, lean: [0.2, 0.2] }); }, real: { tints: ['#a85a24', '#9a4f22', '#ad7230'], make: (b) => pumpkin(b) } },
    scarecrow: { r: 0.4, stage: 'small', shadow: true, make: (b) => b.box(0.08, 1.6, 0.08, C.bark, { solid: true }).box(1.5, 0.07, 0.07, C.bark, { at: [0, 1.25, 0] }).box(0.5, 0.65, 0.28, C.teal, { at: [0, 0.75, 0] }).box(0.45, 0.2, 0.2, C.teal, { at: [-0.45, 1.18, 0] }).box(0.45, 0.2, 0.2, C.teal, { at: [0.45, 1.18, 0] }).ball(0.19, C.sand, { at: [0, 1.62, 0], detail: 1 }).post(0.36, 0.36, 0.04, STRAW, { at: [0, 1.72, 0], sides: 9 }).cone(0.2, 0.3, STRAW, { at: [0, 1.74, 0], sides: 7 }), real: { make: (b, d) => scarecrow(b, d) } },
    cow: { r: 0.9, tints: [C.cream, '#c27a5e', '#f0dcc0'], make(b) { b.box(0.62, 0.68, 1.35, 'tint', { at: [0, 0.55, 0], solid: true }).box(0.64, 0.4, 0.45, C.bark, { at: [0, 0.84, -0.2] }).box(0.36, 0.38, 0.5, 'tint', { at: [0, 0.95, 0.85], solid: true }).box(0.32, 0.18, 0.12, '#e79a78', { at: [0, 0.95, 1.1] }).box(0.62, 0.08, 0.08, C.cream, { at: [0, 1.3, 0.75] }).box(0.05, 0.55, 0.05, C.bark, { at: [0, 0.6, -0.72], lean: [0.12, 0] }).box(0.3, 0.14, 0.3, '#e79a78', { at: [0, 0.43, -0.3] }); for (const x of [-0.22, 0.22]) for (const z of [-0.5, 0.5]) b.box(0.15, 0.56, 0.15, 'tint', { at: [x, 0, z], solid: true }); }, real: { tints: ['#b5aa97', '#75472f', '#a8916d'], make: (b, d) => cow(b, d) } },
    sheep: { r: 0.6, tints: [C.cream, '#efe2cf'], make(b) { b.ball(0.45, 'tint', { at: [0, 0.62, 0], squash: [0.85, 0.75, 1.2], rough: 0.1, solid: true }).box(0.22, 0.26, 0.3, C.ink, { at: [0, 0.68, 0.6] }).box(0.44, 0.06, 0.1, C.ink, { at: [0, 0.84, 0.52] }); for (const x of [-0.17, 0.17]) for (const z of [-0.26, 0.26]) b.box(0.08, 0.36, 0.08, C.ink, { at: [x, 0, z] }); }, real: { tints: ['#b3a78e', '#a89a7e'], make: (b, d) => sheep(b, d) } },
    hen: { r: 0.2, stage: 'small', shadow: false, block: false, tints: [C.cream, '#c27a5e', C.white], make: (b) => b.box(0.17, 0.17, 0.26, 'tint', { at: [0, 0.12, 0], top: [0.8, 1.1] }).box(0.11, 0.2, 0.1, 'tint', { at: [0, 0.24, 0.13] }).box(0.04, 0.07, 0.1, C.coral, { at: [0, 0.43, 0.13] }).box(0.05, 0.04, 0.08, C.mustard, { at: [0, 0.34, 0.21] }).box(0.04, 0.16, 0.08, 'tint', { at: [0, 0.24, -0.13], lean: [-0.5, 0] }).box(0.02, 0.12, 0.02, C.mustard, { at: [-0.05, 0, 0] }).box(0.02, 0.12, 0.02, C.mustard, { at: [0.05, 0, 0] }), real: { tints: ['#a99c86', '#74452c', '#b5ab9a'], make: (b, d) => hen(b, d) }, move: (t, o, m) => { const k = max(0, sin(t * 1.3 + o.dice * 20)) ** 4; m.tip = 0.75 * k * (0.7 + 0.3 * sin(t * 14)); m.turn = 0.5 * sin(t * 0.35 + o.dice * 9); } },
    trough: { r: 0.8, make: (b) => b.box(1.6, 0.46, 0.6, C.stone, { solid: true }).box(1.42, 0.03, 0.42, C.aqua, { at: [0, 0.45, 0] }), real: { stuff: { [C.stone]: 'concrete', [C.aqua]: 'plastic' }, colours: { [C.aqua]: '#2c332c' } } },
    well: { r: 0.9, make(b) { b.post(0.75, 0.7, 0.75, C.stone, { sides: 8, solid: true }).post(0.52, 0.52, 0.02, C.deep, { at: [0, 0.75, 0], sides: 8 }).box(0.12, 1.9, 0.12, C.bark, { at: [-0.68, 0.2, 0] }).box(0.12, 1.9, 0.12, C.bark, { at: [0.68, 0.2, 0] }).roof(1.3, 0.6, 1.9, C.coral, { at: [0, 2.0, 0], turn: PI / 2 }).post(0.06, 0.06, 1.3, C.wood, { at: [0.65, 1.6, 0], lean: [0, PI / 2], sides: 5 }).post(0.12, 0.15, 0.24, C.mustard, { at: [0, 1.05, 0], sides: 7 }); }, real: { make(b) { b.post(0.74, 0.7, 0.75, C.stone, { sides: 10, stuff: 'brick' }).lathe([[0.78, 0.7], [0.78, 0.8], [0.5, 0.8], [0.5, 0.62]], '#8b8375', { sides: 24, stuff: 'concrete' }).post(0.52, 0.52, 0.02, '#161a18', { at: [0, 0.64, 0], sides: 10, stuff: 'plastic' }); for (const s of [-1, 1]) b.box(0.11, 1.95, 0.11, C.bark, { at: [s * 0.68, 0.2, 0], stuff: 'wood' }).box(0.09, 0.09, 0.62, C.bark, { at: [s * 0.68, 2.02, 0], stuff: 'wood' });
      turned(b, () => roof(b, { w: 1.9, half: 0.65, y0: 2.0, y1: 2.6, thick: 0.05, colour: '#6d5644', stuff: 'roof', parts: 3 })); b.post(0.055, 0.055, 1.3, C.wood, { at: [0.65, 1.6, 0], lean: [0, PI / 2], sides: 7, stuff: 'wood' }).limb([[0.03, 1.6, 0.05], [0.03, 1.3, 0.05]], 0.012, 0.012, '#8f7d5d', { stuff: 'cloth' }).lathe([[0.1, 0], [0.13, 0.24], [0.118, 0.24], [0.09, 0.03], [0, 0.03]], '#75604a', { at: [0.03, 1.02, 0.05], sides: 12, stuff: 'wood' }).limb([[0.72, 1.6, 0], [0.8, 1.6, 0], [0.8, 1.4, 0.1], [0.92, 1.4, 0.1]], 0.014, 0.014, '#3f3a36', { stuff: 'metal' }); } } },
    apple_tree: { r: 1.1, variants: 2, tints: ['#d9823a', '#c9a04a', '#b9a94a', '#cf5f35'], make(b, d) { b.post(0.19, 0.12, 1.9, C.bark, { at: [0, -0.1, 0], sides: 6, solid: true }); for (let i = 0; i < 4; i++) { const a = i * 2.1 + d(i); b.ball(d.range(9 + i, 0.75, 1.05), 'tint', { at: [i ? 0.7 * sin(a) : 0, i ? 2.4 + 0.3 * d(20 + i) : 3.1, i ? 0.7 * cos(a) : 0], squash: [1.1, 0.85, 1.1], rough: 0.14, sway: 0.3 }); } }, real: { far: true, tints: ['#8a5a2a', '#86702f', '#73702f', '#7d4526'], make: (b, d, v, far) => { autumn(b, d, () => broadleaf(b, d, { trunk: 0.16, fork: 1.5, far, leaf: far ? 'ivy' : 'twig', cards: far ? 60 : 44, size: far ? 0.45 : 0.52, crown: [0, 1, 2, 3].map((i) => { const a = i * 2.1 + d(i); return [i ? 0.7 * sin(a) : 0, i ? 2.4 + 0.3 * d(20 + i) : 3.05, i ? 0.7 * cos(a) : 0, d.range(9 + i, 0.75, 1.02)]; }) })); if (!far) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.9 + 0.3 * d(i + 60); b.ball(0.04, '#8d3626', { at: [r * sin(a), 2.05 + 0.5 * d(i + 70), r * cos(a)], stuff: 'skin' }); } } } },
    poplar: { r: 0.7, tints: ['#d9a53a', '#b9b050', '#8fa050', '#d98a35'], make: (b) => b.post(0.16, 0.1, 1.4, C.bark, { at: [0, -0.1, 0], sides: 5, solid: true }).ball(0.85, 'tint', { at: [0, 3.3, 0], squash: [0.9, 2.7, 0.9], rough: 0.12, sway: 0.5 }), real: { far: true, tints: ['#9a7a30', '#7e7a34', '#66703a', '#8f632b'], make: (b, d, v, far) => autumn(b, d, () => broadleaf(b, d, { trunk: 0.14, fork: 1.2, far, leaf: far ? 'ivy' : 'twig', size: 0.5, cards: far ? 80 : 46, crown: [[0, 1.75, 0, 0.55], [0.12, 2.6, 0.05, 0.74], [-0.08, 3.5, -0.05, 0.74], [0.04, 4.4, 0.04, 0.6], [0, 5.15, 0, 0.42]] })) } },
    wheat: { r: 0, stage: 'small', tints: [STRAW, '#eebf5c', '#d6a040'], make(b, d) { for (let i = 0; i < 5; i++) b.sheet(0.075, d.range(i, 0.62, 0.92), 'tint', { at: [0.34 * (d(i + 5) - 0.5), 0, 0.34 * (d(i + 10) - 0.5)], turn: i * 1.3 + d(i + 20), lean: [0.12, 0.1 * (d(i + 15) - 0.5)], tip: i % 2 ? 0.25 : 1.3, sway: 0.7 }); }, real: { tints: ['#a88a4e', '#b2965a', '#9b7d44'], make: (b, d) => tuft(b, d, { leaf: 'wheat', n: 3, h: 0.86, w: 0.52, spread: 0.1, sway: 0.7 }) } },
    grass: { r: 0, stage: 'small', tints: ['#b9b65a', '#c9b45e', '#98a050'], make(b, d) { for (let i = 0; i < 4; i++) b.sheet(0.06, d.range(i, 0.16, 0.3), 'tint', { at: [0.1 * (d(i + 5) - 0.5), 0, 0.1 * (d(i + 9) - 0.5)], turn: i * 1.6, lean: [0.3, 0], tip: 0, sway: 0.6 }); }, real: { tints: ['#54562f', '#605a34', '#4b502d'], make: (b, d) => tuft(b, d, { h: 0.27, w: 0.4 }) } },
  },

  scatter: [
    { kind: 'apple_tree', step: 3.4, min: 0.08, most: 0.6, size: [0.75, 1.1], where: (x, z, p) => { const { m, path, bar, barn } = p.plan; return inside(FIELD, -m * x, z) < -1.2 && inside(PEN, m * x, z) < -1 && path.near(x, z).d > 2.6 && hypot(x - barn.x, z - barn.z) > 6.4 && hypot(x - bar.x, z - bar.z) > 5 && z > -11 && max(abs(x), abs(z)) < 13.6 ? 1 : 0; } },
    { kind: 'poplar', name: 'far poplar', reach: 44, step: 5, min: 0.25, most: 0.34, size: [1.0, 1.7], where: (x, z) => (hypot(x, z) > 23 && abs(x) > 5 ? 0.8 : 0) },
    { kind: 'apple_tree', name: 'far tree', reach: 40, step: 6, min: 0.25, most: 0.4, size: [1.2, 1.8], where: (x, z) => (hypot(x, z) > 20 && abs(x) > 5 ? 1 : 0) },
    { kind: 'hay_roll', step: 3.4, min: 0, most: 0.3, size: [0.9, 1.05], where: (x, z, p) => (p.plan.path.near(x, z).d > 2.2 && inside(FIELD, -p.plan.m * x, z) < -0.8 && hypot(x - p.plan.bar.x, z - p.plan.bar.z) > 4.6 && inside(PEN, p.plan.m * x, z) < -0.8 && z < 9 ? 0.8 : 0) },
    { kind: 'hay_roll', name: 'far roll', reach: 32, step: 6, min: 0.1, most: 0.35, size: [1, 1.3], where: (x, z) => (hypot(x, z) > 18 && abs(x) > 3 ? 1 : 0) },
    { kind: 'wheat', step: 0.36, min: 0.45, most: 1, size: [0.85, 1.15], where: (x, z, p) => (inside(FIELD, -p.plan.m * x, z) > 0.45 ? (p.on(x, z) === 'wheat field' || p.on(x, z) === 'furrow' ? 1 : 0.2) : 0) },
    { kind: 'pumpkin', step: 0.8, min: 0.05, most: 0.45, size: [0.7, 1.5], where: (x, z, p) => { const h = p.plan.homes[0]; return hypot(x - h.x, z - h.z + 3.4) < 1.5 || hypot(x - p.plan.barn.x + p.plan.m * 4.7, z - p.plan.barn.z - 2.6) < 1.0 ? 1 : 0; } },
    { kind: 'grass', step: 0.8, min: 0.06, most: 0.7, size: [0.7, 1.5], where: (x, z, p) => (/grass/.test(p.on(x, z)) ? 1 : 0) },
  ],

  pieces(p, put) {
    const { m, mill, barn, homes, bar, path } = p.plan, { hard } = p, H = p.H;
    put('mill', 'windmill', mill); put('sails', 'sails', { x: mill.x + sin(mill.turn) * 1.5, z: mill.z + cos(mill.turn) * 1.5, turn: mill.turn, y: 6.02, on: [mill.x, mill.z] });
    put('barn', 'barn', barn); for (const h of homes) put('home/' + h.i, 'cottage', { ...h, v: (h.i + p.dice('home', 0).int(0, 0, 2)) % 3 });
    // a row of fence from a to b: each two metres lean with the ground
    const row = (id, x0, z0, x1, z1, need, gap = -1) => { const n = round(hypot(x1 - x0, z1 - z0) / 2), t = Math.atan2(-(z1 - z0), x1 - x0), ux = (x1 - x0) / n, uz = (z1 - z0) / n; for (let i = 0; i < n; i++) if (i !== gap) { const x = x0 + ux * (i + 0.5), z = z0 + uz * (i + 0.5); put(`fence/${id}/${i}`, 'fence', { x, z, turn: t, lean: [0, Math.atan2(H(x + ux / 2, z + uz / 2) - H(x - ux / 2, z - uz / 2), 2)], need }); } };
    const F = FIELD, a = -m; row('road', a * F.x0, F.z0, a * F.x0, F.z1, 0, 3); row('back', a * F.x0, F.z1, a * F.x1, F.z1, 0.15); row('front', a * F.x0, F.z0, a * F.x1, F.z0, 0.3); row('side', a * F.x1, F.z0, a * F.x1, F.z1, 0.5);
    put('gate', 'gate', { x: a * F.x0, z: F.z0 + 6, turn: m > 0 ? 0.5 : PI - 0.5 });
    const P = PEN; row('pen/road', m * P.x0, P.z0, m * P.x0, P.z1, 0.25); row('pen/barn', m * P.x0, P.z1, m * P.x1, P.z1, 0.25, 0); row('pen/south', m * P.x0, P.z0, m * P.x1, P.z0, 0.45); row('pen/side', m * P.x1, P.z0, m * P.x1, P.z1, 0.45);
    if (hard > 0.35) row('bar', bar.x - m * 2.6, bar.z, bar.x + m * 1.4, bar.z, 0);
    // animals keep apart by standing on a loose grid
    ['cow', 'sheep', 'cow', 'sheep', 'sheep', 'sheep'].forEach((k, i) => { const d = p.dice('beast', i); put(`${k}/${i}`, k, { x: m * (P.x0 + 1.5 + (i % 3) * 2.4 + d.range(0, 0, 0.6)), z: P.z0 + 1.4 + (i % 2) * 2.6 + d.range(1, 0, 0.6), turn: d(2) * 6.3, need: [0.1, 0.3, 0.45, 0.6, 0.7, 0.85][i] }); });
    for (let i = 0; i < 6; i++) { const d = p.dice('hen', i); put('hen/' + i, 'hen', { x: barn.x - m * d.range(0, 4.6, 7.2), z: barn.z + (i % 2 ? 1 : -1) * d.range(1, 1.8, 3.4), turn: d(2) * 6.3, need: 0.05 + i * 0.12 }); }
    put('trough', 'trough', { x: m * (P.x0 + 4), z: P.z1 - 0.7, need: 0.3 }); put('scarecrow', 'scarecrow', { x: a * (F.x0 + 5.2), z: F.z0 + 5.4, turn: m * PI / 2, need: 0.15 });
    // beside the barn: bales in a stack, more of them with the slider
    const bx = barn.x - m * 1.2, bz = barn.z + 4.1; [[0, 0, 0], [1.15, 0, 0], [0.55, 0.5, 0], [2.3, 0, 0], [1.7, 0.5, 0], [1.1, 1, 0]].forEach(([x, y], i) => put('bale/' + i, 'bale', { x: bx + m * x, z: bz, y, on: [bx, bz], turn: (p.dice('bale', i)(0) - 0.5) * 0.16, need: i * 0.09 }));
    put('cart', 'cart', { x: m * 4.3 + (p.dice('cart')(0) - 0.5), z: 5.9, turn: m * 0.7 + PI, need: 0.05 }); put('well', 'well', { x: -m * 2.6, z: 8.9, need: 0.2 });
  },
};

/** the corners of a plain box as triangles, for a collider that is simpler than the picture */
function hull(x, h, z, mx = 0) { const c = (a, b, d) => [mx + a * x, b * h, d * z], Q = [[[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]]]; return Q.flatMap(([a, b, d, e]) => [a, b, d, a, d, e].flatMap((k) => c(...k))); }
