// ─────────────────────────────────────────────────────────────────────────────
// pivot.js — turning round on the spot, and turning into the first step of a walk.
//
// Marching on the spot turns him too, but nobody does that. A person looks over there, throws his weight onto the
// inner foot, and swings the OUTER foot round to where it belongs when he faces the new way. The other foot follows.
// This file only plans: which foot, where to, when, and where the feet should press so that he falls just far
// enough towards the next foothold (the pendulum law, see balance.js). gait.js lets the legs do it.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { TURN as T, STAND, RUN_FROM } from './config.js';
import { clamp, lerp, wrap, yawOf, min, max, abs, sin, cos, atan2, exp, sign, PI } from './util.js';

const v1 = new Vector3(), v2 = new Vector3();

export class Pivot {
  constructor(body) {
    this.b = body; this.on = false;
    this.dir = 1;                                  // +1 = to the left
    this.N = this.S = null;                        // the foot that steps next, and the one that carries him
    this.time = this.wait = this.steps = 0;        // since the order, since both feet are down (s), and steps so far
    this.step = T.step;                            // how long this step takes (s): a foot that has far to turn gets more time
    this.last = this.off = false;                       // this step ends the turn; both feet have turned and the one behind pushes him off
    this.spot = new Vector3(); this.yaw = 0;       // where that foot goes, and which way it will point
    this.press = new Vector3(); this.end = new Vector3();
  }

  // where he wants to face, and does he want to walk off that way?
  get go() { return this.b.wish > 0.05; }
  get to() { const { move, heading } = this.b.input; return this.go ? atan2(move.x, move.z) : heading; }

  // how far he still has to turn (rad, + = left). Right round is as far to the left as to the right: once he has begun he keeps to his side
  get left() { const e = wrap(this.to - this.b.heading); return this.on && abs(e) > 2.6 && e * this.dir < 0 ? e + this.dir * 2 * PI : e; }

  // Standing on good ground, and wants to face another way?
  wants() {
    const { b } = this, far = abs(this.left);
    if (this.go ? far < (b.wish > RUN_FROM ? T.runFrom : T.goFrom) || far > T.goTill : far < T.from) return false;
    return b.mode === 'stand' && b.time > 0.3 && !b.aim && !b.input.strafe && !(b.rough > 0) && !(b.alert > 0) && b.crouch < 0.05 && !b.input.crouch && !b.actions.odd
      && b.trouble < 0.25 && (this.on || b.balance.vel.length() < T.calm) && (b.rest.busy || b.balance.margin > 0 && b.gait.legs.every((L) => L.touch));
  }

  start() {
    const { b } = this, [A, B] = b.gait.legs;
    this.dir = sign(this.left); this.on = true; this.time = this.wait = this.steps = 0; const up = b.rest.busy ? b.rest.step : null; b.rest.step = null; b.rest.settled = true; this.hasty = !!up;
    if (up) { up.state = 'stance'; this.#next(up); return; }                          // caught with one foot in the air: that one swings on into the turn
    const outer = this.dir > 0 ? B : A, inner = this.dir > 0 ? A : B;               // the outer foot first: the inner one mostly points outward already, that is half the way
    this.#next(this.#fits(outer) ? inner : outer);   // …unless the outer one can stay: then one step will do
  }
  stop() { this.on = false; }

  #next(L) { this.off = false; if (abs(this.left) < 2.6) this.dir = sign(this.left); this.N = L; this.S = this.b.gait.legs[1 - L.i]; this.wait = 0; this.#plan(); }

  // how far a foot would point outward if he faced the new way (rad)
  #out(L, yaw = yawOf(L.foot.q)) { return wrap(yaw - this.to) * L.side; }
  #fits(L) { const o = this.#out(L); return o > -T.inward && o < T.outward; }

  // Where does the stepping foot go? Seen from the standing foot, for the way the hips will face when it lands
  #plan(tr = this.step) {
    const { b, N, S } = this, own = yawOf(S.foot.q), far = this.left + wrap(b.heading - own);                                                    // the new way, seen from the standing foot
    const reach = clamp(far, -T.feet, T.feet), other = this.#fits(S);                // …is the standing foot fine where it is? Then this is the last step
    this.last = this.go ? abs(far) < T.goReach : other && abs(far - reach) < 0.15;
    const hips = b.heading + clamp(b.headingRate * tr * 0.7, -0.8, 0.8);
    const face = own + clamp(far, -T.face, T.face), ahead = v1.copy(N.state === 'swing' ? N.lift : N.ankle).sub(S.ankle).dot(v2.set(sin(face), 0, cos(face)));
    // last step: into a relaxed stance, in front or behind, whichever is nearer. Before that the outer foot stays a little behind and points outward: that saves it half the turn
    const off = this.last && this.go, lead = off || ahead > T.behind ? 1 : -1, a = off ? T.goStep : this.last ? lead * clamp(ahead * lead, STAND.aheadFrom + 0.02, T.ahead) : N.side === this.dir ? T.second : T.first, out = this.last && lead > 0 ? STAND.out[0] : STAND.out[1];
    this.yaw = own + clamp(far + N.side * out, -T.feet, T.feet); this.yaw = hips + clamp(wrap(this.yaw - hips), -T.hip, T.hip);
    this.spot.copy(S.ankle); this.spot.x += cos(face) * N.side * T.wide + sin(face) * a; this.spot.z += -sin(face) * N.side * T.wide + cos(face) * a;
    // his fall should end this far on the way to the new foothold
    this.end.copy(S.ankle).lerp(this.spot, off ? T.goOver : this.last ? T.settle : T.over); this.end.addScaledVector(v1.set(sin(own), 0, cos(own)), T.mid);
    if (off) this.end.addScaledVector(v1.set(sin(this.to), 0, cos(this.to)), T.goAhead);
  }

  // Every tick, before the legs: returns the point the feet should press on
  tick() {
    const { b, N, S } = this, { icp, omega } = b.balance; this.time += b.dt;
    if (N.state === 'swing') {
      const t = max(0.06, (1 - N.s) * this.step), e = exp(omega * t); this.#plan(t);
      const far = v2.copy(this.end).addScaledVector(icp, -e).multiplyScalar(1 / (1 - e)).sub(S.ankle), yaw = yawOf(S.foot.q), f = far.x * sin(yaw) + far.z * cos(yaw), l = far.x * cos(yaw) - far.z * sin(yaw);
      const F = clamp(f, -T.heel, T.toe), W = clamp(l, -T.side, T.side);
      this.press.set(S.ankle.x + sin(yaw) * F + cos(yaw) * W, 0, S.ankle.z + cos(yaw) * F - sin(yaw) * W);
      // What the sole cannot steer, the foothold has to: falling somewhere else than planned? Then the foot lands over there
      const off = b.balance.predict(this.press, t, v2).sub(this.end).setY(0), n = off.length();
      if (n > 1e-4) this.spot.addScaledVector(off, min(1, T.follow / n));
      return this.press;
    }
    this.wait += b.dt; this.step = T.step + (this.go ? 0 : T.turnTime) * max(0, abs(wrap(this.yaw - yawOf(N.foot.q))) - T.turnFree); this.#plan();
    // Both feet down: throw the weight towards the standing foot, just so far that he falls back onto the next foothold while the other foot travels
    if (this.off && !this.go) this.off = false;                                                 // changed his mind
    if (this.off) return this.#pushOff();
    const from = v1.copy(this.end).sub(S.ankle).multiplyScalar(exp(-omega * this.step)).add(S.ankle), e = exp(omega * T.shift);
    this.aim = this.aim ?? new Vector3(); this.aim.copy(from);
    this.press.copy(from).addScaledVector(icp, -e).multiplyScalar(1 / (1 - e));
    // …somewhere between the two soles
    const span = v2.copy(S.ankle).sub(N.ankle).setY(0), n = span.length() || 1, k = v1.copy(this.press).sub(N.ankle).dot(span) / (n * n); span.multiplyScalar(1 / n);
    const off = v1.addScaledVector(span, -v1.dot(span)).setY(0).clampLength(0, 0.05);
    return this.press.copy(N.ankle).addScaledVector(span, clamp(k, -0.1, 1.1) * n).add(off).setY(0);
  }

  // Turned, and one foot ahead: both feet push until he falls over the front one. Then the walk takes over, with the foot behind
  #pushOff() {
    const { b, N, S } = this, { icp, omega } = b.balance, x = sin(this.to), z = cos(this.to), e = exp(omega * T.shift), i = v2.copy(icp).sub(S.ankle), past = i.x * x + i.z * z;
    if (past > T.goPast || this.wait > T.goWait) { this.stop(); b.mode = 'walk'; b.speed = clamp(b.balance.vel.dot(b.fwd) + T.goSpeed, 0.3, b.wish); b.gait.walkOn(S, true); return this.press; }
    const aim = this.aim.copy(S.ankle).addScaledVector(v1.set(x, 0, z), T.goPast + 0.03).addScaledVector(v1.set(z, 0, -x), N.side * T.goIn);
    this.press.copy(aim).addScaledVector(icp, -e).multiplyScalar(1 / (1 - e)).sub(N.ankle);
    const span = v2.copy(S.ankle).sub(N.ankle).setY(0), n = span.length() || 1; span.multiplyScalar(1 / n);
    const k = this.press.dot(span), off = this.press.addScaledVector(span, -k).setY(0).clampLength(0, 0.06);
    return off.add(N.ankle).addScaledVector(span, clamp(k, 0, n)).setY(0);
  }

  // may the foot go now?
  get free() {
    if (this.off) return false;
    if (this.hasty) { this.hasty = false; return true; }
    const { N, S, b } = this, d = v1.copy(N.ankle).sub(S.ankle).setY(0).normalize(), far = v2.copy(b.balance.icp).sub(this.aim).dot(d);
    return this.time > T.early && (far < T.lift || this.wait > 0.7);
  }

  // Down early in a wide turn, and still far from pointing where it should? Then it goes on turning while it settles
  turning(L) { return this.step > T.step + 0.02 && abs(wrap(this.yaw - yawOf(L.foot.q))) > 0.2; }

  // The foot is down. What next?
  landed(L) {
    const { b } = this, other = b.gait.legs[1 - L.i]; this.steps++; b.onStep?.(L);
    if (this.go && this.last) { this.#next(other); this.off = true; return; }                     // now over this foot and away
    if (!this.#fits(other) || !this.last && !this.#fits(L)) return this.#next(this.#fits(other) ? L : other);
    this.on = false; const r = b.rest, w = clamp(v1.copy(b.balance.com).sub(b.gait.legs[1].ankle).dot(v2.copy(b.gait.legs[0].ankle).sub(b.gait.legs[1].ankle)) / v2.lengthSq(), 0.2, 0.8);
    r.weight = w; r.rate = 0; r.goal = 0.5 + other.side * STAND.lean[0]; r.shiftIn = STAND.shift[0];
  }

  // both feet down and pointing about the same way?
  get square() { const { N, S } = this; return N.state !== 'swing' && abs(wrap(yawOf(N.foot.q) - yawOf(S.foot.q))) < T.square; }

  // lost it? Then the walking clock has to catch him
  get lost() { const { b, S, N } = this, i = b.balance.icp; return Math.hypot(i.x - S.ankle.x, i.z - S.ankle.z) > T.lost || (N.state === 'swing' ? N.s > 1.6 : !this.off && !this.hasty && b.balance.margin < -T.slip) || this.off && b.balance.margin < -T.offLost || b.trouble > 0.6; }

  // How fast the hips should turn (rad/s): a moment after head and chest, and never further than the standing foot lets them
  rate(now) {
    const { b, S, N } = this, e = this.left; let want = this.time < T.hipsFrom ? 0 : clamp(e * T.gain, -T.most, T.most);
    for (const L of [S, N]) if (L === S || L.state !== 'swing') { const twist = wrap(b.heading - yawOf(L.foot.q)) * sign(want), room = max(0, (L === S ? T.twist : T.twist + 0.15) - twist) * 8; want = clamp(want, -room, room); }
    return now + clamp(want - now, -T.up * b.dt, T.up * b.dt);
  }
}
