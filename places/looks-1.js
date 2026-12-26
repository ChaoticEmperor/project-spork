// ─────────────────────────────────────────────────────────────────────────────
// looks-1.js — seen shapes that several places need and shape.js has not: skins drawn over rings, ribbed cactus, layered rock, animals, thatch, straw, bamboo, vines.
// Only for `real.make` of a kind. Everything takes b = Shape and d = the dice of this variant, like the plants in leaves.js. No colliders here.
// ─────────────────────────────────────────────────────────────────────────────
import { sin, cos, PI, TAU, max, min, abs, lerp, clamp, hypot, noise, step } from './kit.js';
import { BASIC } from './model.js';
import { bush, tuft } from './leaves.js';

/** A skin over rings of points. rings: [[[x, y, z], …], …], all with the same number of points. Seen from where the rings are going, the points run against the clock. `ends`: close both ends */
export function skin(b, rings, colour, o = {}) {
  const T = [], n = rings[0].length, mid = (R) => R.reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n, m[2] + p[2] / n], [0, 0, 0]);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = rings[i][j], c = rings[i][(j + 1) % n], e = rings[i + 1][j], f = rings[i + 1][(j + 1) % n]; T.push(...a, ...c, ...f, ...a, ...f, ...e); }
  if (o.ends !== false) { const A = rings[0], Z = rings[rings.length - 1], ma = mid(A), mz = mid(Z); for (let j = 0; j < n; j++) T.push(...ma, ...A[(j + 1) % n], ...A[j], ...mz, ...Z[j], ...Z[(j + 1) % n]); }
  return b.tris(T, colour, { angle: 1.1, ...o });
}
/** The body of an animal or anything else that is round and lies along z. spine: [[z, y, half width, half height], …] from the tail to the nose */
export const body = (b, spine, colour, o = {}) => { const n = o.sides ?? 12; return skin(b, spine.map(([z, y, w, h, x = 0]) => Array.from({ length: n }, (_, j) => { const a = j / n * TAU, s = sin(a); return [x + w * cos(a), y + h * s * (s < 0 ? o.belly ?? 1 : 1), z]; })), colour, o); };
/** Something that stands: rows [[radius, y], …], `dent(angle, y)` → factor on the radius */
export const standing = (b, rows, colour, dent = () => 1, o = {}) => { const n = o.sides ?? 20, [X, Z] = o.mid ?? [0, 0]; return skin(b, rows.map(([r, y]) => Array.from({ length: n }, (_, j) => { const a = j / n * TAU, q = r * dent(a, y); return [X + q * sin(a), y, Z + q * cos(a)]; })), colour, o); };
/** Colours by place: everything `draw` adds to b gets each corner multiplied by f(x, y, z) → a number or [r, g, b]. Patches on a cow, layers in a rock, light ribs on a cactus */
export function dyed(b, f, draw) {
  const S = [b.body, b.green], from = S.map((s) => s.p.length / 3); draw();
  S.forEach((s, k) => { for (let i = from[k]; i < s.p.length / 3; i++) { const q = f(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]); for (let c = 0; c < 3; c++) s.c[i * 4 + c] = min(1, s.c[i * 4 + c] * (typeof q === 'number' ? q : q[c])); } }); return b;
}

// ── desert ──
/** one stem of a cactus along points [[x, y, z, r], …]: a star with `ribs` rounded ribs, pale spines along each, a round top */
export function cactus(b, points, { ribs = 12, deep = 0.16, colour = 'tint' } = {}) {
  const n = ribs * 2, L = points.length, R = []; let sx = [1, 0, 0]; const norm = (v) => { const l = hypot(...v) || 1; return v.map((x) => x / l); }, dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const ring = (p, d, r, along = 0) => { let x = sx.map((v, i) => v - d[i] * dot(sx, d)); x = norm(x); sx = x; const z = [x[1] * d[2] - x[2] * d[1], x[2] * d[0] - x[0] * d[2], x[0] * d[1] - x[1] * d[0]]; return Array.from({ length: n }, (_, j) => { const a = -j / n * TAU, q = r * (j % 2 ? 1 - deep : 1); return [0, 1, 2].map((k) => p[k] + d[k] * along + (x[k] * cos(a) + z[k] * sin(a)) * q); }); };
  for (let i = 0; i < L; i++) { const a = points[max(0, i - 1)], c = points[min(L - 1, i + 1)], d = norm([c[0] - a[0], c[1] - a[1], c[2] - a[2]]); R.push(ring(points[i], d, points[i][3])); if (i === L - 1) for (const [u, r] of [[0.45, 0.88], [0.78, 0.6], [0.95, 0.26]]) R.push(ring(points[i], d, points[i][3] * r, points[i][3] * u)); }
  const at = b.body.c.length; skin(b, R, colour, { angle: 1.25, stuff: 'skin' }); let k = at; const lit = (j) => (j % 2 ? 0.66 : 1.0);      // (the grooves are darker, the ribs carry the spines)
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) for (const q of [j, j + 1, j + 1, j, j + 1, j]) { for (let c = 0; c < 3; c++) b.body.c[k + c] *= lit(q); k += 4; }
}
/** thick pointed leaves in a rosette (agave) */
export function agave(b, d, { n = 15, long = 0.52, wide = 0.055, colour = 'tint' } = {}) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + 0.2 * d(i), t = i / (n - 1), l = long * (0.8 + 0.3 * d(i + 30)) * (1 - 0.25 * t), up = lerp(0.25, 1.35, t ** 0.8), P = [0, 0.35, 0.72, 1].map((s) => { const u = up + 0.25 * s, r = l * s * cos(u) + 0.03, y = l * s * sin(u) + 0.02, w = wide * [0.75, 1, 0.62, 0.02][Math.round(s * 3)] ; return [[r, y + w * 0.35, w], [r, y - w * 0.1, 0], [r, y + w * 0.35, -w], [r, y - w * 0.5, 0]].map(([x, h, z]) => [x * sin(a) + z * cos(a), h, x * cos(a) - z * sin(a)]); });
    skin(b, P, colour, { angle: 0.7, ends: false, stuff: 'skin', hue: [0.8 + 0.2 * d(i + 60), 0.85 + 0.15 * d(i + 60), 0.9], shade: 0.7 + 0.3 * t });
  }
}
/** colour factor of layered rock at height y, the same rhythm as `bands` metres thick stripes with thin ones in them */
export const layers = (n) => (x, y, z) => { const w = y + 0.18 * n(x * 0.5, z * 0.5), s = 0.6 * n(w * 1.4, 7) + 0.4 * n(w * 4.7, 3); return [0.86 + 0.36 * s, 0.82 + 0.42 * s, 0.8 + 0.42 * s]; };

// ── buildings and farm things ──
/** Turns the picture of everything `draw` adds by a quarter: tiles and thatch have to run down the roof, not along it */
export function turned(b, draw) { const from = b.body.t.length; draw(); for (let i = from, t = b.body.t; i < t.length; i += 4) { const x = t[i], z = t[i + 2]; t[i] = t[i + 1]; t[i + 1] = -x; t[i + 2] = t[i + 3]; t[i + 3] = z; } return b; }
/** Two roof halves, ridge along x: w long, half: metres from the ridge to the eaves (level), y0 eaves, y1 ridge, thick. `sag`: the ridge of an old house hangs through */
export function roof(b, { w, half, y0, y1, thick = 0.12, colour, stuff = 'roof', mid = [0, 0], sag = 0.03, under = '#5f4c3b', parts = 5, soft = 0 }) {
  const rows = soft ? [[0, 1], [0.12, 0.93], [0.5, 0.53], [0.92, 0.07], [1, -0.02]] : [[0, 1], [0.5, 0.5], [1, 0]], P = (s, u, k, lift) => { const x = (u / parts - 0.5) * w, [f, h] = rows[k]; return [mid[0] + x, lerp(y0, y1, h) + lift - sag * sin(u / parts * PI) * (1 - f * 0.6), mid[1] + s * half * f]; };
  for (const s of [-1, 1]) { const T = [], U = [], q = (L, a, c, e, g) => (s > 0 ? L.push(...a, ...c, ...e, ...a, ...e, ...g) : L.push(...a, ...e, ...c, ...a, ...g, ...e)); for (let i = 0; i < parts; i++) for (let k = 0; k < rows.length - 1; k++) { q(T, P(s, i, k, thick), P(s, i, k + 1, thick), P(s, i + 1, k + 1, thick), P(s, i + 1, k, thick)); q(U, P(s, i, k, 0), P(s, i + 1, k, 0), P(s, i + 1, k + 1, 0), P(s, i, k + 1, 0)); }
    const E = []; for (let i = 0; i < parts; i++) q(E, P(s, i, rows.length - 1, thick), P(s, i, rows.length - 1, 0), P(s, i + 1, rows.length - 1, 0), P(s, i + 1, rows.length - 1, thick)); for (let k = 0; k < rows.length - 1; k++) { q(E, P(s, 0, k, thick), P(s, 0, k, 0), P(s, 0, k + 1, 0), P(s, 0, k + 1, thick)); q(E, P(s, parts, k, 0), P(s, parts, k, thick), P(s, parts, k + 1, thick), P(s, parts, k + 1, 0)); }
    b.tris(T, colour, { stuff, angle: 0.9 }); b.tris(U, under, { stuff: 'boards' }); b.tris(E, soft ? colour : under, { stuff: soft ? stuff : 'wood' }); }
  return b;
}
/** the two triangles of wall under such a roof */
export const gables = (b, { x, half, y0, y1, colour, stuff }) => { const T = []; for (const s of [-1, 1]) { const a = [s * x, y0, half], c = [s * x, y0, -half], e = [s * x, y1, 0]; T.push(...(s > 0 ? [...a, ...c, ...e] : [...c, ...a, ...e])); } return b.tris(T, colour, { stuff }); };
/** A window: frame, bars, a room behind the glass. at: middle of its lower edge, turn: which way it looks */
export function pane(b, at, w, h, { turn = 0, frame = '#b3aa98', light = '#ffd9a0', on = 0.3, bars = 1, sill = '#8d8880', shutters = null } = {}) {
  const o = (x, y, z) => [at[0] + cos(turn) * x + sin(turn) * z, at[1] + y, at[2] - sin(turn) * x + cos(turn) * z], f = 0.055; b.box(w - 0.04, h - 0.04, 0.03, light, { at: o(0, 0.02, 0), turn, glow: on, stuff: 'room' });
  for (const s of [-1, 1]) b.box(f, h, 0.07, frame, { at: o(s * (w / 2 - f / 2), 0, 0.02), turn, stuff: 'painted' }); for (const y of [0, h - f]) b.box(w - f * 2, f, 0.07, frame, { at: o(0, y, 0.02), turn, stuff: 'painted' });
  for (let i = 1; i <= bars; i++) b.box(0.028, h - 0.1, 0.05, frame, { at: o((i / (bars + 1) - 0.5) * w, 0.05, 0.015), turn, stuff: 'painted' }); b.box(w - 0.1, 0.028, 0.048, frame, { at: o(0, h * 0.56, 0.015), turn, stuff: 'painted' }); if (sill) b.box(w + 0.14, 0.05, 0.17, sill, { at: o(0, -0.05, 0.05), turn, stuff: 'concrete' });
  if (shutters) for (const s of [-1, 1]) { b.box(w * 0.42, h + 0.02, 0.035, shutters, { at: o(s * (w * 0.72), -0.01, 0.025), turn, stuff: 'boards' }); for (const y of [0.14, 0.78]) b.box(w * 0.38, 0.06, 0.02, shutters, { at: o(s * (w * 0.72), h * y, 0.05), turn, stuff: 'painted' }); }
}
/** a wooden wheel with an iron tyre, its axle along x */
export function wheel(b, x, y, z, r, { wood = '#75604a', spokes = 10, thick = 0.07 } = {}) {
  const R = [], n = 28; for (const [q, h] of [[r - 0.075, 0.5], [r - 0.012, 0.5], [r - 0.012, 0.42], [r, 0.42], [r, -0.42], [r - 0.012, -0.42], [r - 0.012, -0.5], [r - 0.075, -0.5], [r - 0.075, 0.5]]) R.push(Array.from({ length: n }, (_, j) => { const a = -j / n * TAU; return [x + h * thick, y + q * cos(a), z + q * sin(a)]; }));
  for (let i = 0; i < 8; i++) skin(b, [R[i], R[i + 1]], i > 1 && i < 5 ? '#3a3633' : wood, { ends: false, angle: 0.5, stuff: i > 1 && i < 5 ? 'rust' : 'wood' });
  for (let i = 0; i < spokes; i++) { const a = i / spokes * TAU; b.post(0.022, 0.018, r - 0.1, wood, { at: [x, y + 0.05 * cos(a), z + 0.05 * sin(a)], lean: [a, 0], stuff: 'wood' }); } b.post(0.075, 0.06, thick * 2.4, wood, { at: [x - thick * 1.2, y, z], lean: [0, -PI / 2], sides: 8, stuff: 'wood' });
}
/** loose stalks that stick out of straw, thatch and sleeves */
export const wisps = (b, d, n, spot, { size = 0.28, colour = '#b0925a', from = 0 } = {}) => { for (let i = 0; i < n; i++) { const [x, y, z, turn, lean] = spot(i), s = size * (0.7 + 0.6 * d(from + i)); b.card('blades', s, s, colour, { at: [x, y, z], turn, lean: [lean, 0.6 * (d(from + i + 50) - 0.5)], shade: 0.9 }); } };
export function pumpkin(b, r = 0.24, h = 0.27, colour = 'tint') { standing(b, [[r * 0.3, 0.015], [r * 0.72, 0], [r * 0.98, h * 0.3], [r, h * 0.52], [r * 0.84, h * 0.84], [r * 0.45, h], [r * 0.1, h * 0.9]], colour, (a) => 0.9 + 0.1 * abs(sin(a * 5)) ** 0.6, { sides: 30, stuff: 'skin', angle: 0.9 }); b.limb([[0, h * 0.86, 0], [0.01, h + 0.03, 0.005], [0.045, h + 0.085, 0.02]], 0.026, 0.017, '#6b6a3a', { sides: 6, stuff: 'wood' }); }

// ── animals ── the solid parts stay where the simple shapes have them: legs, trunk, head
const leg = (b, x, z, h, r, colour, hoof = '#2a2522', bend = 0.02) => { b.limb([[x * 0.92, h * 1.12, z], [x, h * 0.55, z + bend], [x, h * 0.42, z - bend * 0.4], [x, 0.09, z - bend]], r * 1.75, r * 0.8, colour, { sides: 8, stuff: 'plaster' }).post(r * 1.05, r * 0.86, 0.075, hoof, { at: [x, 0, z - bend + 0.012], sides: 8, stuff: 'plaster' }); };
export function cow(b, d) {
  const n = noise(4, 'cow'), hide = (x, y, z) => (n(x * 2.6 + 3, y * 1.8 + z * 2.2) > 0.1 && y > 0.42 ? [0.2, 0.15, 0.13] : 1);
  dyed(b, hide, () => { body(b, [[-0.72, 0.98, 0.07, 0.1], [-0.68, 0.97, 0.2, 0.22], [-0.55, 0.95, 0.27, 0.29], [-0.3, 0.9, 0.31, 0.32], [0, 0.88, 0.325, 0.33], [0.3, 0.9, 0.295, 0.33], [0.5, 0.95, 0.24, 0.3], [0.62, 1.0, 0.185, 0.26], [0.74, 1.08, 0.14, 0.205], [0.86, 1.14, 0.115, 0.15]], 'tint', { stuff: 'plaster', sides: 16 });
    for (const x of [-0.2, 0.2]) { leg(b, x, 0.46, 0.62, 0.052, 'tint'); leg(b, x, -0.52, 0.66, 0.056, 'tint', '#2a2522', -0.035); } });
  body(b, [[0.72, 1.18, 0.06, 0.07], [0.8, 1.2, 0.115, 0.125], [0.92, 1.17, 0.12, 0.13], [1.06, 1.09, 0.085, 0.1], [1.17, 1.02, 0.08, 0.085]], 'tint', { stuff: 'plaster', sides: 14 }); body(b, [[1.13, 1.035, 0.083, 0.088], [1.2, 1.0, 0.08, 0.078], [1.245, 0.985, 0.055, 0.052]], '#8a6257', { stuff: 'plaster', sides: 14 });
  for (const s of [-1, 1]) { b.limb([[s * 0.08, 1.26, 0.8], [s * 0.17, 1.32, 0.8], [s * 0.2, 1.41, 0.84]], 0.022, 0.005, '#a89f86', { sides: 6, stuff: 'plaster' }).ball(0.018, '#17120f', { at: [s * 0.107, 1.205, 0.95] }).ball(0.013, '#2a1c18', { at: [s * 0.035, 1.0, 1.24] }); skin(b, [[0.1, 0.03], [0.17, 0.052], [0.25, 0.034], [0.29, 0.006]].map(([x, w]) => Array.from({ length: 8 }, (_, j) => { const a = -s * j / 8 * TAU; return [s * x, 1.235 - x * 0.12 + 0.012 * cos(a), 0.79 + w * sin(a)]; })), 'tint', { stuff: 'plaster' }); }
  b.ball(0.135, '#a9796a', { at: [0, 0.6, -0.36], squash: [0.95, 0.75, 1.1], stuff: 'plaster' }).limb([[0, 1.1, -0.7], [0, 1.0, -0.77], [0, 0.72, -0.775], [0.01, 0.48, -0.76]], 0.02, 0.012, 'tint', { sides: 5, stuff: 'plaster' }).lathe([[0.012, 0], [0.035, 0.05], [0.028, 0.15], [0.008, 0.2]], '#2a2320', { at: [0.01, 0.31, -0.76], sides: 6, stuff: 'cloth' });
}
export function sheep(b, d) {
  const n = noise(8, 'wool'), wool = (z, y, w, h) => Array.from({ length: 20 }, (_, j) => { const a = j / 20 * TAU, k = 1 + 0.1 * n(a * 2.2 * min(1, 1), z * 7) + 0.05 * n(j * 1.7, z * 13 + 4); return [w * cos(a) * k, y + h * sin(a) * k * (sin(a) < 0 ? 0.86 : 1), z]; });
  skin(b, [[-0.53, 0.66, 0.1, 0.1], [-0.49, 0.66, 0.24, 0.23], [-0.37, 0.66, 0.33, 0.31], [-0.22, 0.65, 0.37, 0.335], [-0.06, 0.64, 0.375, 0.34], [0.1, 0.645, 0.37, 0.335], [0.26, 0.66, 0.34, 0.32], [0.39, 0.69, 0.27, 0.28], [0.48, 0.74, 0.18, 0.2], [0.53, 0.77, 0.12, 0.13]].map((q) => wool(...q)), 'tint', { stuff: 'moss', angle: 1.3 });
  body(b, [[0.44, 0.82, 0.075, 0.09], [0.55, 0.81, 0.085, 0.095], [0.66, 0.75, 0.065, 0.075], [0.755, 0.7, 0.045, 0.05], [0.775, 0.695, 0.025, 0.03]], '#37302b', { stuff: 'skin', sides: 10 }); b.ball(0.1, 'tint', { at: [0, 0.89, 0.49], squash: [0.95, 0.6, 1], stuff: 'moss' });
  for (const s of [-1, 1]) { skin(b, [[0.07, 0.02], [0.13, 0.036], [0.19, 0.006]].map(([x, w]) => Array.from({ length: 6 }, (_, j) => { const a = -s * j / 6 * TAU; return [s * x, 0.84 - x * 0.2 + 0.01 * cos(a), 0.51 + w * sin(a)]; })), '#37302b', { stuff: 'skin' }); for (const z of [-0.27, 0.27]) b.limb([[s * 0.16, 0.45, z], [s * 0.165, 0.2, z + 0.01], [s * 0.165, 0, z]], 0.042, 0.027, '#37302b', { sides: 6, stuff: 'skin' }); }
}
export function hen(b, d) {
  body(b, [[-0.17, 0.32, 0.008, 0.045], [-0.13, 0.27, 0.05, 0.075], [-0.05, 0.225, 0.08, 0.09], [0.04, 0.22, 0.082, 0.09], [0.1, 0.25, 0.062, 0.085], [0.13, 0.31, 0.042, 0.06], [0.145, 0.37, 0.034, 0.04], [0.17, 0.4, 0.026, 0.026], [0.2, 0.395, 0.01, 0.01]], 'tint', { sides: 10, stuff: 'cloth' });
  for (let i = 0; i < 4; i++) b.card('blades', 0.12, 0.17, 'tint', { at: [0.02 * (i - 1.5), 0.24, -0.1], lean: [-0.55 - 0.12 * i, 0], shade: 0.8 }); b.limb([[0, 0.41, 0.13], [0, 0.45, 0.15], [0, 0.435, 0.185]], 0.012, 0.008, '#8f2d22', { sides: 4, stuff: 'skin' }).limb([[0, 0.393, 0.195], [0, 0.386, 0.225]], 0.009, 0.002, '#a98a3e', { sides: 4 }); for (const s of [-1, 1]) b.limb([[s * 0.035, 0.17, 0], [s * 0.038, 0.09, 0.012], [s * 0.038, 0.004, 0]], 0.012, 0.006, '#a8853c', { sides: 4 }).box(0.03, 0.006, 0.06, '#a8853c', { at: [s * 0.038, 0, 0.018] });
}

/** autumn is not one colour: greener inside and low, some twigs already brown. For trees out of leaves.js: autumn(b, d, () => broadleaf(b, d, …)) */
export const autumn = (b, d, draw) => { const n = noise(6, 'autumn'), e = 9 * d(77); return dyed(b, (x, y, z) => { const k = n(x * 1.7 + e, y * 1.9 + z * 1.3), q = n(x * 5 + z * 4, y * 5 + e); return [clamp(0.84 + 0.2 * k + 0.14 * q, 0.5, 1), clamp(0.88 - 0.2 * k + 0.14 * q, 0.5, 1), clamp(0.8 + 0.25 * q, 0.4, 1)]; }, draw); };

// ── jungle ──
/** Creepers on a wall edge: a cushion on top and strands down the front, towards -z. hang: metres */
export function creeper(b, d, { wide = 1.1, hang = 0.7, n = 9, colour = 'tint' } = {}) {
  for (let i = 0; i < 4; i++) b.card('ivy', 0.5, 0.46, colour, { at: [(i - 1.5) * wide * 0.24, 0.035 + 0.01 * i, 0.32 - 0.05 * d(i)], turn: PI + 0.5 * (d(i + 4) - 0.5), lean: [1.42, 0], round: [0, -0.4, 0.2], shade: 0.9, bend: 0.25 });
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * wide, l = hang * (0.45 + 0.8 * d(i + 10)), s = 0.24 + 0.14 * d(i + 30); for (let y = 0, k = 0; y < l; y += s * 0.62, k++) b.card('ivy', s, s, colour, { at: [x + 0.06 * sin(k * 2 + i), 0.05 - y, -0.06 - 0.035 * d(i * 5 + k + 40)], turn: PI + 0.7 * (d(i * 7 + k + 50) - 0.5), lean: [2.85, 0.5 * (d(i * 3 + k + 60) - 0.5)], sway: 0.12, shade: 1 - 0.35 * d(i * 9 + k), hue: [0.7 + 0.3 * d(i * 4 + k + 70), 0.8 + 0.2 * d(i + k + 80), 0.75] }); }
}
/** a rope of leaves hanging from (x, y, z), l metres long */
export function liana(b, d, [x, y, z], l, { k = 0, colour = 'tint', leafy = 7, r = 0.012 } = {}) {
  const P = Array.from({ length: 5 }, (_, i) => { const t = i / 4; return [x + 0.12 * (d(k + i) - 0.5) * (i ? 1 : 0), y - l * t, z + 0.12 * (d(k + i + 9) - 0.5) * (i ? 1 : 0)]; }); b.limb(P, r, r * 0.6, '#5d5138', { sides: 4, stuff: 'bark', sway: 0 });
  for (let i = 0; i < leafy; i++) { const t = (i + 0.4) / leafy, q = P[min(3, Math.floor(t * 4))], s = 0.17 + 0.12 * d(k + i + 20); b.card('ivy', s, s, colour, { at: [q[0], y - l * t, q[2]], turn: i * 2.4 + k, lean: [2.3 + 0.5 * d(k + i + 30), 0], sway: 0.25, shade: 0.7 + 0.3 * d(k + i + 40) }); }
}
/** roots that stand out from a big trunk like planks */
export function buttress(b, d, { r = 0.42, n = 6, high = 1.5, out = 0.75, colour = '#75675a' } = {}) {
  for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.35 * d(i + 200), h = high * (0.7 + 0.5 * d(i + 210)), l = out * (0.75 + 0.5 * d(i + 220)), S = sin(a), K = cos(a), rows = [[0, 1], [0.12, 0.7], [0.3, 0.42], [0.55, 0.2], [0.85, 0.07], [1, -0.05]].map(([f, y]) => { const q = r * 0.55 + l * f, w = lerp(0.075, 0.035, f); return [[q * S + w * K, -0.12, q * K - w * S], [q * S + w * K * 0.7, h * y, q * K - w * S * 0.7], [q * S - w * K * 0.7, h * y, q * K + w * S * 0.7], [q * S - w * K, -0.12, q * K + w * S]]; }); skin(b, rows, colour, { stuff: 'bark', angle: 0.8 }); }
}
/** A carved head of stone that looks along +z, 2.7 m high: a smooth block pushed in and out where eyes, nose, lips and helmet are */
export function idol(b, colour = 'tint') {
  const bump = (x, y, a, c, w, h) => Math.exp(-(((x - a) / w) ** 2) - ((y - c) / h) ** 2), n = noise(9, 'idol'), N = 60, M = 42, R = [];
  for (let i = 0; i <= M; i++) { const y = 0.3 + 2.42 * i / M, u = (y - 0.3) / 2.42, k = (1 - abs(2 * u - 1) ** (u > 0.5 ? 3.2 : 7)) ** 0.36 * (0.9 + 0.1 * step(0, 0.45, u)); R.push(Array.from({ length: N }, (_, j) => { const a = j / N * TAU, s = sin(a), c = cos(a), sq = (v) => Math.sign(v) * abs(v) ** 0.72; let x = 0.92 * sq(s) * k, z = 0.72 * sq(c) * k; const f = max(0, c) ** 0.5, X = abs(x);
    const helm = 0.075 * step(1.93, 1.97, y) - 0.05 * bump(0, y, 0, 2.18, 9, 0.02) + 0.03 * bump(0, y, 0, 2.05, 9, 0.03); x *= 1 + helm; z *= 1 + helm;
    if (f > 0) z += f * (0.27 * bump(x, y, 0, 1.2, 0.19, 0.15) + 0.17 * bump(x, y, 0, 1.45, 0.1, 0.24) + 0.1 * bump(X, y, 0.4, 1.8, 0.33, 0.085) - 0.13 * bump(X, y, 0.4, 1.56, 0.24, 0.1) + 0.1 * bump(X, y, 0.4, 1.555, 0.15, 0.06) + 0.15 * bump(x, y, 0, 0.9, 0.36, 0.055) + 0.13 * bump(x, y, 0, 0.7, 0.31, 0.06) - 0.07 * bump(x, y, 0, 0.8, 0.42, 0.018) + 0.07 * bump(X, y, 0.52, 1.1, 0.2, 0.2) + 0.09 * bump(x, y, 0, 0.47, 0.3, 0.09) - 0.05 * bump(X, y, 0.3, 1.0, 0.05, 0.16));
    x += Math.sign(s) * (0.13 * bump(z, y, -0.05, 1.42, 0.17, 0.36) + 0.1 * bump(z, y, 0.0, 0.92, 0.12, 0.12)); const w = 1 + 0.018 * n(x * 3 + 5, y * 3 + z * 2) + 0.012 * n(x * 9, y * 9 + z * 7); return [x * w, y, z * w]; })); }
  skin(b, R, colour, { stuff: 'rock', angle: 0.75, ends: true });
}

/** The old `make` once more with small changes: f(word, arguments) → other arguments, or null to leave that shape out. Saves writing a whole shape again */
export function retouch(b, f) { const P = new Proxy(b, { get: (t, word) => (typeof t[word] === 'function' ? (...a) => { const q = f(word, a); if (q) t[word](...q); return P; } : word === 'solids' ? [] : t[word]) }); return P; }
/** a bowl with a fire in it, drawn into a box of 1 × 1 × 1 (for the lamp box of a place) */
export const fire = (b) => { b.lathe([[0.3, 0], [0.62, 0.55], [0.66, 0.8], [0.56, 0.72], [0.2, 0.5]], '#3d3732', { sides: 14, stuff: 'metal' }); for (const [x, z, r, h] of [[0, 0, 0.3, 2.6], [0.2, 0.1, 0.18, 1.6], [-0.18, 0.12, 0.17, 1.9], [0.02, -0.2, 0.16, 1.5]]) b.lathe([[r * 0.7, 0.4], [r, 0.7], [r * 0.7, 0.7 + h * 0.3], [r * 0.22, 0.7 + h * 0.7], [0, 0.7 + h]], '#ff9a3c', { at: [x, 0, z], sides: 7, glow: 0.95, sway: 0.5, stuff: 'skin' }); };

/** What grows between the trees further off, seen as one wall of green: a few very large cards around a trunk */
export function thicket(b, d, { n = 16, wide = 2.6, high = 1.7, leaves = ['ivy', 'palm', 'banana', 'fern'], colour = 'tint' } = {}) {
  for (let i = 0; i < n; i++) { const a = i * 2.4 + d(i + 400), r = wide * (0.35 + 0.65 * d(i + 420)), s = high * (0.55 + 0.6 * d(i + 440)), leaf = leaves[i % 3 ? 0 : 1 + (i / 3 | 0) % (leaves.length - 1)]; b.card(leaf, s * 1.15, s, colour, { at: [r * sin(a), -0.12, r * cos(a)], turn: d(i + 460) * 6, lean: [0.3 * d(i + 480), 0.3 * (d(i + 500) - 0.5)], round: [0, -1.5, 0], shade: 0.75 + 0.25 * d(i + 520), foot0: 0.35, hue: [0.75 + 0.25 * d(i + 540), 0.8 + 0.2 * d(i + 560), 0.7] }); }
}

/** The common rock, tuft of grass and bush of every place, seen as real ones: `kinds: { rock: wild.rock({ top: 'moss' }) }`. The simple shapes and colliders stay the common ones */
export const wild = {
  rock: ({ tints = ['#77736b', '#857d70', '#6c6a68'], ...o } = {}) => ({ ...BASIC.rock, real: { stuff: 'rock', tints, ...o } }),
  grass: ({ tints = ['#5f6b32', '#6d7038', '#52602c'], h = 0.33, w = 0.36 } = {}) => ({ ...BASIC.grass, real: { tints, make: (b, d) => tuft(b, d, { h, w }) } }),
  bush: ({ tints = ['#50602f', '#5d6a34', '#45562d'], leaf = 'twig', far = true, cards = 30 } = {}) => ({ ...BASIC.bush, real: { far, tints, make: (b, d, v, far) => { b.limb([[0, -0.05, 0], [0.04, 0.2, 0.02], [0.1, 0.42, 0.05]], 0.03, 0.01, '#6a5a48', { stuff: 'bark', sides: 4 }); bush(b, d, { balls: [[0, 0.33, 0, 0.46], [0.38, 0.22, 0.12, d.range(0, 0.25, 0.36)]], leaf, cards, size: 0.36, far }); } } }),
};

// ── winter ──
/** Frozen water that ran down: a column from y1 down to y0, thick above, with folds. up: true = it grows from the floor instead */
export function icicle(b, d, k, { x = 0, z = 0, y0 = 0, y1 = 3, r = 0.4, colour = '#9fb9c4', up = false, sides = 12, tip = 0.04 } = {}) {
  const n = noise(k, 'ice'), rows = Array.from({ length: 9 }, (_, i) => { const t = i / 8, w = up ? 1 - t : t; return [max(tip * r, r * (w ** 0.75) * (0.86 + 0.25 * n(t * 5, k)) + (up ? 0 : 0.05 * r)), lerp(y0, y1, t)]; });
  standing(b, rows, colour, (a, y) => 1 + 0.17 * n(2.4 * sin(a) + k, 2.4 * cos(a) + y * 0.35) + 0.08 * abs(sin(a * 4 + n(y, k) * 1.5)), { sides, mid: [x, z], stuff: 'ice', angle: 1.0 });
}
/** a soft heap: snow, sand, earth. w, h, l: whole size, its foot runs out flat */
export function heap(b, w, h, l, colour, { at = [0, 0, 0], stuff = 'snow', seed = 1, sides = 22, rough = 0.12 } = {}) { const n = noise(seed, 'heap'), R = [[1.06, -0.06], [0.97, 0.05], [0.84, 0.24], [0.66, 0.53], [0.45, 0.78], [0.22, 0.94], [0.04, 1]]; skin(b, R.map(([r, y]) => Array.from({ length: sides }, (_, j) => { const a = j / sides * TAU, q = r * (1 + rough * n(1.6 * sin(a) + 3, 1.6 * cos(a) + y)); return [at[0] + w / 2 * q * sin(a), at[1] + h * y * (1 + rough * n(r * 3 * sin(a), r * 3 * cos(a))), at[2] + l / 2 * q * cos(a)]; })), colour, { stuff, angle: 1.3 }); }

// ── fields ──
export function scarecrow(b, d, coat = '#3f5358') { b.post(0.035, 0.03, 1.65, '#6a5b4b', { sides: 6, stuff: 'wood' }).limb([[-0.78, 1.27, 0], [0, 1.29, 0], [0.78, 1.25, 0]], 0.025, 0.025, '#6a5b4b', { stuff: 'wood' }); standing(b, [[0.27, 0.66], [0.25, 0.8], [0.2, 1.0], [0.22, 1.18], [0.2, 1.32], [0.09, 1.42]], coat, (a, y) => (0.72 + 0.28 * abs(sin(a))) * (1 + 0.07 * sin(a * 5 + y * 6)), { stuff: 'cloth', sides: 20 });
      for (const s of [-1, 1]) { b.limb([[s * 0.12, 1.32, 0], [s * 0.4, 1.27, 0.01], [s * 0.66, 1.2, 0]], 0.095, 0.085, coat, { stuff: 'cloth', sides: 10, knob: 0.06 }); wisps(b, d, 5, (i) => [s * 0.6, 1.2, 0.03 * (i - 2), s * PI / 2, 1.5 + 0.2 * (i - 2)], { size: 0.3, from: s > 0 ? 9 : 0 }); } wisps(b, d, 6, (i) => [0.16 * sin(i), 0.72, 0.16 * cos(i), i, 2.7], { size: 0.3, from: 30 });
      b.ball(0.16, '#a3916d', { at: [0, 1.56, 0], squash: [0.92, 1.12, 0.95], stuff: 'cloth' }).lathe([[0.37, -0.02], [0.35, 0.0], [0.17, 0.03], [0.15, 0.17], [0.1, 0.22], [0, 0.23]], '#8f7845', { at: [0, 1.66, 0], sides: 20, stuff: 'straw', lean: [0.08, 0.06] }).lathe([[0.36, -0.03], [0.17, 0.02]], '#6d5b36', { at: [0, 1.65, 0], sides: 20, lean: [PI + 0.0, 0], stuff: 'straw' }); for (const s of [-1, 1]) b.ball(0.017, '#1d1916', { at: [s * 0.055, 1.6, 0.145] }); }
export function buffalo(b, d) {
  const n = noise(12, 'mud'); dyed(b, (x, y, z) => (y < 0.42 + 0.12 * n(x * 4 + z * 3, 2) ? [0.72, 0.62, 0.5] : 1 + 0.12 * n(z * 3, y * 4)), () => { body(b, [[-0.72, 0.98, 0.08, 0.1], [-0.67, 0.95, 0.24, 0.24], [-0.5, 0.92, 0.33, 0.31], [-0.22, 0.86, 0.385, 0.34], [0.08, 0.86, 0.39, 0.36], [0.34, 0.94, 0.335, 0.36], [0.52, 0.99, 0.25, 0.3], [0.68, 1.0, 0.18, 0.22], [0.8, 1.01, 0.145, 0.175]], 'tint', { stuff: 'plaster', sides: 16 }); for (const x of [-0.24, 0.24]) { leg(b, x, 0.45, 0.6, 0.07, 'tint', '#23201e'); leg(b, x, -0.5, 0.62, 0.074, 'tint', '#23201e', -0.035); } });
  body(b, [[0.68, 1.03, 0.1, 0.11], [0.78, 1.05, 0.145, 0.15], [0.9, 1.0, 0.135, 0.145], [1.06, 0.89, 0.1, 0.11], [1.18, 0.8, 0.1, 0.095], [1.24, 0.77, 0.07, 0.065]], 'tint', { stuff: 'plaster', sides: 14 }); body(b, [[1.18, 0.81, 0.1, 0.092], [1.25, 0.77, 0.08, 0.07], [1.275, 0.76, 0.045, 0.04]], '#2f2b2a', { stuff: 'skin' });
  for (const s of [-1, 1]) { b.limb([[s * 0.1, 1.15, 0.82], [s * 0.3, 1.2, 0.78], [s * 0.47, 1.23, 0.64], [s * 0.52, 1.3, 0.44], [s * 0.45, 1.38, 0.3]], 0.05, 0.008, '#4a453f', { sides: 8, stuff: 'skin' }).ball(0.02, '#14100e', { at: [s * 0.122, 1.03, 0.94] }); skin(b, [[0.12, 0.035], [0.22, 0.062], [0.32, 0.04], [0.37, 0.008]].map(([x, w]) => Array.from({ length: 8 }, (_, j) => { const a = -s * j / 8 * TAU; return [s * x, 1.08 - x * 0.22 + 0.013 * cos(a), 0.76 + w * sin(a)]; })), 'tint', { stuff: 'plaster' }); }
  b.limb([[0, 1.05, -0.7], [0, 0.9, -0.78], [0.01, 0.6, -0.775]], 0.024, 0.012, 'tint', { sides: 5, stuff: 'plaster' }).ball(0.035, '#23201e', { at: [0.01, 0.55, -0.775], squash: [0.8, 1.8, 0.8], stuff: 'cloth' });
}
export function egret(b) {
  const W = '#c9c8c2'; body(b, [[-0.27, 0.46, 0.012, 0.015], [-0.18, 0.49, 0.05, 0.045], [-0.05, 0.525, 0.085, 0.085], [0.07, 0.56, 0.08, 0.09], [0.15, 0.61, 0.045, 0.06], [0.18, 0.65, 0.025, 0.03]], W, { sides: 10, stuff: 'cloth' }); b.limb([[0, 0.6, 0.15], [0, 0.7, 0.24], [0, 0.8, 0.2], [0, 0.9, 0.17], [0, 0.965, 0.21]], 0.034, 0.02, W, { sides: 7, stuff: 'cloth' }); body(b, [[0.18, 0.965, 0.015, 0.015], [0.22, 0.97, 0.027, 0.03], [0.27, 0.965, 0.018, 0.02]], W, { sides: 8, stuff: 'cloth' }); b.limb([[0, 0.963, 0.26], [0, 0.95, 0.38]], 0.011, 0.002, '#a08235', { sides: 5, stuff: 'skin' });
  for (const s of [-1, 1]) b.limb([[s * 0.045, 0.5, 0], [s * 0.045, 0.27, -0.025], [s * 0.045, 0, 0]], 0.012, 0.007, '#23211f', { sides: 4, stuff: 'skin' }).box(0.05, 0.006, 0.07, '#23211f', { at: [s * 0.045, 0, 0.02] });
}
/** a clump of bamboo: stems with pale rings at every joint, leaves in the upper half. far: fewer of both */
export function bamboo(b, d, { n = 9, far = false } = {}) {
  for (let i = 0; i < (far ? 5 : n); i++) {
    const a = i * 2.4, r = 0.32 * d(i), h = d.range(i + 9, 2.8, 4.3), S = sin(a), K = cos(a), at = (t) => { const o = r + 0.12 * h * t + 0.35 * t ** 3; return [o * S, h * t, o * K]; }, J = far ? 3 : 12, P = []; for (let j = 0; j <= J; j++) P.push(at(j / J)); const from = b.body.c.length; b.limb(P, 0.036, 0.011, i % 3 ? '#6f7a3c' : '#8a8547', { sides: far ? 4 : 6, stuff: 'skin' });
    if (!far) { const k = b.body.c, N = 6 * 6; for (let q = from, v = 0; q < k.length; q += 4, v++) { const seg = Math.floor(v / N), low = [0, 3, 5].includes(v % 6), f = low ? 1.25 : 0.86; for (let c = 0; c < 3; c++) k[q + c] = min(1, k[q + c] * f); } }
    const L = far ? 9 : 14; for (let k = 0; k < L; k++) { const t = 0.38 + 0.62 * (k + 0.5) / L, p = at(t), w = k * 2.4 + i, s = (far ? 1.2 : 0.85) * (1.1 - 0.4 * t) * (0.8 + 0.4 * d(i * 20 + k)); b.card('bamboo', s, s, 'tint', { at: [p[0], p[1] - 0.1, p[2]], turn: w, lean: [0.9 + 0.6 * d(i * 20 + k + 40), 0.4 * (d(i * 20 + k + 60) - 0.5)], bend: far ? 0 : 0.7, round: [0, h * 0.55, 0], sway: 0.45, shade: 0.6 + 0.4 * t, hue: [0.8 + 0.2 * d(i * 20 + k + 80), 0.85 + 0.15 * d(i * 20 + k + 90), 0.75] }); }
  }
}
/** a tower of limestone as in Guilin: forest on it, bare streaked walls where it is steep. About 1.3 wide and 1.5 high, for sizes of 10 to 20 */
export function karst(b, d) {
  for (const [x, z, k, e] of [[0, 0, 1, 1], [0.72, 0.2, 0.7, 2]]) { const n = noise(e + Math.round(d(3) * 50), 'karst'), rows = [[0.86, -0.4], [0.76, -0.1], [0.69, 0.08], [0.645, 0.22], [0.62, 0.36], [0.61, 0.5], [0.585, 0.64], [0.565, 0.78], [0.52, 0.92], [0.48, 1.04], [0.4, 1.16], [0.32, 1.28], [0.2, 1.39], [0.07, 1.46]];
    dyed(b, (X, y, Z) => { const a = Math.atan2(X - x, Z - z), bare = step(0.0, 0.3, 0.8 * n(3.3 * sin(a) + 7, 3.3 * cos(a) + y * 1.3) + 0.5 * n(9 * sin(a), 9 * cos(a) + y * 3) + 0.06 - abs(y / k - 0.7) * 0.6), v = 0.8 + 0.4 * n(X * 14, y * 9 + Z * 14); return [lerp(0.36, 0.9, bare) * v, lerp(0.46, 0.88, bare) * v, lerp(0.24, 0.82, bare) * v]; },
      () => standing(b, rows.map(([r, y]) => [r * k, y * k]), '#9a958a', (a, y) => 1 + 0.34 * n(1.9 * sin(a) + e, 1.9 * cos(a) + y * 1.1) + 0.17 * n(5 * sin(a) + e, 5 * cos(a) + y * 2.8) + 0.09 * n(12 * sin(a), 12 * cos(a) + y * 8), { mid: [x, z], sides: 48, stuff: 'rock', angle: 0.7 })); }
}
