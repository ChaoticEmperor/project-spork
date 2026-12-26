// ─────────────────────────────────────────────────────────────────────────────
// looks-1.js — seen shapes that several places need and shape.js has not: skins drawn over rings, ribbed cactus, layered rock, animals, thatch, straw, bamboo, vines.
// Only for `real.make` of a kind. Everything takes b = Shape and d = the dice of this variant, like the plants in leaves.js. No colliders here.
// ─────────────────────────────────────────────────────────────────────────────
import { sin, cos, PI, TAU, max, min, abs, lerp, clamp, hypot, noise, step } from './kit.js';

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
