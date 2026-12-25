// ─────────────────────────────────────────────────────────────────────────────
// model.js — turns "a box here, a ball there" into one mesh and, with { solid: true }, into something to stand on or bump into.
// Every shape is flat shaded, carries its own colour, and all kinds of all places share the same few materials (scene.js).
//
// Options for every shape:
//   at: [x, y, z]     where its BOTTOM MIDDLE sits (for a ball: its middle)      turn: rad round y      lean: [about x, about z] rad
//   solid: true       he can stand on it / walk into it                          glow: 0..1 shines by itself, whatever the light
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

// ── kinds every place has. `unit` = drawn 1 × 1 × 1 and stretched by s: [width, height, depth]; always takes the thing's colour ─────
const U = (make, o = {}) => ({ unit: true, r: 0.5, stage: 'big', make, tints: [C.sand], ...o });
export const BASIC = {
  box: U((b) => b.box(1, 1, 1, 'tint', { solid: true })),
  wall: U((b) => b.box(1, 1, 1, 'tint', { solid: true, cut: true })),            // cut open when it stands between you and him
  post: U((b) => b.post(0.5, 0.5, 1, 'tint', { solid: true, sides: 10 })),
  ball: U((b) => b.ball(0.5, 'tint', { at: [0, 0.5, 0], detail: 1, solid: true })),
  cone: U((b) => b.cone(0.5, 1, 'tint', { solid: true, sides: 8 })),
  ramp: U((b) => b.ramp(1, 1, 1, 'tint', { solid: true })),
  roof: U((b) => b.roof(1, 1, 1, 'tint', { solid: true })),
  glow: U((b) => b.box(1, 1, 1, 'tint', { glow: 1 }), { shadow: false, stage: 'light', block: false, tints: [C.mustard] }),   // a shining box: windows, lamps, strips
  glass: U((b) => b.box(1, 1, 1, 'tint', { solid: true }), { clear: 0.35, shadow: false, tints: [C.aqua] }),
  mat: U((b) => b.box(1, 1, 1, 'tint'), { shadow: false, stage: 'small', block: false }),                                      // rugs, stripes, plates: no collider, does not keep others away
  crate: { r: 0.4, loose: 6, tints: [C.mustard], make: (b) => b.box(0.5, 0.5, 0.5, 'tint', { solid: true }).box(0.52, 0.08, 0.52, C.wood, { at: [0, 0.05, 0] }).box(0.52, 0.08, 0.52, C.wood, { at: [0, 0.37, 0] }) },   // he can kick it about
  sign: { r: 0.3, stage: 'small', shadow: false, block: false, sign: true, make: (b) => b.box(1, 1, 0.02, C.cream) },            // { text, s: [w, h], colour, ink, glow }
};
