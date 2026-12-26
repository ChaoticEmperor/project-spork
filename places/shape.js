// ─────────────────────────────────────────────────────────────────────────────
// shape.js — the SEEN shape of a kind in the new look. Same words as model.js (box, post, cone, ball, ramp, roof, sheet, tris), so a kind needs no second drawing:
// round things become really round, every face knows its size in metres (for pictures and worn edges), stones get dents.
// Colliders, routes and the editor go on using model.js. Nothing in here can change where he walks.
//
// More options for every shape:      stuff: 'bark'   what it is made of (stuff.js)       shade: 0..1   how much light gets there (inside a crown 0.4)       crisp: true   keep the corners of a round thing
// More shapes, for a kind's own `real.make(b, d, variant, far)`:
//   limb(points, r0, r1, colour, o)      a bent, tapering branch or trunk through [[x, y, z], …]
//   card(leaf, w, h, colour, o)          a picture of leaves (leaves.js) on a sheet that starts at `at` and goes up; bend: rad it curls over; round: [x, y, z] = middle of the crown, the light falls on it as on a ball;
//                                        foot0: 0..1 how much light its lower end still gets; hue: [r, g, b] factors up to 1, so that no two twigs are the same green
//   lathe([[r, y], …], colour, o)       a turned thing: pot, bottle, lantern, dome
//   stone(r, colour, o)                  a rock with a flat foot; squash, seed
//   one: [i, n]                          the thing shows only one of n such shapes, counted along the row it stands in: neighbours 5 m apart get other ones. No extra draw call, only corners (signs in market.js). Not for stretched kinds
// `top: 'moss'` (or snow, sand, litter, soil) on a shape or on `real` of a kind: that settles on whatever looks upward.
// Colour 'tint' as always. A tree's far version is the same function called with far = true: make fewer and larger cards.
// ─────────────────────────────────────────────────────────────────────────────
import { BufferGeometry, BufferAttribute, Float32BufferAttribute, BoxGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Quaternion, Vector3, Euler, Color } from 'three';
import { dice, C, clamp } from './kit.js';
import { number, STUFF, NAMES } from './stuff.js';
import { LEAF } from './leaves.js';

const v = new Vector3(), n = new Vector3(), q = new Quaternion(), m = new Matrix4(), e = new Euler(), c = new Color(), one = new Vector3(1, 1, 1), { abs, min, max, hypot, sin, cos, sqrt, atan2, PI, round } = Math;
const flat = (g) => { g = g.index ? g.toNonIndexed() : g; return { p: g.attributes.position.array, n: g.attributes.normal.array, u: g.attributes.uv.array }; }, BOX = flat(new BoxGeometry(1, 1, 1)), tubes = new Map(), balls = [];
const AXES = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]];       // which two sides of a box each face shows
const tube = (r1, r0, h, k) => { const key = `${r1},${r0},${h},${k}`; if (!tubes.has(key)) { if (tubes.size > 600) tubes.clear(); tubes.set(key, flat(new CylinderGeometry(r1, r0, h, k))); } return tubes.get(key); };

// ── colours. Screens show pure colours that nothing outside has: paint is duller, and white reflects four fifths of the light ─────
const HUES = { [C.bark]: '#6a5646', [C.wood]: '#9c7d5c', [C.moss]: '#5b6b34', [C.leaf]: '#74883f', [C.pine]: '#33503a', [C.stone]: '#8d8880', [C.slate]: '#5b6068', [C.earth]: '#a08a68', [C.sand]: '#cdb48c', [C.brick]: '#8e4a35', [C.clay]: '#a86e4e', [C.mustard]: '#b58c3e', [C.coral]: '#a5452f', [C.teal]: '#2b5a60', [C.aqua]: '#6a9aa0', [C.deep]: '#3b737c' };
const MADE = { [C.bark]: 'bark', [C.wood]: 'wood', [C.moss]: 'moss', [C.leaf]: 'moss', [C.pine]: 'moss', [C.stone]: 'rock', [C.slate]: 'concrete', [C.earth]: 'soil', [C.sand]: 'plaster', [C.brick]: 'brick', [C.clay]: 'roof', [C.mustard]: 'painted', [C.coral]: 'painted', [C.teal]: 'painted', [C.aqua]: 'painted', [C.deep]: 'painted', [C.cream]: 'painted', [C.ink]: 'metal' };
const hsl = {};
/** a colour as the new look shows it → Color. `own`: the place's list { old: new } */
export function tone(hex, own, out = c) {
  const swap = own?.[hex] ?? HUES[hex]; out.set(swap ?? hex); if (swap) return out;
  out.getHSL(hsl); const L = 0.2126 * out.r + 0.7152 * out.g + 0.0722 * out.b; out.setHSL(hsl.h, hsl.s * 0.8, hsl.l); const k = L > 0.66 ? 0.66 / L : 1; return out.multiplyScalar(k * 0.92);
}

/** what one stretched thing (box, post, wall …) is made of: its own `stuff`, else by its colour */
export const madeOf = (o, K, look) => { const s = K.real?.stuff, i = NAMES.indexOf(o.stuff ?? look.stuff?.[o.colour] ?? (typeof s === 'string' ? s : s?.tint) ?? MADE[o.colour] ?? 'plain'); return i < 0 ? 0 : i; };

export class Shape {
  /** o: { stuff: name or { colour: name }, colours: { old: new }, unit } */
  constructor(seedDice, o = {}) { this.dice = seedDice; this.o = o; this.count = 0; this.body = { p: [], n: [], c: [], f: [], t: [], k: [] }; this.green = { p: [], n: [], c: [], f: [], t: [], k: [] }; this.clear = 1; }
  // P corners, N normals, T four numbers per corner (place on the face in metres, half the size of the face or 0), K what kind.y says
  #add(S, colour, o, P, N, T, K = null, lift = 0) {
    const { at = [0, 0, 0], turn = 0, lean = [0, 0], glow = 0, sway = 0, cut = false, shade = 1 } = o, tint = colour === 'tint', { stuff: made, colours } = this.o, num = ++this.count && o.one ? -(o.one[1] * 10 + o.one[0]) : this.count % 97;
    q.setFromEuler(e.set(lean[0], turn, lean[1], 'YXZ')); m.compose(v.set(...at), q, one); if (tint) c.set('#fff'); else if (glow >= 0.5) c.set(colour); else tone(colour, colours); if (o.hue) { c.r *= o.hue[0]; c.g *= o.hue[1]; c.b *= o.hue[2]; } c.convertLinearToSRGB(); const r = c.r, g = c.g, b = c.b, foot = o.foot0 ?? 1;
    const own = o.stuff ?? (typeof made === 'string' ? made : made?.[colour]) ?? (tint ? undefined : MADE[colour]) ?? made?.all ?? 'plain', st = S === this.green ? o.leaf : number(own), cover = o.top?.length === 2 ? this.o.top : o.top ?? this.o.top, lid = cover && !glow ? number(cover) : -1; let top = 0; if (sway) for (let i = 1; i < P.length; i += 3) top = max(top, P[i] + lift);
    for (let i = 0, j = 0; i < P.length; i += 3, j += 4) {
      v.set(P[i], P[i + 1] + lift, P[i + 2]); const h = v.y; v.applyMatrix4(m); n.set(N[i], N[i + 1], N[i + 2]).applyQuaternion(q); S.p.push(v.x, v.y, v.z);
      if (o.round) { n.multiplyScalar(0.35); const x = v.x - o.round[0], y = v.y - o.round[1], z = v.z - o.round[2], l = hypot(x, y, z) || 1; n.x += x / l; n.y += y / l + 0.25; n.z += z / l; n.normalize(); }
      S.n.push(n.x, n.y, n.z); S.c.push(r, g, b, foot < 1 ? shade * (foot + (1 - foot) * T[j + 1]) : shade); S.f.push(glow, tint ? 1 : 0, sway && o.swing ? sway * clamp(o.swing(P[i], h, P[i + 2])) : sway && top > 0 ? sway * max(0, h / top) : 0, cut ? (n.y < -0.9 ? 2 : 1) : o.swing ? -0.25 : 0); S.t.push(T[j], T[j + 1], T[j + 2], T[j + 3]); S.k.push(st, K === null ? num : K[i / 3], lid);
    }
    return this;
  }
  // a picture laid on by the direction a face looks into
  #lay(P, N) { const T = []; for (let i = 0; i < P.length; i += 9) { const x = abs(N[i] + N[i + 3] + N[i + 6]), y = abs(N[i + 1] + N[i + 4] + N[i + 7]), z = abs(N[i + 2] + N[i + 5] + N[i + 8]), [a, b] = y >= x && y >= z ? [0, 2] : x > z ? [2, 1] : [0, 1]; for (let k = 0; k < 9; k += 3) T.push(P[i + k + a], P[i + k + b], 0, 0); } return T; }
  // normals from the triangles; corners that meet at less than `angle` are smoothed
  #smooth(P, angle = 0.6) {
    const F = [], at = new Map(), N = new Float32Array(P.length), key = (i) => `${round(P[i] * 2000)},${round(P[i + 1] * 2000)},${round(P[i + 2] * 2000)}`;
    for (let i = 0; i < P.length; i += 9) { const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = hypot(x, y, z) || 1; F.push([x, y, z, l]); for (let k = 0; k < 9; k += 3) { const s = key(i + k); if (!at.has(s)) at.set(s, []); at.get(s).push(F.length - 1); } }
    const edge = cos(angle); for (let i = 0; i < P.length; i += 3) { const f = F[(i / 9) | 0]; let x = 0, y = 0, z = 0; for (const j of at.get(key(i))) { const g = F[j]; if ((f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / (f[3] * g[3]) > edge) { x += g[0]; y += g[1]; z += g[2]; } } const l = hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; } return N;
  }
  box(w, h, d, colour, o = {}) {
    if (o.glow >= 0.9 && max(w, h, d) < 0.2 && !o.stuff) return this.ball((w + h + d) / 6, colour, { ...o, at: [o.at?.[0] ?? 0, (o.at?.[1] ?? 0) + h / 2, o.at?.[2] ?? 0] });      // small shining cubes are light bulbs
    const t = o.top ?? [1, 1], P = new Float32Array(BOX.p.length), T = [], K = this.o.unit ? [] : null, s = [w, h, d]; for (let i = 0; i < P.length; i += 3) { const up = BOX.p[i + 1] > 0; P[i] = BOX.p[i] * w * (up ? t[0] : 1); P[i + 1] = BOX.p[i + 1] * h; P[i + 2] = BOX.p[i + 2] * d * (up ? t[1] : 1); const [a, b] = AXES[(i / 18) | 0]; T.push(P[i + a], P[i + b], s[a] / 2, s[b] / 2); if (K) K.push(100 + a + 3 * b); }
    return this.#add(this.body, colour, o, P, o.top ? this.#smooth(P, 0.1) : BOX.n, T, K, h / 2);
  }
  post(r0, r1, h, colour, o = {}) {
    const s = o.sides ?? 7, big = max(r0, r1), k = o.crisp ? s : big < 0.03 ? min(s, 5) : big < 0.09 ? max(6, min(s, 8)) : big < 0.35 ? max(9, min(14, round(s * 1.5))) : max(12, min(24, s * 2)), G = tube(r1, r0, h, k), N = o.crisp ? this.#smooth(G.p, 0.05) : G.n, T = [], K = this.o.unit ? [] : null;
    for (let i = 0, j = 0; i < G.p.length; i += 3, j += 2) { const cap = abs(G.n[i + 1]) > 0.98; if (cap) { T.push(G.p[i], G.p[i + 2], 0, 0); K?.push(100 + 0 + 3 * 2); } else { T.push(G.u[j] * 2 * PI * big, G.p[i + 1], 0, 0.0001); K?.push(100 + 0 + 3 * 1); } }
    return this.#add(this.body, colour, o, G.p, N, T, K, h / 2);
  }
  cone(r, h, colour, o) { return this.post(r, 0, h, colour, o); }
  ball(r, colour, o = {}) {
    if (o.rough) return this.stone(r, colour, { ...o, lift: false }); const s = o.squash ?? [1, 1, 1], k = r < 0.065 ? 0 : r < 0.16 ? 1 : r < 0.6 ? 2 : 3, G = balls[k] ??= flat(new IcosahedronGeometry(1, k)), P = new Float32Array(G.p.length), N = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) { const x = G.p[i], y = G.p[i + 1], z = G.p[i + 2]; P[i] = x * r * s[0]; P[i + 1] = y * r * s[1]; P[i + 2] = z * r * s[2]; const a = x / s[0], b = y / s[1], d = z / s[2], l = hypot(a, b, d); N[i] = a / l; N[i + 1] = b / l; N[i + 2] = d / l; }
    return this.#add(this.body, colour, o, P, N, this.#lay(P, N), this.o.unit ? new Array(P.length / 3).fill(104) : null);
  }
  /** a stone: the dents of model.js (so that it fills the same collider), with flats, edges and small bumps between them */
  stone(r, colour, o = {}) {
    const k = r < 0.12 ? 1 : r < 0.35 ? 2 : o.fine ?? 3, G = balls[k] ??= flat(new IcosahedronGeometry(1, k)), B = balls[0] ??= flat(new IcosahedronGeometry(1, 0)), s = o.squash ?? [1, 1, 1], d = this.dice, base = this.count * 61, dent = [], cuts = [], rough = o.rough ?? 0.18;
    for (let i = 0; i < B.p.length; i += 3) if (!dent.some((t) => abs(t[0] - B.p[i]) + abs(t[1] - B.p[i + 1]) + abs(t[2] - B.p[i + 2]) < 0.01)) dent.push([B.p[i], B.p[i + 1], B.p[i + 2], 2 * d(round(B.p[i] * 50) * 7919 + round(B.p[i + 1] * 50) * 104729 + round(B.p[i + 2] * 50) * 13 + base) - 1]);
    for (let i = 0; i < 7; i++) { const a = d.range(base + 200 + i, 0, 2 * PI), y = d.range(base + 220 + i, -0.4, 0.95), f = sqrt(1 - y * y); cuts.push([f * cos(a), y, f * sin(a), d.range(base + 240 + i, 0.8, 0.98)]); }
    const far = (x, y, z) => { let a = 0, w = 0; for (const t of dent) { const g = max(0, x * t[0] + y * t[1] + z * t[2]) ** 6; a += g * t[3]; w += g; } let R = 1 + rough * a / w; for (const t of cuts) { const g = x * t[0] + y * t[1] + z * t[2]; if (g > 0.1) R = min(R, t[3] * (1 + rough * 0.3) / g); } return R + 0.025 * sin(x * 9 + base) * sin(y * 11 + 2) * sin(z * 10 + base * 0.7) + 0.012 * sin(x * 23 + z * 19 + base); };
    const P = new Float32Array(G.p.length), N = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { const R = r * far(G.p[i], G.p[i + 1], G.p[i + 2]); P[i] = G.p[i] * R * s[0]; P[i + 1] = G.p[i + 1] * R * s[1]; P[i + 2] = G.p[i + 2] * R * s[2]; } N.set(this.#smooth(P, 0.75));
    return this.#add(this.body, colour, { stuff: this.#named(colour) ? undefined : 'rock', ...o }, P, N, this.#lay(P, N));
  }
  /** a flat stone to step on: r wide, h high, its top level, its rim uneven and worn round */
  slab(r, h, colour, o = {}) {
    const n = 22, d = this.dice, k = this.count * 31, w = Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return r * (0.95 + 0.07 * sin(a * 2 + 6 * d(k)) + 0.05 * sin(a * 3 + 6 * d(k + 1)) + 0.035 * sin(a * 7 + 6 * d(k + 2))); }), at = (i, f, y) => { const a = i % n / n * 2 * PI, q = w[i % n] * f; return [q * sin(a), y, q * cos(a)]; }, P = [];
    const rows = [[0.45, h - 0.002], [0.84, h - 0.006], [0.94, h - 0.018], [0.995, h - 0.055], [1.02, h * 0.6], [0.97, 0]]; for (let i = 0; i < n; i++) { P.push(...[0, h, 0], ...at(i, ...rows[0]), ...at(i + 1, ...rows[0])); for (let j = 1; j < rows.length; j++) P.push(...at(i, ...rows[j - 1]), ...at(i, ...rows[j]), ...at(i + 1, ...rows[j]), ...at(i, ...rows[j - 1]), ...at(i + 1, ...rows[j]), ...at(i + 1, ...rows[j - 1])); }
    return this.tris(P, colour, { stuff: 'rock', angle: 0.9, ...o });
  }
  #named(colour) { const s = this.o.stuff; return typeof s === 'string' || s?.[colour] || MADE[colour] && colour !== 'tint'; }
  ramp(w, h, d, colour, o = {}) { const x = w / 2, z = d / 2, A = [-x, 0, -z], B = [x, 0, -z], D = [-x, 0, z], E = [x, 0, z], F = [-x, h, z], G = [x, h, z]; return this.tris([A, G, B, A, F, G, D, E, G, D, G, F, A, D, F, B, G, E, A, B, E, A, E, D].flat(), colour, o); }
  roof(w, h, d, colour, o = {}) { const x = w / 2, z = d / 2, A = [-x, 0, -z], B = [x, 0, -z], D = [-x, 0, z], E = [x, 0, z], R = [0, h, -z], S = [0, h, z]; return this.tris([A, D, S, A, S, R, B, R, S, B, S, E, D, E, S, A, R, B, A, B, E, A, E, D].flat(), colour, o); }
  sheet(w, h, colour, o = {}) { const x = w / 2, y = x * (o.tip ?? 1), A = [-x, 0, 0], B = [x, 0, 0], D = [y, h, 0], E = [-y, h, 0], T = y ? [A, B, D, A, D, E, B, A, D, D, A, E] : [A, B, D, B, A, D]; return this.tris(T.flat(), colour, o); }
  tris(points, colour, o = {}) { const P = Float32Array.from(points), N = this.#smooth(P, o.angle ?? 0.6); let K = null; if (this.o.unit) { K = []; for (let i = 0; i < P.length; i += 9) { const y = abs(N[i + 1]), x = abs(N[i]), z = abs(N[i + 2]), k = y >= x && y >= z ? 106 : x > z ? 105 : 103; K.push(k, k, k); } } return this.#add(this.body, colour, o, P, N, this.#lay(P, N), K); }

  // ── only here ──
  limb(points, r0, r1, colour, o = {}) {
    const k = o.sides ?? (r0 > 0.12 ? 9 : r0 > 0.05 ? 6 : 4), L = points.length, R = [], P = [], N = [], T = []; let long = 0, sx = new Vector3(1, 0, 0);
    for (let i = 0; i < L; i++) {
      const a = points[max(0, i - 1)], b = points[min(L - 1, i + 1)], d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), x = sx.clone().addScaledVector(d, -sx.dot(d)); if (x.lengthSq() < 1e-4) x.set(0, 0, 1).addScaledVector(d, -d.z); x.normalize(); sx = x; const z = new Vector3().crossVectors(x, d), t = i / (L - 1), r = (r0 + (r1 - r0) * t) * (i === 0 ? o.foot ?? 1 : 1); if (i) long += hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2]);
      R.push(Array.from({ length: k + 1 }, (_, j) => { const w = j / k * 2 * PI, s = 1 + (o.knob ?? 0) * sin(w * 3 + i * 2); const nx = x.x * cos(w) + z.x * sin(w), ny = x.y * cos(w) + z.y * sin(w), nz = x.z * cos(w) + z.z * sin(w); return { p: [points[i][0] + nx * r * s, points[i][1] + ny * r * s, points[i][2] + nz * r * s], n: [nx, ny, nz], t: [j / k * 2 * PI * r0, long, 0, 0.0001] }; }));
    }
    for (let i = 0; i < L - 1; i++) for (let j = 0; j < k; j++) for (const s of [R[i][j], R[i + 1][j], R[i + 1][j + 1], R[i][j], R[i + 1][j + 1], R[i][j + 1]]) { P.push(...s.p); N.push(...s.n); T.push(...s.t); }
    return this.#add(this.body, colour, o, P, N, T);
  }
  /** turned on a lathe: profile = [[radius, height], …] from below. Pots, lanterns, bottles, domes */
  lathe(profile, colour, o = {}) {
    const k = o.sides ?? 12, P = [], N = [], T = [], L = profile.length, slope = profile.map((p, i) => { const a = profile[max(0, i - 1)], b = profile[min(L - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), put = (i, j) => { const a = j / k * 2 * PI, [r, y] = profile[i], [u, w] = slope[i]; P.push(r * sin(a), y, r * cos(a)); N.push(u * sin(a), w, u * cos(a)); if (lid) T.push(r * sin(a), r * cos(a), 0, 0.0001); else T.push(a * max(r, 0.05), y, 0, 0.0001); }; let lid = false;      // (lid: a flat part gets its picture from above, or it would be drawn out into rays)
    for (let i = 0; i < L - 1; i++) for (let j = 0; j < k; j++) { lid = abs(profile[i + 1][0] - profile[i][0]) > 2 * abs(profile[i + 1][1] - profile[i][1]); if (profile[i][0] > 1e-4) { put(i, j); put(i, j + 1); put(i + 1, j + 1); } if (profile[i + 1][0] > 1e-4) { put(i, j); put(i + 1, j + 1); put(i + 1, j); } } return this.#add(this.body, colour, o, P, N, T);
  }
  card(leaf, w, h, colour, o = {}) {
    const id = LEAF[leaf]; if (id === undefined) throw new Error(`there are no leaves called "${leaf}"`); const parts = o.parts ?? (o.bend ? 2 : 1), row = []; let y = 0, z = 0, a = 0;
    for (let i = 0; i <= parts; i++) { row.push([y, z, a]); a += (o.bend ?? 0) / parts; y += cos(a) * h / parts; z += sin(a) * h / parts; }
    const P = [], N = [], T = [], cup = o.cup ?? 0; for (let i = 0; i < parts; i++) { const A = row[i], B = row[i + 1], put = (s, r, t) => { P.push(s * w / 2, r[0], r[1] - cup * abs(s)); N.push(0, sin(r[2]), -cos(r[2])); T.push(s / 2 + 0.5, t / parts, 0, 0); }; for (const [s, r, t] of [[-1, A, i], [1, A, i], [1, B, i + 1], [-1, A, i], [1, B, i + 1], [-1, B, i + 1]]) put(s, r, t); }
    return this.#add(this.green, colour, { ...o, leaf: id }, P, N, T);
  }
  #geometry(S) {
    if (!S.p.length) return null; const g = new BufferGeometry(), byte = (a, size) => new BufferAttribute(Uint8Array.from(a, (x) => round(clamp(x) * 255)), size, true), I = new Int8Array(S.n.length / 3 * 4); for (let i = 0, j = 0; i < S.n.length; i += 3, j += 4) { I[j] = round(S.n[i] * 127); I[j + 1] = round(S.n[i + 1] * 127); I[j + 2] = round(S.n[i + 2] * 127); }
    g.setAttribute('position', new Float32BufferAttribute(S.p, 3)); g.setAttribute('normal', new BufferAttribute(I, 4, true)); g.setAttribute('col', byte(S.c, 4)); g.setAttribute('fx', new Float32BufferAttribute(S.f, 4)); g.setAttribute('tex', new Float32BufferAttribute(S.t, 4)); g.setAttribute('kind', new Float32BufferAttribute(S.k, 3)); return g;
  }
  /** where light comes from: shining faces gathered into a few lamps → [{ x, y, z, light: [r, g, b] × square metres, tint }] */
  lamps() {
    const { p, c: C, f, k: K } = this.body, L = new Map(); for (let i = 0; i < p.length; i += 9) {
      const j = i / 9 * 12, g = f[j]; if (g < 0.3 || (K[i + 1] < 0 && -K[i + 1] % 10)) continue;      // (of several signs only one hangs there)
      const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2], a = hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 * g * g, key = `${round(p[i] / 1.7)},${round(p[i + 1] / 1.7)},${round(p[i + 2] / 1.7)},${f[j + 1]}`;
      if (!L.has(key)) L.set(key, { x: 0, y: 0, z: 0, a: 0, light: [0, 0, 0], tint: f[j + 1] > 0.5 }); const l = L.get(key); l.a += a; l.x += p[i] * a; l.y += p[i + 1] * a; l.z += p[i + 2] * a; for (let k = 0; k < 3; k++) l.light[k] += C[j + k] ** 2.2 * a;
    }
    return [...L.values()].map((l) => ({ x: l.x / l.a, y: l.y / l.a, z: l.z / l.a, light: l.light, tint: l.tint }));
  }
  geometry() { return { body: this.#geometry(this.body), leaves: this.#geometry(this.green) }; }
}
/** the seen shapes of one kind → [{ body, leaves, far: { body, leaves } | null }], one per variant. look: the place's `real` */
export function makeReal(K, look = {}) {
  const R = K.real ?? {}, make = R.make ?? K.make, o = { unit: K.unit, top: R.top, colours: { ...look.colours, ...R.colours }, stuff: typeof R.stuff === 'string' ? R.stuff : { ...look.stuff, ...R.stuff } };
  const one = (i, far) => { const d = dice(1, K.name, i), b = new Shape(d, o); make(b, d, i, far); return { ...b.geometry(), lamps: far ? null : b.lamps() }; };
  return Array.from({ length: K.variants ?? 1 }, (_, i) => ({ ...one(i, false), far: R.far ? one(i, true) : null }));
}
export { STUFF };
