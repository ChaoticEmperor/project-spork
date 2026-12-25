// ─────────────────────────────────────────────────────────────────────────────
// kit.js — the toolbox for people who write a place (places/worlds/*.js).
// Plain numbers and functions, no Three.js, no physics. Everything here gives the same answer for the same question, always.
//
// THE ONE RULE: never use Math.random() and never one shared stream of random numbers. Ask for a number BY NAME instead:
//     const d = p.dice('tree', '3,7');   d(0) d(1) d(2) …   → 0..1, each always the same for this seed
// Then a slider that adds one tree leaves all the others where they are, and the owner's hand edits still fit.
// ─────────────────────────────────────────────────────────────────────────────

/** The game's colours first (src/view.js), then a few more that sit well beside them. */
export const C = {
  ink: '#26232b', coral: '#d9573f', sand: '#edc9a0', teal: '#1f6f78', cream: '#fff3df', mustard: '#f3b229',       // mustard = "you can use this"
  pine: '#2c7f6f', bark: '#7a4a3a', clay: '#cf8a68', rust: '#c27a5e', dune: '#dba07a', brick: '#c64b35', earth: '#e7bd8f',
  peach: '#ffdfb3', mist: '#cfe3d3', aqua: '#6fbcc4', deep: '#3f9aa8', moss: '#6f8f4a', leaf: '#8fae5d', stone: '#a89f98', slate: '#5f6470', night: '#1b2430', plum: '#5d2a33', ice: '#bfe0e6', dust: '#b9b2ad', wood: '#b07a52', white: '#ffffff',
};

export const { sin, cos, PI, hypot, abs, min, max, floor, round, sqrt, atan2 } = Math;
export const TAU = PI * 2, SIZE = 30, HALF = SIZE / 2;                       // every place is 30 × 30 m: x and z run from -15 to 15
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const step = (a, b, x) => ease((x - a) / (b - a));                    // 0 below a, 1 above b, soft in between (a may be larger than b)
export const deg = PI / 180;

// ── numbers by name ──────────────────────────────────────────────────────────
const words = new Map();
export const word = (s) => { if (typeof s === 'number') return s | 0; let h = words.get(s); if (h === undefined) { h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); if (words.size < 60000) words.set(s, h); } return h; };
/** four whole numbers → 0..1 */
export function hash(a, b, c, d = 0) {
  let h = Math.imul(a, 0x9E3779B1) ^ Math.imul(b, 0x85EBCA77) ^ Math.imul(c, 0xC2B2AE3D) ^ Math.imul(d, 0x27D4EB2F);
  h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); h = Math.imul(h ^ h >>> 12, 0x297A2D39); return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
/** A die for one item. d(n) → 0..1 for its n-th property. Never renumber the properties, or old places change. */
export function dice(seed, name, id = 0) {
  const a = word(name), b = word(id), d = (n = 0) => hash(seed, a, b, n);
  d.range = (n, lo, hi) => lo + (hi - lo) * d(n);
  d.int = (n, lo, hi) => lo + floor(d(n) * (hi - lo + 1));
  d.pick = (n, list) => list[floor(d(n) * list.length)];
  return d;
}

// ── noise ────────────────────────────────────────────────────────────────────
/** smooth bumps, -1..1, about 1 unit wide: n(x / 8, z / 8) has hills 8 m wide */
export function noise(seed, name) {
  const s = word(name), h = (i, k) => hash(i, k, seed, s) * 2 - 1;
  return (x, z) => { const i = floor(x), k = floor(z), a = ease(x - i), b = ease(z - k); return lerp(lerp(h(i, k), h(i + 1, k), a), lerp(h(i, k + 1), h(i + 1, k + 1), a), b); };
}
/** Two octaves, lightly bent. More octaves look like crumpled paper at this size. About -1..1 */
export function hills(seed, name) {
  const n = noise(seed, name), w = noise(seed, name + '~');
  return (x, z) => { const u = x + 0.6 * w(x * 0.7, z * 0.7), v = z + 0.6 * w(x * 0.7 + 9, z * 0.7 + 9); return 0.75 * n(u, v) + 0.25 * n(u * 2.3 + 5, v * 2.3 + 5); };
}
/** Cells around scattered points (cracks, lava, paving). → { edge: 0 at the crack … about 0.5 in the middle, id: number of the cell, x, z: its middle } */
export function cells(seed, name) {
  const s = word(name);
  return (x, z) => {
    const i = floor(x), k = floor(z); let a = 9, b = 9, id = 0, px = 0, pz = 0;
    for (let u = i - 1; u <= i + 1; u++) for (let v = k - 1; v <= k + 1; v++) { const cx = u + 0.15 + 0.7 * hash(u, v, seed, s), cz = v + 0.15 + 0.7 * hash(u, v, seed, s + 1), d = hypot(cx - x, cz - z); if (d < a) { b = a; a = d; id = u * 4099 + v; px = cx; pz = cz; } else if (d < b) b = d; }
    return { edge: (b - a) / 2, id, x: px, z: pz };
  };
}

// ── shapes for the ground ────────────────────────────────────────────────────
/** Steps with steep sides. Each one is a wall to him if `high` is over 0.42 m */
export const terrace = (h, high, edge = 0.2) => { const k = floor(h / high); return high * (k + step(1 - edge, 1, h / high - k)); };
/** Flatten the ground round (cx, cz): `level` inside radius r, back to h over the next `soft` metres */
export const pad = (h, x, z, cx, cz, r, level = 0, soft = 2) => lerp(level, h, step(r, r + soft, hypot(x - cx, z - cz)));

/** A smooth line through points [[x, z], …] for paths, rivers, rails. Make it in plan(p), not inside height().
 *  .near(x, z) → { d: metres to the line, t: 0..1 along it, x, z: nearest spot, side: ±1 }   .at(t) → { x, z, turn }   .length */
export function line(points, parts = 10) {
  const P = [], n = points.length, g = (i) => points[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < parts; k++) { const t = k / parts, [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; P.push([0, 1].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t))); }
  P.push(points[n - 1]);
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const length = S[S.length - 1];
  return {
    points: P, length,
    near(x, z) {
      let best = 1e9, out = null;
      for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], ux = P[i][0] - ax, uz = P[i][1] - az, l = ux * ux + uz * uz || 1e-9, k = clamp(((x - ax) * ux + (z - az) * uz) / l), dx = x - ax - ux * k, dz = z - az - uz * k, q = dx * dx + dz * dz; if (q < best) { best = q; out = [i, k, ax + ux * k, az + uz * k, ux * dz - uz * dx]; } }
      return { d: sqrt(best), t: lerp(S[out[0] - 1], S[out[0]], out[1]) / length, x: out[2], z: out[3], side: out[4] < 0 ? -1 : 1 };
    },
    at(t) { const s = clamp(t) * length; let i = 1; while (i < P.length - 1 && S[i] < s) i++; const k = (s - S[i - 1]) / (S[i] - S[i - 1] || 1), a = P[i - 1], b = P[i]; return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), turn: atan2(b[0] - a[0], b[1] - a[1]) }; },
  };
}

/** Cut a rectangle again and again (rooms, roofs, plots, containers). → { rooms: [{ id, x0, z0, x1, z1, x, z, w, d }], cuts: [{ id, along: 'x' | 'z', at, from, to }] }
 *  The id says where in the cutting tree a piece is, so it stays the same when `least` changes elsewhere. */
export function split(seed, name, rect, least = 4, most = 7) {
  const rooms = [], cuts = [];
  const cut = (id, x0, z0, x1, z1) => {
    const d = dice(seed, name, id), w = x1 - x0, h = z1 - z0, long = max(w, h);
    if (long < least * 2 || long <= most) { rooms.push({ id, x0, z0, x1, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w, d: h }); return; }
    const across = w > h * 1.1 ? true : h > w * 1.1 ? false : d(0) < 0.5, k = lerp(least, long - least, 0.2 + 0.6 * d(1));
    if (across) { cuts.push({ id, along: 'z', at: x0 + k, from: z0, to: z1 }); cut(id * 2, x0, z0, x0 + k, z1); cut(id * 2 + 1, x0 + k, z0, x1, z1); }
    else { cuts.push({ id, along: 'x', at: z0 + k, from: x0, to: x1 }); cut(id * 2, x0, z0, x1, z0 + k); cut(id * 2 + 1, x0, z0 + k, x1, z1); }
  };
  cut(1, ...rect); return { rooms, cuts };
}

// ── ready-made groups of pieces ──────────────────────────────────────────────
/** A flight of stairs going up along `turn` from (x, z). He manages a rise of 0.16 m at most, on treads of at least 0.40 m. → { x, z, y } where it arrives */
export function stairs(put, id, { x, z, y = 0, turn = 0, wide = 1.6, steps = 6, rise = 0.15, tread = 0.42, colour = C.sand, other = colour, kind = 'box', ...more }) {
  const fx = sin(turn), fz = cos(turn);
  for (let i = 0; i < steps; i++) put(`${id}/${i}`, kind, { x: x + fx * (i + 0.5) * tread, z: z + fz * (i + 0.5) * tread, y, turn, s: [wide, rise * (i + 1), tread], colour: i % 2 ? other : colour, on: [x, z], ...more });
  return { x: x + fx * steps * tread, z: z + fz * steps * tread, y: y + rise * steps };
}
/** A straight wall from (x0, z0) to (x1, z1) with holes: gaps = [{ at: metres from the start, wide, from: height the hole starts, to: height it ends }]. Doors have from: 0 */
export function wall(put, id, { x0, z0, x1, z1, y = 0, high = 2.5, thick = 0.16, colour = C.cream, kind = 'wall', gaps = [], ...more }) {
  const long = hypot(x1 - x0, z1 - z0), turn = atan2(x1 - x0, z1 - z0), fx = sin(turn), fz = cos(turn); let n = 0, from = 0;
  const part = (a, b, lo, hi) => { if (b - a > 0.01 && hi - lo > 0.01) put(`${id}/${n}`, kind, { x: x0 + fx * (a + b) / 2, z: z0 + fz * (a + b) / 2, y: y + lo, turn, s: [thick, hi - lo, b - a], colour, ...more }); n++; };
  for (const g of [...gaps].sort((a, b) => a.at - b.at)) { const a = max(0, g.at - g.wide / 2), b = min(long, g.at + g.wide / 2); part(from, a, 0, high); part(a, b, 0, g.from ?? 0); part(a, b, g.to ?? 2.1, high); from = b; }
  part(from, long, 0, high);
}
