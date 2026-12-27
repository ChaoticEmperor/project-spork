// ─────────────────────────────────────────────────────────────────────────────
// halt.js — the end of a stop out of a run: he plants one foot well out in front and STAYS on it, the other foot
// comes down beside it a moment later, the knees take up the rest, and he stands.
//
// Taking one step after the other is a poor way to stop: every braking foot has to leave again while the body still
// moves, and in the air nothing brakes at all. A foot that stays takes away 2 to 2.5 m/s at once. What sets the limit is
// not grip but tipping over: brake = push of the floor × how far the pressure lies in front of the centre of mass ÷ its height.
// So he can only do this once he is slow enough. Before that he takes braking steps as ever (gait.js #slowDown).
// Jump pressed meanwhile? Then the second foot, just down in front of him, throws him up (gait.js leapOff), or both feet together do (springs). He need not stand still first.
// This file only plans: whether, where the second foot goes, and how hard to brake and to give in the knees. gait.js lets the legs do it.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { HALT as T, RUN, RUN_FROM, SIZE, PHYSICS } from './config.js';
import { clamp, lerp, smooth, min, max, abs, sqrt } from './util.js';

const v1 = new Vector3(), v2 = new Vector3(), g = PHYSICS.gravity;

export class Halt {
  constructor(body) {
    this.b = body; this.on = false;
    this.S = this.N = null;                    // the planted foot, and the one that closes up beside it
    this.last = -9; this.time = this.swing = this.low = 0;     // since the foot came down (s), how long the other one takes (s), and the lowest the hips got (m)
    this.spot = new Vector3(); this.press = new Vector3(); this.acc = new Vector3();
  }

  // This foot has just come down out of a run, braking. Is he slow enough, and the foot far enough ahead, to stay on it?
  wants(L, later = false) {
    const { b } = this, { com, vel, omega } = b.balance, go = vel.dot(b.fwd), out = v1.copy(L.ankle).sub(com).dot(b.fwd) + SIZE.SOLE.toe;
    // The stick is back already, he wants to be off another way? Then he runs on over this foot, unless his fall ends on it anyway: as a runner he came to a standstill there with both feet in front of him, and fell back
    const stops = b.wanted < RUN_FROM ? b.braking && b.wish < RUN.stopBelow && !(b.wanted > RUN.stopBelow) : go / omega < out - SIZE.SOLE.toe + T.stuck;
    return b.gait.running && b.gait.firm && stops && !b.gait.leap && !b.skills.vault.pending && !b.aim && !b.ducks && b.crouch < 0.05 && !(b.rough > 0) && !(b.alert > 0)
      && abs(b.headingRate) < 0.6 && abs(vel.dot(b.left)) < T.aside && b.trouble < T.steady && go > T.least && go / omega - out < (later ? T.overLater : T.over);
  }

  start(L) {
    const { b } = this, G = b.gait;
    this.on = true; this.S = L; this.N = G.legs[1 - L.i]; this.time = 0; this.low = 0; this.again = 0;
    G.running = false; G.pick(); G.phase = L.i ? 0.5 : 0; this.swing = 0; this.#place(T.quick);
    this.#send();
  }
  // Off with the second foot, as fast as a leg can
  #send() {
    const { N } = this;
    this.swing = clamp(2 * sqrt(v1.copy(this.spot).sub(this.N.ankle).setY(0).length() / T.legAcc), T.quick, T.slow);
    N.s = 0; N.late = 0; N.lift.copy(N.ankle); N.out = 0; N.fold = null;
  }
  stop() { this.on = false; this.last = this.b.time; this.b.gait.low = clamp(this.b.gait.now.h - this.b.pelvisY, 0, 0.45); this.b.muscles.legInertia = this.b.gait.G.legInertia ?? 0; }

  // The second foot: beside the first one, shoulder wide, and as far ahead of it as his fall still reaches
  #place(t) {
    const { b, S, N } = this, xi = b.balance.predict(this.press.copy(S.ankle).addScaledVector(b.fwd, SIZE.SOLE.toe), t, v2).sub(S.ankle);
    const far = xi.dot(b.fwd) - T.catch, on = clamp(max(min(far, T.ahead), far - T.spare), T.behind, T.far), wide = clamp(xi.dot(b.left) * N.side + T.outside, T.wide[0], T.wide[1]);
    this.spot.copy(S.ankle).addScaledVector(b.fwd, on).addScaledVector(b.left, N.side * wide);
  }

  // Still braking, or his weight still behind his feet from it? A jump off that would throw him onto his back: it waits until he is over them (0.2 s or so)
  get back() {
    const { b } = this; if (this.on) return true;
    if (b.mode !== 'stand' || abs(b.time - this.last) > 0.6) return false;
    if (b.input.jump) b.gait.settle = 0;
    return !this.over;
  }
  // Both feet down beside each other and he still rolls on over them? That is the best moment to jump, off both feet, as a volleyball player does after his run-up:
  // by the time the legs have pushed, his weight is over the toes. Waiting until he stood still took half a second longer
  get springs() {
    const { b, S, N } = this; if (!this.on || N.state === 'swing' || !S.touch || !N.touch || abs(v1.copy(N.ankle).sub(S.ankle).dot(b.fwd)) > T.springGap) return false;
    const { com, vel } = b.balance, go = vel.dot(b.fwd), end = v1.copy(com).sub(S.ankle).dot(b.fwd) / 2 + v1.copy(com).sub(N.ankle).dot(b.fwd) / 2 + go * T.springIn;
    return go < T.springFast && abs(vel.dot(b.left)) < T.springAside && end > T.springOver && b.pelvisY > T.springLow;
  }
  get over() { const { b } = this, [A, B] = b.gait.legs; return v1.copy(A.ankle).add(B.ankle).multiplyScalar(0.5).sub(b.balance.com).dot(b.fwd) <= T.jumpFrom; }

  // The stick is back: how much of the wanted way is straight on (1 = all, 0 = to the side or back)
  get onward() { const m = this.b.input.move, l = m.length(); return l > 0.3 ? max(0, m.dot(this.b.fwd) / l) : 0; }

  // …and he may not go yet: a foot is still in the air, his weight hangs behind both feet (he would step off backwards and fall), or he wants to go another way and is still too fast for that
  get holds() {
    const { b, S, N } = this; if (N.state === 'swing') return true;
    const { icp, vel } = b.balance, x = v2.copy(icp), rear = min(x.sub(S.ankle).dot(b.fwd), v2.copy(icp).sub(N.ankle).dot(b.fwd)), far = max(v2.copy(icp).sub(S.ankle).dot(b.fwd), v2.copy(icp).sub(N.ankle).dot(b.fwd));
    return (rear + far) / 2 < T.overFeet || this.onward < 0.5 && vel.dot(b.fwd) > T.slowFor;
  }

  // Every tick: is it over, one way or the other? Else plan the push. Returns false once somebody else has to take over
  tick() {
    const { b, S, N } = this, { com, vel, icp, omega } = b.balance, { fwd, left } = b, both = N.state !== 'swing', go = vel.dot(fwd);
    this.time += b.dt;
    if (!both) this.fell = this.time;
    if (!both) this.#place(max(0.03, (1 - N.s) * this.swing));
    const F = both && v1.copy(N.ankle).sub(S.ankle).dot(fwd) > 0 ? N : S, R = both ? (F === S ? N : S) : S, past = v1.copy(icp).sub(F.ankle).dot(fwd) - SIZE.SOLE.toe;
    if (both) {
      if (b.input.jump && this.time - this.fell < 0.02 && F === N && go > T.leapFrom && v1.copy(N.ankle).sub(com).dot(fwd) > T.leapAhead) { b.input.jump = false; this.stop(); b.gait.leapOff(N); return false; }
      if (vel.length() < (b.input.jump && this.over ? T.jumpDone : T.done) && b.balance.margin > 0.01) { this.stop(); b.speed = 0; b.setMode('stand'); b.gait.plantBoth(); b.gait.settle = 0; return false; }
      // Came down far ahead of the other one, and he is still quick? The foot behind can neither brake nor hold him then, and on the one in front alone he
      // slowly tips over sideways, back to where the other one stands. So it comes along at once and closes up
      // The same if his fall goes past his toes at some speed: another long quick step ahead of him. (He used to give up there and walk on, and his weight ran away for another metre and a half)
      const lost = past > T.lost && this.time > this.swing + 0.05, sees = !(b.wish > 0.05 || b.gait.soft || b.alert > 0);
      if (go > T.closeFrom && (!this.again && F === N && v1.copy(N.ankle).sub(S.ankle).dot(fwd) > T.close || lost && sees && this.again < T.steps)) { this.again++; this.S = F; this.N = R; b.gait.letGo(R); this.#place(T.quick); this.#send(); return this.tick(); }
      if (b.wish > 0.05 || b.gait.soft || b.alert > 0 || lost || b.balance.margin < -T.lost && go < 0.4 || this.time > 1.2) return this.#walkOn();
    } else if (N.s > 2.2 || v1.copy(com).sub(S.ankle).dot(fwd) > 0.3) return this.#walkOn();

    // where he should come to rest, and the pressure that gets his balance point there: beyond it, up to the tips of the toes
    const rest = v1.copy(S.ankle); const O = both ? N.ankle : this.spot, gap = v2.copy(O).sub(S.ankle).dot(fwd), aside = v2.dot(left);
    // (feet not level? Then most of his weight ends over the one in front: that is the only one whose toes can still brake him)
    rest.addScaledVector(left, aside * (both ? clamp(0.5 + gap * T.front, 0.3, 0.75) : T.toward)); if (both) rest.addScaledVector(fwd, gap * 0.5);
    rest.addScaledVector(fwd, T.middle + max(T.goOn * this.onward, b.input.jump ? T.jumpOn : 0));
    const p = this.press.copy(icp).addScaledVector(v2.copy(icp).sub(rest), T.firm);
    // the knees: one even brake down to the lowest point, then hold. Coming up at once would take the weight off the feet just when they need it
    const y = b.pelvisY, vy = b.pelvis.v.y;
    let up;
    if (!this.low) { up = clamp(vy * vy / (2 * max(0.02, y - T.low)) + 4, 5, T.give); if (vy > -0.08) this.low = clamp(y, T.low - 0.12, 0.93); }
    else { this.low += clamp(T.low - this.low, 0, T.rise * clamp((T.riseFrom - go) / T.riseOver, 0, 1) * b.dt); up = clamp(T.heightKp * (this.low - y) - T.heightKd * vy, -4, 8); }
    const k = (g + up) / max(0.5, com.y - b.groundY);
    // The pendulum law alone creeps up to its goal, and that looks as if he could not stop. So brake: stop just over the feet, or, that far already, within T.stop seconds.
    // (How hard a spot ahead of him brakes depends on his weight on it: catching himself with deep knees he presses twice as hard. Not counted, he stopped dead behind his feet and fell back)
    const here = v2.copy(com).sub(S.ankle).dot(fwd), room = v2.copy(rest).sub(com).dot(fwd) - (b.input.jump ? 0 : T.short), soon = b.input.jump ? T.jumpStop : T.stop, brake = room > go * soon ? go * go / (2 * room) : go / soon;
    const l = v2.copy(p).sub(S.ankle).dot(left), near = v2.dot(fwd), far = max(near, here + brake / k), f = lerp(far, near, clamp(abs(v2.copy(icp).sub(rest).dot(left)) / T.astray, 0, 1));
    const a = v2.copy(R.ankle).sub(S.ankle).dot(fwd) - SIZE.SOLE.heel, z = v2.copy(F.ankle).sub(S.ankle).dot(fwd) + SIZE.SOLE.toe, w = both ? v2.copy(N.ankle).sub(S.ankle).dot(left) : 0, h = SIZE.SOLE.half;
    p.copy(S.ankle).addScaledVector(fwd, clamp(f, a, z)).addScaledVector(left, clamp(l, min(0, w) - h, max(0, w) + h));

    this.acc.set(k * (com.x - p.x), up, k * (com.z - p.z));
    // the chest swings forward a little while he brakes: that much more push than the feet alone allow
    const u = clamp(go / 2, 0, 1); this.acc.addScaledVector(fwd, -T.swing * smooth(u) * (past > 0 ? 1 : 0));

    b.over.lean = lerp(T.rest, T.lean, u); b.over.hips = T.hips; b.over.kp = T.trunkKp; b.over.kd = T.trunkKd; b.over.cap = 140;
    b.over.arms = (A, P) => { P.arm(A, lerp(0.05, -T.arms, u), lerp(0.15, 0.3, u), lerp(0.3, 0.75, u), 90, 18); return true; };
    return true;
  }

  // Still too fast, pushed, or he wants to be off again: the walking clock takes the next step
  #walkOn() {
    const { b } = this; this.stop(); b.gait.ran = b.gait.went = true;
    b.speed = clamp(b.wish > 0.05 ? b.balance.vel.dot(b.fwd) : 0, 0, 2); b.vDes.copy(b.fwd).multiplyScalar(b.speed);
    b.gait.startStepping(); return false;
  }
}
