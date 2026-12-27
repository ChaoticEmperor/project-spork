// ─────────────────────────────────────────────────────────────────────────────
// skills.js — short scripted INTENTIONS (never scripted motion): jump, vault, fall and get up.
// Each one only changes what the body aims for; the muscles still have to do the work.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS, SIZE, WALK, JUMP, LEAP, FALL, SHOVE } from './config.js';
import { clamp, lerp, smooth, max, min, abs, sqrt, sin, cos, exp, asin, atan2, PI, UP, X, yawOf, wrap, euler, rotationError } from './util.js';

const { ANKLE_H, HIP_DROP } = SIZE;
const g = PHYSICS.gravity, dt = PHYSICS.dt;
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion();

const fallTime = (y, vy, land) => (vy + sqrt(max(0, vy * vy + 2 * g * (y - land)))) / g; // seconds until height `land`

// ── JUMP ─────────────────────────────────────────────────────────────────────
// Standing: drop, push with both legs, one knee leads, reach for the floor, give in and come up again.
// Moving: one stronger stride ("leap") — the next push simply carries a higher take-off speed.
export class Jump {
  constructor(body) { this.b = body; this.phase = ''; this.t = 0; this.up = 2.7; this.fwd = 0; this.lead = 1; this.vault = null; }

  start(up = 2.7, far = 1.6) {     // up, far: take-off speed, and the most of it that goes forward (m/s)
    const { b } = this, ahead = b.gait.ahead();
    b.setMode('jump'); b.gait.plantBoth(); b.gait.settle = 0; b.gait.running = false; b.gait.pick();
    this.phase = 'load'; this.t = 0; this.up = up; this.vault = null; this.drop = 0;
    this.lead = abs(ahead) > 0.04 ? (ahead > 0 ? 1 : -1) : -this.lead;      // the foot in front leads. Level feet: take turns
    this.fwd = clamp(b.input.move.dot(b.fwd), -0.6, far);
    b.gait.down = false; this.split = max(0, abs(b.gait.ahead()) - JUMP.split);      // a long flat-footed stance: the push tips him back more
  }

  leap(up = 2.35) {
    const { b } = this, gait = b.gait;
    if (gait.leap) return;
    gait.leap = { v: up, armed: true };
  }

  // Swinging the lead leg up spins the rest of the body backward once we are in the air. Lean into the
  // take-off so that spin brings the chest back to upright just in time for the landing.
  lean() {
    const { gait, over } = this.b;
    if (gait.leap && !gait.leap.armed) { over.lean = LEAP.dive; over.kp = 190; over.kd = 24; over.cap = 140; }
    else if (gait.flying) { over.lean = LEAP.air; over.kp = 150; over.kd = 22; over.cap = 120; }
  }

  // one arm goes higher than the other: the one across from the leading leg
  #arms(high, low, wide, elbow, kp, kd) {
    const { lead } = this;
    this.b.over.arms = (A, P) => { P.swing(A, A.side === lead ? low : high, wide, elbow, kp, kd); return true; };
  }

  tick() {
    const { b } = this, { gait, muscles, over } = b, acc = muscles.wantAcc, J = JUMP;
    this.t += dt;
    const inAir = gait.legs.every((L) => L.air > 0.02), P = b.pelvis;

    if (this.phase === 'load') {
      // let the hips drop. The push starts while they still fall: catching the drop is the first half of the push
      const shift = J.shift + 0.085 * clamp(this.fwd, -0.4, 1.3);           // lean the weight where we want to go
      gait.stand(shift, J.turn);
      acc.x *= 2.2; acc.z *= 2.2;
      this.drop = min(J.drop, this.drop + J.dropRate * dt); acc.y = -this.drop;
      const k = smooth(this.t / 0.2);
      over.lean = lerp(0.05, J.dipLean, k); over.hips = J.dipHips; over.kp = 170; over.kd = 26; over.cap = 110;
      this.#arms(lerp(0, J.back, k), lerp(0, J.back * 0.8, k), 0.22, lerp(0.25, 0.5, k), 260, 30);
      const v = max(0, -P.v.y), low = b.pelvisY - v * v / (2 * J.catch);      // where the hips would stop if the legs caught them now
      if (low < J.turn || this.t > 0.6) { this.phase = 'push'; this.t = 0; this.low = clamp(low, 0.5, 0.85); this.k = 0; }
    } else if (this.phase === 'push') {
      gait.stand(0.05);
      const travel = max(0.1, J.high - this.low), k = this.k = P.v.y < 0 ? this.k : max(this.k, clamp((b.pelvisY - this.low) / travel, 0, 1));
      const even = this.up * this.up / (2 * travel);                       // one even push from the lowest point up to the toes
      acc.y = P.v.y < 0 ? max(J.catch, even) : clamp(even + J.keep * (this.up * sqrt(k) - b.balance.vel.y), 5, 30);
      // his weight stays in the middle between the feet, and is over the TOES of both by the time they leave. Behind them, one foot alone would carry the push, and no calf is that strong
      const T = max(0.1, 2 * (J.high - b.pelvisY) / (this.up + max(0, b.balance.vel.y))), V = b.balance.vel;
      v2.copy(gait.legs[0].ankle).add(gait.legs[1].ankle).multiplyScalar(0.5).sub(b.balance.com);
      const ahead = v2.dot(b.fwd) + J.toes, aside = v2.dot(b.left), go = V.dot(b.fwd);
      v1.copy(b.fwd).multiplyScalar(abs(this.fwd) > 0.1 ? (this.fwd - go) * 9 : 2 * (ahead - go * T) / (T * T)).addScaledVector(b.left, J.centre * aside - 12 * V.dot(b.left));
      acc.x = clamp(v1.x, -8, 8); acc.z = clamp(v1.z, -8, 8);
      muscles.legInertia = 0;
      for (const L of gait.legs) { // hips and knees first, then the calves: he leaves the floor from his toes
        b.rig.holdWorld(L.foot, euler(q1, yawOf(L.foot.q), J.heel * smooth((k - J.heelFrom) / (1 - J.heelFrom))), 220, 5);
        for (const c of L.sole) if (c.sz < 0) c.load = max(0.001, 1 - smooth((k - J.heelFrom + 0.15) / 0.3));
      }
      gait.aimSpin(k, this.up, J.fold + this.split * J.foldSplit); muscles.spinHold = smooth((k - J.spinFrom) / 0.3);
      over.lean = lerp(J.dipLean, J.pushLean, smooth(k / J.unroll)); over.hips = J.dipHips;     // the back straightens first, then the hips, the knees and the calves. Still straightening at take-off, it would throw him over backwards
      over.kp = 170; over.kd = 26; over.cap = 110;
      over.twist = -this.lead * J.twist * k;
      const s = smooth(k * 1.15); this.#arms(lerp(J.back, J.up, s), lerp(J.back * 0.8, J.up * 0.6, s), lerp(0.22, 0.4, s), 0.4, 300, 32);
      if (b.pelvisY > J.high || P.v.y > this.up || inAir || this.t > 0.6) {
        this.phase = 'air'; this.t = 0; b.events.push({ type: 'jump' });
        if (this.vault) { this.vault.fly(); this.vault = null; }
      }
    } else if (this.phase === 'air') {
      acc.set(0, -g, 0); muscles.contacts.length = 0;
      const { x: px, z: pz } = P.p, vel = b.balance.vel;
      const floor = b.terrain.height(px + vel.x * 0.2, pz + vel.z * 0.2, P.p.y - 0.3, b.groundY);
      const tl = fallTime(P.p.y, P.v.y, floor + 0.93), k = smooth(1 - tl / J.reach); // 0 one knee up → 1 reach for the floor
      // both feet land around the spot where his fall ends, not around his hips: with all his weight over the foot behind, that leg alone would have to catch him and throw him aside
      v4.copy(b.balance.com).addScaledVector(vel, max(0, tl) + J.stop).sub(P.p).setY(0).clampLength(0, 0.4);      // …a fixed spot on the floor, so the feet do not sweep over it as they touch down
      for (const L of gait.legs) {
        for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = false;
        for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; }
        b.rig.setTone(L.foot, 0, 0.5); b.rig.setTone(L.thigh, 0, 1);
        const front = L.side * this.lead, F = front > 0 ? J.lead : J.rear;
        v1.set(0, lerp(-F.down, -0.80, k), 0).addScaledVector(b.left, L.side * lerp(0.02, 0.04, k))
          .addScaledVector(b.fwd, lerp(F.out, front * J.apart / 2 + J.under, k)).addScaledVector(v4, k);
        gait.hang(L, v1, lerp(16, 22, k), lerp(F.knee, 0.12, k));
      }
      over.lean = lerp(J.airLean, J.landLean, k); over.hips = lerp(J.airHips, 0.2, k); over.twist = -this.lead * J.twist;
      this.#arms(lerp(J.held, -0.7, k), lerp(J.held * 0.5, -0.3, k), J.wide, lerp(0.45, 0.6, k), 160, 22);
      if (this.t > 0.08 && P.v.y < 0.3 && gait.legs.some((L) => L.touch && L.force > 60)) this.land();
      if (this.t > 2.5) this.land();
    } else this.#absorb();
  }

  land() {
    const { b } = this, gait = b.gait;
    b.groundY = min(...gait.legs.filter((L) => L.touch).map((L) => L.ankle.y - ANKLE_H), b.pelvis.p.y - 0.6);
    b.pelvisY = b.pelvis.p.y - b.groundY;
    gait.plantBoth(); gait.settle = 0; this.phase = 'soft'; this.t = 0; this.low = 0; this.plan = min(-0.3, b.pelvis.v.y); this.brake = clamp(this.plan ** 2 / (2 * max(0.1, b.pelvisY - (b.input.move.lengthSq() > 0.01 ? JUMP.softGo : JUMP.soft))), 5, JUMP.brake); gait.lead = this.lead;
    b.events.push({ type: 'land', v: -b.pelvis.v.y });
    b.speed = clamp(b.balance.vel.dot(b.fwd), 0, 2);
  }

  // Touch-down: knees and hips give, evenly, until the fall is used up. Then he comes up again. He gives up the pose at once if he
  // is tipping over, or if the player wants to move on.
  #absorb() {
    const { b } = this, { gait, muscles, over } = b, acc = muscles.wantAcc, J = JUMP, v = b.pelvis.v.y;
    const end = b.crouch > 0.5 ? gait.now.h : WALK.stand;
    gait.stand(0.01, end);
    if (!this.low) {
      this.plan += this.brake * dt;                                        // one even brake from the first touch down to the lowest point
      acc.y = clamp(this.brake + 25 * (this.plan - v), -g * 0.8, J.brake);
      if (this.plan >= 0) { this.low = b.pelvisY; this.t = 0; }
    } else {
      const want = min(end, this.low + J.rise * max(0, this.t - J.wait)), rate = want < end && this.t > J.wait ? J.rise : 0;
      acc.y = clamp(110 * (want - b.pelvisY) + 21 * (rate - v), -5, 12);
      if (want >= end && this.t > 0.1) return this.#done();
    }
    const up = clamp((b.pelvisY - J.soft) / (WALK.stand - J.soft), 0, 1);
    // the chest sinks forward no faster than his feet can stand it: rushed, it takes all the weight onto the heels and he sits down backwards
    const bent = asin(clamp(v1.set(0, 0, 1).applyQuaternion(b.chest.q).y * -1, -1, 1));
    over.lean = min(lerp(J.softLean, 0.04, up * (this.low ? 1 : 0.6)), bent + J.nod); over.hips = J.softHips; over.kp = 150; over.kd = 25; over.cap = 110;
    over.twist = -this.lead * J.twist * (1 - up);
    this.#arms(-0.55 * (1 - up), -0.3 * (1 - up), lerp(0.55, 0.12, up), lerp(0.7, 0.3, up), 90, 18);
    const both = gait.legs.every((L) => L.touch), out = b.balance.margin;
    if (out < (both ? -J.wobble : -0.25) && this.t > 0.03 || this.low && b.input.move.lengthSq() > 0.01) this.#done();
  }
  #done() {
    const { b } = this, gait = b.gait;
    gait.hSmooth = b.pelvisY; gait.hRate = b.pelvis.v.y; b.setMode('stand'); if (b.balance.margin < 0) b.alert = 0.5;
  }
}

// ── VAULT ────────────────────────────────────────────────────────────────────
// Run at a knee- to chest-high wall, take off from the last footfall, drive the knees up, touch the top with
// both hands, let the legs drop on the far side and run on.
//
// A clean vault leaves no room for error, so the hip support "spots" it like a gym teacher would: it pushes the
// hips along a smooth arc over the wall. It is a force like any other, limited to SPOT × body weight, and the
// limbs still swing, brush and bump for real. Set `spot` to 0 to see how it goes without.
const SPOT = 2.0;

export class Vault {
  constructor(body) {
    this.b = body; this.o = null; this.t = 0; this.near = false; this.spot = 1;
    this.pending = false;                                 // running up to the wall
    this.gather = false;                                  // stopping in front of it for a two-footed hop
    this.over = 0.47; this.steady = 0.6; this.runUp = 2.9;
    this.edge = new Vector3(); this.dir = new Vector3(); this.side = 0;
    this.hands = [{ done: false }, { done: false }];
  }

  wants() {
    const o = this.#ahead(); if (!o) return false;
    this.o = o; return true;
  }
  // a wall he can really get over: not too deep, and floor behind it. A staircase is neither
  #ahead() { const { b } = this, o = b.terrain.obstacleAhead(b, 1.4 + b.speed * 0.8); return o && o.depth <= 0.95 && o.beyond <= 0.5 ? o : null; }

  // is there something to vault right now? (the game shows "Vault" on the jump button)
  look() { const { b } = this; this.near = (b.mode === 'stand' || b.mode === 'walk') && !this.pending && !!this.#ahead(); }

  start() {
    const { b, o } = this;
    this.dir.copy(b.fwd); this.t = 0;
    this.edge.copy(b.pelvis.p).addScaledVector(b.fwd, o.dist); this.edge.y = o.y;
    if (b.gait.running || o.dist > 1.5) this.pending = true; else this.gather = true;
  }
  cancel() { this.pending = this.gather = false; }

  // what the approach wants from the steering: { speed } or null
  pace() {
    if (!this.pending && !this.gather) return null;
    const gap = this.gap(this.b.pelvis.p);
    if ((this.t += dt) > 3 || gap < 0.1 || this.b.input.move.dot(this.dir) < -0.1) { this.cancel(); return null; }
    if (this.gather) {
      if (gap > 0.55 && (this.b.mode === 'stand' || this.b.gait.canStop())) { this.#hop(); return null; }
      return gap > 1.05 ? 0.7 : gap < 0.6 ? -0.5 : 0;                       // too close? the knees need room: step back
    }
    return clamp(this.b.speed, this.runUp, 3.6);
  }

  // from a walk or from standing: up with both feet
  #hop() {
    const { b, o } = this;
    this.cancel();
    b.skills.jump.start(this.#lift(o)); b.skills.jump.fwd = 0.35; b.skills.jump.vault = this;
  }
  #lift(o) { return clamp(sqrt(2 * g * max(0.12, o.top + this.over - 1.0)), 1.9, 2.8); }  // take-off speed that would just do it

  // how far is `p` in front of the wall's near edge? (− = already past it)
  gap(p) { return v1.copy(this.edge).sub(p).dot(this.dir); }

  // Where the last foot should land
  get mark() { return 0.35 + 0.33 * clamp(this.b.balance.vel.dot(this.dir), 1.8, 4); }

  // like a hurdler: shorten or stretch the strides to hit the mark
  adjustStride(p, step) {
    const stride = max(0.5, this.b.balance.vel.dot(this.dir) * step), D = this.gap(p), n = max(0, Math.round((D - this.mark) / stride));
    p.addScaledVector(this.dir, clamp((D - this.mark - n * stride) / (n + 1), -0.25, 0.25));
  }

  // called by the gait at every touch-down while a vault is pending
  approach(L) {
    const { b } = this, D = this.gap(L.ankle), stride = b.balance.vel.dot(this.dir) * b.gait.now.step;
    if (D > 6) { this.cancel(); return; }
    if (!b.gait.running || D - stride * 1.1 > this.mark - 0.25) return;      // one more stride fits in
    this.pending = false; this.t = 0;
    if (D < 0.35) return;                                                   // too late, brace yourself
    b.gait.leap = { v: this.#lift(this.o), time: 0.29, armed: false, vault: true };
    this.r0 = min(this.gap(b.pelvis.p), 1.7); this.y0 = b.pelvis.p.y; this.hop = false;
    for (const h of this.hands) h.done = false;
  }

  // take-off stance: the free knee drives up while the hands go for the top
  kneeUp(L) { this.b.gait.hang(L, v1.set(0, -0.32, 0).addScaledVector(this.dir, 0.24), 18, 0.1); }
  reachOut() {
    const { over } = this.b;
    over.lean = 0.25;
    over.arms = (A, Q) => { this.#plantHand(A, Q, 200, 26); return true; };
    this.#guide();
  }

  #plantHand(A, Q, kp, kd) {
    const { b, o } = this;
    v2.copy(this.edge).addScaledVector(this.dir, min(0.16, o.depth * 0.5)).addScaledVector(b.left, A.side * 0.22 + v3.copy(b.pelvis.p).sub(this.edge).dot(b.left)); v2.y = o.y + 0.03;
    Q.reach(A, v2, v3.copy(this.dir).multiplyScalar(-1).addScaledVector(b.left, A.side * 0.5), kp, kd);
  }

  // The spotter: a planned arc for the hips, followed by a damped spring with a force limit
  #guide() {
    const { b, o } = this, P = b.pelvis, S = b.support, m = b.rig.totalMass * this.spot, gap = this.gap(P.p), past = -gap - o.depth;
    const vx = b.balance.vel.dot(this.dir), r0 = this.r0, r1 = 0.30, top = o.y + this.over, air = b.gait.legs.every((L) => L.air > 0.01);
    // running: climb while closing in on the wall. From a hop: straight up first, then forward
    const u = clamp(this.hop ? this.t / 0.34 : (r0 - gap) / (r0 - r1), 0, 1), rise = top - this.y0;
    const y = this.y0 + rise * smooth(u), vy = u < 1 ? rise * 6 * u * (1 - u) * (this.hop ? 1 / 0.34 : vx / (r0 - r1)) : 0;
    const go = this.hop ? lerp(0.1, 2.3, smooth((P.p.y - o.y - 0.22) / 0.2)) : u < 1 ? clamp((r0 - r1) / 0.38, 1, 2.6) : 2.4; // too close? take the time to rise
    let up = 110 * (y - P.p.y) + 20 * (vy - P.v.y) + (air ? g : 0.25 * g);
    if (past > 0) up = min(up, 14 * (-1.4 - P.v.y));                        // over it: let go, only soften the drop
    const drift = b.balance.vel.dot(b.left);
    S.force.copy(this.dir).multiplyScalar(m * clamp(5 * (go - vx), -5, 6)).addScaledVector(b.left, -m * clamp(5 * drift, -3, 3));
    S.force.y = clamp(m * up, 0, m * g * SPOT);
    S.steer(euler(q1, b.heading, lerp(0.32, 0.05, smooth((past + 0.2) / 0.4))), 600 * this.spot, 65 * this.spot, 320);
    S.push(); S.spotting = true;
  }

  // airborne: take over from the gait / the jump
  fly() {
    const { b } = this;
    if (b.mode === 'jump') { this.hop = true; this.y0 = b.pelvis.p.y; }
    b.setMode('vault'); this.t = 0;
    for (const L of b.gait.legs) if (L.state !== 'swing') L.off = null;
    for (const h of this.hands) h.done = false;
  }

  tick() {
    const { b, o } = this, { gait, muscles, over, rig } = b, P = b.pelvis;
    this.t += dt;
    const past = -this.gap(P.p) - o.depth, vx = b.balance.vel.dot(this.dir), clear = smooth((past + 0.1) / 0.3);
    muscles.contacts.length = 0; muscles.wantAcc.set(0, -g, 0);
    this.#guide();

    over.lean = lerp(0.45, 0.10, clear); over.kp = 130; over.kd = 22; over.cap = 100;
    over.arms = (A, Q) => {
      const h = this.hands[A.i];
      if (this.gap(A.upper.jointPos) < -o.depth * 0.5 - 0.12) h.done = true;                    // shoulders are past the hands: let go
      if (h.done) Q.arm(A, lerp(0.1, -0.5, clear), 0.5, 0.7); else this.#plantHand(A, Q, 380, 36);
      return true;
    };
    // knees stay up until the feet are over the far edge
    for (const L of gait.legs) {
      for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = false;
      for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; }
      rig.setTone(L.foot, 0, 0.5); rig.setTone(L.thigh, 0, 1);
      gait.hang(L, v1.set(0, -0.27, 0).addScaledVector(this.dir, 0.12), 17, 0);
    }
    const feetPast = min(...gait.legs.map((L) => -this.gap(L.ankle) - o.depth));
    if ((past > 0.12 && feetPast > 0.05) || this.t > 1.5) this.#handOver(vx);
  }

  #handOver(vx) {
    const { b } = this, gait = b.gait;
    b.support.release(); b.support.steady = this.steady * this.spot;
    b.alert = 0.8; b.groundY = b.terrain.height(b.pelvis.p.x + this.dir.x * vx * 0.25, b.pelvis.p.z + this.dir.z * vx * 0.25, b.pelvis.p.y - 0.2, b.groundY);
    b.pelvisY = b.pelvis.p.y - b.groundY;
    b.speed = clamp(vx, 0, 3.2); b.events.push({ type: 'vaulted' });
    gait.resumeInAir();
  }
}

// ── SHOVE ────────────────────────────────────────────────────────────────────
// Reach for the other one's chest, lean in, push. The push starts when a hand really touches him and only lasts
// while it does. It is a force PAIR at the point of touch: whatever he gets, we get back through our arm, and our
// legs have to brace against it.
export class Shove {
  constructor(body) {
    this.b = body; this.other = null; this.t = 0;
    this.force = SHOVE.force; this.reach = SHOVE.reach;
    this.pushed = 0;                                   // N·s given to him so far (for the tests)
    this.at = new Vector3(); this.f = new Vector3();
    this.hands = ['forearmL', 'forearmR'].map((n) => body.rig.byName[n]);
  }

  // close enough for our hands to get there, and in front of us? The button reads "Shove him" only when this is true
  canReach(other) {
    const { b } = this;
    if (!other || other.mode === 'fall' || (b.mode !== 'stand' && b.mode !== 'walk')) return false;
    const d = v1.copy(other.chest.p).sub(b.chest.p), high = abs(d.y), r = d.setY(0).length();
    const away = v2.copy(other.balance.vel).sub(b.balance.vel).dot(d) / max(r, 0.01);                // is he on his way out of reach (m/s)?
    return r + max(0, away) * SHOVE.soon < this.reach && high < 0.3 && d.dot(b.fwd) > r * 0.8 && d.dot(v2.set(0, 0, 1).applyQuaternion(b.chest.q).applyAxisAngle(UP, b.chest.w.y * SHOVE.throw)) > r * SHOVE.facing;       // (his chest too, by the time the arms fly out: just after a bump it can be swinging away, 60° and more, and then no hand gets there)
  }

  start(other) { if (!this.other) { this.other = other; this.t = 0; this.hit = false; this.pushed = 0; for (const h of this.hands) h.pressed = 0; } }

  tick() {
    const { b, other } = this, E = b.muscles.effort;
    E.F.set(0, 0, 0); E.M.set(0, 0, 0);
    if (!other) return;
    this.t += dt;
    if (this.t > SHOVE.over || b.mode === 'fall' || b.mode === 'jump' || b.mode === 'vault') { this.other = null; return; }
    const C = other.chest, dir = v4.copy(C.p).sub(b.chest.p).setY(0).normalize();
    b.over.lean = SHOVE.lean; b.over.kp = 160; b.over.kd = 26; b.over.cap = 120;
    const out = smooth((this.t - SHOVE.wind) / SHOVE.throw);                 // elbows back, then straight
    b.over.arms = (A, Q) => {
      v2.copy(C.p).addScaledVector(dir, lerp(-0.42, SHOVE.through, out)).addScaledVector(b.left, A.side * 0.12); v2.y = C.p.y + 0.04;
      Q.reach(A, v2, v3.copy(b.left).multiplyScalar(A.side * 0.7).addScaledVector(UP, -0.7), SHOVE.arm, 2 * sqrt(SHOVE.arm)); return true;
    };
    // Step in, as anybody does: he gives way, and arms alone are soon too short. This only tells the legs how fast to walk
    if (this.t < SHOVE.follow) b.speed = max(b.speed, clamp(other.balance.vel.dot(dir) + SHOVE.step, 0, SHOVE.stepMost));
    if (this.t < SHOVE.wind) return;                                         // still winding up
    for (const hand of this.hands) {
      if (!this.#touched(hand, other, this.at)) continue;
      if (!this.hit) { this.hit = true; other.alert = 0.4; b.events.push({ type: 'shove' }); }
      const spent = hand.pressed / SHOVE.time; hand.pressed += dt; if (spent >= 1) continue;
      const f = this.f.copy(dir).multiplyScalar(this.force * sin(PI * sqrt(spent))); f.y = f.length() * 0.12;
      this.pushed += f.length() * dt;
      C.body.applyImpulseAtPoint(v1.copy(f).multiplyScalar(dt), this.at, true);
      // The arm hands the push on to the shoulder. Same line, opposite sign, so the two of them together gain nothing
      b.chest.body.applyImpulseAtPoint(v1.negate(), this.at, true);
      E.F.sub(f); E.M.sub(v2.copy(this.at).sub(b.balance.com).cross(f));
    }
  }

  // Does this hand press on his chest, and where? The hand is the lower half of the forearm box. Pushing his hips or
  // his arms does not count: that would use up the push without tipping him over.
  // Rapier also lists boxes that are only near each other; those have no contact points for the solver.
  #touched(hand, other, at) {
    let found = false;
    other.rig.world.contactPair(hand.collider, other.chest.collider, (m) => {
      if (found || !m.numSolverContacts()) return;
      const p = m.solverContactPoint(0); at.set(p.x, p.y, p.z);
      found = v2.copy(at).sub(hand.p).applyQuaternion(q1.copy(hand.q).conjugate()).y < 0;
    });
    return found;
  }
}

// ── FALL & GET UP ────────────────────────────────────────────────────────────
const SPOTS = [0, 0.07, -0.07, 0.14, -0.14, 0.21, -0.21].flatMap((d) => (d ? [[d, 0], [0, d]] : [[0, 0]]));   // ahead and to the left (m), nearest first
export class Fall {
  constructor(body) { this.b = body; this.phase = ''; this.t = 0; this.still = 0; }

  start() {
    const { b } = this;
    if (b.mode === 'fall') return;
    b.setMode('fall'); this.phase = 'brace'; this.t = 0; this.still = 0; this.air = 0; this.flail = this.down = false;
    b.gait.leap = null; b.skills.vault.cancel(); b.events.push({ type: 'fall' });
    this.dir = v1.copy(b.balance.vel).setY(0).normalize().clone();
    this.#limp(1);
  }

  // No balance any more: the joints become soft springs toward a protective pose, the rest is a ragdoll.
  #limp(k) {
    const { b } = this, { rig } = b, n = rig.byName;
    for (const p of rig.parts) p.torque.set(0, 0, 0);
    rig.applyTorques();
    b.support.release();                                     // the steady hand lets go too, and its bar on the screen goes back to zero
    b.pelvis.body.resetForces(false);
    rig.setTone(n.abdomen, 60 * k + 15, 6); rig.setTone(n.chest, 60 * k + 15, 6); rig.setTone(n.head, 25 * k + 6, 2.5);
    const front = this.dir.dot(v2.set(0, 0, 1).applyQuaternion(b.chest.q)) > 0;     // falling forward? arms out in front
    for (const s of ['L', 'R']) {
      const side = s === 'L' ? 1 : -1;
      rig.setTone(n['upperArm' + s], 45 * k, 3, v1.set(front ? -1.5 : 0.5, 0, side * (front ? 0.35 : 0.7)));
      rig.setTone(n['forearm' + s], 25 * k, 2, -0.7);
      rig.setTone(n['thigh' + s], 40 * k, 4, v1.set(-0.55, 0, side * 0.12));
      rig.setTone(n['shin' + s], 35 * k, 3, 0.8);
      rig.setTone(n['foot' + s], 10 * k, 1, v1.set(0.2, 0, 0));
    }
  }

  tick() {
    const { b } = this;
    this.t += dt;
    if (this.phase === 'brace' || this.phase === 'roll') this.#protect();
    else if (this.phase === 'limp') {
      const keen = b.input.move.lengthSq() > 0.01;                              // the player is already pushing the stick: no lying about
      const quiet = b.balance.vel.length() < (keen ? 0.7 : 0.35) && b.chest.w.length() < (keen ? 2.4 : 1.2);
      this.still = quiet ? this.still + dt : 0;
      if (this.still > (keen ? FALL.keen : FALL.rest) || this.t > 5) this.#rise();
    } else this.#getUp();
  }

  // On the way down: flail while there is nothing to hold on to, tuck in and roll when we hit the floor fast,
  // otherwise just catch the fall with the arms. All of it is soft joint springs; where the body goes is up to physics.
  #protect() {
    const { b } = this, { rig } = b, n = rig.byName, vel = b.balance.vel, flat = Math.hypot(vel.x, vel.z);
    if ((this.feel = (this.feel ?? 0) - 1) <= 0) {
      this.feel = 4; this.down = false;
      for (const k of ['pelvis', 'chest', 'forearmL', 'forearmR', 'shinL', 'shinR', 'footL', 'footR', 'head']) rig.world.contactPairsWith(n[k].collider, () => { this.down = true; });
    }
    this.air = this.down ? 0 : this.air + dt;
    if (this.phase === 'roll') {
      if (this.t > 0.9 || (this.t > 0.3 && flat < 1.0)) { this.phase = 'limp'; this.t = 0; this.#limp(0.45); }
      return;
    }
    if (this.air > 0.18 && vel.y < -1) {
      this.flail = true;
      const w = 13 * this.t;
      for (const s of ['L', 'R']) {
        const side = s === 'L' ? 1 : -1, a = side > 0 ? 0 : PI;
        rig.setTone(n['upperArm' + s], 70, 4, v1.set(-1.4 + 1.1 * sin(w + a), 0, side * 0.8)); rig.setTone(n['forearm' + s], 35, 2, -0.7 + 0.4 * sin(w + a + 1));
        rig.setTone(n['thigh' + s], 90, 6, v1.set(-0.5 + 0.55 * sin(w * 0.8 + a + PI), 0, side * 0.15)); rig.setTone(n['shin' + s], 60, 4, 0.9 + 0.5 * sin(w * 0.8 + a + 0.8));
      }
    } else if (this.flail) { this.flail = false; this.#limp(1); }
    if (this.down && this.t > 0.12 && flat > 2.1 && b.chest.p.y - b.groundY < 1.1) { this.#tuck(); this.phase = 'roll'; this.t = 0; b.events.push({ type: 'roll' }); return; }
    if (this.t > 0.5 && this.air < 0.1) { this.#limp(0.45); this.phase = 'limp'; this.t = 0; }
  }

  #tuck() {
    const { rig } = this.b, n = rig.byName;
    rig.setTone(n.abdomen, 160, 10, v1.set(0.6, 0, 0)); rig.setTone(n.chest, 160, 10, v1.set(0.5, 0, 0)); rig.setTone(n.head, 40, 3, v1.set(0.6, 0, 0));
    for (const s of ['L', 'R']) {
      const side = s === 'L' ? 1 : -1;
      rig.setTone(n['upperArm' + s], 70, 5, v1.set(-1.1, 0, side * 0.1)); rig.setTone(n['forearm' + s], 45, 3, -1.9);
      rig.setTone(n['thigh' + s], 130, 9, v1.set(-1.9, 0, side * 0.1)); rig.setTone(n['shin' + s], 90, 6, 2.0); rig.setTone(n['foot' + s], 10, 1, v1.set(0.2, 0, 0));
    }
  }

  // ── getting up ──────────────────────────────────────────────────────────────
  // Hands and feet gather under the body while the hip support lifts and rights the pelvis; as soon as
  // both soles carry weight the legs take over and the support fades away.
  #rise() {
    const { b } = this, q = b.chest.q;
    this.phase = 'rise'; this.t = 0;
    b.heading = 2 * atan2(q.y, q.w);               // the facing that needs the least turning to become upright
    b.headingRate = 0; b.input.heading = b.heading;
    b.fwd.set(sin(b.heading), 0, cos(b.heading)); b.left.set(cos(b.heading), 0, -sin(b.heading));
    this.q0 = b.pelvis.q.clone(); this.c0 = b.chest.q.clone(); this.y0 = b.pelvis.p.y;
    this.spot = b.balance.com.clone(); this.#findFloor(); b.groundY = this.floor;
    b.speed = 0; b.vDes.set(0, 0, 0); b.crouch = 1; b.posture.lean = 0.6;
    for (const p of b.rig.parts) b.rig.setTone(p, 0, 1.5);
    for (const L of b.gait.legs) { L.off = null; L.state = 'stance'; }
    b.gait.running = false; b.gait.pick();
  }

  // Where can both feet stand? Look around the middle of the body for a patch as big as two soles that is level:
  // on stairs the spot right below him is often the edge between two of them, and one foot would hang in the air.
  #findFloor() {
    const { b } = this, c = b.balance.com, from = b.pelvis.p.y + 0.35, last = b.pelvis.p.y - 0.12;
    const H = (f, l) => b.terrain.height(c.x + b.fwd.x * f + b.left.x * l, c.z + b.fwd.z * f + b.left.z * l, from, last);
    this.floor = H(0, 0);
    for (const [f, l] of SPOTS) {
      let low = 9, high = -9;
      for (const s of [-0.12, 0.12]) for (const d of [-0.09, 0.03, 0.14]) { const h = H(f + d, l + s); low = min(low, h); high = max(high, h); }
      if (high - low < 0.07) { this.floor = (low + high) / 2; this.spot.addScaledVector(b.fwd, f).addScaledVector(b.left, l); break; }
    }
    this.spot.y = this.floor;
  }

  #getUp() {
    const { b } = this, { muscles, rig, gait, support } = b, n = rig.byName, T = muscles.targets;
    const k = smooth(this.t / 0.75), m = rig.totalMass, P = b.pelvis;

    // the lift: hips up to a deep squat, over the spot where the feet will be
    const y = this.floor + lerp(this.y0 - this.floor, 0.52, smooth((this.t - 0.12) / 0.7));
    const over = v1.copy(this.spot).addScaledVector(b.fwd, -0.10).sub(P.p);
    support.force.set(m * clamp(26 * over.x - 8 * b.balance.vel.x, -5, 5), clamp(m * (60 * (y - P.p.y) - 11 * P.v.y + g * 0.8), 0, m * g * 1.5), m * clamp(26 * over.z - 8 * b.balance.vel.z, -5, 5));
    const qp = q1.copy(this.q0).slerp(euler(q2, b.heading, 0.35), k);
    support.steer(qp, 900, 80, 380);
    support.push();

    muscles.wantAcc.set(0, 0, 0); muscles.contacts.length = 0;
    const spine = (part, pitch, from) => { const t = T[part.i]; t.q.copy(from).slerp(euler(q2, b.heading, pitch), k); t.w.set(0, 0, 0); t.kp = 90; t.kd = 18; t.cap = 60; t.planted = false; };
    spine(P, 0.35, this.q0); spine(n.abdomen, 0.5, this.c0); spine(n.chest, 0.62, this.c0);
    const h = T[n.head.i]; euler(h.q, b.heading, 0.1); h.w.set(0, 0, 0); h.kp = 120 * k + 10; h.kd = 22; h.cap = 80;
    rig.setTone(n.abdomen, 120, 12); rig.setTone(n.chest, 120, 12);

    // feet gather under the body
    let down = 0;
    for (const L of gait.legs) {
      for (const part of [L.thigh, L.shin, L.foot]) T[part.i].planted = false;
      const flat = v3.set(0, 1, 0).applyQuaternion(L.foot.q).y > 0.85, stands = L.touch && flat && L.ankle.y - this.floor < 0.13;
      const goal = v2.copy(this.spot).addScaledVector(b.left, L.side * 0.12).addScaledVector(b.fwd, -0.03); goal.y = this.floor + ANKLE_H + 0.12 * sin(PI * clamp(this.t / 0.6, 0, 1));
      gait.hang(L, goal.sub(L.thigh.jointPos).clampLength(0.28, 0.84), lerp(4, 14, k), 0.25 * (1 - k));
      if (stands) { down++; for (const c of L.sole) { c.load = clamp((this.t - 0.45) * 3, 0.01, 1); muscles.contacts.push(c); } }
    }
    // hands push off the floor, then come up
    for (const A of b.posture.arms) {
      const S = A.upper.jointPos, push = 1 - smooth((this.t - 0.55) / 0.35);
      v2.copy(S).addScaledVector(b.fwd, 0.20).addScaledVector(b.left, A.side * 0.06); v2.y = lerp(S.y - 0.45, this.floor + 0.05, push);
      b.posture.reach(A, v2, v3.copy(b.fwd).multiplyScalar(-0.6).addScaledVector(b.left, A.side * 0.8), 160, 22);
    }
    muscles.solve(); support.addTorque(); rig.applyTorques();

    const up = v3.set(0, 1, 0).applyQuaternion(b.chest.q).y;
    if ((this.t > 0.8 && down === 2 && up > 0.62 && P.p.y - this.floor > 0.40) || (this.t > FALL.one && up > FALL.upright && P.p.y - this.floor > FALL.high && gait.legs.some((L) => L.touch)) || this.t > 2.2) {
      if (up < 0.4) { this.#limpAgain(); return; }
      gait.plantBoth(); gait.hSmooth = b.pelvisY = P.p.y - this.floor; gait.hRate = P.v.y;
      b.setMode('stand'); b.alert = 0.8; support.help = 1; b.events.push({ type: 'up' });
    }
  }
  #limpAgain() { this.phase = 'limp'; this.t = 0; this.still = 0; this.b.support.release(); this.#limp(0.45); }
}
