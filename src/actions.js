// ─────────────────────────────────────────────────────────────────────────────
// actions.js — wave, clap, cheer, punch, throw, pick up, kneel, kick.
//
// There is no pose and no recorded curve in here. An action (ACTIONS in config.js) is a short list of GOALS:
//   "bring this hand to that point by then, at that speed", "turn hips and chest so far", "weight onto this foot",
//   "this foot to that point", "look over there".
// One solver for all of them turns goals into wishes for the joints, 240 times a second:
//   1. from where the hand REALLY is now it plans the smoothest way there (least jerk, a curve that follows from
//      place, speed and push now and place and speed at the end; `Path` below)
//   2. two-bone geometry says how shoulder and elbow must stand and turn for that (util.js)
//   3. the muscles hear place, speed AND push. With the place alone their own damping would fight the movement
//   4. the legs hear beforehand where arms and legs will take his weight, so he leans against a punch before it flies
// He may never fall for it: off balance, shoved, or the player wants something else? Then the action gives way at once.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { ACTIONS, ACT, PHYSICS, SIZE, STAND, GROUPS } from './config.js';
import { clamp, lerp, smooth, min, max, abs, sqrt, exp, hypot, UP, yawOf, rotationError, twoBone, euler } from './util.js';

const dt = PHYSICS.dt, { THIGH, SHIN, ANKLE_H, HIP_DROP } = SIZE, LEG = THIGH + SHIN;
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), O = new Vector3(), Ov = new Vector3(), q1 = new Quaternion();
const HAND = new Vector3(0, -0.12, 0);        // the middle of the hand, seen from the middle of the forearm box
const WRIST = new Vector3(0, -0.115, 0);      // the wrist, seen from there too
const REACH = 0.165 + 0.12;                   // elbow to there (m)

// One thing on its way somewhere: n numbers with place x, speed v and push a
class Path {
  constructor(n) { this.n = n; this.x = new Array(n).fill(0); this.v = new Array(n).fill(0); this.a = new Array(n).fill(0); this.goal = null; this.on = false; }
  set(x, v) { for (let k = 0; k < this.n; k++) { this.x[k] = x[k] ?? 0; this.v[k] = v?.[k] ?? 0; this.a[k] = 0; } this.on = true; return this; }
  // One tick along the smoothest curve that ends at `goal` with speed `end` in T seconds. Worked out afresh every tick, so the goal may move
  to(goal, end, T) {
    for (let k = 0; k < this.n; k++) {
      const x = this.x[k], v = this.v[k], a = this.a[k], g = goal[k], e = end?.[k] ?? 0;
      if (T <= dt * 1.01) { this.x[k] = g; this.v[k] = e; this.a[k] = 0; continue; }
      const D = g - x - v * T - a * T * T / 2, V = e - v - a * T, A = -a;
      const c3 = (10 * D - 4 * V * T + A * T * T / 2) / T ** 3, c4 = (-15 * D + 7 * V * T - A * T * T) / T ** 4, c5 = (6 * D - 3 * V * T + A * T * T / 2) / T ** 5;
      this.x[k] = x + dt * (v + dt * (a / 2 + dt * (c3 + dt * (c4 + dt * c5))));
      this.v[k] = v + dt * (a + dt * (3 * c3 + dt * (4 * c4 + dt * 5 * c5)));
      this.a[k] = a + dt * (6 * c3 + dt * (12 * c4 + dt * 20 * c5));
    }
  }
  // …and once it is there, it stays there
  stay(goal, end, w = 18) { for (let k = 0; k < this.n; k++) { const e = end?.[k] ?? 0; this.a[k] = w * w * (goal[k] - this.x[k]) + 2 * w * (e - this.v[k]); this.v[k] += this.a[k] * dt; this.x[k] += this.v[k] * dt; } }
}

const LEGS = ['weight', 'ahead', 'in', 'high'];                         // what only the legs can do
const TRUNK = ['hips', 'chest', 'lean', 'bow', 'tip'];

export class Actions {
  constructor(body, RAPIER) {
    this.b = body; this.R = RAPIER;
    this.name = null; this.goals = []; this.clock = 0; this.held = 0; this.leaving = false; this.count = 0; this.wait = this.still = 0;
    this.arms = [0, 1].map(() => ({ p: new Path(3), e: new Path(3), k: 0, up: new Quaternion(), w: new Vector3(), bend: 0, rate: 0, kp: 0, kd: 0 }));
    this.path = Object.fromEntries([...LEGS, ...TRUNK].map((k) => [k, new Path(1)])); this.foot = new Path(3); this.pitch = new Path(1); this.lift = [new Path(1), new Path(1)]; this.heel = [0, 0];
    this.trunk = null;                       // what posture.js adds to hips, belly and chest (null = nothing)
    this.stance = null;                      // what gait.js does while he stands (null = stand as ever)
    this.lean = 0;                           // how far he leans on purpose (rad): that is not falling over
    this.sight = null; this.look = new Vector3();
    this.spot = [new Vector3(), new Vector3()];
    this.front = 0; this.kicks = false; this.air = this.knee = null; this.ball = null; this.balls = [];       // ball: the last one he took. balls: all that are still about, oldest first
    this.ik = [0, 1, 2].map(() => ({ upper: new Quaternion(), angle: 0 }));
  }

  // Hands that can meet: a thin plate on each forearm, turned at the wrist like the drawn hand. It weighs nothing, so nothing else about him changes
  #palms(on, wrist = 0) {
    const { b, R } = this;
    if (this.plates) { for (const c of this.plates) b.world.removeCollider(c, false); this.plates = null; }
    if (!on) return; const [x, y, z] = ACT.palm;
    this.plates = b.posture.arms.map((A) => {
      q1.setFromAxisAngle(v1.set(0, 0, 1), A.side * wrist); const at = v2.set(0, -y, 0).applyQuaternion(q1).add(WRIST);
      return b.world.createCollider(R.ColliderDesc.cuboid(x, y, z).setTranslation(at.x, at.y, at.z).setRotation(q1).setMass(0).setFriction(0.6).setRestitution(0).setCollisionGroups(GROUPS.palm), A.fore.body);
    }); this.met = 0;
  }
  // the moment they meet is the moment one hears it
  #listen() {
    let hit = false; this.b.world.contactPair(...this.plates, (m) => { for (let i = 0; i < m.numContacts(); i++) if (m.contactImpulse(i) > 0) hit = true; });
    if (hit) { if (!(this.met > 0)) this.b.events.push({ type: 'clap' }); this.met = 0.1; } else this.met -= dt;      // (they may bounce for a tick or two: still one clap)
  }

  get on() { return this.name !== null; }
  // broken off, and he stands with his feet far apart or all his weight on one of them? No place to turn on the spot from (pivot.js): he walks out of it
  get odd() { if (!this.leaving) return false; const { b } = this, [L, R] = b.gait.legs, d = v1.copy(L.ankle).sub(R.ankle).setY(0), w = v2.copy(b.balance.icp).sub(R.ankle).dot(d) / max(d.lengthSq(), 1e-4); return abs(d.dot(b.fwd)) > 0.36 || w < 0.2 || w > 0.8; }
  // drop everything at once (put back on his feet by hand)
  stop() { this.#dropBall(); this.#end(); this.b.input.act = null; }

  // ── begin ───────────────────────────────────────────────────────────────────
  // may he do this right now? A wave goes while walking too, a punch needs both feet on good ground
  can(name) {
    const A = ACTIONS[name], { b } = this; if (!A || b.aim || b.crouch > 0.05 || b.input.crouch || b.alert > 0 || b.skills.shove.other || b.skills.vault.pending || b.skills.vault.gather) return false;
    if (b.mode === 'walk') return !!A.walking && !b.gait.running && !b.gait.leap;
    if (b.mode !== 'stand' || b.rest.busy || b.pivot.on || b.trouble > 0.25 || !A.walking && (b.rough > 0 || !this.steady || b.wish > 0.05)) return false;
    // Kneeling or kicking he stands on the front foot alone. After a stop his feet are level: one easy step first, or he has nothing behind him and tips over
    if (b.rest.asked || this.sorted && b.rest.step) return false;
    const [L, R] = b.gait.legs; if (this.sorted || abs(v1.copy(L.ankle).sub(R.ankle).dot(b.fwd)) > ACT.level || !A.goals.some((g) => g.foot === 'rear')) return true;
    this.sorted = b.rest.asked = true; return false;
  }

  // still enough on his feet to hand the legs over? (Not in the middle of the one easy step he takes after a stop)
  get steady() { return this.still > ACT.settle; }
  #settle() { const { b } = this; this.still = b.mode === 'stand' && !b.rest.step && b.balance.margin > ACT.start && b.balance.vel.length() < ACT.calm && b.gait.legs.every((L) => L.touch && L.foot.load > ACT.lands) ? this.still + dt : 0; }

  start(name) {
    const { b } = this, A = ACTIONS[name], [L, R] = b.gait.legs;
    if (this.name && !this.leaving) return false;
    this.#dropBall(); this.name = name; this.clock = this.held = 0; this.leaving = this.hit = false; this.count++;
    this.front = v1.copy(L.ankle).sub(R.ankle).dot(b.fwd) >= 0 ? 0 : 1;       // the foot in front, 0 = left. "front" and "rear" in the list mean this side
    const side = (s) => (s === 'front' ? this.front : s === 'rear' ? 1 - this.front : s === 'left' ? 0 : 1);
    // the list, one line per thing that moves
    this.goals = [];
    for (const g of A.goals) for (let k = 0; k <= (g.again ?? 0); k++) {
      const every = g.every ?? g.by - g.from, from = g.from + k * every, by = g.by + k * every, add = (what, to, more) => this.goals.push({ what, from, by, to, speed: null, ...more }), odd = (x) => (Array.isArray(x?.[0]) ? x[k % x.length] : x);
      if (g.hand) for (const i of g.hand === 'both' ? [0, 1] : [side(g.hand)]) add('hand' + i, odd(g.to), { speed: odd(g.speed), floor: g.floor, chest: g.chest, elbow: g.elbow, firm: g.firm, free: g.free, claps: g.claps && k % 2 === 1 });
      if (g.foot) add('foot', g.to, { i: side(g.foot), speed: g.speed, down: g.down, leg: g.leg, pitch: g.pitch ?? 0 });
      if (g.turn) { const s = g.toward ? (side(g.toward) ? -1 : 1) : 1; [['hips', 0], ['chest', 1]].forEach(([w, n]) => this.goals.push({ what: w, from: from + n * ACT.lag, by: by - (1 - n) * ACT.lag, to: [g.turn[n] * s] })); }   // hips first, chest after them. + = away from the side named in `toward`
      for (const w of [...LEGS, 'lean', 'bow']) if (g[w] !== undefined) add(w, [odd([].concat(g[w]).length > 1 ? g[w].map((x) => [x]) : [g[w]])[0]], { brisk: g.brisk });
      if (g.heel) add('heel' + side(g.heel[0]), [g.heel[1]]);
    }
    for (const g of this.goals) g.to ??= [0, 0, 0];
    this.gates = (A.gates ?? []).map((g) => ({ ...g })); this.over = max(A.over ?? 0, ...this.goals.map((g) => g.by)); this.eyes = A.look ?? null;
    this.#palms(A.palms, A.wrist);
    b.hands = A.close === undefined ? null : { L: {}, R: {} };                // looks only: fingers open or closed (view.js)
    if (b.mode === 'stand' && this.steady && !(b.rough > 0) && this.goals.some((g) => LEGS.includes(g.what) || g.what === 'foot' || g.what.startsWith('heel'))) this.#takeLegs();
    if (A.ball) this.#takeBall(side(A.ball.hand), A.ball);
    return true;
  }

  // The legs are his now: plan from where his weight really is
  #takeLegs() {
    const { b } = this, F = b.gait.legs[this.front], R = b.gait.legs[1 - this.front], P = this.path;
    b.gait.legs.forEach((L, i) => this.spot[i].copy(L.ankle));
    const span = v1.copy(F.ankle).sub(R.ankle).setY(0), c = v2.copy(b.balance.icp).sub(R.ankle).setY(0);      // (his fall is what gets steered, see #planLegs)
    // weight along the line from the rear to the front foot, and what is left of it straight ahead
    const l = span.dot(b.left), w = abs(l) > 0.08 ? c.dot(b.left) / l : 0.5;
    P.weight.set([w]); P.ahead.set([c.dot(b.fwd) - w * span.dot(b.fwd)]); P.in.set([0]); P.high.set([b.pelvisY], [b.pelvis.v.y]);
    this.heel = [0, 0]; for (const p of this.lift) p.set([0]); this.stance = { mid: new Vector3(), v: new Vector3(), h: b.pelvisY, hv: 0, ha: 0, soft: 0, off: new Vector3(), was: null }; this.air = null; this.lifted = 0;
  }

  // he goes down: nobody finishes a kneel lying on the floor (character.js calls this on every tick of a fall)
  fell() { if (this.name) { this.#dropBall(); this.#end(); } if (this.b.input.act && (this.wait += dt) > ACT.patience) { this.b.input.act = null; this.wait = 0; } }

  // ── every tick, before the legs decide anything ─────────────────────────────
  tick() {
    const { b } = this, I = b.input;
    this.#settle();
    // asked for, but he is busy? He does it as soon as he can, or forgets about it
    if (I.act) { if (this.can(I.act) && this.start(I.act) || (this.wait += dt) > ACT.patience) { I.act = null; this.wait = 0; } } else { this.wait = 0; this.sorted = b.rest.asked = false; }
    if (!this.name) return;
    if (!this.leaving && this.#broken()) this.leave();
    if (this.stance && b.mode !== 'stand') this.#giveLegs();
    // cheering and off he goes? The legs belong to the walk again, the arms carry on
    if (this.stance && !this.leaving && ACTIONS[this.name].walking && (I.move.lengthSq() > 0.0025 || abs(b.turnLeft) > 0.2)) this.#giveLegs();
    if (this.leaving && this.stance && !this.air && (b.balance.margin < -ACT.lostTwo || b.alert > 0 && !this.knee)) this.#giveLegs();      // shoved: the walking clock knows better how to catch him
    // a gate: the clock waits until something is really so, a foot may only leave when his weight is off it
    const g = this.gates.find((x) => !x.done && this.clock >= x.at);
    if (g && !this.leaving && this.stance) { if (this.#open(g)) g.done = true; else { this.held += dt; if (this.held > (g.most ?? 0.6)) this.leave(); } }
    if (!g || g.done || this.leaving || !this.stance) this.clock += dt;
    this.#plan();
    if (this.clock > this.over && !this.air) this.#end();
  }

  // Something else is wanted, or something is wrong?
  #broken() {
    const { b } = this, A = ACTIONS[this.name], I = b.input;
    if (I.jump || I.crouch || b.aim || b.alert > 0 || b.mode === 'jump' || b.mode === 'vault' || b.gait.running) return true;
    if (A.turning !== undefined && b.turnLeft > A.turning) return true;
    if (!A.walking && (I.move.lengthSq() > 0.0025 || abs(b.turnLeft) > 0.3)) return true;
    return b.trouble > ACT.trouble || !A.walking && b.mode !== 'stand' || !!this.stance && this.lost;
  }

  // his fall has left the feet that stand
  get lost() {
    const { b, air } = this, i = b.balance.icp; if (!air) return b.balance.margin < -ACT.lostTwo;
    if (b.balance.margin > -ACT.lostOne) return false;
    // …but on his way down onto the foot that is about to land he may fall towards it: that is a step, not a stumble
    const g = this.#goal('foot'); if (!g?.down) return true;
    const A = b.gait.legs[1 - air.i].ankle, d = v1.copy(this.spot[air.i]).sub(A).setY(0), e = v2.copy(i).sub(A).addScaledVector(b.fwd, -0.05).setY(0), k = clamp(e.dot(d) / max(d.lengthSq(), 1e-4), 0, 1); return e.addScaledVector(d, -k).length() > ACT.lostStep;
  }

  #open(g) {
    const { b } = this, i = b.balance.icp;
    if (g.over !== undefined) { const S = b.gait.legs[g.over === 'front' ? this.front : 1 - this.front], d = v1.copy(i).sub(S.ankle), yaw = yawOf(S.foot.q), sn = Math.sin(yaw), cs = Math.cos(yaw), out = (d.x * cs - d.z * sn) * S.side, on = d.x * sn + d.z * cs; return out > ACT.over[0] && out < ACT.over[1] && on > ACT.over[2] && on < ACT.over[3]; }
    return b.balance.margin > g.inside;
  }

  // Break it off: everything goes back by the shortest smooth way. A foot in the air comes down first, and he comes up out of a deep knee bend before he goes
  leave() {
    const deep = this.stance && this.path.high.x[0] < ACT.lowest, T = deep ? ACT.rise : ACT.leave, now = this.clock, goals = [];      // (out of a deep bend chest and legs come up together. The chest alone would throw him back onto his heels)
    this.leaving = true; this.gates = [];
    for (const k of TRUNK) if (this.path[k].on) goals.push({ what: k, from: now, by: now + T, to: [0] });
    for (const i of [0, 1]) if (this.arms[i].k > 0) goals.push({ what: 'hand' + i, from: now, by: now + ACT.letGo, free: true, to: [0, 0, 0] });
    if (this.stance) {
      const t = T;
      if (this.air) this.#seen(false);      // (from now on it is on its way to the floor)
      if (this.air) goals.push({ what: 'foot', i: this.air.i, from: now, by: now + ACT.putDown, to: [0.2, 0, clamp(this.foot.x[2], -0.2, 0.2)], down: true, pitch: 0 });
      else if (!deep) this.#giveLegs();
      if (this.stance) { goals.push({ what: 'high', from: now, by: now + t, to: [STAND.h] }, { what: 'heel0', from: now, by: now + t, to: [0] }, { what: 'heel1', from: now, by: now + t, to: [0] }); if (!this.air) goals.push({ what: 'weight', from: now, by: now + t, to: [0.5] }, { what: 'ahead', from: now, by: now + t, to: [0.035] }); }
    }
    this.goals = goals; this.over = max(now, ...goals.map((g) => g.by)); this.eyes = null; this.#dropBall();
  }

  #giveLegs() {
    const { b } = this, G = b.gait; if (!this.stance) return;
    this.stance = this.air = this.knee = null; G.hSmooth = b.pelvisY; G.hRate = b.pelvis.v.y;
    // he goes on standing as he stands now
    const [A, B] = G.legs, d = v1.copy(A.ankle).sub(B.ankle).setY(0), w = clamp(v2.copy(b.balance.com).sub(B.ankle).dot(d) / max(d.lengthSq(), 1e-4), 0.2, 0.8);
    b.rest.weight = w; b.rest.rate = 0; b.rest.goal = 0.5 + (w > 0.5 ? 1 : -1) * STAND.lean[0]; b.rest.shiftIn = STAND.shift[0];
  }
  #end() { this.#palms(false); this.#giveLegs(); this.name = null; this.goals = []; this.trunk = null; this.lean = 0; this.sight = null; this.b.hands = null; for (const a of this.arms) { a.k = 0; a.p.on = false; } for (const k of TRUNK) this.path[k].on = false; }

  // ── the plan: every path one tick further ───────────────────────────────────
  #goal(what) { let best = null; for (const g of this.goals) if (g.what === what && g.from <= this.clock && (!best || g.from >= best.from)) best = g; return best; }
  // A knee that lies on the floor carries him too
  kneel() {
    const { b } = this; let on = null;
    if (this.stance.h < ACT.kneeBelow) for (const L of b.gait.legs) {
      if (L.shin.jointPos.y - b.groundY > 0.13) continue;
      b.world.contactPairsWith(L.shin.collider, (o) => b.world.contactPair(L.shin.collider, o, (m) => { if (m.numSolverContacts() && abs(m.normal().y) > 0.6) on = L; }));
      if (on) break;
    }
    if (!on) { this.knee = null; return; }
    const K = this.knee ??= { p: new Vector3(), f: new Vector3(), w: 0, load: 0, mu: 0.6, sx: 0, sz: 0 }; if (K.part !== on.shin) { K.part = on.shin; K.load = 0; }
    K.load = min(1, K.load + dt / 0.15); K.p.copy(on.shin.jointPos).setY(b.groundY); b.muscles.contacts.push(K);
  }

  // Going down on one knee, that knee has to stay in front of him. Hip and ankle leave it free to swing out to the side, and his weight on a folded leg pushes it there.
  // So the muscles round the hip turn the thigh back about the line from hip to ankle, and turn the hips the other way as hard
  knees() {
    const { b } = this; if (!this.stance) return;
    for (const L of b.gait.legs) if (L !== this.air && L.peel > 0.5) {
      const a = v1.copy(L.ankle).sub(L.thigh.jointPos).normalize(), now = v2.copy(L.shin.jointPos).sub(L.thigh.jointPos); now.addScaledVector(a, -now.dot(a));
      const want = v3.copy(b.fwd).addScaledVector(a, -b.fwd.dot(a)); if (now.lengthSq() < 0.0025 || want.lengthSq() < 0.01) continue;
      const off = Math.atan2(v4.copy(now).cross(want).dot(a), now.dot(want)), turn = v5.copy(L.thigh.w).sub(b.pelvis.w).dot(a);
      const t = clamp(ACT.knee[0] * off - ACT.knee[1] * turn, -ACT.knee[2], ACT.knee[2]); L.thigh.torque.addScaledVector(a, t); b.pelvis.torque.addScaledVector(a, -t);
    }
  }

  #run(path, g, goal = g.to, end = g.speed, least = 0) { const T = max(g.by - this.clock + dt, least); if (T > dt * 0.5) path.to(goal, end, max(T, dt)); else path.stay(goal, null); }

  // His weight cannot be hurried: the feet can only push him as far as they stand beside him. The smoothest way over d metres is 1.9 × d ÷ T fast at its fastest
  #soonest(d) { return 1.9 * d / ACT.sway; }

  #plan() {
    const { b, path: P } = this;
    // trunk: turns and leans come on top of what the posture does anyway, so they start and end at nothing
    for (const k of TRUNK) { const g = this.#goal(k); if (!g) continue; if (!P[k].on) P[k].set([0]); this.#run(P[k], g); }
    if (TRUNK.some((k) => P[k].on)) { const T = this.trunk ??= {}; for (const k of TRUNK) T[k] = P[k]; this.lean = P.lean.x[0]; }
    this.#planArms();
    if (this.stance) this.#planLegs();
    const E = this.eyes; this.sight = E ? this.look.copy(b.chest.p).setY(b.groundY + E[1]).addScaledVector(b.fwd, E[0]) : null;
  }

  // the frame hands are planned in: the point between his shoulders, axes out (to the side of that hand), up, ahead
  #shoulders() { const { arms } = this.b.posture, C = this.b.chest; O.copy(arms[0].upper.jointPos).add(arms[1].upper.jointPos).multiplyScalar(0.5); Ov.copy(C.w).cross(v5.copy(O).sub(C.p)).add(C.v); }
  #in(d, side, out) { const { left, fwd } = this.b; out[0] = d.dot(left) * side; out[1] = d.y; out[2] = d.dot(fwd); return out; }
  #out(x, side, out) { const { left, fwd } = this.b; return out.set(0, x[1], 0).addScaledVector(left, x[0] * side).addScaledVector(fwd, x[2]); }

  #planArms() {
    if (this.plates) this.#listen();
    const { b } = this, A = ACTIONS[this.name]; this.#shoulders(); this.pull = 0;
    for (const i of [0, 1]) {
      const g = this.#goal('hand' + i), a = this.arms[i], q = b.posture.arms[i], F = q.fore, s = q.side;
      if (b.hands) { const h = b.hands[i ? 'R' : 'L'], busy = g && !g.free; h.close = busy ? A.close : undefined; h.wrist = busy ? A.wrist : 0; }
      if (!g) { a.k = 0; continue; }
      if (!a.p.on) { // from where the hand really is, and as fast as it really moves
        v1.copy(HAND).applyQuaternion(F.q); v2.copy(F.w).cross(v1).add(F.v).sub(Ov); v1.add(F.p).sub(O);
        a.p.set(this.#in(v1, s, []), this.#in(v2, s, [])); a.k = 1;
        const d = v2.copy(HAND).applyQuaternion(F.q).add(F.p).sub(q.upper.jointPos).normalize(), out = v3.set(1, 0, 0).applyQuaternion(q.upper.q).cross(d); a.e.set(this.#in(out, s, []));     // …and with the elbow pointing where it points
      }
      if (g.free) { const t = clamp((this.clock - g.from) / (g.by - g.from), 0, 1); a.k = 1 - smooth(t); a.kr = -6 * t * (1 - t) / (g.by - g.from); a.p.stay(a.p.x, null, 12); continue; }
      a.k = 1; a.kr = 0;
      let to = g.to, end = g.speed;
      if (g.floor) { // a point on the floor: seen from the shoulders it moves as he goes down
        const mid = v1.copy(this.spot[0]).add(this.spot[1]).multiplyScalar(0.5); mid.y = b.groundY; mid.add(this.#out(g.to, s, v2)).sub(O); to = this.#in(mid, s, a.to ??= []); end = this.#in(v2.copy(Ov).negate(), s, a.end ??= []);
      }
      if (g.chest) { // a point that turns along with the chest: the trunk throws, and the arm is carried round by it. Its speed is that of the turning chest
        const yaw = yawOf(b.chest.q) - b.heading, sn = Math.sin(yaw) * s, cs = Math.cos(yaw), spin = b.chest.w.y * s, [x, y, z] = g.to, [u, v, w] = g.speed ?? [0, 0, 0]; to = a.to ??= []; end = a.end ??= [];
        to[0] = x * cs + z * sn; to[1] = y; to[2] = z * cs - x * sn; end[0] = u * cs + w * sn + spin * to[2]; end[1] = v; end[2] = w * cs - u * sn - spin * to[0];
      }
      this.#run(a.p, g, to, end, g.chest ? 0.05 : 0); this.#run(a.e, { ...g, by: g.from + 0.7 * (g.by - g.from), speed: null }, g.elbow ?? ACT.elbow, null);
      // blocked, or carried along by something? The plan waits for the hand
      v1.copy(HAND).applyQuaternion(F.q).add(F.p).sub(O); const real = this.#in(v1, s, a.real ??= []), far = hypot(real[0] - a.p.x[0], real[1] - a.p.x[1], real[2] - a.p.x[2]);
      if (far > ACT.leash) for (let k = 0; k < 3; k++) a.p.x[k] += (real[k] - a.p.x[k]) * (1 - ACT.leash / far);
      const firm = g.firm ?? A.firm ?? 1; a.kp = lerp(ACT.arm[0], ACT.arm[1], firm); a.kd = 2 * sqrt(a.kp);
      // What this arm will still do to him: on its way ahead it takes this share of his weight along, and it pushes back on the chest, high above his middle
      this.pull += ACT.armShare * ((to[2] - a.p.x[2]) - a.p.v[2] / b.balance.omega) * max(0, O.y + a.p.x[1] - b.balance.com.y) / (b.balance.com.y - b.groundY);
    }
  }

  // How fast two parts of the spine are meant to turn against each other, seen from the lower one (half of it at each of the two joints)
  get bend() { const P = this.path; return (this.spine ??= new Vector3()).set(P.lean.v[0] - P.bow.v[0], P.chest.v[0] - P.hips.v[0], 0).multiplyScalar(0.5); }

  // posture.js has just told this arm to hang and swing as usual. Put the action over it, as far as it has a say (k)
  mix(q) {
    const a = this.arms[q.i]; if (!(a.k > 0)) return;
    const { b } = this, T = b.muscles.targets, t = T[q.upper.i], f = T[q.fore.i], C = b.chest, { ik } = this; this.#shoulders();
    const bend = this.#out(a.e.x, q.side, v3);
    for (let n = 0; n < 3; n++) { // where shoulder and elbow must be now, one tick from now and two ticks from now: that gives their speed and their push
      const h = n * dt, x = a.p, goal = v1.set(0, 0, 0); this.#out([0, 1, 2].map((k) => x.x[k] + h * (x.v[k] + h * x.a[k] / 2)), q.side, goal).add(O).addScaledVector(Ov, h);
      const root = v2.copy(q.upper.jointPos).add(v4.copy(C.w).cross(v5.copy(q.upper.jointPos).sub(C.p)).add(C.v).multiplyScalar(h));
      twoBone(root, goal, bend, SIZE.UPPER_ARM, REACH, ik[n], true);
    }
    const w = rotationError(ik[1].upper, ik[0].upper, v1).multiplyScalar(1 / dt).clampLength(0, 25), w2 = rotationError(ik[2].upper, ik[1].upper, v2).multiplyScalar(1 / dt).clampLength(0, 25);
    const push = w2.sub(w).multiplyScalar(1 / dt).clampLength(0, ACT.push), r = clamp((ik[1].angle - ik[0].angle) / dt, -30, 30), rr = clamp((clamp((ik[2].angle - ik[1].angle) / dt, -30, 30) - r) / dt, -ACT.push, ACT.push), k = a.k, turn = rotationError(ik[0].upper, t.q, v4).multiplyScalar(a.kr);
    t.kp = lerp(t.kp, a.kp, k); t.kd = lerp(t.kd, a.kd, k); f.kp = lerp(f.kp, a.kp, k); f.kd = lerp(f.kd, a.kd, k); t.cap = f.cap = 500;
    t.w.lerp(w.addScaledVector(push, 1 / a.kd), k).add(turn); t.q.slerp(ik[0].upper, k);
    f.rate = lerp(f.rate, r + rr / a.kd, k) + (ik[0].angle - f.angle) * a.kr; f.angle = lerp(f.angle, ik[0].angle, k);
    b.rig.moveTone(q.fore, f.rate, 1);
  }

  // ── the legs of a standing man ──────────────────────────────────────────────
  // What gets steered from foot to foot is not his weight but his FALL (the capture point, balance.js). To bring that over one foot the feet only
  // ever press behind it, so the old foot pushes and the new one never has to catch him. With the weight itself planned that way, the new foot
  // would have to brake it from outside its own edge, and he toppled over it.
  #planLegs() {
    const { b, path: P, stance: S } = this, { legs } = b.gait, F = this.spot[this.front], R = this.spot[1 - this.front];
    legs.forEach((L, i) => { if (L !== this.air) this.spot[i].copy(L.ankle); });
    const wide = hypot(F.x - R.x, F.z - R.z), ease = { from: 0, by: 0.35, to: [0], speed: null };
    for (const k of LEGS) { const g = this.#goal(k); if (g) { if (!g.timed) { g.timed = true; if (k !== 'high') g.by = max(g.by, this.clock + this.#soonest(abs(g.to[0] - P[k].x[0]) * (k === 'weight' ? wide : 1)) / (g.brisk ?? 1)); } this.#run(P[k], g); } else if (k !== 'high') { if (k === 'ahead') this.#run(P[k], { ...ease, to: [0.035] }); else if (k === 'weight') this.#run(P[k], { ...ease, to: [clamp(P[k].x[0], 0.3, 0.7)] }); } else this.#run(P[k], { ...ease, to: [STAND.h] }); }
    // A heel may only come up as far as his fall has got past the edge of its toes. Any sooner and he would drop back off them
    for (const i of [0, 1]) {
      const g = this.#goal('heel' + i), L = legs[i]; if (!g || L === this.air) continue;
      const past = v3.set(0, -ANKLE_H, SIZE.TOE).applyQuaternion(L.foot.q).add(L.ankle).sub(b.balance.icp).dot(b.fwd) * -1;
      this.#run(this.lift[i], g, [g.to[0] * smooth((past + ACT.toes[0]) / ACT.toes[1])], null, ACT.heelTime); this.heel[i] = max(0, this.lift[i].x[0]);
    }
    // a foot up on its toes carries him with the toes: the line his fall has to stay on ends there
    const tip = (i) => SIZE.TOE * smooth(this.heel[i] / 0.5), tf = tip(this.front), tr = tip(1 - this.front);
    const span = v1.copy(F).sub(R).setY(0).addScaledVector(b.fwd, tf - tr), w = P.weight, a = P.ahead, n = P.in, side = -legs[this.air ? 1 - this.air.i : w.x[0] > 0.5 ? this.front : 1 - this.front].side;
    // (on one foot "ahead" means along that foot: toes that point outward have no sole straight ahead)
    const yaw = yawOf(legs[this.front].foot.q), out = v3.set(Math.sin(yaw), 0, Math.cos(yaw)).sub(b.fwd).multiplyScalar(a.x[0] * clamp(2 * w.x[0] - 1, 0, 1));
    S.mid.copy(R).addScaledVector(span, w.x[0]).add(out).addScaledVector(b.fwd, tr + a.x[0] - this.pull).addScaledVector(b.left, side * n.x[0]);
    S.v.copy(span).multiplyScalar(w.v[0]).addScaledVector(b.fwd, a.v[0]).addScaledVector(b.left, side * n.v[0]);
    // the hip over the leg that carries him is the higher one, as when he stands about (posture.js reads it from there)
    const left = this.front ? 1 - w.x[0] : w.x[0], r = b.rest; r.weight += (clamp(left, 0.5 - STAND.lean[1], 0.5 + STAND.lean[1]) - r.weight) * 0.02; r.rate = 0; r.goal = r.weight; r.shiftIn = STAND.shift[0];
    S.soft = min(1, S.soft + dt / 0.3);
    // Does the floor really push him the way the plan said? What is left over (springs in the joints, a foot that slips a little) is always about the same: allow for it
    const M = b.rig.totalMass, V = b.balance.vel, off = S.off, k2 = dt / ACT.learn; if (S.was) { off.x += clamp((V.x - S.was.x) / dt - b.muscles.got.F.x / M - off.x, -9, 9) * k2; off.z += clamp((V.z - S.was.z) / dt - b.muscles.got.F.z / M - off.z, -9, 9) * k2; off.clampLength(0, ACT.learnMost); } (S.was ??= new Vector3()).copy(V);
    S.h = P.high.x[0]; S.hv = P.high.v[0]; S.ha = P.high.a[0];
    const g = this.#goal('foot');
    if (g && !this.air && g.done !== true) { // off it goes
      const L = this.air = legs[g.i], o = legs[1 - g.i];
      L.state = 'swing'; L.s = 0; L.floating = false; L.lift.copy(L.ankle); L.liftYaw = yawOf(L.foot.q); this.lifted = 0; this.kicks = false;
      this.foot.set(this.#in(v1.copy(L.ankle).sub(o.ankle), L.side, []), [0, 0, 0]); this.pitch.set([L.peel]); L.peel = 0;
    }
    if (this.air && g) {
      // not there yet when its time is up? Then further down until it meets the floor
      const L = this.air, o = legs[1 - L.i], late = max(0, this.clock - g.by); this.lifted += dt; let to = g.to;
      this.#seen(!!g.leg); if (g.down) to = [g.to[0], this.#tall(g.pitch) - 0.015 - late * 0.3, g.to[2]];
      this.#run(this.foot, g, to);
      this.#run(this.pitch, { ...g, speed: null }, [g.pitch ?? 0], null);
      if (this.leaving) { // breaking off on one foot: it comes down where he is falling to, as any step that catches him
        const c = b.balance.predict(v3.copy(o.ankle).addScaledVector(b.fwd, 0.04), max(0.05, g.by - this.clock), v2).sub(o.ankle); g.to[0] = clamp(c.dot(b.left) * L.side, -0.25, 0.55); g.to[2] = clamp(c.dot(b.fwd), -0.5, 0.5);
      }
      if (g.down) this.spot[L.i].copy(o.ankle).add(this.#out(g.to, L.side, v1));
      if (g.down && this.clock > g.from + 0.6 * (g.by - g.from) && L.touch && (L.foot.load > ACT.lands || late > 0.4)) {      // down is down only when the floor pushes back: a foot that hovers would slide away under him
        for (const q of this.goals) if (q.what === 'foot' && q.from <= this.clock) q.done = true; L.state = 'stance'; L.s = 0; L.ground = null; L.hit = 0; L.down = 1; this.lift[L.i].set([g.pitch]); L.peel = this.heel[L.i] = g.pitch; this.air = null; this.spot[L.i].copy(L.ankle); b.onStep(L); }
    }
  }
  // how much higher an ankle is when the foot stands on its toes, tipped this far (m)
  #tall(p) { return SIZE.TOE * Math.sin(p) + ANKLE_H * (Math.cos(p) - 1); }

  // gait.js asks: move the leg that is in the air
  swing(L) {
    const { b, foot: f } = this, o = b.gait.legs[1 - L.i], P = L.path;
    this.#ankleAt(L, 0, P.p); this.#ankleAt(L, dt, P.v).sub(P.p).multiplyScalar(1 / dt); P.p.add(o.ankle);
    // on its way to a new place on the floor a foot has to clear it, toes and all: a small arch on top, highest half-way
    const g = this.#goal('foot'), s = g?.down ? clamp((this.clock - g.from) / (g.by - g.from), 0, 1) : 0; if (s > 0 && s < 1) { P.p.y += ACT.clear * 16 * s * s * (1 - s) * (1 - s); P.v.y += ACT.clear * 32 * s * (1 - s) * (1 - 2 * s) / (g.by - g.from); }
    const T = b.muscles.targets, fast = this.kicks || f.v[2] * f.v[2] + f.v[1] * f.v[1] > 4; b.gait.aimLeg(L);
    if (fast || this.lifted > 0) { T[L.thigh.i].cap = ACT.leg[0]; T[L.shin.i].cap = ACT.leg[1]; }
    if (this.kicks) this.#whip(L, T[L.thigh.i], T[L.shin.i]);
    const t = T[L.foot.i]; euler(t.q, b.heading, this.pitch.x[0]); t.w.copy(b.left).multiplyScalar(this.pitch.v[0]); t.kp = 900; t.kd = 60; t.cap = 500;
  }

  // How the plan sees the foot in the air: from the other ankle (out, up, ahead), or, for a kick, from its own hip as [out, how far the leg has swung up, how long it is].
  // Seen from the ankle, the shortest way from a folded leg to a stretched one runs right past the hip, and there the knee would have to fold up completely and flick open again
  #hip(L, h = 0) { const { b } = this, r = v5.copy(L.thigh.jointPos).sub(b.pelvis.p), v = v4.copy(b.pelvis.w).cross(r).add(b.pelvis.v), S = this.socket ??= { x: [], v: [] }, o = b.gait.legs[1 - L.i]; this.#in(v, L.side, S.v); this.#in(r.copy(L.thigh.jointPos).sub(o.ankle), L.side, S.x); for (let k = 0; k < 3; k++) S.x[k] += h * S.v[k]; return S; }
  #seen(kicks) {
    if (this.kicks === kicks) return; this.kicks = kicks;
    const f = this.foot, H = this.#hip(this.air), { sin, cos } = Math;
    if (kicks) { const y = f.x[1] - H.x[1], z = f.x[2] - H.x[2], u = f.v[1] - H.v[1], w = f.v[2] - H.v[2], r = max(0.2, hypot(y, z)); f.set([f.x[0] - H.x[0], Math.atan2(z, -y), r], [f.v[0] - H.v[0], (z * u - y * w) / (r * r), (y * u + z * w) / r]); }
    else { const [, a, r] = f.x, [, da, dr] = f.v; f.set([H.x[0] + f.x[0], H.x[1] - r * cos(a), H.x[2] + r * sin(a)], [H.v[0] + f.v[0], H.v[1] - dr * cos(a) + r * sin(a) * da, H.v[2] + dr * sin(a) + r * cos(a) * da]); }
  }
  // where the ankle must be h seconds from now, seen from the other ankle
  #ankleAt(L, h, out) {
    const f = this.foot, x = [0, 1, 2].map((k) => f.x[k] + h * (f.v[k] + h * f.a[k] / 2)); if (!this.kicks) return this.#out(x, L.side, out);
    const H = this.#hip(L, h).x; return this.#out([H[0] + x[0], H[1] - x[2] * Math.cos(x[1]), H[2] + x[2] * Math.sin(x[1])], L.side, out);
  }

  // A kick is over in a quarter of a second. Told only place and speed, the leg comes late, and then flies past the end because nobody told it to slow down.
  // So work out where thigh and knee must be now, one tick on and two ticks on, as for the arms: that gives the push as well
  #whip(L, thigh, shin) {
    const { b, ik } = this, hip = L.thigh.jointPos, o = b.gait.legs[1 - L.i], go = (this.go ??= new Vector3()).crossVectors(b.pelvis.w, v5.copy(hip).sub(b.pelvis.p)).add(b.pelvis.v);
    // the knee points ahead of the leg, and that turns up with it. "Always forward" would flip the knee over as soon as the leg gets level
    const up = this.foot.x[1], knee = v3.copy(b.fwd).multiplyScalar(Math.cos(up)).addScaledVector(UP, Math.sin(up));
    for (let n = 0; n < 3; n++) { const h = n * dt; this.#ankleAt(L, h, v1).add(o.ankle); twoBone(v2.copy(hip).addScaledVector(go, h), v1, knee, THIGH, SHIN, ik[n]); }
    const w = rotationError(ik[1].upper, ik[0].upper, v1).multiplyScalar(1 / dt).clampLength(0, 25), w2 = rotationError(ik[2].upper, ik[1].upper, v2).multiplyScalar(1 / dt).clampLength(0, 25);
    const push = w2.sub(w).multiplyScalar(1 / dt).clampLength(0, ACT.leg[0]), r = clamp((ik[1].angle - ik[0].angle) / dt, -25, 25), rr = clamp((clamp((ik[2].angle - ik[1].angle) / dt, -25, 25) - r) / dt, -ACT.leg[1], ACT.leg[1]);
    thigh.q.copy(ik[0].upper); thigh.w.copy(w).addScaledVector(push, 1 / thigh.kd); shin.angle = ik[0].angle; shin.rate = r + rr / shin.kd;
  }

  // ── a real ball ─────────────────────────────────────────────────────────────
  #takeBall(i, B) {
    const { R, b } = this, F = b.posture.arms[i].fore, at = v1.set(0, -B.at, 0).applyQuaternion(F.q).add(F.p);
    const body = b.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinvel(F.v.x, F.v.y, F.v.z).setCcdEnabled(true));
    const col = b.world.createCollider(R.ColliderDesc.ball(B.size).setMass(B.mass).setRestitution(0.5).setFriction(0.8).setCollisionGroups((0x0004 << 16) | 0xffdd), body);
    const joint = b.world.createImpulseJoint(R.JointData.spherical({ x: 0, y: -B.at, z: 0 }, { x: 0, y: 0, z: 0 }), F.body, body, true);
    this.ball = { body, col, joint, i, size: B.size, at: B.go, best: 0, age: 0, left: null, calm: 0 }; this.balls.push(this.ball);
    if (this.balls.length > ACT.ballsMost) this.#tidy(this.balls[0]);
  }
  #letGo() { const { ball } = this; if (!ball?.joint) return; this.b.world.removeImpulseJoint(ball.joint, true); ball.joint = null; const v = ball.body.linvel(); ball.left = { v: hypot(v.x, v.y, v.z), up: v.y, clock: this.clock }; ball.age = 0; this.b.events.push({ type: 'throw' }); }
  #dropBall() { if (this.ball?.joint) this.#letGo(); }
  // It leaves the hand in front of him, where the hand is fastest: a moment after that he could only slow it down
  ballTick() {
    for (const o of [...this.balls]) if (!o.joint) {
      o.age += dt; const v = o.body.linvel();
      // no ball rolls for ever: the floor and the soft leather slow it down. The engine knows no such drag, so it is switched on once the ball has stopped bouncing
      const was = o.calm; o.calm = abs(v.y) < 0.3 ? o.calm + dt : 0; if (was <= 0.15 !== o.calm <= 0.15) { const drag = o.calm > 0.15 ? ACT.ballDrag : 0; o.body.setAngularDamping(drag); o.body.setLinearDamping(drag); }
      if (o.age > ACT.ballFor) this.#tidy(o);
    }
    const { ball } = this; if (!ball?.joint) return;
    const v = ball.body.linvel(), f = v.x * this.b.fwd.x + v.z * this.b.fwd.z, t = ball.body.translation(), far = v1.set(t.x, t.y, t.z).sub(this.b.chest.p).dot(this.b.fwd); if (this.clock > ball.at - 0.08 && far > 0.12 || this.clock > ball.at + 0.12) { if (f < ball.best - 0.05 || this.clock > ball.at + 0.12) this.#letGo(); else ball.best = max(ball.best, f); }
  }
  #tidy(o) { this.b.world.removeRigidBody(o.body); this.balls.splice(this.balls.indexOf(o), 1); if (this.ball === o) this.ball = null; }
}
