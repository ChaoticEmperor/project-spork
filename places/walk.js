// ─────────────────────────────────────────────────────────────────────────────
// walk.js — the crash dummy in a place. Physics exists only while he walks; editing and looking need none.
//
// He is the game's own Character, untouched. Three things are set right from outside, because the game only knows flat boxes near height 0:
//   1. On a ground of triangles the engine reports no force per contact, so his feet would feel nothing. We read the force events instead.
//   2. While speeding up and braking the game measures his height from zero, not from his own floor. Corrected here until the game does.
//   3. A mesh he is merely above counts as "touching" when he falls. We count real contacts only.
// No Three.js scene in here: it runs in Node as well (places/test/walk.mjs).
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion, Matrix4 } from 'three';
import { PHYSICS, SIZE as BODY, GROUPS } from '../src/config.js';
import { Character } from '../src/character.js';
import { Gait } from '../src/gait.js';
import { makeKind } from './model.js';
import { SIZE, HALF, hypot } from './kit.js';

const UP = new Vector3(0, 1, 0), v = new Vector3(), q = new Quaternion(), q2 = new Quaternion(), s3 = new Vector3(), m = new Matrix4();
const MEASURES_FROM_ZERO = /this\.back = this\.boost \/ g \* b\.balance\.com\.y;/.test(Gait.toString());      // is the game's running fix in yet?

export class Walk {
  constructor(RAPIER) {
    this.R = RAPIER; const w = this.world = new RAPIER.World({ x: 0, y: -PHYSICS.gravity, z: 0 }); w.timestep = PHYSICS.dt; w.numSolverIterations = PHYSICS.solverIterations;
    this.queue = new RAPIER.EventQueue(true); this.made = []; this.bodies = []; this.bank = 0; this.falls = 0; this.walls = new Set(); this.screens = []; this.owner = new Map(); this.onland = null;      // onland(hit): the page may listen here to every foot that lands (sound.js)
    this.hero = new Character(RAPIER, w, new Vector3(0, 0.002, 0), 0); this.#feel();
  }

  // ── building what he can touch ─────────────────────────────────────────────
  enter(place, shapes = (kind) => makeKind(place.kinds[kind]), moved = null) {
    this.leave(); this.place = place; const { R, world } = this, { H, n, world: W } = place;
    const fix = (d, group = GROUPS.world, body) => { const c = world.createCollider(d.setFriction(1).setCollisionGroups(group), body); if (!body) this.made.push(c); return c; };
    let low = 0; if (W.ground) {
      low = Infinity; for (const h of H) low = Math.min(low, h);
      if (place.flat) fix(R.ColliderDesc.cuboid(HALF, 0.5, HALF).setTranslation(0, low - 0.5, 0));
      else fix(R.ColliderDesc.heightfield(n, n, H.slice(), { x: SIZE, y: 1, z: SIZE }, R.HeightFieldFlags.FIX_INTERNAL_EDGES));
      for (const [x, z, a, b] of [[0, HALF, HALF, 0.1], [0, -HALF, HALF, 0.1], [HALF, 0, 0.1, HALF], [-HALF, 0, 0.1, HALF]]) if (W.edge !== 'open') fix(R.ColliderDesc.cuboid(a, 12, b).setTranslation(x, low + 6, z), GROUPS.bag);      // unseen walls round the 30 m; no footholds on them
    }
    this.bottom = W.fall ?? low - 3; const cache = new Map();
    for (const o of place.things) {
      const K = place.kinds[o.kind]; if (hypot(o.x, o.z) > HALF * 1.5) continue; if (K.screen) this.screens.push([o.x, o.top, o.z, Math.sin(o.turn), Math.cos(o.turn), K.screen[0] / 2 * o.size, K.screen[1] * o.size]);
      if (!cache.has(o.kind)) cache.set(o.kind, shapes(o.kind)); const { solids } = cache.get(o.kind)[o.v]; if (!solids.length) continue;
      const scale = (o.s ?? [1, 1, 1]).map((s) => s * o.size), rot = new Quaternion().setFromAxisAngle(UP, o.turn); if (o.lean) rot.multiply(q2.setFromAxisAngle(v.set(1, 0, 0), o.lean[0])).multiply(q2.setFromAxisAngle(v.set(0, 0, 1), o.lean[1]));
      let body = null; if (K.loose || K.move && moved) { body = world.createRigidBody((K.loose ? R.RigidBodyDesc.dynamic().setSleeping(true) : R.RigidBodyDesc.kinematicPositionBased()).setTranslation(o.x, o.top + (K.loose ? 0.005 : 0), o.z).setRotation(rot)); this.bodies.push({ o, K, body }); }
      for (const S of solids) {
        const d = this.#shape(S, scale); if (!d) continue;
        if (K.loose) { d.setMass(K.loose * o.size ** 3 / solids.length); this.owner.set(fix(d, GROUPS.prop, body).handle, o); continue; }
        if (body) { this.owner.set(fix(d, GROUPS.bag, body).handle, o); continue; }
        const wall = S.type === 'box' && Math.max(S.half[0] * scale[0], S.half[2] * scale[2]) > 0.6 && S.half[1] * scale[1] > 0.55, t = d.translation, r = d.rotation; v.set(t.x, t.y, t.z).applyQuaternion(rot); q.set(r.x, r.y, r.z, r.w).premultiply(rot); d.setTranslation(v.x + o.x, v.y + o.top, v.z + o.z).setRotation(q); const made = fix(d); this.owner.set(made.handle, o); if (wall) this.walls.add(made.handle);
      }
    }
    this.slick = place.paints.some((k, i) => (k.grip || k.hot) && place.P.includes(i)); for (const L of this.hero.gait.legs) if (L.grip && L.grip !== 1.1) { L.grip = 1.1; L.foot.collider.setFriction(1.1); L.foot.collider.setFrictionCombineRule(R.CoefficientCombineRule.Max); }
    this.moved = moved; world.step(); this.home();
  }
  #shape(S, [a, b, c]) {
    const D = this.R.ColliderDesc, even = Math.abs(a - b) + Math.abs(b - c) < 1e-6; let d = null;
    if (S.type === 'box' && (S.straight || even)) d = D.cuboid(S.half[0] * a, S.half[1] * b, S.half[2] * c);
    else if (S.type === 'ball' && even) d = D.ball(S.r * a);
    else if (S.type === 'post' && Math.abs(a - c) < 1e-6 && (S.straight || even)) d = D.cylinder(S.h / 2 * b, S.r * a);
    if (d) return d.setTranslation(S.at[0] * a, S.at[1] * b, S.at[2] * c).setRotation({ x: S.q[0], y: S.q[1], z: S.q[2], w: S.q[3] });
    const P = new Float32Array(S.hull.length); for (let i = 0; i < P.length; i += 3) { P[i] = S.hull[i] * a; P[i + 1] = S.hull[i + 1] * b; P[i + 2] = S.hull[i + 2] * c; }
    if (S.type !== 'mesh') return D.convexHull(P);
    const idx = new Uint32Array(P.length / 3).map((_, i) => i); return D.trimesh(P, idx, this.R.TriMeshFlags.FIX_INTERNAL_EDGES);
  }
  leave() { for (const c of this.made) this.world.removeCollider(c, false); for (const b of this.bodies) this.world.removeRigidBody(b.body); this.made = []; this.bodies = []; this.walls.clear(); this.owner.clear(); this.screens = []; this.place = null; }

  /** for the camera: how far from him towards the eye is the first wall? → metres, or null if nothing large stands between */
  wallBehind(from, eye) {
    if (!this.walls.size && !this.screens.length) return null; v.copy(eye).sub(from); const far = v.length(), hit = this.world.castRay(new this.R.Ray(from, v.divideScalar(far)), far + 0.25, false, undefined, GROUPS.fixed, undefined, undefined, (c) => this.walls.has(c.handle)); let near = hit ? hit.timeOfImpact : Infinity;
    for (const [x, y, z, s, c, half, high] of this.screens) { const t = ((x - from.x) * s + (z - from.z) * c) / (v.x * s + v.z * c), side = (from.x + v.x * t - x) * c - (from.z + v.z * t - z) * s, up = from.y + v.y * t - y; if (t > 0 && t < far + 0.25 && Math.abs(side) < half && up > 0 && up < high) near = Math.min(near, t); }      // doorways hung with a picture of the outside (`screen` on the kind): no wall for him, but one for the eye
    return near === Infinity ? null : near;
  }

  /** back to the start: the one time bodies are placed by hand, as in the game */
  home(x = this.place.start.x, z = this.place.start.z, turn = this.place.start.turn, high = null) {
    const { hero, place } = this, from = high ?? (place.start.y ?? place.height(x, z)) + 1.2, hit = this.world.castRay(new this.R.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), 30, true, undefined, GROUPS.fixed), y = hit ? from - hit.timeOfImpact : place.height(x, z);
    q.setFromAxisAngle(UP, turn);
    for (const p of hero.rig.parts) { v.set(...p.at).applyQuaternion(q); p.body.setTranslation({ x: x + v.x, y: y + v.y + 0.003, z: z + v.z }, true); p.body.setRotation(q, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    hero.revive(turn); hero.groundY = y; hero.rig.read(); hero.rig.read();
  }

  /** Drop him in at a spot of your choice (y: the floor there), or the nearest place beside it where he fits → true, or false if there is none */
  drop(x, y, z, turn = 0) {
    const { R, world, place } = this, body = new R.Capsule(0.5, 0.24), none = { x: 0, y: 0, z: 0, w: 1 };
    for (const r of [0, 0.4, 0.8, 1.3, 1.8]) for (let i = 0; i < (r ? 8 : 1); i++) {
      const a = turn + i * Math.PI / 4, X = x + r * Math.sin(a), Z = z + r * Math.cos(a), hit = world.castRay(new R.Ray({ x: X, y: y + 1, z: Z }, { x: 0, y: -1, z: 0 }), 2, true, undefined, GROUPS.fixed); if (!hit || hit.timeOfImpact === 0 || Math.max(Math.abs(X), Math.abs(Z)) > HALF - 0.5) continue;
      const floor = y + 1 - hit.timeOfImpact; if (world.intersectionWithShape({ x: X, y: floor + 1.06, z: Z }, none, body, undefined, GROUPS.fixed)) continue;
      this.home(X, Z, turn, floor); return true;
    }
    return false;
  }

  // ── stepping ───────────────────────────────────────────────────────────────
  /** real seconds → physics steps. `control()` runs once before them. t: the clock of the picture, for driven things */
  tick(real, t = 0) {
    this.bank += real; let n = 0; const { hero, world } = this;
    while (this.bank >= PHYSICS.dt && n < PHYSICS.maxStepsPerFrame) {
      if (this.moved) for (const b of this.bodies) if (b.K.move && !b.K.loose) { this.moved(b.o, b.K, t + n * PHYSICS.dt, m); m.decompose(v, q, s3); b.body.setNextKinematicTranslation(v); b.body.setNextKinematicRotation(q); }
      this.#grip(); hero.tick(); if (this.onland) this.#thud(); this.step(); this.bank -= PHYSICS.dt; n++;
    }
    if (n === PHYSICS.maxStepsPerFrame) this.bank = 0;       // too slow for real time: slow motion, never a spiral
    const P = hero.pelvis.p; if (!Number.isFinite(P.y)) return -2;      // a number that is not a number never heals: he needs a new body (main.js)
    if (P.y < this.bottom || this.burnt) { this.burnt = false; this.falls++; this.home(); return -1; }
    return n;
  }
  step() {
    const F = this.force; for (const k of F.keys()) F.set(k, 0); this.world.step(this.queue);
    this.queue.drainContactForceEvents((ev) => { const h = F.has(ev.collider1()) ? ev.collider1() : ev.collider2(); if (!F.has(h)) return; ev.maxForceDirection(v); if (Math.abs(v.y) >= 0.6) F.set(h, F.get(h) + ev.totalForceMagnitude()); });
  }
  // what is under each foot? A paint may have `grip` (0.4 = ice he can still walk on; under 0.3 he falls) or `hot` (touch it and start again)
  #grip() {
    if (!this.slick) return; const C = this.R.CoefficientCombineRule;
    for (const L of this.hero.gait.legs) { const p = L.foot.p, k = L.touch && p.y - this.place.height(p.x, p.z) < 0.16 ? this.place.paintAt(p.x, p.z) : null, g = k?.grip ?? 1.1; if (k?.hot && L.force > 60) this.burnt = true; if (L.grip !== g) { L.grip = g; L.foot.collider.setFriction(g); L.foot.collider.setFrictionCombineRule(g < 1 ? C.Min : C.Max); } }
  }

  // A foot that was in the air has touched something, in this very tick. Which thing, and how fast did it come down?
  #land(L, handle) { if (!this.onland) return; const p = L.foot.p, S = L.sole[0]?.p; this.onland({ side: L.i, x: p.x, y: S?.y ?? p.y - BODY.ANKLE_H, z: p.z, o: this.owner.get(handle) ?? null, down: Math.max(0, L.sink ?? 0), speed: this.hero.balance.vel.length() }); }

  // …and when he falls, his whole weight, once
  #thud() { const { hero } = this, P = hero.pelvis; if (hero.mode !== 'fall') { this.drop = 0; return; } if (this.drop === null) return; this.drop = Math.max(this.drop ?? 0, -P.v.y); if (P.p.y - hero.groundY < 0.32) { this.onland({ body: true, side: 0, x: P.p.x, y: hero.groundY, z: P.p.z, o: null, down: this.drop, speed: 0 }); this.drop = null; } }

  // ── the three corrections ──────────────────────────────────────────────────
  #feel() {
    const { hero, world, R } = this, walk = this, g = hero.gait, F = this.force = new Map(), dt = PHYSICS.dt;
    for (const L of g.legs) { const c = L.foot.collider; c.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS); c.setContactForceEventThreshold(0); F.set(c.handle, 0); }
    g.sense = function () {
      for (const L of this.legs) {
        const col = L.foot.collider; L.force = F.get(col.handle); L.touch = L.stub = false; let on = null;
        world.contactPairsWith(col, (o) => world.contactPair(col, o, (k) => { let near = false; for (let i = 0; i < k.numContacts(); i++) if (k.contactDist(i) < 0.004) near = true; if (near) { if (Math.abs(k.normal().y) < 0.6) L.stub = true; else { L.touch = true; on = o.handle; } } }));
        if (L.touch && L.air > 0.07) walk.#land(L, on); else if (!L.touch) L.sink = -L.foot.v.y;      // (before the touch: afterwards the floor has already stopped it)
        if (!L.touch) L.force = 0; L.air = L.touch ? 0 : L.air + dt; L.ankle.copy(L.foot.jointPos);
        const Q = L.foot.q, yaw = Math.atan2(2 * (Q.x * Q.z + Q.w * Q.y), 1 - 2 * (Q.x * Q.x + Q.y * Q.y)), fx = Math.sin(yaw), fz = Math.cos(yaw);      // the four corners of the sole, as the game lays them
        for (const c of L.sole) { const z = c.sz < 0 ? -BODY.SOLE.heel : L.front, x = c.sx * BODY.SOLE.half; c.p.set(L.ankle.x + fx * z + fz * x, L.ankle.y - BODY.ANKLE_H, L.ankle.z + fz * z - fx * x); }
      }
    };
    if (MEASURES_FROM_ZERO) { let back = g.back; Object.defineProperty(g, 'back', { get: () => back, set: (k) => { const y = hero.balance.com.y; back = Math.abs(y) < 0.01 ? 0 : k * (y - hero.groundY) / y; } }); }
    const pairs = world.contactPairsWith.bind(world); world.contactPairsWith = (c, f) => pairs(c, (o) => { let near = false; world.contactPair(c, o, (k) => { for (let i = 0; i < k.numContacts(); i++) if (k.contactDist(i) < 0.01) near = true; }); if (near) f(o); });
  }
}
