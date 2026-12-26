// ─────────────────────────────────────────────────────────────────────────────
// model.js — turns "a box here, a ball there" into one mesh and, with { solid: true }, into something to stand on or bump into.
// Every shape is flat shaded, carries its own colour, and all kinds of all places share the same few materials (scene.js).
//
// Options for every shape:
//   at: [x, y, z]     where its BOTTOM MIDDLE sits (for a ball: its middle)      turn: rad round y      lean: [about x, about z] rad
//   solid: true       he can stand on it / walk into it                          glow: 0..1 shines by itself, whatever the light (over 0.52: a lamp or a window, dimmer by day). 2 = takes the colour of the sky behind it (simple look)
//   sway: 0..1        moves in the wind, more the higher up (leaves, grass, flags)
//   cut: true         may be cut away when it hides him or the room (walls)
// colour 'tint' = takes the colour of the single thing (thing.colour, or one of the kind's `tints`)
// ─────────────────────────────────────────────────────────────────────────────
import { BufferGeometry, Float32BufferAttribute, BoxGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Quaternion, Vector3, Euler, Color } from 'three';
import { dice, C } from './kit.js';

const v = new Vector3(), q = new Quaternion(), m = new Matrix4(), e = new Euler(), c = new Color(), one = new Vector3(1, 1, 1);
const tubes = new Map(), balls = [];
const tube = (r1, r0, h, n) => { const k = `${r1},${r0},${h},${n}`; if (!tubes.has(k)) { if (tubes.size > 400) tubes.clear(); tubes.set(k, new CylinderGeometry(r1, r0, h, n).toNonIndexed().attributes.position.array); } return tubes.get(k); };
const BOX = new BoxGeometry(1, 1, 1).toNonIndexed().attributes.position.array;

export class Model {
  constructor(seedDice) { this.p = []; this.c = []; this.f = []; this.solids = []; this.dice = seedDice; this.clear = 1; }
  // the one place where triangles are added. `pts`: flat list of corners, three per triangle
  #add(pts, colour, o = {}, lift = 0, solid = null) {
    const { at = [0, 0, 0], turn = 0, lean = [0, 0], glow = 0, sway = 0, cut = false } = o;
    q.setFromEuler(e.set(lean[0], turn, lean[1], 'YXZ')); m.compose(v.set(...at), q, one);
    const tint = colour === 'tint'; c.set(tint ? '#ffffff' : colour); let top = 0; if (sway) for (let i = 1; i < pts.length; i += 3) top = Math.max(top, pts[i] + lift);
    for (let i = 0; i < pts.length; i += 3) {
      v.set(pts[i], pts[i + 1] + lift, pts[i + 2]); const h = v.y; v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); this.c.push(c.r, c.g, c.b);
      this.f.push(glow, tint ? 1 : 0, sway && top > 0 ? sway * Math.max(0, h / top) : 0, cut ? 1 : 0);
    }
    // the underside of a wall that may be cut open is marked with a 2: the picture lifts it a little, or it flickers with the floor when one looks into the cut wall
    if (cut) for (let P = this.p, i = P.length - pts.length; i < P.length; i += 9) {
      const flat = Math.abs(P[i + 1] - P[i + 4]) + Math.abs(P[i + 1] - P[i + 7]) < 1e-4, up = (P[i + 5] - P[i + 2]) * (P[i + 6] - P[i]) - (P[i + 3] - P[i]) * (P[i + 8] - P[i + 2]);
      if (flat && up < 0) for (let k = 0; k < 3; k++) this.f[(i / 3 + k) * 4 + 3] = 2;
    }
    if (o.solid && solid) { // where the collider's own middle is
      const mid = new Vector3(0, solid.lift ?? 0, 0).applyMatrix4(m), hull = []; for (let i = 0; i < pts.length; i += 3) { v.set(pts[i], pts[i + 1] + lift, pts[i + 2]).applyMatrix4(m); hull.push(v.x, v.y, v.z); }
      this.solids.push({ ...solid, at: mid.toArray(), q: q.toArray(), straight: !turn && !lean[0] && !lean[1], hull });
    }
    return this;
  }
  /** `top`: [width, depth] of the upper face, as a share of the lower one (1 = straight sides) */
  box(w, h, d, colour, o = {}) { const t = o.top ?? [1, 1], P = new Float32Array(BOX.length); for (let i = 0; i < P.length; i += 3) { const up = BOX[i + 1] > 0; P[i] = BOX[i] * w * (up ? t[0] : 1); P[i + 1] = BOX[i + 1] * h; P[i + 2] = BOX[i + 2] * d * (up ? t[1] : 1); } return this.#add(P, colour, o, h / 2, o.top ? { type: 'hull' } : { type: 'box', half: [w / 2, h / 2, d / 2], lift: h / 2 }); }
  /** a round post, trunk or disc: r0 below, r1 above (0 = a point) */
  post(r0, r1, h, colour, o = {}) { return this.#add(tube(r1, r0, h, o.sides ?? 7), colour, o, h / 2, r0 === r1 ? { type: 'post', r: r0, h, lift: h / 2 } : { type: 'hull' }); }
  cone(r, h, colour, o) { return this.post(r, 0, h, colour, o); }
  /** a ball. squash: [x, y, z] stretch; rough: 0..0.4 dents it (rocks, tree crowns); detail 0 = 20 faces, 1 = 80 */
  ball(r, colour, o = {}) {
    const n = o.detail ?? 0, s = o.squash ?? [1, 1, 1], G = balls[n] ??= new IcosahedronGeometry(1, n).attributes.position.array, P = new Float32Array(G.length), d = this.dice, k = this.p.length;
    for (let i = 0; i < G.length; i += 3) { const x = G[i], y = G[i + 1], z = G[i + 2], a = r * (1 + (o.rough ? o.rough * (2 * d(Math.round(x * 50) * 7919 + Math.round(y * 50) * 104729 + Math.round(z * 50) * 13 + k) - 1) : 0)); P[i] = x * a * s[0]; P[i + 1] = y * a * s[1]; P[i + 2] = z * a * s[2]; }
    return this.#add(P, colour, o, 0, o.rough || o.squash ? { type: 'hull' } : { type: 'ball', r, lift: 0 });
  }
  /** a wedge: height 0 at -z, h at +z. A ramp for him if h / d is under 0.2 */
  ramp(w, h, d, colour, o) { const x = w / 2, z = d / 2, A = [-x, 0, -z], B = [x, 0, -z], D = [-x, 0, z], E = [x, 0, z], F = [-x, h, z], G = [x, h, z]; return this.#add([A, G, B, A, F, G, D, E, G, D, G, F, A, D, F, B, G, E, A, B, E, A, E, D].flat(), colour, o, 0, { type: 'hull' }); }
  /** a gable roof, ridge along z */
  roof(w, h, d, colour, o) { const x = w / 2, z = d / 2, A = [-x, 0, -z], B = [x, 0, -z], D = [-x, 0, z], E = [x, 0, z], R = [0, h, -z], S = [0, h, z]; return this.#add([A, D, S, A, S, R, B, R, S, B, S, E, D, E, S, A, R, B, A, B, E, A, E, D].flat(), colour, o, 0, { type: 'hull' }); }
  /** a thin sheet seen from both sides, standing up: leaf, flag, sail, grass blade. `tip` = width at the top as a share of w */
  sheet(w, h, colour, o = {}) { const x = w / 2, y = x * (o.tip ?? 1), A = [-x, 0, 0], B = [x, 0, 0], D = [y, h, 0], E = [-y, h, 0], T = y ? [A, B, D, A, D, E, B, A, D, D, A, E] : [A, B, D, B, A, D]; return this.#add(T.flat(), colour, o); }
  /** your own triangles: a flat list of corners, three corners per triangle, counter-clockwise seen from outside. solid = a skin he can walk on */
  tris(points, colour, o) { return this.#add(points, colour, o, 0, { type: 'mesh' }); }

  geometry() {
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new Float32BufferAttribute(this.c, 3)); g.setAttribute('fx', new Float32BufferAttribute(this.f, 4)); return g;
  }
}

/** all shapes of one kind: → [{ geometry, solids }], one per variant */
export function makeKind(K) { return Array.from({ length: K.variants ?? 1 }, (_, i) => { const d = dice(1, K.name, i), M = new Model(d); K.make(M, d, i); return { geometry: M.geometry(), solids: M.solids }; }); }

const inv = new Matrix4(), size = new Vector3(), o3 = new Vector3(), d3 = new Vector3(), reach = new WeakMap();
/** A straight drop onto one thing: the highest upward face of its solids at (x, z), not above `from` → height or null. top: height the thing stands at */
export function dropOn(o, solids, top, x, z, from = Infinity) { const high = Math.min(from + 1e-4, top + 200), t = rayOn(o, solids, top, [x, high, z], [0, -1, 0]); return t === null ? null : high - t; }
/** How far along a ray (from A, direction B of length 1) is the outside of its solids? → metres or null */
export function rayOn(o, solids, top, A, B) {
  if (!solids.length) return null; const s = o.s ?? [1, 1, 1], k = o.size;
  if (!reach.has(solids)) { let r = 0; for (const S of solids) for (let i = 0; i < S.hull.length; i += 3) r = Math.max(r, Math.hypot(S.hull[i], S.hull[i + 1], S.hull[i + 2])); reach.set(solids, r); }
  const r = reach.get(solids) * k * Math.max(s[0], s[1], s[2] ?? 1), gx = o.x - A[0], gy = top - A[1], gz = o.z - A[2], along = gx * B[0] + gy * B[1] + gz * B[2]; if (along < -r || gx * gx + gy * gy + gz * gz - along * along > r * r) return null;
  const [a, b] = o.lean ?? [0, 0]; m.compose(v.set(o.x, top, o.z), q.setFromEuler(e.set(a, o.turn, b, 'YXZ')), size.set(s[0] * k, s[1] * k, (s[2] ?? 1) * k)); inv.copy(m).invert();
  o3.set(...A).applyMatrix4(inv); d3.set(A[0] + B[0], A[1] + B[1], A[2] + B[2]).applyMatrix4(inv).sub(o3); let best = Infinity;
  for (const { hull: H } of solids) for (let i = 0; i < H.length; i += 9) {
    const ux = H[i + 3] - H[i], uy = H[i + 4] - H[i + 1], uz = H[i + 5] - H[i + 2], wx = H[i + 6] - H[i], wy = H[i + 7] - H[i + 1], wz = H[i + 8] - H[i + 2];
    const px = d3.y * wz - d3.z * wy, py = d3.z * wx - d3.x * wz, pz = d3.x * wy - d3.y * wx, det = ux * px + uy * py + uz * pz; if (det < 1e-9) continue;        // the back of a face, or on edge
    const tx = o3.x - H[i], ty = o3.y - H[i + 1], tz = o3.z - H[i + 2], f = (tx * px + ty * py + tz * pz) / det; if (f < -1e-6 || f > 1 + 1e-6) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, g = (d3.x * qx + d3.y * qy + d3.z * qz) / det; if (g < -1e-6 || f + g > 1 + 1e-6) continue;
    const t = (wx * qx + wy * qy + wz * qz) / det; if (t >= 0 && t < best) best = t;
  }
  return best === Infinity ? null : best;
}

// Colours for the ground that the brush offers in every place, after the place's own. Only ever add to the end
export const EARTHS = [['meadow', '#8fae5d'], ['soil', '#a9764f'], ['beach', C.sand], ['stones', C.stone], ['snow', '#f4f3ee'], ['ice, slippery', C.ice, { grip: 0.4 }], ['lava, too hot', '#ff7038', { hot: true }], ['coral', C.coral], ['teal', C.teal], ['mustard', C.mustard], ['cream', C.cream], ['night', C.night]].map(([name, colour, o]) => ({ name, colour, vary: 0.05, extra: true, ...o }));

// ── kinds every place has. `unit` = drawn 1 × 1 × 1 and stretched by s: [width, height, depth]; always takes the thing's colour. `fresh`: its size when a hand places it. `label`: its name in the editor. `hand: false`: not offered there ─────
const U = (make, o = {}) => ({ unit: true, r: 0.5, stage: 'big', make, tints: [C.sand], ...o });
export const BASIC = {
  box: U((b) => b.box(1, 1, 1, 'tint', { solid: true }), { fresh: [1, 0.5, 1] }),
  wall: U((b) => b.box(1, 1, 1, 'tint', { solid: true, cut: true }), { fresh: [2, 2.2, 0.16], tints: [C.cream] }),            // cut open when it stands between you and him
  post: U((b) => b.post(0.5, 0.5, 1, 'tint', { solid: true, sides: 10 }), { fresh: [0.4, 2.2, 0.4], label: 'pillar' }),
  ball: U((b) => b.ball(0.5, 'tint', { at: [0, 0.5, 0], detail: 1, solid: true }), { fresh: [0.8, 0.8, 0.8] }),
  cone: U((b) => b.cone(0.5, 1, 'tint', { solid: true, sides: 8 }), { fresh: [0.8, 1.2, 0.8] }),
  ramp: U((b) => b.ramp(1, 1, 1, 'tint', { solid: true }), { fresh: [1.6, 0.5, 2.8] }),
  roof: U((b) => b.roof(1, 1, 1, 'tint', { solid: true }), { fresh: [3, 1.2, 3], tints: [C.coral] }),
  glow: U((b) => b.box(1, 1, 1, 'tint', { glow: 1 }), { fresh: [0.3, 0.3, 0.3], label: 'lamp box', shadow: false, stage: 'light', block: false, tints: [C.mustard] }),   // a shining box: windows, lamps, strips
  glass: U((b) => b.box(1, 1, 1, 'tint', { solid: true }), { fresh: [1.6, 1.4, 0.05], clear: 0.35, shadow: false, tints: [C.aqua] }),
  mat: U((b) => b.box(1, 1, 1, 'tint'), { fresh: [1.6, 0.03, 1.2], tints: [C.coral], shadow: false, stage: 'small', block: false }),                                      // rugs, stripes, plates: no collider, does not keep others away
  stairs: { r: 1, tints: [C.sand, C.mustard, C.clay], make: (b) => { for (let i = 0; i < 6; i++) b.box(1.6, 0.15 * (i + 1), 0.42, i % 2 ? C.wood : 'tint', { at: [0, 0, (i - 2.5) * 0.42], solid: true }); } },       // six steps up to 0.9 m
  crate: { r: 0.4, loose: 6, tints: [C.mustard], real: { stuff: { tint: 'boards', [C.wood]: 'wood' }, tints: ['#94754f'], colours: { [C.wood]: '#7d6144' } }, make: (b) => b.box(0.5, 0.5, 0.5, 'tint', { solid: true }).box(0.52, 0.08, 0.52, C.wood, { at: [0, 0.05, 0] }).box(0.52, 0.08, 0.52, C.wood, { at: [0, 0.37, 0] }) },   // he can kick it about
  bush: { r: 0.5, variants: 2, tints: ['#4f8a55', '#6f8f4a', C.pine], make: (b, d) => b.ball(0.5, 'tint', { at: [0, 0.32, 0], squash: [1.1, 0.8, 1], rough: 0.16, sway: 0.15 }).ball(d.range(0, 0.25, 0.36), 'tint', { at: [0.38, 0.22, 0.12], rough: 0.16 }) },
  rock: { r: 0.6, variants: 2, tints: [C.stone, '#b5aa9c', '#8f8a88'], make: (b, d) => b.ball(0.55, 'tint', { at: [0, 0.18, 0], squash: [1.1, d.range(0, 0.6, 0.9), 0.95], rough: 0.2, solid: true }) },
  grass: { r: 0, stage: 'small', tints: ['#8fae5d', '#a5b860', '#7f9f58'], make(b, d) { for (let i = 0; i < 4; i++) b.sheet(0.06, d.range(i, 0.18, 0.34), 'tint', { at: [0.1 * (d(i + 5) - 0.5), 0, 0.1 * (d(i + 9) - 0.5)], turn: i * 1.6, lean: [0.3, 0], tip: 0, sway: 0.6 }); } },
  sign: { hand: false, r: 0.3, stage: 'small', shadow: false, block: false, sign: true, make: (b) => b.box(1, 1, 0.02, C.cream) },            // { text, s: [w, h], colour, ink, glow }
};
