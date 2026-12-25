// ─────────────────────────────────────────────────────────────────────────────
// clip.js: plays the CC0 Mesh2Motion clips. This is the BAKED side of the comparison. The game itself never loads any of it.
//   Clip    one .glb file: a key per bone every 1/24 s or so
//   Baked   the 66 bones, posed by one clip or by a cross-fade between two, standing somewhere on the floor
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion, Matrix4 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const ready = MeshoptDecoder.ready;

const UP = new Vector3(0, 1, 0), v = new Vector3(), w = new Vector3(), q = new Quaternion(), r = new Quaternion(), m = new Matrix4();
const yaw = (q) => { v.set(0, 0, 1).applyQuaternion(q); return Math.atan2(v.x, v.z); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Clip {
  constructor(name, buffer, order) {
    const d = new DataView(buffer), n = d.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, n))), bin = 28 + n;
    // the clips are packed (EXT_meshopt_compression), three.js ships the unpacker
    const views = J.bufferViews.map((b) => { const e = b.extensions?.EXT_meshopt_compression; if (!e) return new Uint8Array(buffer.slice(bin + (b.byteOffset ?? 0), bin + (b.byteOffset ?? 0) + b.byteLength)); const out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, new Uint8Array(buffer, bin + (e.byteOffset ?? 0), e.byteLength), e.mode, e.filter); return out; });
    const read = (i) => { const a = J.accessors[i], k = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], from = a.byteOffset ?? 0, raw = views[a.bufferView].buffer; return a.componentType === 5126 ? new Float32Array(raw.slice(from, from + a.count * k * 4)) : Float32Array.from(new Int16Array(raw.slice(from, from + a.count * k * 2)), (x) => Math.max(-1, x / 32767)); };
    const A = J.animations[0]; this.name = name; this.length = 0;
    this.tracks = order.map(() => ({ rotation: null, translation: null }));
    for (const c of A.channels) {
      const i = order.indexOf(J.nodes[c.target.node].name); if (i < 0 || c.target.path === 'scale') continue;
      const s = A.samplers[c.sampler], t = read(s.input); this.length = Math.max(this.length, t[t.length - 1]);
      this.tracks[i][c.target.path] = { t, x: read(s.output), step: s.interpolation === 'STEP' };
    }
    order.forEach((b, i) => { const o = J.nodes.find((x) => x.name === b); this.tracks[i].rest = { q: o.rotation ?? [0, 0, 0, 1], p: o.translation ?? [0, 0, 0] }; });
    this.loop = true; this.turn = 0;
  }
  // local pose at time t → arrays of Quaternion and Vector3
  pose(t, Q, P) {
    t = this.loop ? ((t % this.length) + this.length) % this.length : Math.min(this.length, Math.max(0, t));
    this.tracks.forEach((T, i) => {
      const at = (c, out, k) => { const { t: K, x } = c; let a = 0, b = K.length - 1; while (b - a > 1) { const h = (a + b) >> 1; if (K[h] <= t) a = h; else b = h; } const f = c.step || b === a ? 0 : Math.min(1, Math.max(0, (t - K[a]) / (K[b] - K[a]))); out.fromArray(x, a * k); if (f) k === 4 ? out.slerp(r.fromArray(x, b * k), f) : out.lerp(w.fromArray(x, b * k), f); };
      T.rotation ? at(T.rotation, Q[i], 4) : Q[i].fromArray(T.rest.q); T.translation ? at(T.translation, P[i], 3) : P[i].fromArray(T.rest.p);
    });
  }
}

export class Baked {
  /** data = mannequin.json: bones in parent-first order, points under the soles */
  constructor(data) {
    this.names = data.bones.map((b) => b.name); this.parent = data.bones.map((b) => this.names.indexOf(b.parent));
    this.inverse = data.bones.map((b) => new Matrix4().fromArray(b.bind)); this.world = this.names.map(() => new Matrix4());
    const fresh = () => ({ Q: this.names.map(() => new Quaternion()), P: this.names.map(() => new Vector3()) });
    this.a = fresh(); this.b = fresh();
    this.root = this.names.indexOf('root'); this.pelvis = this.names.indexOf('pelvis');
    const I = (n) => this.names.indexOf(n);
    this.soles = ['l', 'r'].map((s) => data.sole[s].map(([x, y, z, toe]) => { const at = new Vector3(x, y, z), i = I((toe > 0.5 ? 'ball_' : 'foot_') + s); return { i, at: at.applyMatrix4(this.inverse[i]), now: new Vector3() }; }));
  }
  // Pose one layer. The hips are put into the clip's floor frame first, so a layer can stand anywhere and face any way
  #layer(L, S) { L.clip.pose(L.t, S.Q, S.P); m.compose(S.P[this.root], S.Q[this.root], w.set(1, 1, 1)); S.p = (S.p ?? new Vector3()).copy(S.P[this.pelvis]).applyMatrix4(m); S.q = (S.q ?? new Quaternion()).copy(S.Q[this.root]).multiply(S.Q[this.pelvis]); q.setFromAxisAngle(UP, L.heading); S.p.y += L.lift ?? 0; S.p.applyQuaternion(q).add(w.set(L.x, 0, L.z)); S.q.premultiply(q); }
  /** layers: A = { clip, t, x, z, heading, lift }, B = the clip that fades in, k = 0…1 how far */
  pose(A, B = null, k = 0) {
    if (!B || k <= 0) { this.#layer(A, this.a); return this.#place(); }
    if (k >= 1) { this.#layer(B, this.a); return this.#place(); }
    // half-way between two poses the legs come out too long or too short. Move him up or down, so that the fade itself neither floats nor sinks
    const lowA = this.pose(A).lowest(), lowB = this.pose(B).lowest(), { a, b } = this;
    this.#layer(A, a); this.#layer(B, b);
    a.p.lerp(b.p, k); a.q.slerp(b.q, k); a.Q.forEach((o, i) => o.slerp(b.Q[i], k)); a.P.forEach((o, i) => o.lerp(b.P[i], k));
    this.#place(); const shift = lowA + (lowB - lowA) * k - this.lowest(); for (const M of this.world) M.elements[13] += shift;
    return this;
  }
  #place() {
    const { a } = this, one = v.set(1, 1, 1);
    this.names.forEach((n, i) => { const M = this.world[i]; if (i === this.root) M.identity(); else if (i === this.pelvis) M.compose(a.p, a.q, one); else M.compose(a.P[i], a.Q[i], one).premultiply(this.world[this.parent[i]]); });
    return this;
  }
  /** never through the floor: the take-off clip pushes its toes down further than the page has lifted him yet */
  above() { const y = this.lowest(); if (y < 0) for (const M of this.world) M.elements[13] -= y; }
  lowest() { let y = 9; for (const S of this.feet()) for (const p of S) y = Math.min(y, p.now.y); return y; }
  feet() { for (const S of this.soles) for (const p of S) p.now.copy(p.at).applyMatrix4(this.world[p.i]); return this.soles; }
}

// How fast does the ground go by under a clip that runs on the spot? Read it off the feet that stand:
// a sole point on the floor moves back exactly as fast as he would move forward. The model stands on height 0.
export function measure(baked, clip, step = 1 / 240, touch = 0.010) {
  const n = Math.round(clip.length / step), dt = clip.length / n, L = { clip, t: 0, x: 0, z: 0, heading: 0 }, rows = []; let low = 9;
  for (let i = 0; i <= n; i++) { L.t = Math.min(i * dt, clip.length - 1e-5); rows.push(baked.pose(L).feet().map((S) => S.map((p) => p.now.clone()))); for (const S of rows[i]) for (const p of S) low = Math.min(low, p.y); }
  // per moment: the speed of the standing foot, from its lowest point
  const v = [], side = [], down = [];
  for (let i = 0; i < n; i++) {
    const one = [0, 1].map((f) => { let j = 0; rows[i][f].forEach((p, k) => { if (p.y < rows[i][f][j].y) j = k; }); const p = rows[i][f][j], o = rows[i + 1][f][j]; return p.y < touch && o.y < touch ? [-(o.z - p.z) / dt, -(o.x - p.x) / dt, p.y] : null; });
    down.push(one.map(Boolean)); const s = one.filter(Boolean); v.push(s.length ? s.reduce((a, b) => a + b[0], 0) / s.length : NaN); side.push(s.length ? s.reduce((a, b) => a + b[1], 0) / s.length : 0);
  }
  const good = v.filter(Number.isFinite), sorted = [...good].sort((a, b) => a - b);
  return { speed: sorted[good.length >> 1] ?? 0, mean: good.reduce((a, b) => a + b, 0) / good.length, p10: sorted[Math.floor(good.length * 0.1)], p90: sorted[Math.floor(good.length * 0.9)], share: good.length / n, floor: low, v, side, down, dt, rows };
}
export const helpers = { yaw, wrap };
