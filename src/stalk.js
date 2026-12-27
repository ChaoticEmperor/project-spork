// ─────────────────────────────────────────────────────────────────────────────
// stalk.js — sneaking and walking quietly: long slow steps, and a foot that comes down without weight on it.
//
// An ordinary walk is a controlled fall: he tips forward and the next foot catches him. Down in a crouch he tips so
// quickly that he needs more than two steps a second for it. Nobody sneaks like that. Whoever wants to be quiet does it the
// other way round, and so does this file:
//   1. both feet are down: the weight moves from the rear foot over to the front one            (time `both`)
//   2. he balances on that one sole, while the free foot is lifted, carried forward and set down, still empty
// So the pressure under his feet has a timetable (#press). From it follows where his fall (the capture point ξ) must be at any
// moment (#fall), worked out backwards from the end of the step. Is he somewhere else? Then the pressure moves over by a bit more than
// that (the sole is long but narrow). What the sole cannot put right the next foothold does, and what that cannot either
// is a job for the quick steps of the ordinary walk: he hands over at once and comes back when things are calm again.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS, SIZE, CROUCH, SNEAK, QUIET, ANKLE } from './config.js';
import { clamp, lerp, smooth, frac, wrap, min, max, abs, sin, cos, exp, asin, atan2, sqrt, hypot, UP, X, yawOf, twoBone, glide, row } from './util.js';

const { THIGH, SHIN, ANKLE_H, SOLE, TOE, HIP_DROP } = SIZE, dt = PHYSICS.dt;
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), q4 = new Quaternion();

export class Stalk {
  constructor(gait) {
    this.g = gait; this.b = gait.b; this.on = false;
    this.S = this.N = null;                  // S carries him (or is about to), N steps next
    this.t = 0; this.held = 0; this.calm = 0; // time into this step (s), how long both feet have waited for his weight, and for how long all has been well
    this.now = SNEAK; this.K = row(SNEAK.table, 0); this.next = {};            // the numbers for the speed he goes: step, both, …
    this.at = [new Vector3(), new Vector3()]; this.way = [0, 0];   // where each foot stands, and which way it points. The ankle itself moves as the heel comes up
    this.fall = new Vector3(); this.off = new Vector3(); this.miss = new Vector3(); this.want = new Vector3(); this.mean = new Vector3();
    this.face = 0; this.fwd = new Vector3(); this.left = new Vector3();      // which way he will go from the next foothold on. A foot that stands cannot turn with him, so that is settled step by step
    this.v = 0; this.pace = 1; this.hip = 0; this.hipRate = 0; this.lean = 0; this.stop = this.halt = this.rests = false; this.first = false; this.why = ''; this.waits = false; this.waited = this.shaky = this.rising = 0; this.rocks = false; this.rocked = 0;
  }

  get wanted() { return this.b.quiet || this.on && !this.b.low ? QUIET : SNEAK; }      // (told to come up, he does it over the next step: with the hips as high as for a quiet walk)
  get style() { return this.on || this.rests ? this.now : this.wanted; }      // (one step is all of one kind, whatever the stick says meanwhile)

  // ── when? ───────────────────────────────────────────────────────────────────
  // On a level floor, going ahead, and nothing the matter
  get may() { const { b, g } = this; return this.wanted.on && !g.running && !g.leap && !g.climb.active && !(b.rough > 0) && (this.on || !(b.alert > 0)) && !b.skills.vault.pending && !b.skills.shove.other && b.turnLeft < this.wanted.turnTill; }
  // …and down on purpose, with nothing else to do. (On his way already, this is no reason to break off in mid-step: see `done`)
  get fits() { const { b } = this; return this.may && b.low && !b.aim && !b.input.strafe && b.crouch > this.wanted.from; }
  // Told to come up, to aim, or to jump? One foot in the air and hardly any speed is no place to change over: the quick steps set that foot down close ahead of him, his weight never got over it, and he
  // fell back (jump) or, already speeding up, forward (coming up). So he finishes the step first, with his weight over the foot that has landed
  get done() { const { b } = this; return !b.low || !!b.aim || b.input.strafe; }
  quit() { this.calm = 0; if (!this.on) return; this.on = this.hop = this.rocks = false; this.rising = 0; for (const L of this.g.legs) for (const c of L.sole) c.mu = 0.8; }

  // A jump out of the sneak: the free foot comes down (a little quicker than usual), and as soon as his weight is between both feet he jumps off both of them. → true while he has to wait for that
  // Out of a rest after a sneak he first straightens his back, and only then does he push: his hips are high for a crouch there, the push is short, and a back that has to come up 50° in that short time throws him over backwards
  jumps() {
    const { b } = this, C = this.style; if (!this.on && !this.rests || b.skills.vault.wants()) return false;
    this.hop = true; if (this.on && !this.halt) return !!this.wanted.on;
    if (!this.rising) this.bent = b.posture.lean;
    this.rising += dt; Object.assign(b.over, { lean: lerp(this.bent, C.rise[1], smooth(this.rising / C.rise[0])), hips: 0.5, kp: 170, kd: 26, cap: 110 });
    if (!this.on && (this.#straight || this.rising > C.rise[0] * 1.6)) this.#jump(false);
    return true;
  }
  get #straight() { return asin(clamp(v1.set(0, 1, 0).applyQuaternion(this.b.chest.q).dot(this.b.fwd), -1, 1)) < this.style.rise[1] + 0.1; }
  // (the push takes him a little ahead even if the stick has just been let go. Meant to go straight up, he was still rolling forward, had to be braked in the last moment of the push, and turned over in the air)
  #jump(on) { const { b } = this, C = this.style; if (on) this.#rest(); this.hop = this.rests = false; this.rising = 0; b.input.jump = false; b.skills.jump.start(C.hop[3], C.hop[4]); if (on) b.skills.jump.fwd = C.hop[4]; }

  // Setting off from a stand: with one foot ahead, as he crouches, that foot is the one to go over
  sets() {
    const { b, g } = this, C = this.style;
    // Still up, and told to sneak off? First down, that takes a quarter of a second, and then off. Stepping off meanwhile he began with ten hasty little steps
    // The same with a foot in the air, on its way back for the deep crouch: it lands first. Made the first step of a walk it was the beginning of ten hasty ones, too
    const near = b.rest.busy ? b.balance.margin > -C.goWait[1] : (b.crouch <= C.from || this.waited < C.goWait[0] && !this.#feet) && b.balance.margin > 0.02;
    if (C.on && b.low && b.wish > 0.05 && !(b.rough > 0) && !(b.alert > 0) && !b.aim && !b.input.strafe && near) { this.waited += dt; b.speed = min(b.speed, 0.05); return true; }
    this.waited = 0;
    if (!this.fits || b.wish < 0.05 || !this.#feet) return false;
    const [A, B] = g.legs, e = v1.copy(A.ankle).sub(B.ankle), ahead = e.dot(b.fwd), wide = e.dot(b.left);
    const F = abs(ahead) > 0.05 ? (ahead > 0 ? A : B) : v2.copy(b.balance.icp).sub(B.ankle).dot(b.left) > wide / 2 ? A : B;
    b.mode = 'walk'; b.rest.step = null; g.down = g.stepOut = g.running = false; g.waits = g.hold = 0; g.setOff = null; this.#begin(F, true); return true;
  }

  // Do his feet stand so that he can go off from here?
  get #feet() { const { b, g } = this, [A, B] = g.legs, e = v1.copy(A.ankle).sub(B.ankle), wide = e.dot(b.left); return b.balance.margin >= 0.01 && [A, B].every((L) => L.touch && L.state !== 'swing') && wide >= 0.1 && wide <= this.wanted.stance && abs(e.dot(b.fwd)) <= 0.6; }

  #begin(S, stood) {
    const { b, g } = this; this.on = true; this.stop = 0; this.halt = this.rests = false; this.first = stood; this.why = '';
    this.hip = b.pelvisY; this.hipRate = b.pelvis.v.y; this.v = max(0, b.balance.vel.dot(b.fwd)); this.S = S;
    for (const L of g.legs) { L.state = 'stance'; this.#mark(L); if (!stood) L.pitch = 0; }
    this.#take(S); this.face = b.heading; this.#turn();
  }
  #mark(L) { this.at[L.i].copy(L.ankle); this.way[L.i] = yawOf(L.foot.q); this.at[L.i].y = this.b.groundY + ANKLE_H; if (L.peel > 0.05) this.at[L.i].addScaledVector(v1.set(sin(this.way[L.i]), 0, cos(this.way[L.i])), -TOE * (1 - cos(L.peel)) - ANKLE_H * sin(L.peel)); }

  // S has come down (or is the one he goes over first): a new step begins
  // (early = how much sooner than planned, s. The clock does not jump then: his weight is only as far as it is, and it cannot catch up with a timetable that has skipped ahead)
  #take(S, early = 0) {
    const { g } = this; this.S = S; this.N = g.legs[1 - S.i]; this.t = -early; this.held = 0; this.off.set(0, 0, 0);
    this.stop = 0;
    this.now = this.wanted; this.#row(this.K);
  }

  // the numbers for his speed. With far to turn the steps are quicker: each foot can only be set down so much further round
  #row(out) { row(this.now.table, this.v, out); const k = lerp(1, this.now.turnStep, smooth((abs(wrap(this.to - this.b.heading)) - 0.3) / 0.5)); out.step *= k; out.both *= k; return out; }

  // ── the timetable ───────────────────────────────────────────────────────────
  // where the pressure should be at time t of this step: from the toes of the foot behind to the heel of the one in front, then slowly on towards its toes
  #press(t, out) {
    const { S, N, K, at, b } = this, C = this.style, T = K.step, D = K.both;
    const x = lerp(C.press[0], C.press[1], clamp((t - D) / (T - D), 0, 1));
    this.#on(S, x, C.inside, out);
    if (t < D) { this.#on(N, C.press[1], C.inside, v4); out.lerp(v4, 1 - clamp(t / D, 0, 1)); }
    return out;
  }
  #on(L, x, inside, out) { const w = this.way[L.i]; return out.copy(this.at[L.i]).addScaledVector(v3.set(sin(w), 0, cos(w)), x).addScaledVector(v3.set(cos(w), 0, -sin(w)), -L.side * inside).setY(0); }

  // Where must his fall be at time t, so that it is right at the end of the step? The pendulum law run backwards along the timetable
  #fall(t, out) {
    const { K } = this, D = K.both, T = K.step; this.#ending(out);
    if (t > T) { this.#press(T, v1); return out.sub(v1).multiplyScalar(exp(this.b.balance.omega * (t - T))).add(v1); }      // (overdue: he falls on)
    if (t < D) { this.#before(out, this.#press(D, v1), this.#press(T, v2), T - D); this.#before(out, this.#press(max(t, 0), v1), this.#press(D, v2), D - max(t, 0)); if (t < 0) this.#before(out, this.#press(0, v1), v2.copy(v1), -t); }
    else this.#before(out, this.#press(t, v1), this.#press(T, v2), T - t);
    return out;
  }
  // xi = his fall at the end of a stretch of s seconds, in which the pressure goes evenly from a to z → his fall at its beginning. (z is used up)
  #before(xi, a, z, s) { if (s < 1e-5) return xi; const w = this.b.balance.omega, e = exp(-w * s); z.sub(a).multiplyScalar(1 / (s * w)); return xi.multiplyScalar(e).addScaledVector(a, 1 - e).addScaledVector(z, 1 - e * (1 + w * s)); }

  // His fall at the moment the next foot lands. Going on: right for the step after that. Stopping: between the two feet
  #ending(out) {
    const { S, N, K, at, fwd, left } = this, C = this.style, w = this.b.balance.omega, W = this.wide = this.stop ? C.rest[1] : C.wide, L = this.long = this.stop || clamp(this.v * K.step, C.least, this.first ? C.start : C.longest);
    if (this.stop) return out.copy(at[S.i]).addScaledVector(fwd, L * 0.5 + 0.05).addScaledVector(left, N.side * W / 2).setY(0);
    // The step after this one has its own length and pace, for he may be speeding up. Planned as if all steps were like this one, his weight came too late for the next
    const Kn = this.#row(this.next), D = Kn.both, T = Kn.step, Ln = clamp(this.v * T, C.least, C.longest), E = exp(-w * T), Ed = exp(-w * D), [p, q] = C.press, s = N.side, co = cos(C.toeOut), si = sin(C.toeOut);
    // from there on all steps are alike: ahead (x) and to the side of the free foot (y), seen from the foot that has landed. A foot turned outward takes the pressure outward with it
    const start = (a, c, d, z) => { const m1 = (c - a) / D / w, m2 = (d - c) / (T - D) / w; return a + m1 - Ed * (c + m1) + Ed * (c + m2) - E * (d + m2) + E * z; };
    const x = start(q * co - Ln, p * co, q * co, Ln) / (1 - E), I = (u) => C.inside - u * si, y = start(W - I(q), I(p), I(q), W) / (1 + E);
    // the next step itself: from the toes of the foot that stands now, wherever it points
    const foot = v4.copy(at[S.i]).addScaledVector(fwd, L).addScaledVector(left, s * W).setY(0), on = (u, o) => o.copy(foot).addScaledVector(fwd, u * co).addScaledVector(left, -s * I(u));
    out.copy(foot).addScaledVector(fwd, Ln + x).addScaledVector(left, -s * (W - y));
    this.#before(out, on(p, v1), on(q, v2), T - D); on(p, v2); return this.#before(out, this.#on(S, q, C.inside, v1), v2, D);
  }

  // ── once per tick, instead of the walking clock. → true if he stalks ─────────
  clock() {
    const { b, g } = this;
    if (!this.on) {
      // Just handed over: he plans no faster than he really goes. Told to go ahead while he was sinking back, the quick steps carried the rear foot past him to the front, and he fell backwards over it, faster and faster. (Not over broken ground: there he needs the push)
      if (this.shaky > 0 && !(b.rough > 0)) { this.shaky -= dt; b.speed = min(b.speed, max(0, b.balance.vel.dot(b.fwd)) + this.now.shaky[1]); }
      this.rests = false; this.#wants(); if (!this.on) return this.pushed && this.shaky > 0 && this.#caught();
    }
    if (!this.may) return this.#leave('fits');
    const { S, N, K } = this, C = this.style, { icp } = b.balance, aside = (!!b.aim || b.input.strafe) && b.wanted > 0.05, halts = b.wish < 0.05 && !aside || this.hop;      // (aiming, b.wish says nothing: he goes another way than he faces)
    if (this.done) { b.speed = min(b.speed, max(b.balance.vel.dot(b.fwd), 0) + C.upAhead); K.h = max(K.h, C.upH); }
    this.#turn(); this.v += clamp(min(b.speed, lerp(C.turnFrom[2], C.turnPace, smooth((abs(wrap(this.to - b.heading)) - C.turnFrom[0]) / C.turnFrom[1]))) - this.v, -C.brake * (N.state === 'swing' ? clamp((C.brakeFit[0] - this.off.dot(b.fwd)) / C.brakeFit[1], 0, 1) : 1) * dt, N.state === 'swing' ? 0 : C.speedUp * clamp((this.off.dot(b.fwd) - C.keepUp[0]) / (C.keepUp[1] - C.keepUp[0]), 0, 1) * dt);      // (on one foot he cannot push himself on: asked for more speed there, his weight only fell behind the plan)
    // His weight does not get as far over the front foot as this speed needs? Then the step to come is a slower and shorter one. Waiting for a weight that did not come, he lifted the foot in the end all the same and fell back at once
    if (N.state !== 'swing' && this.t > K.both * 0.6 && this.off.dot(b.fwd) < C.ready[0]) this.v = max(min(this.v, 0.1), this.v - C.giveWay * dt);
    // Told to stop: the free foot comes down half a step ahead, or, if it is still far behind, it only closes up. As far apart as he strides he could not rest
    const was = this.stop; if (N.state !== 'swing' || N.s < 0.5) this.stop = !halts ? 0 : this.stop || (v1.copy(N.ankle).sub(S.ankle).dot(b.fwd) > -0.15 || v1.copy(icp).sub(S.ankle).dot(b.fwd) > 0.08 ? C.rest[0] : -C.rest[0]);
    // …but not out of a brisk step half-way through: a foot called back that late stood 40 cm short of his fall. He finishes this step, slowing down, and stops on the next
    if (this.stop && !was && N.state === 'swing' && this.#fall(this.t, v5).sub(icp).setY(0).length() > C.stopMiss) this.stop = 0;
    let rate = 1;
    this.#fall(this.t, this.fall); const e = this.off.copy(icp).sub(this.fall).setY(0), f = e.dot(b.fwd), l = e.dot(b.left) * N.side;   // l: + = too far towards the free foot's side
    if (N.state !== 'swing' && this.rocks) { this.off.copy(icp).sub(this.#middle(v5)).setY(0); // rocking back to the middle, and then off again
      this.rocked += dt; this.t = 0; if (b.balance.margin < -C.lost[0] * 1.6) return this.#leave('rock');
      if (this.off.length() < C.rock[2] && b.balance.vel.length() < C.rock[3]) { this.rocks = false; this.#begin(v1.copy(N.ankle).sub(S.ankle).dot(b.fwd) > 0 ? N : S, true); }
      return true;
    }
    if (N.state !== 'swing' && !this.halt && this.#stray(f, l)) { this.rocks = true; this.rocked = 0; return true; }
    if (N.state !== 'swing') {
      // Told to stop, and both feet are down? One foot ahead of the other is how he rests in a crouch: stay right here
      this.halt = halts && (this.halt || b.balance.margin > 0.01 && this.at[0].distanceTo(this.at[1]) < (this.hop ? C.hop[6] : C.rest[2]));
      if (this.halt) { if (this.hop && b.balance.margin > C.hop[0] && b.balance.vel.length() < C.hop[1] && (this.#straight || this.rising > C.hop[7])) { this.#jump(true); return true; } if (v1.copy(N.ankle).sub(S.ankle).dot(b.fwd) > 0) { this.S = N; this.N = S; } if (b.balance.margin > C.still[0] && b.balance.vel.length() < C.still[1]) { this.#rest(); return true; } if (b.balance.margin < -0.05) return this.#leave('stop'); this.t = min(this.t + dt, K.both); return true; }
      rate = clamp(1 + f * C.follow, C.slowest, C.quickest);              // his weight is behind the plan? Then the rear foot goes on pushing. Carried on by the clock the weight came to rest over the front heel, and he fell back
      // Much too far ahead, as when he comes out of a brisk walk? Waiting would only make it worse: the free foot is needed in front of him now
      if (this.done && !halts && this.t >= K.both && f > C.ready[0]) { this.#leave('up'); if (aside) this.shaky = 0; return false; }
      if (f > C.ready[1] && this.t > K.both * 0.4 && l > -C.ready[3] - 0.02 && S.touch) this.#lift(N);
      else if (this.t >= K.both) {
        const ease = this.held * C.ease;                            // …the longer he waits, the less he insists: standing on the outer edge he would only drift on
        // Only once his weight really is where one sole can hold it may the other foot go. Until then both push
        // (…and not if the free foot would have to come down out of reach from the very first moment: then both feet still have work to do)
        this.pace = 1; if (this.held < C.reach[1] && f < C.ready[1] && this.#left(K.both).length() > C.reach[0]) { rate = 0; this.held += dt; }
        else if (f > C.ready[0] && l < C.ready[2] + ease && l > -C.ready[3] - ease && S.touch || this.held > C.patience * (this.first ? 2 : 1) || !halts && this.held > C.outFor && l < -C.outBy && S.touch) this.#lift(N); else {
          rate = 0; this.held += dt;
          // Behind the plan, and it gets no better? Then no patience helps: up on the toes of the rear foot he has nothing behind him to push with. Both soles down, back to the middle, and once more from there
          if (this.held > C.rock[0] && f < C.ready[0] && b.balance.omega * v1.copy(icp).sub(this.want).dot(b.fwd) < C.rock[1] && b.balance.margin > C.stray[7]) { this.rocks = true; this.rocked = 0; }
        }
      }
    } else {
      // Falling to the side of the free foot? The sooner that foot is down, the less far out it has to go
      this.pace += (1 + clamp((max(l, f - 0.02) - C.rush[0]) * C.rush[1], 0, C.rush[2]) + (this.hop ? C.hop[2] : this.stop ? C.stopRush : 0) - this.pace) * 0.05; rate = this.pace;
      N.s = clamp((this.t - K.both) / (K.step - K.both), 0, 1); if (N.s >= 1) N.late += dt;
      if (N.touch && N.force > 8 && N.s > 0.7) { b.onStep?.(N); const e = b.events.at(-1); if (e) e.soft = true; this.#land(N); return true; }
    }
    this.t = min(this.t + rate * dt, N.state === 'swing' ? K.step + C.late : K.both);
    const lost = this.#lost(); if (lost) return this.#leave(lost);
    const tau = clamp(this.t / K.step, 0, 0.9999); g.phase = frac((S.i ? 0.5 : 0) + 0.5 * tau); S.phase = 0.5 * tau; N.phase = 0.5 + 0.5 * tau; g.swapIn = K.step - this.t; g.count = 0; g.sum.set(0, 0, 0);
    return true;
  }

  // Both feet down, but his weight is on its way past the front foot, not onto it? As long as it is still between his soles he can take it back to the middle. A moment later only a quick step is left, and that one goes wrong
  #stray(f, l) {
    const { b } = this, C = this.style, m = b.balance.margin; if (m < C.stray[7]) return false;
    return this.t < 0.05 && this.off.length() > C.stray[0] && m > C.stray[1] || f < C.stray[2] && l < C.stray[3] && m < C.stray[4] || f < 0 && this.t < this.K.both * 0.8 && this.#outside(v5.copy(b.balance.icp).addScaledVector(v4.copy(b.balance.icp).sub(this.want).setY(0), b.balance.omega * C.stray[5])) > C.stray[6];
  }

  // how far a spot lies outside both soles (m)
  #outside(p) { const x = p.x, z = p.z; this.#between(p, 0); return hypot(p.x - x, p.z - z); }

  // Next foothold: turned by no more than a leg can follow
  #turn() {
    const { b, N } = this, C = this.style, goal = b.heading + clamp(wrap(this.to - b.heading), -C.turn, C.turn);
    if (N.state !== 'swing' || N.s < 0.5) {
      // …and no further than his weight can follow. It still goes the old way: told at a brisk pace to go off to the side, he planned the next step there at once, his weight never came over, and he had to catch himself
      const was = this.face, more = wrap(goal - was), miss = (x) => { this.#look(was + more * x); return this.#fall(this.t, v5).sub(b.balance.icp).setY(0).length(); };
      if (this.on && abs(more) > 0.03) { const most = max(C.turnMiss[N.state === 'swing' ? 1 : 0], miss(0)); let x = 1; while (x > 0.1 && miss(x) > most) x -= 0.25; this.face = was + more * max(0, x); } else this.face = goal;
    }
    this.#look(this.face);
  }
  #look(face) {
    this.face = face; this.fwd.set(sin(this.face), 0, cos(this.face)); this.left.set(cos(this.face), 0, -sin(this.face));
  }
  get to() { const M = this.b.input.move; return M.lengthSq() > 0.01 ? atan2(M.x, M.z) : this.b.input.heading; }
  // …and how fast hips and chest may turn meanwhile (rad/s): never far beyond the foot that carries him
  turns(e) { if (this.rocks) return 0; const C = this.style, twist = wrap(this.b.heading - this.way[this.S.i]) * (e < 0 ? -1 : 1); return clamp((C.twist - twist) * 6, 0, C.turnRate); }

  // The stick let go half-way through a turn: he stops, and stays the way he faces, as he does out of a run. A new order, or a long way still to go, and he turns after all
  stays() {
    const { b } = this, h = b.input.heading; if (!this.on && !this.rests || b.wish >= 0.05) { this.last = h; return false; }
    return abs(wrap(h - this.last)) < 0.05 && abs(wrap(h - b.heading)) < this.style.drop;
  }

  #land(N) {
    v2.set(0, 0, 1).applyQuaternion(N.foot.q); N.hit = -asin(clamp(v2.y, -1, 1)); N.down = 0; N.peel = 0; N.air = 0; N.s = 0; N.state = 'stance'; N.ground = null; N.points = null;
    this.#mark(N); this.first = false; this.#take(N, clamp(this.K.step - this.t, -this.style.late, 0.08));
  }

  // How far will he be off when the foot lands, if the sole does what it can? → this.miss
  #left(t) {
    const { b, S, K } = this, C = this.style, w = b.balance.omega, r = max(0.02, (K.step - t) / this.pace), E = exp(w * r), p = this.#press(t, v1).sub(this.at[S.i]), end = C.press[1], e = this.off;
    const f = e.dot(b.fwd), l = e.dot(b.left), k = E / (E - 1), pf = p.dot(b.fwd), pl = p.dot(b.left), mid = (pf + end) / 2;
    const F = clamp(f * k, C.heel - mid, C.toe - mid), W = clamp(l * k, -C.side - pl, C.side - pl);
    this.miss.set(0, 0, 0).addScaledVector(b.fwd, f * E - F * (E - 1)).addScaledVector(b.left, l * E - W * (E - 1)); return this.miss;
  }

  #lost() {
    const { b, S, N } = this, C = this.style, { icp } = b.balance, i = v1.copy(icp).sub(this.at[S.i]); if (b.trouble > 0.6) return 'trouble'; if (b.alert > 0 && this.off.length() > C.lost[4]) return 'shoved';
    const l0 = i.dot(b.left) * N.side; if (N.state !== 'swing') return b.balance.margin < -C.lost[0] * (this.first ? 1.6 : 1) && (l0 > 0 ? 'both, in' : 'both, out');
    const l = i.dot(b.left) * N.side, m = this.miss; return l < -C.lost[1] ? 'out' : l > C.lost[2] ? 'in' : m.length() > C.lost[3] * (this.stop ? 1.5 : 1) ? 'far' : N.late > 0.35 ? 'late' : '';
  }

  // Over to the quick steps, in the middle of whatever he is doing
  #leave(why) {
    const { g, b, K } = this; let { S, N } = this;
    // Both feet down: the foot he falls nearest to has to carry him, whichever the plan had meant to go
    const from = (L) => v1.copy(b.balance.icp).sub(L.ankle).addScaledVector(b.fwd, -0.05).setY(0).length(), swap = N.state !== 'swing' && N.touch && from(N) < from(S) - this.now.nearer; if (swap) [S, N] = [N, S];
    this.held = 0; this.quit(); this.why = why; this.pushed = b.alert > 0; this.shaky = this.now.shaky[this.pushed ? 2 : 0];
    g.hSmooth = b.pelvisY; g.hRate = b.pelvis.v.y; g.low = 0; g.bias.set(0, 0, 0); g.sum.set(0, 0, 0); g.count = 0; g.hold = 0; g.rate = 1; g.lead = S.side;
    const now = g.now, up = N.state === 'swing', ph = up ? now.duty + N.s * (1 - now.duty) : swap ? now.duty + 1e-4 : 0.5 + (now.duty - 0.5) * clamp(this.t / K.both, 0, 0.99);
    g.phase = frac(ph - (N.i ? 0.5 : 0)); for (const L of g.legs) L.phase = frac(g.phase + (L.i ? 0.5 : 0));
    if (!up) { S.state = 'stance'; N.state = 'stance'; }
    return this.pushed && this.#caught();
  }
  // Just handed over, both feet are down, and his fall is still well behind the front one? That foot can only push him back: with the rear foot gone he ran backwards until he fell.
  // Falling past its outer edge, the front foot goes again, for his weight is still on the other one, and lands further out. If not, the rear foot stays and pushes until he is over the front one. → true: the clock stands still
  #caught() {
    const { g, b } = this, C = this.style, [A, B] = g.legs, S = A.phase < B.phase ? A : B, N = g.legs[1 - S.i]; if (!S.touch || !N.touch || S.state !== 'stance' || N.state === 'swing' || S.phase > 0.3) { this.held = 0; return false; }
    const e = v1.copy(b.balance.icp).sub(S.ankle), out = e.dot(b.left) * S.side; if (e.dot(b.fwd) > C.outAgain[1] || v2.copy(S.ankle).sub(N.ankle).dot(b.fwd) < C.outAgain[2]) return false;
    const back = v2.copy(b.balance.icp).sub(N.ankle); if (out > C.outAgain[0] && back.dot(b.fwd) < C.outAgain[4]) { N.state = 'stance'; g.phase = frac(g.now.duty + 0.01 - (S.i ? 0.5 : 0)); for (const L of g.legs) L.phase = frac(g.phase + (L.i ? 0.5 : 0)); return false; }
    if (back.dot(b.left) * N.side > C.outAgain[5] || out > C.outAgain[0] || (this.held += dt) > C.outAgain[3] || N.phase < 0.5) return false;
    if (this.held < dt * 1.5) { this.S = S; this.N = N; this.#mark(S); this.#mark(N); }
    N.state = 'stance'; this.waits = true; return true;
  }
  // Just given up: these steps have to catch him
  get catches() { return !this.on && this.shaky > 0 && this.b.low; }
  falls(S) { const { b } = this, C = this.now; return this.catches && v1.copy(b.balance.icp).sub(S.ankle).addScaledVector(b.fwd, -0.05).setY(0).length() > C.catchFrom; }
  // (shoved out of a long step, the front foot is close under him: the other one crosses over it a little sooner than in a walk)
  get crosses() { return this.pushed && this.shaky > 0 && !this.on ? this.now.crossFrom : undefined; }
  // …and where both soles press while the clock stands still: anywhere between the two, so that his fall gets over the front foot. The walk only knows the line from one foot to the other, and there sideways wins:
  // it put all his weight on the front foot, which braked him from 0.8 to 0.2 m/s just when the rear one should have pushed
  press(want) {
    if (!this.waits) return; this.waits = false;
    const { b, S } = this, C = this.style, goal = v5.copy(this.at[S.i]).addScaledVector(b.fwd, C.outAgain[6]).setY(0);
    want.copy(goal).addScaledVector(v4.copy(b.balance.icp).sub(goal).setY(0), 1 + C.pull / b.balance.omega); this.#between(want, 0);
  }
  // At rest after a sneak he goes on standing the way he came to a stop, on both soles, only a little lower. (The ordinary crouch stands on the toes of
  // the rear foot and holds it with stiff springs. With his feet as close together as they are now, that let him drift off within a second)
  resting() {
    const { b, g } = this; if (!this.rests) return false;
    if (!b.low || !this.stays() && abs(wrap(b.input.heading - b.heading)) > this.now.stay || b.actions.stance) { this.rests = false; return false; }
    this.halt = true; this.t = this.K.both; this.K.h = this.now.restH + 0.6 * clamp(this.at[0].distanceTo(this.at[1]) - 0.36, 0, 0.15);      // (feet further apart: not so low, or the rear ankle comes to its stop and pushes him off his balance)
    g.down = g.stepOut = g.soon = false; g.want.copy(b.balance.com); this.drive(); return true;
  }
  #rest() { const { b, g } = this; this.quit(); g.hSmooth = b.pelvisY; g.hRate = b.pelvis.v.y; g.lead = this.S.side; g.waits = 0; b.setMode('stand'); this.rests = true; const p = g.legs.map((L) => L.peel); g.plantBoth(); g.legs.forEach((L, i) => { L.peel = p[i]; }); }

  // Taking quick steps, and all is calm? Then he goes over to the long ones, at the moment both feet are down
  #wants() {
    const { b, g } = this, [A, B] = g.legs;
    // Just given up, and a quick step has put both feet down with his fall between them? Hold him right there. Left to the quick steps the next foot went at once, and with it the only one that could have held him
    if (this.shaky > 0 && this.now.on && b.low && !b.aim && !b.input.strafe && !g.running && !(b.rough > 0) && b.crouch > this.now.from && b.balance.margin > this.now.grab && A.touch && B.touch && A.state !== 'swing' && B.state !== 'swing' && v1.copy(A.ankle).sub(B.ankle).dot(b.left) > 0.08) {
      this.#begin(v1.dot(b.fwd) > 0 ? A : B, true); this.rocks = true; this.rocked = 0; return;
    }
    const C = this.style, V = this.mean.lerp(b.balance.vel, dt / C.calm[3]);      // (over a step or two: from foot to foot he always sways)
    // Both feet on the floor again, his fall between them, and slow? Then there is nothing to wait for. Left to the quick steps, the rear foot went although his weight was not over the front one yet, and he fell back
    if (this.fits && b.wish > 0.05 && b.balance.margin > C.again[0] && b.balance.vel.length() < C.again[1] && b.balance.vel.dot(b.fwd) > -C.again[3] && this.#feet) {
      const F = v1.copy(A.ankle).sub(B.ankle).dot(b.fwd) > 0 ? A : B, l = v1.copy(b.balance.icp).sub(F.ankle).dot(b.left) * F.side;
      if (l < C.again[2]) { this.#begin(F, true); return; }
    }
    if (!this.fits || b.wish < 0.05 || abs(V.dot(b.left) - b.vDes.dot(b.left)) > C.calm[0] || abs(V.dot(b.fwd) - b.speed) > C.calm[1] || b.trouble > 0.25) { this.calm = 0; return; }
    if ((this.calm += dt) < C.calm[2]) return;
    const S = A.phase < B.phase ? A : B, N = g.legs[1 - S.i]; if (S.state !== 'stance' || N.state === 'swing' || !S.touch || !N.touch || S.phase > 0.08) return;
    const d = v1.copy(N.ankle).sub(S.ankle), wide = d.dot(b.left) * N.side; if (wide < 0.08 || wide > C.widest || d.dot(b.fwd) > 0.05) return;
    this.#begin(S, false);
  }

  // ── every tick: what should the legs do? ────────────────────────────────────
  drive() {
    const { b, g, S, N, K } = this, C = this.style, { muscles, rig } = b, { com, omega, icp } = b.balance, acc = muscles.wantAcc, now = g.now;
    const calm = this.halt || this.rocks, u = calm ? 0 : clamp(this.t / K.both, 0, 1), up = N.state === 'swing';
    muscles.legInertia = 0; muscles.legShare = 0; muscles.weights.Mtilt = C.tilt; muscles.weights.Fh = C.push; muscles.weights.Myaw = C.yaw;
    // what the rest of the body is told
    now.step = K.step; now.duty = 0.5 + K.both / K.step / 2; now.lean = this.hop ? C.hop[5] : C.lean; now.h = K.h; now.arm = C.arm; now.elbow = C.elbow;

    // 1 ─ the pressure: the timetable, and more than the error on top of it, or the error stays
    const want = this.want;
    if (calm) { want.copy(this.#middle(this.fall)); } else { this.#fall(this.t, this.fall); this.#press(this.t, want); }      // (coming to rest: between the front foot and the toes of the other)
    want.addScaledVector(this.off.copy(icp).sub(this.fall).setY(0), 1 + C.pull / omega);
    // (a sole is narrow. What he cannot get sideways must not cost him his way forward, so forward is worked out last)
    if (up) { const d = v1.copy(want).sub(this.at[S.i]), w = this.way[S.i], off = wrap(w - b.heading), Y = clamp(d.x * cos(w) - d.z * sin(w), -C.side, C.side), X1 = clamp((d.dot(b.fwd) + Y * sin(off)) / cos(off), C.heel, C.toe); v5.copy(want); want.copy(this.at[S.i]).add(v2.set(sin(w) * X1 + cos(w) * Y, 0, cos(w) * X1 - sin(w) * Y));
      // …unless he is falling over the outer edge: ahead the next foothold can help, out there it cannot. On a foot that points 30° outward "forward last" took the pressure back to the heel, and with that away from the edge he was falling over
      const out = smooth((-this.off.dot(b.left) * N.side - C.edge[0]) / C.edge[1]); if (out > 0) want.lerp(this.#between(v5, 1), out); }
    else if (this.rocks) this.#beyond(want, icp); else this.#between(want);
    want.y = 0; g.want.copy(want);
    acc.set(com.x - want.x, 0, com.z - want.z).multiplyScalar(omega * omega).clampLength(0, 6);

    // 2 ─ how high the hips are
    const h = K.h; this.hipRate += (C.hipK * (h - this.hip) - 2 * sqrt(C.hipK) * this.hipRate) * dt; this.hip += this.hipRate * dt;
    acc.y = clamp(120 * (this.hip - b.pelvisY) + 20 * (this.hipRate - b.pelvis.v.y), -5, 7); g.hSmooth = this.hip; g.hRate = this.hipRate;

    // 3 ─ the feet
    muscles.contacts.length = 0;
    for (const L of [S, N]) {
      const down = !(L === N && up), planted = down && L.air < 0.02; L.floating = down && !planted;
      for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = planted;
      if (planted) this.#stand(L, L === S ? (this.first ? 1 : min(1, 0.1 + this.t / C.trust)) : 1 - 0.97 * this.leaving, L === N && !this.first ? u : 0);
      else { rig.setTone(L.foot, 0, 0.5); rig.setTone(L.thigh, 0, 1); for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; } if (down) g.reachDown(L); else this.#swing(L); }
    }
  }

  // Where his weight lies when he rests on both feet
  #middle(out) { const { S, N, at, b } = this; return out.copy(at[S.i]).addScaledVector(b.fwd, 0.04).lerp(v1.copy(at[N.i]).addScaledVector(b.fwd, 0.08), 0.5).addScaledVector(b.fwd, this.style.lies + 0.5 * clamp(at[0].distanceTo(at[1]) - 0.36, 0, 0.12)).setY(0); }

  // How far has the rear foot left already, as far as his weight goes (0 to 1)? Waiting for his weight to come over, it pushes again
  get leaving() { return this.halt || this.rocks ? 0 : smooth((this.t / this.K.both - 0.65) / 0.35) * (1 - clamp(this.held / 0.06, 0, 1)); }

  // Both feet down: the spot nearest to p that lies between the two soles. A foot up on its toes has only its toes to give, and one that is about to leave counts less and less
  #between(p, gone = this.leaving) {
    const { S, N, K, b } = this, C = this.style, w = sqrt(C.sideFirst), pts = [], put = (L, x, y) => { this.#on(L, x, y, v1); pts.push([v1.dot(b.fwd), v1.dot(b.left) * w]); };
    for (const x of [C.heel, C.toe]) for (const y of [-C.side, C.side]) put(S, x, y);
    const only = this.#nearest(pts, p.dot(b.fwd), p.dot(b.left) * w), up = smooth(N.peel / 0.06);
    if (gone < 1) { for (const x of [lerp(C.heel, 0.13, up), lerp(C.toe, 0.17, up)]) for (const y of [-C.side, C.side]) put(N, x, y); const both = this.#nearest(pts, p.dot(b.fwd), p.dot(b.left) * w); only[0] = lerp(both[0], only[0], gone); only[1] = lerp(both[1], only[1], gone); }
    return p.set(0, 0, 0).addScaledVector(b.fwd, only[0]).addScaledVector(b.left, only[1] / w);
  }
  // Pressing beyond his fall, seen from where he wants to be, sends it straight there. The nearest spot between the soles does not: from the edge between his feet it sent him along that edge and out over it.
  // want is on that line already; if it lies outside the soles, come back along the line until it does not
  #beyond(want, from) {
    const far = v5.copy(want), p = v4; this.#between(want); if (want.distanceToSquared(far) < 1e-6) return want;
    let a = 0, c = 1; for (let i = 0; i < 7; i++) { const m = (a + c) / 2; p.copy(from).setY(0).lerp(far, m); const x = p.x, z = p.z; this.#between(p); if ((p.x - x) ** 2 + (p.z - z) ** 2 < 1e-6) a = m; else c = m; }
    return a > 0 ? want.copy(from).setY(0).lerp(far, a) : want;
  }
  #nearest(pts, x, y) {
    const cross = (o, a, c) => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]), half = (l) => { const h = []; for (const p of l) { while (h.length > 1 && cross(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    const l = [...pts].sort((a, c) => a[0] - c[0] || a[1] - c[1]), H = half(l).concat(half(l.reverse())); let best = 1e9, out = [x, y], inside = true;
    H.forEach((a, i) => { const c = H[(i + 1) % H.length]; if (cross(a, c, [x, y]) >= 0) return; inside = false; const dx = c[0] - a[0], dy = c[1] - a[1], k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), q = [a[0] + dx * k, a[1] + dy * k], d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < best) { best = d; out = q; } });
    return inside ? [x, y] : out;
  }

  // A foot on the floor. It comes down softly from the heel, and its heel comes up again once he is past it, or when the ankle bends no further
  #stand(L, load, u) {
    const { b } = this, C = this.style, { muscles, rig } = b, T = muscles.targets[L.foot.i], was = L.peel; T.tip = 0;
    // how far the ankle is bent, read off the joint itself: a foot that points another way than the hips gets to the stop sooner, and jammed there it throws him forward
    const bent = -2 * asin(clamp(q3.copy(L.shin.q).conjugate().multiply(L.foot.q).x * (q3.w < 0 ? -1 : 1), -1, 1)), now = -asin(clamp(v2.set(0, 0, 1).applyQuaternion(L.foot.q).y, -1, 1));
    const stiff = clamp(now + bent - (L === this.N && !this.halt && !this.rocks ? C.ankleBack : C.ankle), 0, 0.9), goal = max(stiff, C.heelUp * smooth((u - 0.2) / 0.8));
    L.peel = max(0, was + clamp(goal - was, -4 * dt, 4 * dt)); if (L.peel < 1e-3) L.peel = 0;
    L.down = min(1, L.down + dt / C.footDown);
    q1.setFromAxisAngle(UP, this.way[L.i]); const off = smooth(L.peel / 0.06), hit = L.peel ? 0 : min(0, L.hit) * (1 - smooth(L.down));
    if (L.peel || hit) q1.multiply(q2.setFromAxisAngle(X, L.peel + hit));
    if (L.peel) {
      T.pivot.set(0, -ANKLE_H, SOLE.toe).applyQuaternion(L.foot.q).add(L.ankle); T.q.copy(q1); T.w.copy(b.left).multiplyScalar((L.peel - was) / dt); T.kp = 900; T.kd = 60; T.cap = 400; T.tip = off;
    } else if (L.down >= 1 && L.touch && !u) this.at[L.i].lerp(v3.set(L.ankle.x, this.at[L.i].y, L.ankle.z), 0.05);
    for (const c of L.sole) {
      c.load = max(0.001, load * (c.sz < 0 ? 1 - off : L.hit < 0 ? max(0.02, smooth(L.down)) : 1));
      c.mu = this.N.state === 'swing' ? C.grip : 0.8;                 // one sole can hardly be kept from spinning on the spot. Asked for more than it can give, it turns under him
      if (L.peel < 1e-3) { const w = this.way[L.i], z = c.sz < 0 ? -SOLE.heel : SOLE.toe, x = c.sx * C.half; c.p.set(L.ankle.x + sin(w) * z + cos(w) * x, L.ankle.y - ANKLE_H, L.ankle.z + cos(w) * z - sin(w) * x); }
      if (L.peel && c.sz > 0) c.p.set(c.sx * C.half, -ANKLE_H, lerp(SOLE.toe, 0.19, off)).applyQuaternion(L.foot.q).add(L.ankle);
      muscles.contacts.push(c);
    }
    v1.set(sin(b.heading), 0, cos(b.heading)).add(v2.set(0, 0, 1).applyQuaternion(L.foot.q).setY(0));
    twoBone(L.thigh.jointPos, L.ankle, v1, THIGH, SHIN, L.ik);
    rig.holdSwivel(L.thigh, L.ik.upper, v2.copy(L.ankle).sub(L.thigh.jointPos).normalize(), ...(this.rests ? C.knee : [lerp(140, CROUCH.knee[0], b.crouch), lerp(6, CROUCH.knee[1], b.crouch)]));       // (on the move loosely, a bent leg turns the hips along with its knee. Resting for seconds the knees would drift apart)
    rig.holdWorld(L.foot, q1, L.down < 1 ? ANKLE.stiffness : C.hold, ANKLE.damping);
  }

  #lift(L) {
    const { b } = this, P = L.path, pitch = max(0, -asin(clamp(v2.set(0, 0, 1).applyQuaternion(L.foot.q).y, -1, 1)));
    L.state = 'swing'; L.s = L.late = 0; L.aimed = true; L.again = false; L.look = 0; L.out = L.lead = L.scuff = L.caught = 0; L.fold = null; L.plain = true; L.front = SOLE.toe; L.landY = ANKLE_H; L.off = null; L.floorY = b.groundY; L.floating = false; L.was = 0;
    P.p.copy(L.ankle); P.v.copy(L.foot.w).cross(v2.copy(L.ankle).sub(L.foot.p)).add(L.foot.v).clampLength(0, 1); P.a.set(0, 0, 0); L.lift.copy(L.ankle); L.liftPitch = L.pitch = pitch; L.liftYaw = yawOf(L.foot.q); L.peel = 0; this.miss.set(0, 0, 0);
    const line = v1.copy(L.ankle).sub(L.thigh.jointPos).normalize(), kn = v2.copy(L.shin.jointPos).sub(L.thigh.jointPos); kn.addScaledVector(line, -line.dot(kn)); L.kneeOut = clamp(atan2(kn.dot(b.left), kn.dot(b.fwd)), -1.2, 1.2);
    this.t = this.K.both; this.pace = 1; L.target.copy(L.ankle);
  }

  // The free foot: up, slowly past the other one, and down with hardly any speed. It lands where his fall will need it
  #swing(L) {
    const { b, S, K, g } = this, C = this.style, P = L.path, Tsw = (K.step - K.both) / this.pace, m = this.#left(this.t), tr = (1 - L.s) * Tsw;
    // While both feet are down the pressure still comes from the old foot. So a foothold that is moved by 1 cm moves his fall by about half of that only: it has to go further out than he is off
    const Dw = this.next.both * b.balance.omega; m.multiplyScalar(lerp(1, Dw / (1 - exp(-Dw)), C.answer));
    const x = clamp(this.long + m.dot(this.fwd), -0.25, C.longest), y = clamp(this.wide + m.dot(this.left) * L.side, this.stop ? C.rest[1] - 0.04 : lerp(C.closest, C.across, smooth((x - 0.25) / 0.15)), C.widest);      // (falling to the outside: well ahead of the other foot it may even come down across)
    v4.copy(this.at[S.i]).addScaledVector(this.fwd, x).addScaledVector(this.left, L.side * y); v4.y = b.terrain.height(v4.x, v4.z, b.groundY + 0.1, b.groundY) + ANKLE_H * cos(C.strike) - 0.055 * sin(C.strike);
    if (L.s < 0.05) L.target.copy(v4); else L.target.lerp(v4, 1 - exp(-dt * 25));
    const T = max((0.9 - L.s) * Tsw, 0.05), rise = (C.top - L.s) * Tsw;
    glide(P.p, P.v, P.a, L.target, 0, T, dt, 'x', C.footAcc); glide(P.p, P.v, P.a, L.target, 0, T, dt, 'z', C.footAcc);
    if (rise > 0.03) { v4.y = max(L.target.y + K.lift, L.lift.y + 0.01); glide(P.p, P.v, P.a, v4, 0, rise, dt, 'y', C.footAcc); }
    else if (L.s < 0.9) { v4.y = L.target.y + 0.004; glide(P.p, P.v, P.a, v4, -C.land, max((0.9 - L.s) * Tsw, 0.04), dt, 'y', C.footAcc); }
    else { P.v.y = -C.land; P.p.y += P.v.y * dt; P.a.y = 0; }
    // the knee comes round to the front bit by bit. A bent leg that turns about its own length at once throws hips and chest round the other way
    const turn = smooth(L.s / 0.7), kn = L.kneeOut * (1 - turn); g.aimLeg(L, v3.copy(b.fwd).multiplyScalar(cos(kn)).addScaledVector(b.left, sin(kn)));
    const pitch = L.s < 0.35 ? lerp(L.liftPitch, 0.1, smooth(L.s / 0.35)) : lerp(0.1, C.strike, smooth((L.s - 0.35) / 0.5)), F = b.muscles.targets[L.foot.i], rate = clamp((pitch - L.pitch) / dt, -9, 9); L.pitch = pitch;
    F.q.setFromAxisAngle(UP, L.liftYaw + wrap(this.face + L.side * C.toeOut - L.liftYaw) * smooth(L.s / 0.85)).multiply(q1.setFromAxisAngle(X, pitch)); F.w.copy(b.left).multiplyScalar(rate); F.kp = 900; F.kd = 60;
    b.rig.holdWorld(L.foot, F.q, 0, 0.5);
  }
}
