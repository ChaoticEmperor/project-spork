// ─────────────────────────────────────────────────────────────────────────────
// gait.js — walking and running. There is no animation in here: a clock says which foot should be on
// the ground, balance.js says where the body is falling, and this file turns the two into
//   · a wanted push for the legs that stand   (muscles.wantAcc + the soles offered as contacts)
//   · a wanted path for the leg that swings   (thigh / knee / foot targets)
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS, WALK, STROLL, RUN, JUMP, STAND, HALT, TURN, LEAP, CROUCH, ACT, RUN_FROM, ANKLE, SIZE, START, SNEAK } from './config.js';
import { Climb } from './climb.js';
import { Ways } from './ways.js';
import { Launch } from './launch.js';
import { clamp, lerp, smooth, frac, wrap, min, max, abs, sin, cos, sqrt, exp, sign, asin, acos, atan2, hypot, PI, UP, X, Z, yawOf, euler, rotationError, twoBone, glide, row } from './util.js';

const { THIGH, SHIN, ANKLE_H, HIP_DROP, TOE, SOLE } = SIZE, LEG = THIGH + SHIN;
const g = PHYSICS.gravity, dt = PHYSICS.dt;
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), v6 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), q4 = new Quaternion();

const LOOSE = Object.keys(STROLL).filter((k) => typeof STROLL[k] === 'number');

// The push of a runner's leg through one stance (0 … 1): quickly up while the knee gives way, then even and long, and gone by the time the toes leave.
// Evenly spread the hardest push stays small, and most of it comes while the foot is still flat: up on the toes the calf can carry only about 2.5 times his weight.
// f = push, v = what it has added up to so far (1 at the end), y = and once more, for the way he has risen
const WAVE = { f: [], v: [], y: [], n: 100, all: 0 };
{ const { n, f, v, y } = WAVE, [up, till] = RUN.wave; let a = 0, b = 0;
  for (let i = 0; i <= n; i++) { const u = i / n; f.push(smooth(u / up) * (1 - smooth((u - till) / (1 - till)))); v.push(a += f[i] / n); y.push(b += a / n); }
  for (let i = 0; i <= n; i++) { f[i] /= a; v[i] /= a; y[i] /= a; } WAVE.all = y[n]; }
const pushAt = (u) => { const x = clamp(u, 0, 1) * WAVE.n, i = min(WAVE.n - 1, x | 0), k = x - i, W = WAVE; return { f: lerp(W.f[i], W.f[i + 1], k), v: lerp(W.v[i], W.v[i + 1], k), y: lerp(W.y[i], W.y[i + 1], k) }; };

export class Gait {
  constructor(body) {
    this.b = body;
    const n = body.rig.byName;
    this.phase = 0;                     // stride clock 0..1 = left step + right step
    this.hold = 0;                      // clock paused while the weight shifts off the first foot
    this.waited = 0;                    // how long the clock has been waiting for the body to catch up
    this.rate = 1;                      // clock speed: < 1 while waiting, > 1 when the next foothold is running away
    this.stretch = 0;                   // wanted step length ÷ longest possible step
    this.running = false;
    this.walk = Object.create(WALK);    // walking: WALK, moved towards STROLL as far as he is relaxed
    this.G = this.walk;                 // active parameter set
    this.now = row(WALK.table, 0); this.easy = row(STROLL.table, 0);      // …interpolated for the current speed
    this.want = new Vector3();          // pressure point the pendulum needs right now
    this.swapIn = 0;                    // seconds until the other foot takes over
    this.fresher = false;               // running: he is about to leave the ground, the length of the flight is not settled yet
    this.landIn = 0;                    // seconds until a running foot lands
    this.dropped = 0; this.soon = false; this.stalled = 0;   // getting down into a crouch: seconds left in which he may be off balance a little, and about to begin
    this.stepWidth = 0.24; this.stepOut = this.down = false; this.waits = 0; this.past = 0;
    this.lead = 1; this.apart = 0;       // which foot goes in front (1 = left, −1 = right) and how far ahead of the other he wants it when he stands (m)
    this.bias = new Vector3();          // learned drift correction, body axes…
    this.gain = WALK.gain0;             // …and learned "ask for this much more speed than you want"
    this.sum = new Vector3(); this.count = 0;
    this.vCmd = new Vector3(); this.pace = 0;
    this.tips = 0;                      // running: how far the swinging legs pitch the chest forward in the air (rad), learned step by step
    this.dropped = this.tall = 0; this.wall = false; // running: how low he landed (0 to 1), and is there a wall ahead?
    this.leftAt = 0;                    // height of the hips when a foot last left the ground (m)
    this.low = 0;                       // how much lower than a normal walk the hips still are after a run (m)
    this.sunk = 0;                      // running: how much lower than his tallest he runs right now, to reach the next foothold (m)
    this.brisk = 1;                     // running: 1 = short quick steps (a turn, a shove, the first steps), 0 = long bouncing ones
    this.calm = 0;                      // walking: 1 = relaxed, 0 = careful
    this.eager = 0;                     // walking: 1 = he wants to go but hardly moves yet
    this.ending = this.went = this.ran = this.firm = this.soft = this.hasty = false; this.dip = this.settle = this.ended = 0;                // walking: he wants to stand but still rolls on
                                        // (went = he was on his way somewhere, ran = he comes out of a run, firm = running: he brakes to a stop)
    this.boost = 0; this.back = 0;      // running: how hard he is speeding up right now (m/s²), and how much further back his foot lands for it (m)
    this.halt = 0; this.brakes = 0;     // running: how hard he is braking right now (m/s²), and how many feet have come down since he began
    this.side = this.out = this.slide = this.coming = this.comes = this.recent = 0;        // running: how hard he is being pushed to the left right now (m/s²), and how far out to the right the foot lands for it (m)
    this.airStep = { step: 0, duty: 0 }; // …and the step length and stance share he left the ground with
    this.quick = 1; this.nominal = 1;   // …how much shorter this foot stands than usual (share), and that usual time (s)
    this.short = 0;                     // …how much lower than planned his hips are when he lands (m)
    this.even = false; this.bigs = 0; this.twist = 0;    // running: may the legs swing in the big, folded way? Does the leg whose turn it is do so (0 to 1, eased)? And how far he had to turn lately (rad)
    this.trim = 0; this.asked = 0;      // running: learned shift of the landing spot (m), and the speed asked for at the last step
    this.hSmooth = SIZE.HIP; this.hRate = 0;
    this.sets = 0;                      // …is the quick start setting the stride right now (1), or the quick steps that catch him after it (2)?
    this.first = 0;                     // …and the foot that takes it
    this.fresh = false;                 // walking: the first step out of standing still
    this.leap = null;                   // set by the jump skill: { v } = take-off speed for the next stance
    this.level = false;                 // standing: do both feet stand on the same level?
    this.ways = new Ways(this);         // backwards and sideways: what is different from walking ahead
    this.launch = new Launch(this);     // the first steps out of a stand
    this.eases = false;                 // …after them, at a run: he changes over to the long bounce, slowly
    this.setOff = null;                 // the foot behind that pushes him off when he starts from a stand with one foot ahead
    this.flying = false;                // in the air after such a leap
    this.legs = ['L', 'R'].map((s, i) => ({
      i, side: i ? -1 : 1,
      thigh: n['thigh' + s], shin: n['shin' + s], foot: n['foot' + s],
      state: 'stance',                  // stance | toeoff | swing
      folds: false, did: false, was: 9, leg: null,  // running: swings in the big folded way, swing progress one tick ago, and the plan for that leg
      phase: 0, s: 0, u: 0, late: 0,    // stride phase, swing progress, heel-off progress, overdue landing time
      front: SOLE.toe, touch: false, air: 0, force: 0, floating: false,
      ankle: new Vector3(), floor: 0,
      sole: [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ part: n['foot' + s], sx, sz, p: new Vector3(), f: new Vector3(), w: 0, load: 0, mu: 0.8 })),
      toe: new Vector3(), footFwd: new Vector3(), peel: 0, peel0: 0, hit: 0, down: 1, floorY: 0, ground: null,
      lift: new Vector3(), liftPitch: 0, liftYaw: 0,
      caught: 0, path: { p: new Vector3(), v: new Vector3(), a: new Vector3() },
      target: new Vector3(), aimed: false, pitch: 0, push: 0, out: 0, lead: 0,   // out = foot turned outward by (rad), lead = 1 if it is to stand in front
      ik: { upper: new Quaternion(), angle: 0 }, ik2: { upper: new Quaternion(), angle: 0 },
    }));
    this.climb = new Climb(this);       // stairs and kerbs: takes over from the walking clock (climb.js)
  }

  // the parts of a step that climbing shares with walking
  heelOff(L) { this.#heelOff(L); }
  peel(L) { this.#peel(L); }
  reachDown(L) { this.#reachDown(L); }

  // ── what the soles feel, straight from the physics engine ───────────────────
  sense() {
    const w = this.b.rig.world;
    for (const L of this.legs) {
      const col = L.foot.collider;
      L.force = 0; L.touch = false; L.stub = false;
      w.contactPairsWith(col, (other) => w.contactPair(col, other, (m) => {
        if (!m.numSolverContacts()) return;
        if (abs(m.normal().y) < 0.6) { L.stub = true; return; }            // the front of a step is not a floor
        for (let k = 0; k < m.numContacts(); k++) {
          L.force += m.contactImpulse(k) / dt;
          if (m.contactDist(k) < 0.004) L.touch = true;                     // (the engine also lists soles that hover up to 2 cm above the floor)
        }
      }));
      L.foot.load = max(L.force, (L.foot.load ?? 0) * (1 - dt / ANKLE.fade));   // what the floor carries (N). Fades over a moment, for contacts flicker
      if (this.climb.active && L.force > 60) L.touch = true;                // (…and now and then one that carries half of him, a hair above the stair. That foot does stand)
      L.air = L.touch ? 0 : L.air + dt;
      L.ankle.copy(L.foot.jointPos);
      this.#laySole(L);
    }
  }

  // The sole we WANT to stand on: a flat rectangle under the ankle, a little smaller than the real one.
  // Pushing on this (not on the raw contact points) presses a tipped foot flat again by itself, and keeps
  // the pressure off the very edge, where a foot starts to roll.
  #laySole(L) {
    const yaw = yawOf(L.foot.q), fx = sin(yaw), fz = cos(yaw);
    const tip = L.peel > 0.2 && (this.down && L.side !== this.lead || this.b.actions.stance);     // only the toes of this foot are on the floor
    for (const c of L.sole) {
      if (tip) { c.p.set(c.sx * SOLE.half, -ANKLE_H, c.sz < 0 ? 0.15 : RUN.toeEdge).applyQuaternion(L.foot.q).add(L.ankle); continue; }
      const z = c.sz < 0 ? -SOLE.heel : L.front, x = c.sx * SOLE.half;
      c.p.set(L.ankle.x + fx * z + fz * x, L.ankle.y - ANKLE_H, L.ankle.z + fz * z - fx * x);
    }
  }

  supportPoints() {
    const pts = [];
    for (const L of this.legs) if (L.state !== 'swing') for (const c of L.sole) pts.push(c.p);
    if (this.b.actions.knee) pts.push(this.b.actions.knee.p);
    return pts;
  }

  // ── parameters for the current speed, turn and crouch ───────────────────────
  pick() {
    const { b } = this, G = this.G = this.running ? RUN : this.walk, T = G.table, now = this.now;
    this.pace += (b.balance.vel.dot(b.fwd) - this.pace) * 0.03;
    const v = this.running ? this.pace : b.speed;                       // a runner's stride has to fit the speed he HAS: slowing down takes a few steps
    row(T, clamp(v, T[0].v, this.running ? 9 : RUN_FROM - 0.1), now);
    if (this.running) this.#brisk(); else { this.#relax(v); this.brisk = 1; }
    const c = b.crouch; this.#wantsToGo(); this.ways.pick(now); this.launch.tick(dt);
    if (this.climb.active) this.climb.style(now);
    this.#mayBrake();
    this.ended = this.ending ? 0.6 : max(0, this.ended - dt);
    if (b.wish > 0.3) this.went = true; else if (b.mode === 'stand') this.went = false;
    this.ending = this.went && !this.soft && !this.running && !this.leap && b.wish < 0.05 && !b.sidles && b.vDes.lengthSq() < b.balance.vel.lengthSq() && b.balance.vel.dot(b.fwd) > 0.25 && !(b.rough > 0) && c < 0.05 && !(b.alert > 0);   // wants to stand, but still rolls on (shoved out of a stand he has not gone anywhere: there he only catches himself. With Aim `wish` is always 0, stick or no stick: ask `sidles`)
    if (this.running) this.ran = true; else if (b.mode === 'stand' || b.wish > 0.3 && b.balance.vel.lengthSq() < 2) this.ran = false;
    // Coming to rest in a crouch? One foot goes well in front. Not while he still walks or turns: he turns with his feet side by side, or he winds himself up
    const off = abs(wrap(b.input.heading - b.heading)), calmly = this.apart > 0 ? b.rest.busy || b.balance.margin > -CROUCH.lost : b.mode === 'stand' && off < 0.1 && abs(b.headingRate) < 0.3 && b.balance.vel.length() < CROUCH.calm;   // (first he comes to a stop, then he gets down)
    const settled = b.low && b.mode !== 'jump' && b.speed < 0.15 && b.wish < 0.05 && off < CROUCH.turn && calmly;
    this.apart = settled ? CROUCH.apart : 0; if (settled) this.waits = 0;
    const tall = now.h;
    if (c > 0) {
      now.h = lerp(now.h, (settled ? CROUCH.h : lerp(CROUCH.walkH, CROUCH.fastH, clamp((max(b.speed, this.ways.low ? this.pace : b.balance.vel.length()) - 0.6) / 0.35, 0, 1))), c); now.lean = lerp(now.lean, lerp(CROUCH.rushLean, CROUCH.lean, b.sneaky), c);
      now.lift = lerp(now.lift, CROUCH.lift, c); now.strike *= 1 - c; now.elbow = lerp(now.elbow, CROUCH.elbow, c); now.arm = lerp(now.arm, CROUCH.arm, c);
      now.step = lerp(now.step, lerp(CROUCH.rushStep, lerp(CROUCH.quick, CROUCH.step, clamp(b.speed / 0.4, 0, 1)), b.sneaky), c);
    }
    const ahead = this.ahead();
    if (b.crouch > 0 && b.rest.busy) this.lead = -b.rest.step.side;
    else if (abs(ahead) > 0.08 && (b.mode === 'stand' || b.speed > 0.15)) this.lead = ahead > 0 ? 1 : -1;
    if (this.running) {
      // Turning back, he comes to a stop on this very foot? The braking step was planned short, so that the body does not run past the foot. Now it stays where it is, and there is no push for a flight either:
      // lifted early, the next foot was still up with its toes hanging, touched with the tips and gave way, and he dropped to the floor. So this foot stands its whole time
      if (!this.leap) this.quick = max(this.quick, clamp((G.stopStill[0] - b.balance.vel.length()) / G.stopStill[1], 0, 1));
      this.#speedUp(); this.#slowDown(); this.#corner();
      // in the air the length of the step is settled: change it now and the clock jumps, and the foot that just left is suddenly "overdue"
      const air = this.airStep;
      if ((this.halt > 0 || abs(this.side) > G.sideFrom) && air.step && this.legs[0].state === 'swing' && this.legs[1].state === 'swing') { now.step = air.step; now.duty = air.duty; } else { air.step = now.step; air.duty = now.duty; }
    } else this.boost = this.back = this.halt = this.brakes = this.side = this.out = this.recent = this.airStep.step = 0;
    if (!this.running) this.firm = false;
    // The big, folded swing is for running on. A jump, a vault, a crouch and braking need the foot somewhere else, and soon
    this.even = this.running && !this.leap && !b.skills.vault.pending && !this.flying && !(this.halt > 0 || c > 0) && this.pace > G.foldFrom && b.vDes.dot(b.fwd) - this.pace > -G.foldSlow;
    this.twist = max(this.twist - RUN.twistCalm * dt, min(RUN.twistMost, abs(wrap(b.input.heading - b.heading))));
    if (this.running) { // the leg that folds next (or folds now) decides on the lean: it is about to pitch the chest forward. In a sharp turn the lean comes back slowly, or the chest dives on while the feet go another way
      const S = this.legs[0].phase < this.legs[1].phase ? this.legs[0] : this.legs[1];
      this.bigs += ((S.state === 'swing' ? S.did : this.#mayFold(S)) - this.bigs) * min(1, (this.even && this.twist < G.foldTurn ? G.foldLeanRate : G.foldEase) * dt); now.lean -= G.foldLean * this.bigs;
    } else this.bigs = 0;
    if (this.running && !this.leap) now.h = this.#withinReach(now.h);
    if (!this.running && this.low > 0) { now.h = min(now.h, tall - this.low); this.low -= (b.wanted > 0.3 && b.turnLeft > HALT.riseTurn && b.time - b.halt.last < HALT.riseFor ? HALT.riseGo : b.mode === 'stand' ? HALT.riseBy : RUN.riseBy) * dt; }       // fresh out of a run: come up from its deeper knees gently, or it turns into a hop. (A crouch wants him low too: take the lower of the two, never both together, or he drops through his knees)
    if (this.leap) { now.h -= LEAP.sink; if (!this.leap.armed) now.duty = (this.leap.time ?? LEAP.time) / (2 * now.step); }  // come in lower, then one push of a set length
    this.dip += (this.ending ? 1 : -0.4) * dt / 0.12; this.dip = clamp(this.dip, 0, clamp(b.balance.vel.dot(b.fwd) - 0.4, 0, 0.8) / 0.8); if (!this.running) now.h -= WALK.stopDip[this.ran ? 1 : 0] * this.dip;   // hips lower, or the leg does not reach that far out in front
    const W = b.muscles.weights; W.Fh = G.push; W.Mtilt = lerp(G.tilt, CROUCH.walkTilt, this.running ? 0 : c); W.Myaw = G.yaw;
    const Q = this.launch;
    if (Q.k > 0) now.h = min(now.h, lerp(now.h, lerp(...START.h, Q.hard), Q.k));
    if (Q.k > 0 && !this.running) { now.arm = lerp(now.arm, START.arm, Q.k * Q.hard); now.elbow = lerp(now.elbow, START.elbow, Q.k * Q.hard); }
    if (Q.k > 0) now.lean = lerp(now.lean, max(now.lean, lerp(...START.chest, Q.hard)), Q.k);
    if ((Q.on || Q.rush > 0) && !this.running) { now.step = Q.back ? START.backTime : Q.near ? lerp(...START.near, Q.hard) : lerp(...(Q.steps ? START.step : START.long), Q.hard); now.duty = lerp(...START.duty, Q.hard); W.Mtilt = lerp(...START.tilt, Q.hard); if (!Q.on) now.step *= START.catch; }
    // The quick start and the ordinary walk stand for different shares of the stride. Changing over with a foot in the air, keep how far that foot has swung. With only the share changed,
    // the clock took a foot that had just left the floor for one that had landed, and then lifted the other one, the one that carried him
    const sets = this.running ? 0 : Q.on ? 1 : Q.rush > 0 ? 2 : 0, up = sets !== this.sets && !this.running ? this.legs.find((L) => L.state === 'swing') : null; this.sets = sets;
    if (up) this.#clockTo(up.i, min(now.duty + up.s * (1 - now.duty), 1 - 1e-4));
    const side = this.running ? 0 : abs(b.vDes.dot(b.left));
    this.stepWidth = max(lerp(G.width[0], G.width[1], clamp((v - T[0].v) / 2, 0, 1)) * (this.running ? lerp(G.narrowEven, 1, this.brisk) : G.narrow), side * now.step + 0.12 * min(1, side * 5), this.ways.width());
    // velocity to step for: turned ahead (a step only takes effect when it lands) plus the learned correction
    this.vCmd.copy(b.vDes).applyAxisAngle(UP, this.running || b.back ? 0 : b.wanted > RUN_FROM ? b.headingRate * now.step * 1.5 : clamp(b.headingRate * now.step * 1.5, -b.turnLeft, b.turnLeft))   // (never further than the turn that is left, or his weight swings past the new way. Running back the way he came, the wish is fixed to the floor and does not turn with him)
     
      .addScaledVector(b.fwd, this.bias.z + (this.running ? 0 : (this.gain + G.extra) * max(0, b.vDes.dot(b.fwd)) + (b.rough > 0 || b.wanted > RUN_FROM ? 0 : WALK.chase * clamp((WALK.strollTill - b.speed) / 0.2, 0, 1) * clamp(b.vDes.dot(b.fwd) - this.pace, 0, 0.6)))).addScaledVector(b.left, this.bias.x);
    this.ways.ask(this.vCmd);
    // turning while he is still setting off: the side step has to fit the speed he HAS, not the one he dreams of, or he steps far out and falls the other way
    if (!this.running && b.wish > RUN_FROM && !b.about && !b.back) this.vCmd.addScaledVector(b.left, -max(0, b.vDes.dot(b.fwd) - max(0, b.balance.vel.dot(b.fwd))) * sin(b.headingRate * now.step * 1.5));
  }

  // Running with a long flying bounce (0) or with short, quick steps close to the ground (1)? In the air nobody can push himself round a corner or
  // catch a shove. So he bounces only while he runs straight on, and is quick on his feet as soon as something is up.
  #brisk() {
    const { b, G, now } = this, slide = abs(b.balance.vel.dot(b.left) - b.vDes.dot(b.left));
    const hard = b.alert > 0 || b.braking || b.rough > 0 || b.skills.vault.pending || this.wall || this.leap || this.flying ? 1 : max(this.dropped, clamp(max(abs(b.headingRate) / G.quickTurn, b.turnLeft / G.quickLeft, (slide - G.quickSlide[0]) / G.quickSlide[1], b.trouble / G.quickTrouble) - 0.3, 0, 1));
    // Shoved or steered in the middle of a long flight? The step he is in can not be changed any more, only the next one. Planned anew in the air, the foot
    // rushed down, hung over the floor on a straight leg, and the leg that stopped so suddenly threw his chest forward
    const aloft = this.legs[0].state === 'swing' && this.legs[1].state === 'swing' && !this.leap && !this.flying && !b.skills.vault.pending;
    // Fresh out of the quick start? Quick steps until its hard push is over, and then over to the long bounce bit by bit. Straight from the one into the other he flew too long, landed on a foot under him, shot past his speed, braked, and limped on for 6 s
    // (not into a sprint: there it only takes speed)
    const start = min(1, this.launch.k * START.quick) * clamp((START.quickTill - b.wish) / 0.5, 0, 1); if (start > 0) this.eases = true; else if (this.brisk < 0.01) this.eases = false;
    const goal = max(hard, start); if (!aloft || goal < this.brisk) this.brisk += clamp(goal - this.brisk, -(this.eases ? START.quickBack : G.quickBack) * dt, 12 * dt);
    now.step = lerp(now.step, now.quick, this.brisk); now.duty = lerp(now.duty, now.quickDuty, this.brisk); this.tall = now.h; now.h = lerp(now.h, now.quickH, this.brisk);
  }

  // Walking relaxed (1) or carefully (0)? Broken ground, a turn, a shove: careful at once, relaxed again bit by bit.
  // The two are different walks: careful steps save him, the stroll rolls over the foot and pushes off with the calf.
  #relax(v) {
    const { b, now, walk, easy } = this;
    const calm = b.rough > 0 || b.alert > 0 || this.ending ? 0 : WALK.calmEase * clamp(1 - abs(b.headingRate) / WALK.calmTurn - b.trouble / WALK.calmTrouble - abs(b.balance.vel.dot(b.left) - b.vDes.dot(b.left)) / WALK.calmDrift - abs(this.pace - b.speed) / WALK.calmLag, 0, 1 / WALK.calmEase);
    this.calm += clamp(calm - this.calm, -(b.rough > 0 || this.ending ? 20 : 6) * dt, WALK.calmBack * dt);
    const k = b.mode === 'stand' ? 0 : this.calm * (1 - b.crouch) * clamp((WALK.strollTill - v) / 0.2, 0, 1);      // (standing still he keeps his balance firmly: with the loose numbers he drifted off when he went down into a crouch)
    for (const n of LOOSE) walk[n] = lerp(WALK[n] ?? STROLL[n], STROLL[n], k);
    row(STROLL.table, clamp(v, 0, RUN_FROM - 0.1), easy);
    for (const n in easy) if (n !== 'v') now[n] = lerp(now[n], easy[n], this.leap && n === 'step' ? 0 : k);
  }

  // Speeding up takes a push from behind: over a whole step the foot has to stand (push ÷ g × height) further back than usual.
  // But the leg is only so long. So the further back, the shorter it may stand, and the quicker the feet have to follow each other.
  #speedUp() {
    const { G, now, b, launch: Q } = this, real = b.balance.vel.dot(b.fwd), go = lerp(max(real, this.pace), real, this.brisk);
    // (every step slows him down a little as he lands and speeds him up again as he leaves. That is no reason to hurry, or the steps get short and flat. So: his average speed counts too)
    const want = this.leap || this.flying ? 0 : clamp(G.pushGain * (b.vDes.dot(b.fwd) - go - G.pushFrom), 0, lerp(G.pushMost, START.boost, Q.k) * clamp((G.pushTill - go) / 0.5, 0, 1));
    this.boost += clamp(want - this.boost, -G.pushRate * dt, G.pushRate * dt);
    this.back = this.boost / g * b.balance.com.y;
    now.h -= G.pushSink * this.boost;
    if (Q.k > 0) now.duty = lerp(now.duty, max(now.duty, lerp(START.runDuty, now.duty, clamp((real - 0.8) / START.runDutyTill, 0, 1))), Q.k);      // the first running steps stay on the floor: in the air he cannot push
    this.nominal = 2 * now.duty * now.step;
    const stand = this.nominal * this.quick, fly = now.step - this.nominal, k = min(1, this.boost);
    const hop = lerp(fly, max(min(fly, G.pushFly), (G.pushSwing - stand) / 2), k);
    now.step = stand + hop; now.duty = stand / (2 * now.step);
  }

  // A hard stop needs room and a straight line. With a wall close ahead, out of a bend, still speeding up, going down into a crouch or taking off for a jump he runs out the careful way instead: feet under him, no long braking step.
  // Once careful, he stays careful until he stands or wants to be off again. (The bend counts only when he lets go. A braking foot pushes him aside too, and loosening the leg that is on its way out in front then made him sit down on it)
  #mayBrake() {
    const { b } = this, go = b.balance.vel.dot(b.fwd);
    if (b.wish > 0.3 || b.mode === 'stand') this.soft = this.hasty = false;
    if (this.soft || b.wish > RUN.stopBelow || b.mode !== 'walk') return;
    this.hasty = this.running && !this.firm && this.boost > HALT.pushing;       // (still speeding up? Only this one step is a careful one, see #touchDown)
    this.soft = this.hasty || b.ducks || b.crouch > 0 || !!this.leap || this.running && !this.firm && (abs(b.headingRate) > HALT.bend || abs(b.balance.vel.dot(b.left)) > HALT.slide) || go > 0.5 && b.terrain.wallAhead(b, HALT.wall[0] + HALT.wall[1] * go * go);
  }

  // Braking is the same thing the other way round: the foot lands further AHEAD, and leaves before the body has passed it far.
  // Hips low, or the leg does not reach that far out. Chest a little back, or the feet stop and the chest does not.
  #slowDown() {
    const { G, now, b } = this, go = b.balance.vel.dot(b.fwd);
    const stops = b.braking && b.wish < G.stopBelow && !this.soft, most = b.braking ? G.stopMost : G.bendBrake * smooth(abs(this.side) / G.sway - 0.3) * clamp(go - G.bendFast, 0, 1);
    const want = this.leap || this.flying ? 0 : clamp(G.stopGain * (go - b.vDes.dot(b.fwd) - G.stopFrom), 0, most);
    this.halt += clamp(want - this.halt, -G.pushRate * dt, (stops ? G.stopRate : G.pushRate) * dt);
    if (!(this.halt > 0)) { this.brakes = 0; this.firm = false; return; }
    this.firm = b.braking ? stops : this.firm && !(most > 0) && !this.soft;                    // a real stop, or just braking to turn back or for a bend?
    this.back = -this.halt / g * b.balance.com.y;
    now.h -= (this.firm ? lerp(...G.stopSink, clamp(go - 3.5, 0, 1)) : G.bendSink) * this.halt; now.lean -= (this.firm ? G.stopLean : G.bendLean) * this.halt;
    const stand = this.nominal * this.quick, fly = now.step - this.nominal, fast = clamp(go - 3.5, 0, 1);      // (out of a sprint the legs swing further and need more time)
    // The foot on the ground when he makes up his mind is behind him already: it cannot brake. So no more push-off, the next foot comes down at once
    // (…but some time in the air there has to be. In the first quick steps he plans none: the leg that had just left counted as due again, hung in the air behind him, and he fell on it)
    const hop = lerp(fly, this.brakes || !this.firm ? max(min(fly, G.pushFly), ((this.firm ? lerp(...G.stopSwing, fast) : G.bendSwing) - stand) / 2) : lerp(...G.stopFly, fast), min(1, this.halt));
    now.step = stand + hop; now.duty = stand / (2 * now.step);
  }

  // Pushing sideways: over one whole step the ground carries his weight, so a foot that lands `out` beside him pushes him over by
  // out × g ÷ height × time of a step. Turned round: how far out must the next foot land, so that he has the wanted sideways speed when it leaves?
  #corner() {
    const { G, b, now } = this, { com, vel } = b.balance, k = g / max(0.5, com.y - b.groundY), S = this.legs.find((L) => L.state !== 'swing');
    // what the foot on the ground will still add before that needs no second push
    const u = S ? clamp(S.phase / now.duty, 0, 1) : 1, stands = 2 * now.duty * now.step;
    this.coming = S ? k * v1.copy(com).sub(this.want).dot(b.left) * now.step * (1 + cos(PI * u)) / 2 : 0;
    this.comes = (1 - u) * stands * 0.4;                                                       // …in the middle of it (s from now)
    const wait = S ? (1 - u) * stands + now.step - stands : this.landIn;
    this.slide = vel.dot(b.left) + this.coming;                                                 // sideways speed when the next foot lands
    const ask = (b.wishIn(wait + now.step, v1).dot(b.left) - this.slide) / now.step;
    // just pushed hard the other way? The feet are still on the wrong side for this. Go easy, or the leg that whips across spins him round
    this.recent += (this.side - this.recent) * dt / G.flipFor;
    const flip = clamp(-sign(ask) * this.recent / G.flipFrom, 0, 1), most = lerp(b.braking ? G.cornerBack : lerp(G.cornerMost, G.cornerFast, clamp(vel.length() - 4, 0, 1)), G.cornerLong, smooth(max(b.strain, flip)));
    // (running straight he sways a little from foot to foot. That is no mistake, and correcting it costs speed)
    const want = this.leap || this.flying ? 0 : clamp(ask * smooth(abs(ask) / G.sway), -most, most);
    this.side += clamp(want - this.side, -G.cornerRate * dt, G.cornerRate * dt);
    this.out = this.side / k * G.cornerPlant;
  }

  // …settled for one whole step at touch-down: how long until the body has left this foot as far behind as the leg can push?
  #timePush(L) {
    const { G, b } = this, v = max(1, b.balance.vel.dot(b.fwd)), gone = v1.copy(b.balance.com).sub(L.ankle).dot(b.fwd), a = this.boost;
    const t = max(0.05, G.pushReach - gone) * 2 / (v + sqrt(v * v + 2 * a * max(0.05, G.pushReach - gone)));
    if (this.halt > 0) { this.brakes++; // braking: gone before the body is far past it
      // (Dropped onto this foot from high up? His knees give way deep, and lifting it early would leave him sitting in the air. So it stands until he has caught himself. Not when he also throws himself round: there the next foot has to come at once)
      const deep = clamp((this.now.h - b.pelvisY - b.pelvis.v.y * G.stopDeep[0] - G.stopDeep[1]) / G.stopDeep[2], 0, 1) * clamp(1.5 - abs(this.side), 0, 1);
      const d = max(0.05, (this.firm ? HALT.past : G.stopReach) + G.stopStay * deep - gone), s = 2 * d / (v + sqrt(max(0.3, v * v - 2 * this.halt * d)));
      this.short = 0; this.quick = lerp(1, clamp(s / this.nominal, this.firm ? HALT.brief : b.braking ? G.stopQuick : G.bendQuick, 1 + 0.5 * deep), min(1, this.halt)); return;
    }
    this.short += (clamp(this.now.h - b.pelvisY, 0, 0.12) - this.short) * 0.5;
    // Running on evenly he came down with the foot too close under him, or he is too fast? Then the leg is straight before its time is up. It leaves then, and the push is planned to be over by then
    const k = min(1, a), even = lerp(clamp((this.now.leaveAt - gone) / v / this.nominal, G.leaveSoon, 1), 1, this.brisk);
    this.quick = lerp(even, clamp(t / this.nominal, G.pushQuick, 1), k);
  }

  // Setting off from (almost) standing still? Then the first step needs hurry. Not on broken ground or after a shove: there he takes his time.
  #wantsToGo() {
    const { b } = this;
    this.eager = this.running || b.rough > 0 || b.alert > 0 ? 0 : clamp((b.wish - 1) / 0.35, 0, 1) * clamp((1.2 - b.balance.vel.dot(b.fwd)) / 0.4, 0, 1);
  }

  // People run tall, but a tall runner has no leg to spare. A foot that must land far out (in a turn, when braking, after
  // a shove) would hang in the air short of its mark, and he would drop onto it. So come down in time, as far as the next
  // foothold needs. A foot out to the side counts extra: that leg still has to bend and push him round the corner.
  #withinReach(h) {
    const { legs, G } = this, N = legs[0].s > legs[1].s ? legs[0] : legs[1]; let need = h;
    if (N.state === 'swing' && N.aimed) need = min(h, max(h - G.sink, sqrt(max(0.01, G.reachLeg ** 2 - N.far ** 2 - G.sideFar * this.brisk * N.aside ** 2)) + ANKLE_H + HIP_DROP));
    const k = this.brisk, aloft = k < 0.5 && legs[0].state === 'swing' && legs[1].state === 'swing';      // (in a long flight he falls as he falls. Wanting to land lower now only makes the foot wait)
    this.sunk = clamp(aloft ? min(h - need, this.sunk) : h - need, this.sunk - lerp(lerp(G.riseEven, G.riseRate, k), G.riseFast, min(1, this.boost)) * dt, this.sunk + lerp(G.sinkEven, G.sinkRate, k) * dt);
    return h - this.sunk;
  }

  // how far the left foot is in front of the right one (m). A foot up on its toes counts as if it stood flat, or it seems to creep forward
  ahead() {
    const [A, B] = this.legs, { fwd } = this.b, d = A.ankle.dot(fwd) - B.ankle.dot(fwd);
    if (!this.down) return d;
    const R = this.lead > 0 ? B : A;
    return d - this.lead * (v6.set(0, -ANKLE_H, RUN.toeEdge).applyQuaternion(R.foot.q).dot(fwd) - RUN.toeEdge);
  }
  // Still leaning onto the front foot, to get out of a staggered crouch? (He gets 0.6 s for it.)
  leaving() {
    const { legs, b } = this, F = legs[this.lead > 0 ? 0 : 1];
    if (abs(this.ahead()) < 0.2 || this.waits > 0.6 || v6.copy(b.balance.icp).sub(F.ankle).dot(b.fwd) > (this.ways.low ? -CROUCH.goShort : 0)) { this.waits = 0; return false; }
    this.waits += dt; return true;
  }
  // …and how far that is from what he wants
  uneven() { return this.apart * this.lead - this.ahead(); }

  // ── start and stop ──────────────────────────────────────────────────────────
  startStepping(up = null) {
    this.down = false; this.waits = 0;
    this.running = false; this.#wantsToGo();
    const { legs, now, b } = this, { icp, margin } = b.balance;
    // step with the foot on the side we are falling to; if falling straight, the one further behind
    const off = v1.copy(icp).addScaledVector(legs[0].ankle, -0.5).addScaledVector(legs[1].ankle, -0.5);
    const lat = off.dot(b.left);
    let i;
    // Out of a staggered crouch, weight on the front foot: the rear one comes along at once. The front foot stepping again would be a lurch
    const F = legs[this.lead > 0 ? 0 : 1], to = v2.copy(icp).sub(F.ankle), ready = b.crouch > 0.5 && !this.stepOut && abs(this.ahead()) > 0.2 && to.dot(b.fwd) > -0.04 && to.dot(b.left) * F.side < 0.06 && (b.wish > 0.05 || to.dot(b.left) * F.side > -CROUCH.beside);
    if (up) i = up.i;
    else if (ready) i = 1 - F.i;
    else if (this.stepOut) i = this.uneven() > 0 ? 0 : 1;      // getting down: the leading foot steps out
    // Low down with one foot well ahead he falls past the LINE between his feet. The foot that is nearer to where he falls has to carry him, the other one comes over
    else if (b.crouch > 0.5 && b.wish < 0.05 && legs[0].ankle.distanceTo(legs[1].ankle) > CROUCH.line) { const from = (L) => hypot(icp.x - (L.sole[0].p.x + L.sole[3].p.x) / 2, icp.z - (L.sole[0].p.z + L.sole[3].p.z) / 2); i = from(legs[0]) > from(legs[1]) ? 0 : 1; }
    else if (abs(lat) > 0.07) i = lat > 0 ? 0 : 1;
    else {
      const dir = b.speed > 0.05 ? v2.copy(b.vDes) : v2.copy(off);
      i = legs[0].ankle.dot(dir) < legs[1].ankle.dot(dir) ? 0 : 1;
    }
    const free = up ? null : this.ways.first(); if (free) i = free.i;     // going back or sideways: the foot that carries less. (In front of a stair the stair says which foot goes)
    const urgent = !up && (margin < 0 && !free || this.stepOut || ready);         // (getting down, his weight is off that foot already)
    this.stepOut = false;                                                // used up. Left on, he would step out again the moment he stands
    this.hold = urgent ? 0 : WALK.goHold;
    // One foot ahead and off he goes: the foot behind first has to push the body over the one in front, or the first step has no speed and comes to nothing
    const O = legs[1 - i], gap = v3.copy(O.ankle).sub(legs[i].ankle).dot(b.fwd);
    this.setOff = !urgent && this.eager > 0 && gap > 0.08 ? legs[i] : null; if (this.setOff) this.hold = STAND.push;
    this.launch.on = false; const L = !urgent ? this.#launch(legs[i]) : null; if (L) i = L.i;
    this.running = false; this.ways.start(legs[i], !free); this.pick();
    this.fresh = !urgent; this.calm *= WALK.goCalm; this.first = i;
    this.#clockTo(i, urgent ? now.duty : L ? 0.4999 : 0.5);
    for (const L of legs) L.state = 'stance';
    this.hSmooth = b.pelvisY; this.hRate = b.pelvis.v.y;
    this.climb.begins(legs[1 - i], legs[i], true);                            // standing in front of a stair: the very first step climbs
  }

  // Set off with the quick start, if he may. Returns the foot that goes first
  #launch(L) {
    const N = this.launch.begin(L); if (!N) return null;
    this.setOff = null; this.hold = this.launch.back ? START.sure : lerp(...START.hold, this.launch.hard); return N;
  }
  // foot i is this far through its stride
  #clockTo(i, at) { this.phase = frac(at + (i ? 0.5 : 0)); for (const L of this.legs) L.phase = frac(this.phase + (L.i ? 0.5 : 0)); }

  // This foot has just landed out of a turn on the spot, and he walks on: the clock starts right here, with the other foot next
  walkOn(L, now = false) {
    const { legs, b } = this;
    this.fresh = true;                              // (the new walk steps forward with its first step)
    this.down = this.stepOut = this.running = false; this.waits = this.hold = 0; this.setOff = null; this.pick();
    this.phase = frac((L.i ? 0.5 : 0) + (now ? this.now.duty - 0.5 : 1e-4));       // (now: the other foot leaves at once)
    for (const M of legs) { M.state = 'stance'; M.phase = frac(this.phase + (M.i ? 0.5 : 0)); }
    this.sum.set(0, 0, 0); this.count = 0; this.hSmooth = b.pelvisY; this.hRate = b.pelvis.v.y;
  }

  // Drop back into the running cycle while airborne (after a vault): the foremost foot will land first.
  resumeInAir() {
    const { legs, b } = this;
    this.running = true; this.leap = null; this.landIn = this.leftAt = 9; b.mode = 'walk'; this.pick();
    const A = legs[0].ankle.dot(b.fwd) > legs[1].ankle.dot(b.fwd) ? legs[0] : legs[1], d = this.now.duty;
    this.phase = frac(d + 0.8 * (1 - d) + (A.i ? 0.5 : 0));
    for (const L of legs) {
      L.state = 'swing'; L.phase = frac(this.phase + (L.i ? 0.5 : 0)); L.s = clamp((L.phase - d) / (1 - d), 0, 1); L.late = 0; L.aimed = false;
      L.landY = ANKLE_H; L.floorY = b.groundY; L.lift.copy(L.ankle); L.path.p.copy(L.ankle); L.path.v.copy(b.balance.vel).setY(0); L.liftYaw = b.heading; L.liftPitch = 0.2;
    }
    this.sum.set(0, 0, 0); this.count = 0;
  }

  plantBoth() { this.settle = this.b.balance.vel.length() > 0.12 && this.apart === 0 ? 1 : 0; if (this.ended > 0) this.b.rest.settled = true;   // (…and no tidying-up step after a stop)
    this.b.rest.step = this.setOff = null; for (const L of this.legs) { L.state = 'stance'; L.s = 0; L.ground = null; } }

  footTwist() { return max(...this.legs.map((L) => this.b.rest.twist(L))); }

  canStop() {
    if (this.ways.stalk.on) return false;                         // (he comes to rest in his own way there)
    const { legs, b } = this;
    // getting down: as soon as the leading foot is out in front and he is between his feet, he has arrived
    if (this.apart > 0 && legs.every((L) => L.state !== 'swing' && L.touch) && (abs(this.uneven()) < CROUCH.near && b.balance.margin > -0.01 || b.pelvisY > CROUCH.dropFrom && b.balance.margin > 0.03 && b.balance.vel.length() < CROUCH.still && !(b.rough > 0))) return true;
    if (legs[0].state === 'swing' || legs[1].state === 'swing' || this.running || abs(b.headingRate) > 0.5 || this.footTwist() > 0.35) return false;
    const d = v1.copy(legs[0].ankle).sub(legs[1].ankle), lat = d.dot(b.left);
    // (changed his mind halfway down? Then he stays on both feet as they are. Lifting the one that carries him throws him backwards)
    return b.balance.margin > (this.ended > 0 && b.balance.vel.length() < 0.35 ? 0.013 : 0.03) && lat > 0.13 && lat < 0.40 && (b.crouch > 0 ? abs(this.uneven()) < CROUCH.stopAt : abs(d.dot(b.fwd)) < (b.rough > 0 ? 0.14 : STAND.ahead + 0.1));
  }

  // ── the clock: lift-off, touch-down and gait changes ────────────────────────
  clock() {
    if (this.b.halt.on) return;                  // coming to a stop on both feet: no clock
    if (this.ways.stalk.clock()) return;                          // sneaking and quiet walking have a clock of their own (stalk.js)
    const { legs, now, b } = this, T = now.step * 2;
    this.sum.add(b.balance.vel); this.count++;
    const flight = this.running && legs[0].state === 'swing' && legs[1].state === 'swing';
    if (this.setOff) { const S = legs[1 - this.setOff.i], far = v1.copy(b.balance.icp).sub(S.ankle).dot(b.fwd); if (far > STAND.over || this.hold <= dt || !(this.eager > 0)) { this.setOff = null; this.hold = 0; } }
    // A thumb needs a moment to slide out, and he sets off at the first touch. As long as both feet are down he may still change his mind about how: the quick start after all, or a harder one
    if (this.fresh && legs.every((L) => L.state === 'stance')) {
      if (this.launch.on && this.launch.circles) { this.launch.on = false; this.hold = WALK.goHold; this.pick(); this.#clockTo(this.first, 0.5); }      // …and is the stick going round? Then the careful start, before a foot has left the floor
      else if (this.launch.later()) { const L = this.#launch(legs[this.first]); if (L) { this.first = L.i; this.pick(); this.#clockTo(L.i, 0.4999); } }
    }
    this.ways.wait(); if (this.launch.waits()) this.hold = max(this.hold, 2 * dt);
    if (this.hold > 0) this.hold -= dt;
    else if (flight) {
      // In the air the clock follows the fall: it reaches the landing exactly when the body does.
      const A = legs[0].s > legs[1].s ? legs[0] : legs[1];
      // Left the ground lower than planned? Then he also lands lower: he never gets up there. Told "you should be down already", the leg shot forward, stopped in the air and stood under him instead of ahead of him
      const floor = A.aimed ? A.target.y - A.landY : b.groundY, low = this.flying || this.leap || b.skills.vault.pending ? now.h : min(now.h, max(this.leftAt - floor, now.h - RUN.landLower * max(clamp((this.pace - RUN.landFast) / 0.6, 0, 1), 1 - max(this.brisk, min(1, this.boost)))));
      const drop = b.pelvis.p.y - floor - low + this.short * min(1, this.boost), vy = b.pelvis.v.y;
      const land = (vy + sqrt(max(0, vy * vy + 2 * g * drop))) / g;
      // Ordered to turn or brake while he is pushing off for a long step? He still flies as long as that push lasts. Told the short time of the quick step to come,
      // the foot was down too early, hung there on a straight leg, and he had run past it by the time it touched
      if (this.fresher) { const v = b.balance.vel.y; if (v > g * now.step * (0.5 - now.duty) * 1.05) this.landIn = max(this.landIn, (v + sqrt(max(0, v * v + 2 * g * RUN.landReach))) / g); this.fresher = false; }
      this.landIn = max(0.015, this.halt > 0 || abs(this.side) > this.G.sideFrom || b.crouch > 0 && !this.flying && !this.leap ? min(land, this.landIn - dt) : land);        // (braking or going down into a crouch, the hips are wanted lower and lower. The foot must not wait for that in the air)
      this.phase = frac(this.phase + clamp((1 - A.phase) / this.landIn, 0.3 / T, 2.5 / T) * dt);
    } else { this.fresher = true; this.rate += (this.#pace() - this.rate) * 0.2; this.phase = frac(this.phase + this.rate * dt / T); }

    for (const L of legs) {
      const ph = L.phase = frac(this.phase + (L.i ? 0.5 : 0));
      if (L.state !== 'swing') {
        const O = legs[1 - L.i];
        if (L.state === 'stance' && !this.running && ph >= 0.5 && O.state === 'stance' && !(this.hold > 0) && !this.launch.on) this.#heelOff(L);
        // Running, he touched down but the foot is off the floor again at once? It only brushed it. (Skipping a finger's breadth is fine, that foot is back at once.) Take the landing back: the foot goes on reaching for the floor, or he waits for the push of a leg that hangs in the air
        if (this.running && L.state === 'stance' && L.air > RUN.brushed[0] && L.ankle.y - L.floorY - ANKLE_H > RUN.brushed[1] && ph < now.duty * 0.5 && O.state === 'swing' && !this.leap && !(b.rough > 0)) {
          L.state = 'swing'; L.phase = 1 - 1e-4; L.s = L.was = 1; L.late = dt; this.phase = frac(L.phase + (L.i ? 0.5 : 0)); O.phase = frac(this.phase + (O.i ? 0.5 : 0));
          L.path.p.copy(L.ankle); L.path.v.copy(b.balance.vel).setY(-0.5); L.path.a.set(0, 0, 0); continue;      // (down with the body, whatever the foot does right now: following its own kick threw it up to the hips)
        }
        if (ph >= now.duty && ph < 0.98 || this.leap && !this.leap.armed && ph > now.duty * 0.5 && this.#spent(L)) this.#liftOff(L);
        continue;
      }
      // (in a crouch he shuffles close to the floor and the feet always sweep over it a little: there the plain rule holds)
      const low = b.crouch > 0 && !this.running;
      const wrapped = ph < now.duty && (low || !(L.s < (this.running ? 0.6 : 0.2) && ph > 0.4));          // (a longer stance planned just after this foot left does not mean that it is overdue. Letting go in the first steps of a run it did: the clock jumped, lifted the foot that had just landed, and he fell on his knees)
      // (On rough ground a foot that rests on the floor has landed, even with no weight on it: once the body is past both feet that leg is too
      // stretched to press. Waiting for weight would leave him standing on two feet behind him, unable to take the step that saves him.)
      // (Running, a foot that only brushes the floor with its toes on the way forward has not landed either: counted as a stance it carried nothing, and he fell past it.)
      if (L.touch && (L.force > 20 || !this.running && b.rough > 0 && L.late > WALK.lightly) && (L.s > (flight ? 0.25 : 0.55) || wrapped) && (this.running ? L.late > 0.05 || this.flying || this.#toesFirst(L) < RUN.toesLand : L.late > 0.3 || (b.rough > 0 || this.#toesFirst(L) < (low || wrapped || this.twist > WALK.landTurn ? 0.7 : WALK.foldCaught) && (low || this.twist > WALK.landTurn || this.#sweeps(L) < WALK.landSlow)) && b.terrain.soleFits(L, L.aimed && L.target.y - L.landY < b.groundY - 0.06))) { // landed: this foot's stance begins now
        this.phase = frac((L.i ? 0.5 : 0) + 1e-4);
        this.#touchDown(L);
        for (const O of legs) O.phase = frac(this.phase + (O.i ? 0.5 : 0));
        if (this.climb.begins(L, legs[1 - L.i])) return;               // stairs ahead: from here on he climbs
        if (this.running && b.halt.wants(L)) { b.halt.start(L); return; }              // slow enough now to stop on this foot
        break;
      } else if (wrapped && !this.running && b.rough > 0 && !L.again && b.ahead.slope > -0.08 && !(L.target.y - L.landY < b.groundY - 0.06) && L.late > WALK.lightly && v1.copy(b.balance.icp).sub(L.ankle).dot(b.fwd) > WALK.stepAgain[0] && b.balance.vel.dot(b.fwd) < WALK.stepAgain[1]) {
        // (Not down a ramp or a stair, where the body always runs ahead.) Overdue, and he is already falling past the spot? Then that spot is of no use any more. Carry the foot on forward in one go
        L.again = true; L.phase = now.duty + 0.3 * (1 - now.duty); this.phase = frac(L.phase + (L.i ? 0.5 : 0));
        L.s = 0.3; L.late = 0; L.aimed = false; L.look = 0; L.lift.copy(L.ankle); L.path.p.copy(L.ankle); L.path.v.copy(L.foot.v);
      } else if (wrapped) {                                            // overdue: hold the clock, keep reaching
        this.phase = frac(1 - 1e-4 + (L.i ? 0.5 : 0));
        L.phase = 1 - 1e-4; L.s = 1; L.late += dt;
      } else L.s = clamp((ph - now.duty) / (1 - now.duty), 0, 1);
    }
    // Half-way through a braking step he is slow enough by now? Then this foot need not leave again
    if (this.firm) for (const L of legs) if (L.state === 'stance' && L.touch && legs[1 - L.i].state === 'swing' && b.halt.wants(L, true)) { b.halt.start(L); return; }
    if (!this.running) this.#rightFoot();
    this.#changeGait();
  }

  // How steeply the toes point down (rad). A foot dragging its toes has not landed, whatever it touches
  #toesFirst(L) { return -asin(clamp(v2.set(0, 0, 1).applyQuaternion(L.foot.q).y, -1, 1)); }

  // Asked to jump: is his weight all over one foot, or still behind both? Off one leg he turns over sideways, and with his weight behind them backwards
  get unready() {
    const { b } = this, [A, B] = this.legs, w = v1.copy(A.ankle).sub(B.ankle).dot(b.left), c = b.balance.com;
    return abs(v1.copy(c).sub(B.ankle).dot(b.left) / max(0.1, w) - 0.5) > JUMP.even || v1.copy(A.ankle).add(B.ankle).multiplyScalar(0.5).sub(c).dot(b.fwd) > JUMP.behind;
  }

  // …nor has one that brushes the floor on its way forward: taken for a landed foot it flew on, and he stood on nothing. How fast it moves over the floor (m/s)
  #sweeps(L) { const { v, w, p } = L.foot, y = p.y - ANKLE_H * 0.5; return hypot(v.x - w.z * (this.b.groundY - y), v.z + w.x * (this.b.groundY - y)); }

  // Both feet down and about to lift the wrong one? If ξ has slipped past the OUTSIDE of the foot that should
  // carry us, that foot can only push us further over. So swap: it steps again, out to the side we fall to.
  #rightFoot() {
    const { legs, now, b } = this, S = legs[0].phase < legs[1].phase ? legs[0] : legs[1], N = legs[1 - S.i];
    if (S.state !== 'stance' || N.state === 'swing' || N.state === 'toeoff' && N.u > 0.75 || S.phase > 0.45) return;
    const out = v1.copy(b.balance.icp).sub(S.ankle).dot(b.left) * S.side;   // how far ξ is outside S
    if (out < this.G.swap || abs(v1.copy(b.balance.icp).sub(N.ankle).dot(b.fwd)) > 0.4) return; // (not if the other foot is too far away to stand on)
    N.state = 'stance'; this.phase = frac(now.duty + 1e-4 + (S.i ? 0.5 : 0));
    for (const L of legs) L.phase = frac(this.phase + (L.i ? 0.5 : 0));
    this.#liftOff(S);
  }

  // How fast should the clock run?
  //  · faster when the next foothold is almost out of reach: ξ runs away exponentially, so a quick step
  //    beats a long one
  //  · slower when the body is not far enough over the front foot to be carried by it alone (going up a
  //    step, or shoved from the front): both feet stay on the floor and the rear leg keeps pushing
  #pace() {
    const { legs, now, b, G } = this;
    if (this.running) {
      if (this.firm && !this.leap) { // braking: the foot he stands on stays until the other one can be down in time. Told to leave while that leg was still folded up behind him, he hung in the air on two legs, and his hips fell to 0.6 m before he had a foot under him
        const A = legs.find((L) => L.state === 'stance'), B = A && legs[1 - A.i]; if (!B || B.state !== 'swing') return 1;
        const far = max(0, HALT.reach - v1.copy(B.ankle).sub(b.balance.com).dot(b.fwd)), high = max(0, B.ankle.y - b.groundY - ANKLE_H), left = max(0, 1 - B.phase) * 2 * now.step;
        return clamp(left / (HALT.ready * sqrt(hypot(far, high)) + 1e-6), HALT.waits, 1);
      }
      const S = this.launch.on && legs.find((L) => L.state === 'stance'); if (!S || legs[1 - S.i].state !== 'swing') return 1;
      // His first steps as a runner: does the pushing foot stay behind before the other one is due? Then that one has to be quicker. On a leg that is all stretched out his hips sank to 0.64 m, and he dived two steps later
      return 1 + clamp((b.balance.com.dot(b.fwd) - S.ankle.dot(b.fwd) - START.spent - max(0, b.balance.vel.dot(b.fwd) - START.spentAt) * 0.15) * 10, 0, START.quicken);
    }
    const hurry = 1 + clamp((this.stretch - this.G.hurryFrom) * 3, 0, this.G.hurry), v = b.vDes.dot(b.fwd);
    const S = legs[0].phase < legs[1].phase ? legs[0] : legs[1], N = legs[1 - S.i];
    // Falling past the OUTSIDE of the standing foot while the other one is in the air? Cut this step short: that
    // foot comes down right here, and the standing leg, which is on the correct side, is free to step out.
    const out = v1.copy(b.balance.icp).sub(S.ankle).dot(b.left) * S.side;
    if (N.state === 'swing' && out > this.G.rushFrom) return 1 + clamp((out - this.G.rushFrom) * 12, 0, this.G.rush);
    if (N.state === 'swing') { const k = this.ways.soon(S, N, max(0, 0.5 - S.phase) * 2 * now.step); if (k > hurry) return k; }     // sideways: down before the spot is out of reach
    // Speeding up, the body soon leaves the standing foot far behind. Be quick enough to swap feet before that leg is stretched out, or it drags the hips down
    const go = b.balance.vel.dot(b.fwd);
    if (N.state === 'swing' && !(b.rough > 0) && v > this.G.hurryAt && v - go > 0.3) {   // (uphill he is always slower than he wants: hurrying there never ends, and tips him over)
      const up = b.pelvisY - HIP_DROP - ANKLE_H, room = sqrt(max(0.01, (LEG * 0.99) ** 2 - up * up)) + this.G.legTrail - v1.copy(S.thigh.jointPos).sub(S.ankle).dot(b.fwd);
      const need = go * this.swapIn * max(1, this.rate) / max(0.05, room);
      if (need > hurry) return min(need, 1 + this.G.legHurry);
    }
    if (N.state === 'swing' && this.ending) { // nothing brakes before that foot is down. All the more if he falls to its side: the longer it takes, the wider the step
      const want = max(hurry, WALK.stopHurry[this.ran ? 1 : 0] + clamp((v1.copy(b.balance.icp).sub(S.ankle).dot(b.left) * N.side - 0.08) * 8, 0, 0.6));
      return N.aimed ? clamp(this.#legRate(N), 1, want) : want;          // …but no quicker than the leg can swing, or it lags behind, shoots past the spot and throws him over
    }
    // Just given up a long step (stalk.js), and his weight is far from the only foot he stands on? Then the other one comes down as soon as that leg can get it there. Every tenth of a second later his fall is half as far again
    if (N.state === 'swing' && N.aimed && this.ways.stalk.falls(S)) return max(hurry, clamp(this.#legRate(N), 1, SNEAK.catchRush));
    if (this.launch.on && N.state === 'swing') return 1;
    if (N.state === 'swing' && this.eager > 0) return max(hurry, lerp(1, WALK.goHurry[b.wanted > RUN_FROM ? 1 : 0], this.eager));
    if (out > G.noWait) return 1 + clamp((out - G.noWait) * 6, 0, G.hurry);           // both feet down and falling past the outside of the front one: every moment of waiting makes the next step longer
    if (hurry > 1.02 || v < 0.25 || this.ways.low && b.crouch > CROUCH.noWait) return hurry;
    if (N.state !== 'toeoff' || S.state !== 'stance' || v1.copy(S.ankle).sub(N.toe).dot(b.fwd) < 0.08) { this.waited = 0; return 1; }
    const aside = v1.copy(b.balance.icp).sub(S.ankle).dot(b.left) * N.side;            // falling to the side? then step out there now
    if (aside > 0.08) return 1 + clamp((aside - 0.08) * 6, 0, this.G.hurry);
    if ((this.waited += dt) > 0.45) return 1;
    const { icp, omega } = b.balance, E = exp(omega * now.step);
    const steady = v * now.step * E / (E - 1) * exp(-omega * this.swapIn);  // where ξ is by now in a steady walk
    const lag = this.G.wait * steady - (v1.copy(icp).sub(S.ankle).dot(b.fwd) - this.G.copFwd);
    return clamp(1 - lag * 12, 0.08, 1);
  }

  // A braking foot about to land, or both feet already stopping him: that comes first. A jump now would pull the foot back under him, and he drops onto it
  // The stick is back, but only for a walk? He is far too fast for that, so he goes on braking until he has planted his foot. (Turned into a walker at 2 m/s, knees deep and one leg far behind, he staggered on and fell a second later)
  // (…but not down to a stand: once he is about slow enough he walks on. Braked to the end he all but stopped, 0.6 m/s, and had to set off again)
  get brakesOn() { return this.committed || this.running && this.firm && this.b.wanted < RUN_FROM && !(this.b.wanted > RUN.stopBelow && this.b.balance.vel.dot(this.b.fwd) < this.b.wanted + HALT.ease); }
  // …nor while his chest is thrown forward by that step: off a bent back he dives
  get committed() { return this.b.halt.on || this.running && this.firm && (this.legs.some((L) => L.state === 'swing' && L.s > HALT.commit) || v1.set(0, 1, 0).applyQuaternion(this.b.chest.q).dot(this.b.fwd) > HALT.bent); }
  // A crouch waits until he has stopped, once the first braking foot has done its work and he is slow enough to manage in a step or two. (His hips go down for that anyway)
  // …and out of deep knees he first comes up: getting down is a short drop, and with the hips low already there is nothing to drop from
  get stopping() { return this.committed || this.b.mode === 'stand' && this.b.crouch < 0.05 && this.low > HALT.duckFrom || this.running && this.firm && this.brakes > 0 && this.b.balance.vel.dot(this.b.fwd) < HALT.finish; }

  // The stick comes back while he is still stopping. The foot in the air is on its way to brake him, and the leg is swung for that: change the plan
  // now and it shoots out in front, with nothing under him to push off from. So that foot lands first, then he goes.
  finishing() { return this.b.halt.on ? this.b.halt.holds : this.ending && this.legs.some((L) => L.state === 'swing' && L.s > WALK.stopKeep); }

  // How fast could the clock run so that this foot just gets to its spot: speed up half the way, slow down the other half
  #legRate(L) {
    const { now } = this, a = WALK.legQuick, to = v1.copy(L.target).sub(L.ankle).setY(0), far = to.length(), v = far > 0.02 ? max(0, L.foot.v.dot(to) / far) : 0;
    return (1 - L.s) * 2 * now.step * (1 - now.duty) / max(0.02, (2 * sqrt(a * far + v * v / 2) - v) / a);
  }

  // Swap between walking and running half-way through a step: one leg is straight under the body and the
  // other is passing it, which is the one instant both gaits have in common.
  #changeGait() {
    const { b, G } = this;
    if (this.leap && this.running) return;
    const want = this.leap ? true : this.running ? this.hasty && b.balance.vel.length() > HALT.hasty || !(b.speed < RUN_FROM - 0.05 && !(b.wish > RUN_FROM) && b.balance.vel.length() < (b.braking && b.wish < G.stopBelow && !this.soft ? G.stopWalk : G.walkBelow)) : b.speed > RUN_FROM + 0.05 && b.balance.vel.dot(b.fwd) > (this.launch.on ? START.runFrom : RUN.runAbove); // (let go in the first quick steps, his last push still carries him from 1.4 to 2 m/s: a walker can not stop that. Told to stop, he brakes as a runner from the very first moment: at 2 m/s one walking step had to take all the speed, and threw him backwards. Still sliding sideways out of a turn? not yet. And turning back at a run he stays a runner: a walker cannot catch that much swing)
    if (want === this.running) return;
    const B = this.legs.find((L) => L.state === 'swing'), A = this.legs[B ? 1 - B.i : 0];
    if (!B || A.state !== 'stance' || B.s < 0.35 || B.s > 0.65) return;
    if (want && this.launch.on && v1.copy(b.balance.com).sub(A.ankle).dot(b.fwd) < START.runLead) return;      // (a runner presses under the middle of the foot. That only drives him on once his weight is well ahead of it)
    this.running = want; this.low = 0; this.pick();
    if (!want) this.low = clamp(this.now.h - b.pelvisY, 0, b.wish < RUN_FROM && !this.soft ? 0.45 : 0.2);     // (turning back at a run his knees are not that deep)
    B.phase = this.now.duty + B.s * (1 - this.now.duty);
    this.phase = frac(B.phase - (B.i ? 0.5 : 0)); A.phase = frac(B.phase + 0.5);
  }

  // A push ends when the leg is straight, whatever the clock says. Pushing on would only kick the hips backward.
  #spent(L) { return L.air > 0 || v1.copy(L.thigh.jointPos).sub(L.ankle).length() > LEG * LEAP.full; }

  // Pre-swing: the other foot has landed, so this heel peels off while the toes still push. The ankle
  // travels on a circle around the toes, which gives the leg a running start into the swing.
  #heelOff(L) {
    const yaw = yawOf(L.foot.q);
    L.state = 'toeoff'; L.u = 0; L.liftYaw = yaw;
    L.footFwd.set(sin(yaw), 0, cos(yaw));
    v2.set(0, 0, 1).applyQuaternion(L.foot.q); const th = L.peel0 = L.peel > 0 ? max(0, -asin(clamp(v2.y, -1, 1))) : 0;   // the heel may be up already
    L.toe.copy(L.ankle).addScaledVector(L.footFwd, TOE * cos(th) - ANKLE_H * sin(th)); L.toe.y = L.ankle.y - ANKLE_H * cos(th) - TOE * sin(th);
    const back = v1.copy(L.thigh.jointPos).sub(L.ankle).dot(this.b.fwd);
    L.peel = max(th, clamp(back / (this.running ? 0.36 : this.G.peelAt), 0.05, 1) * this.G.peel);
  }

  // (halt.js: jump pressed while he stops. The foot that has just come down in front of him throws him up, the other one swings through, exactly as in a jump out of a run)
  leapOff(L) {
    const { b, legs } = this, O = legs[1 - L.i]; this.running = true; this.low = 0; this.#liftOff(O);
    this.leap = { v: HALT.leapUp, armed: false }; b.speed = max(0, b.balance.vel.dot(b.fwd)); b.vDes.copy(b.fwd).multiplyScalar(b.speed); this.pick(); this.#clockTo(L.i, 1e-4);
  }
  letGo(L) { this.#liftOff(L); L.phase = this.now.duty; }          // (halt.js: the foot behind comes along now)

  #liftOff(L) {
    const P = L.path, G = this.G;
    if (L.state !== 'toeoff') { // straight from a flat foot (first step, running, emergency step)
      P.p.copy(L.ankle);
      P.v.copy(L.foot.w).cross(v2.copy(L.ankle).sub(L.foot.p)).add(L.foot.v).clampLength(0, 2.5);
      L.liftYaw = yawOf(L.foot.q);
    } else if (!this.running && G.fresh > 0) { // start the swing from where the foot really is, or the leg has to catch up with a jerk
      P.p.lerp(L.ankle, G.fresh); P.v.lerp(v1.copy(L.foot.w).cross(v2.copy(L.ankle).sub(L.foot.p)).add(L.foot.v).clampLength(0, 4), G.fresh);
    }
    P.a.set(0, 0, 0);
    if (this.leap && !this.leap.armed) { // the strong stride is over
      const vault = this.leap.vault; this.leap = null; this.flying = !vault; this.b.events.push({ type: 'jump' });
      this.pick(); this.phase = frac(this.now.duty + 1e-4 + (L.i ? 0.5 : 0));          // its length was special: set the clock to a normal lift-off
      if (vault) this.b.skills.vault.fly();
    }
    L.push = this.boost;
    L.state = 'swing'; L.s = 0; L.late = 0; L.aimed = L.again = false; L.look = 0; L.out = L.lead = L.scuff = L.caught = 0; L.fold = null; L.plain = this.running; L.front = SOLE.toe; L.landY = ANKLE_H; L.off = null;
    this.leftAt = this.b.pelvis.p.y;                                      // …and how high the hips were
    L.lift.copy(P.p); L.floorY = this.b.groundY;
    v2.set(0, 0, 1).applyQuaternion(L.foot.q);
    L.liftPitch = -asin(clamp(v2.y, -1, 1));
  }

  #touchDown(L) {
    const { b, G, bias } = this;
    if (this.hasty && this.boost < HALT.pushing) this.soft = this.hasty = false;    // let go in the first quick steps, the hard push has faded and a foot is down: from here on he may brake hard after all. (He used to roll on for 2 m after a short tap)
    this.launch.landed(); L.state = 'stance'; L.s = 0; L.air = 0; L.peel = 0; this.flying = this.fresh = false; L.ground = null;
    v2.set(0, 0, 1).applyQuaternion(L.foot.q); L.hit = -asin(clamp(v2.y, -1, 1)); L.down = 0;   // pitch at touch-down (− = heel first)
    // Landed low, or still much too slow and the foot hardly in front of him, after a turn, a shove or a stumble? First come up with quick steps. Bouncing off out of deep knees he flew too long, the foot came down too close under him, and he dived over it
    if (this.running) { const lead = v2.copy(L.ankle).sub(b.balance.com).dot(b.fwd) / max(1, b.balance.vel.dot(b.fwd)); this.dropped = clamp(max((this.tall - b.pelvisY - G.quickLow[0]) / G.quickLow[1], min((G.quickShort[0] - lead) / G.quickShort[1], (b.vDes.dot(b.fwd) - this.pace) / G.quickBehind - 1)), 0, 1) * (1 - min(1, this.boost)); this.wall = !!b.terrain.obstacleAhead(b, G.quickWall[0] + G.quickWall[1] * b.speed); } else this.dropped = this.wall = 0;    // …and a wall he can vault is met with quick steps, so that he can hit the right spot
    L.v0 = b.pelvis.v.y; L.vy0 = b.balance.vel.y; L.y0 = b.pelvisY;
    if (b.skills.vault.pending) b.skills.vault.approach(L);
    if (this.leap?.armed && this.running) { // this stance throws us up, unless the button came too late to get the foot out in front: then the next one does
      if (this.leap.late || v2.copy(L.ankle).sub(b.balance.com).dot(b.fwd) > LEAP.ahead * b.balance.vel.dot(b.fwd)) this.leap.armed = false; else this.leap.late = true;
    }
    // Running on evenly, the legs that swing through in the air pitch the chest forward by as much every time. He learns by how much, and takes off with that much spin the other way.
    // (Quick steps in between do not make him forget it: with the first long flight after a turn it is needed at once, or the chest dives)
    if (this.running) { const over = asin(v2.set(0, 1, 0).applyQuaternion(b.chest.q).dot(b.fwd)) - this.now.lean; this.tips = this.even && this.brisk < 0.5 ? clamp(this.tips + G.tipLearn * over, 0, G.tipMost) : this.tips; } else this.tips = 0;
    if (this.running) this.#timePush(L); else { this.quick = 1; this.short = 0; }
    this.ways.landed(L);
    b.onStep?.(L);
    if (!this.running && (this.launch.k > 0 || this.launch.rush > 0)) { this.sum.set(0, 0, 0); this.count = 0; }        // (setting off, being too slow and swaying is no mistake to learn from)
    // once per step: learn the steady speed error (in body axes, so it turns with us)
    if (this.count > 20 && this.ways.learns()) {
      const err = v2.copy(b.vDes).addScaledVector(this.sum, -1 / this.count);
      bias.x = clamp(bias.x + G.learn * clamp(1 - abs(b.headingRate), 0, 1) * err.dot(b.left), -0.2, 0.2);
      const e = err.dot(b.fwd), v = b.vDes.dot(b.fwd), steady = abs(b.speed - this.asked) < G.steady;   // half-way through speeding up or slowing down, being off is no mistake
      if (this.running) {
        if (b.speed < this.asked - G.steady) this.trim = 0;                       // slowing down: forget the shift that kept him fast, or he trips over it
        else if (steady && e > -G.trimWithin) this.trim = clamp(this.trim + this.now.learn * e * (e < 0 && this.trim > 0 ? G.unlearn : 1), -0.12, this.legs[0].did || this.legs[1].did ? G.foldTrim : 0.12);
      } else if (v > 0.4) { if (steady && abs(e) < WALK.learnWithin) this.gain = clamp(this.gain + G.learn * e / v, -0.3, G.gainMax); }   // moving: scale the command…
      else if (this.ending) bias.z = 0;                                                // …stopping, rolling on is no mistake either. Learning from it sent him backwards after nearly every stop
      else bias.z = clamp(bias.z + G.learn * e, -0.2, 0.2);                            // …on the spot: shift it
      this.sum.set(0, 0, 0); this.count = 0; this.asked = b.speed;
    }
  }

  // ── every tick: what should the legs do? ────────────────────────────────────
  drive() {
    if (this.b.halt.on) return this.#twoFeet();
    if (this.ways.stalk.on) return this.ways.stalk.drive();
    const { legs, now, b, G } = this, { rig, muscles } = b;
    const Tst = now.duty * 2 * now.step, Tsw = 2 * now.step - Tst;
    const down = legs.filter((L) => L.state !== 'swing' && L.air < 0.012);
    const acc = muscles.wantAcc.set(0, 0, 0);
    muscles.legInertia = G.legInertia;
    muscles.legShare = this.running && !down.length ? G.airLegs * smooth(this.landIn / G.airFade) : 0;

    if (!down.length) { acc.y = -g; this.hSmooth = b.pelvisY; this.hRate = b.pelvis.v.y; } // airborne: nothing to push on
    else if (this.running) this.#bounce(acc, down[0], Tst);
    else { this.#rollOver(acc, down); this.#carry(acc, Tsw); }

    // offer the soles that really touch the floor to the muscles
    muscles.contacts.length = 0;
    for (const L of legs) {
      const planted = L.state === 'stance' && L.air < 0.012;
      L.floating = L.state === 'stance' && !planted; // "standing" on thin air: reach back down, do not push
      for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = planted;
      if (planted) this.#plant(L, legs[1 - L.i]);
      else {
        rig.setTone(L.foot, 0, 0.5); rig.setTone(L.thigh, 0, 1);
        for (const c of L.sole) {
          if (L.state !== 'toeoff' || c.sz < 0) { c.f.set(0, 0, 0); c.w = 0; continue; }
          c.p.copy(L.toe).addScaledVector(b.left, c.sx * SOLE.half);       // only the toes still push…
          c.load = 1 - smooth(this.running ? L.u : (L.u - G.toesHold) / (1 - G.toesHold)); muscles.contacts.push(c);              // …and fade out before lift-off
        }
      }
    }
    for (const L of legs) {
      if (L.state === 'toeoff') this.#peel(L);
      else if (L.state === 'swing') this.#swing(L, Tsw, Tst);
      else if (L.floating) this.#reachDown(L);
    }
  }

  // Standing still on both feet: keep the centre of mass over the middle of the soles, or, relaxed, more over one of them.
  stand(shift = 0, sink = null) {
    if (this.b.pivot.on) return this.#turnRound();
    if (this.ways.stalk.resting()) return;                       // at rest after a sneak (stalk.js)
    const { legs, b } = this, { muscles, balance } = b, { com, vel } = balance, { rest } = b, step = rest.step;
    // relaxed (k): the weight wanders from leg to leg, and the balance point drifts a little. The muscles are told how fast it should move, or they brake every shift
    const R = legs[this.lead > 0 ? 1 : 0], F = legs[1 - R.i];
    // about to let himself drop into a crouch, but not quite still yet: his weight goes onto the front foot meanwhile, for the other one is about to leave
    const soon = this.soon = this.apart > 0 && !step && this.#roomToDrop(R); this.stalled = soon ? this.stalled + dt : 0;
    const k = rest.k, w = soon ? 0.5 + F.side * CROUCH.onFront : lerp(0.5, rest.weight, k), t = rest.time, foot = (L) => (L.state === 'swing' ? L.lift : L.ankle), span = v2.copy(foot(legs[0])).sub(foot(legs[1]));
    const mid = v1.copy(foot(legs[1])).addScaledVector(span, w).addScaledVector(b.fwd, lerp(0.045, STAND.middle, k) + shift + k * STAND.sway * sin(t * 0.9)).addScaledVector(b.left, k * STAND.sway * sin(t * 0.63 + 1));
    // only just stopped: a few centimetres short of the middle will do for now, he settles into it at leisure. Hurrying on to the middle looks as if he could not stop
    if (b.crouch > 0) this.settle = 0;
    if (this.settle > 0) { mid.addScaledVector(b.fwd, -clamp(v3.copy(mid).sub(com).dot(b.fwd), 0, STAND.short) * smooth(this.settle)); this.settle -= dt / STAND.settle; }
    for (const L of legs) if (L.front >= SOLE.toe) L.front = this.settle > 0 ? STAND.toes : SOLE.toe;           // (stopping he uses his toes to the very tip)
    const acc = muscles.wantAcc; let goX = k * rest.rate * span.x, goZ = k * rest.rate * span.z;
    // Down in a crouch he rests on the front foot and the toes of the other one. The rear heel comes up once his weight has settled over them, and stays up
    // (while he waits until he is still, his weight goes back a little. The rear foot is about to go back: with his weight ahead of the front ankle he would end up falling over that foot)
    if (soon) mid.addScaledVector(b.fwd, -CROUCH.leanBack);
    if (soon && (v2.copy(balance.icp).sub(F.ankle).dot(b.fwd) < CROUCH.behind || this.stalled > CROUCH.patience) && legs.every((L) => L.touch) && balance.margin > 0.02 && vel.length() < CROUCH.still && vel.dot(b.left) * R.side < CROUCH.tipping) { rest.step = R; this.dropped = CROUCH.settle; this.#lift(R); return this.stand(shift, sink); }
    const getDown = step?.state === 'swing' && (this.apart > 0 || step.deep);
    if (getDown || this.apart > 0 && !soon && abs(this.uneven()) < CROUCH.near) {
      const ball = getDown ? v2.copy(step.target).addScaledVector(b.fwd, TOE) : v2.set(0, -ANKLE_H, RUN.toeEdge).applyQuaternion(R.foot.q).add(R.ankle);
      mid.copy(F.ankle).addScaledVector(b.fwd, 0.03).lerp(ball, 1 - CROUCH.over);
      this.down = !getDown && (this.down || hypot(balance.icp.x - mid.x, balance.icp.z - mid.z) < CROUCH.steady);
      muscles.weights.Mtilt = CROUCH.tilt;                                 // on so narrow a base, keeping his feet matters more than a straight back
    } else this.down = false;
    // Leaving a staggered crouch: first the weight goes onto the front foot, then the rear one is free to come along
    if (this.waits > 0) mid.copy(F.ankle).addScaledVector(b.fwd, b.wish > 0.05 ? CROUCH.goOver : 0.03).addScaledVector(b.left, -F.side * CROUCH.goIn);
    // About to get down: one foot has to go in front, so lean over the other one first. Once he is falling to that side, the first foot is free to go
    this.stepOut = false;
    if (this.apart > 0 && !getDown && !soon && abs(this.uneven()) >= CROUCH.near) {
      const S = legs[this.uneven() > 0 ? 1 : 0], far = v2.copy(S.ankle).sub(mid).dot(b.left);
      mid.addScaledVector(b.left, far).addScaledVector(b.fwd, S.side === this.lead ? 0 : CROUCH.ahead); this.stepOut = v2.copy(balance.icp).sub(S.ankle).dot(b.left) * -S.side < CROUCH.shift && (S.side === this.lead || v2.dot(b.fwd) > CROUCH.over1);   // (with his weight on the heel he would drop back behind the foot he stands on)
    }
    const act = b.actions.stance;                                          // an action says where his weight goes, how fast and how high the hips are
    if (act) { mid.copy(act.mid); goX = act.v.x * balance.omega / 9; goZ = act.v.z * balance.omega / 9; this.stepOut = false; muscles.legInertia = 0; muscles.weights.Myaw = ACT.yaw[b.actions.air ? 1 : 0]; muscles.weights.Mtilt = b.actions.air ? ACT.tiltOne : ACT.tilt; }
    acc.set(22 * (mid.x - com.x) + 9 * (goX - vel.x), 0, 22 * (mid.z - com.z) + 9 * (goZ - vel.z)); if (act) acc.sub(act.off);
    if (this.waits > 0 && this.ways.low) this.ways.leanOver(acc, R, F);
    // …and brake just hard enough. Up on the toes of the front foot he brakes harder, but on one foot he falls sideways
    if (this.settle > 0 && !act) { const v = vel.dot(b.fwd), over = -(balance.omega * max(0, v) + STAND.brake + 2 * clamp(1 - v / 0.4, 0, 1)) - acc.dot(b.fwd); if (over > 0) acc.addScaledVector(b.fwd, over); }
    if (this.apart > 0) acc.clampLength(0, CROUCH.glide);                  // one foot in front of the other is a narrow stand: shift the weight gently, or the hips are thrown round
    // one foot lower than the other (sideways on a stair or a ramp)? Bend the upper knee until the lower foot stands too, or it hangs in the air and he tips over that way
    let low = 0; for (const L of legs) { const d = b.groundY - b.terrain.height(L.ankle.x, L.ankle.z, L.ankle.y + 0.05, b.groundY); if (L !== step && d > 0.015 && d < 0.25) low = max(low, d); }
    this.level = !low;
    // a flat foot bends only so far under a deep knee: go all the way down only as the rear heel comes up
    const deep = this.apart > 0 && !getDown ? CROUCH.wait * (1 - clamp(R.peel / CROUCH.heel, 0, 1)) * b.crouch : 0;
    const tall = lerp(WALK.stand, STAND.h, k);
    let h = sink ?? lerp(tall, this.now.h, b.crouch) + deep;
    if (soon) h = STAND.h;                                                 // (not quite still yet: first come to rest, then down in one go)
    this.falls = this.apart > 0 && !soon && b.pelvisY > CROUCH.h; if (this.falls) h = CROUCH.h + deep;             // on the way down he simply lets himself drop, and the legs catch him at the bottom
    for (const L of legs) if (L !== step && (!(b.rough > 0) || !low)) { v3.copy(L.thigh.jointPos).sub(L.ankle); h = min(h, sqrt((LEG * STAND.leg) ** 2 - min(0.3, v3.x * v3.x + v3.z * v3.z)) + ANKLE_H + HIP_DROP); }   // feet apart: come down until both legs reach the floor
    if (act) acc.y = clamp(act.ha + WALK.heightKp * (min(act.h, h + 1) - b.pelvisY) + WALK.heightKd * (act.hv - b.pelvis.v.y), -6, 6); else this.#followHeight(acc, min(h, tall - max(0, this.low)) - low);                    // (just stopped out of a run he is still deep in his knees: come up gently. Shooting up took the weight off his feet, and he had to step again)
    muscles.contacts.length = 0;
    if (step) this.#easyStep(step, legs[1 - step.i]);
    for (const L of legs) {
      if (act && L === b.actions.air) { for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = false; rig0(b, L); for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; } b.actions.swing(L); continue; }
      if (L === rest.step && L.state === 'swing') { for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = false; continue; }
      L.state = 'stance'; L.floating = L.air > 0.012;
      for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = !L.floating;
      if (L.floating) { for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; } rig0(b, L); this.#reachDown(L); } else this.#plant(L, null);
    }
    if (act) b.actions.kneel();
  }

  // One unhurried step out of a stand: weight onto the other leg first, then this foot goes where a relaxed foot belongs.
  // (A step of the walking clock is made for catching himself. It stomps, and it needs two more to come to rest.)
  #lift(L) { // (back and turned out: the other one points ahead already)
    const P = L.path; L.state = 'swing'; L.s = 0; L.floating = false; L.lift.copy(L.ankle); P.p.copy(L.ankle); P.v.set(0, 0, 0); P.a.set(0, 0, 0); L.liftYaw = yawOf(L.foot.q); L.lead = -1; L.out = STAND.out[1]; L.deep = false;
  }

  // Getting down with his feet too close together? A person lets himself drop, and while hardly any weight is on his feet, the one behind slips back.
  // Shifting the weight first and then stepping takes a second. Only from high up, with a level floor behind him
  #roomToDrop(R) {
    const { b } = this, O = this.legs[1 - R.i], gap = this.uneven() * this.lead;
    if (gap < CROUCH.short || b.mode !== 'stand' || b.pelvisY < CROUCH.dropFrom || b.rough > 0 || O.state === 'swing') return false;
    v5.copy(O.ankle).addScaledVector(b.fwd, -this.apart).addScaledVector(b.left, R.side * CROUCH.wide);
    return abs(b.terrain.height(v5.x, v5.z, b.groundY + 0.3, b.groundY - 1) - b.groundY) < 0.02;
  }

  #easyStep(L, O) {
    const { b } = this, { rest } = b, P = L.path, side = v4.copy(b.balance.icp).sub(O.ankle).dot(b.left) * L.side;    // how far his weight still is on this foot's side (m)
    if (L.state !== 'swing') {
      if (side > STAND.lift && rest.stepTime < 1.2) return;
      this.#lift(L);
    }
    // …or into a crouch: quicker, further back, and onto the toes. Once begun it is finished, even if he is told to come up again: half-way there is nothing to stand on
    const down = this.apart > 0 || L.deep, far = CROUCH.apart + min(0, v5.copy(L.lift).sub(O.ankle).dot(b.fwd)), time = down ? CROUCH.stepTime + CROUCH.farTime * max(0, far - 0.2) : STAND.stepTime;
    const back = down ? clamp(CROUCH.further - 2 * v5.copy(b.balance.icp).sub(O.ankle).dot(b.fwd), CROUCH.least, CROUCH.apart) : STAND.easy, tip = down ? CROUCH.heel * CROUCH.land : 0;
    if (down && !L.deep) { L.deep = true; L.s = min(L.s, 0.1); L.lift.copy(L.ankle); this.dropped = CROUCH.settle; }                 // the easy step turns into this one: it has further to go
    L.s += dt / time;
    if (L.s > (down ? 0.75 : 0.8) && L.touch) { L.state = 'stance'; L.s = 0; L.ground = null; L.hit = 0; L.down = 1; L.peel = tip; this.down = this.apart > 0; rest.step = null; return; }
    rig0(b, L); for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; }
    // (dropping, there is no time to shift his weight: so the foot goes to where his weight is in the middle between the two)
    const wide = down ? clamp(CROUCH.even * v5.copy(b.balance.icp).sub(O.ankle).dot(b.left) * L.side + CROUCH.room, CROUCH.wide, CROUCH.widest) : STAND.wide;
    L.target.copy(O.ankle).addScaledVector(b.left, L.side * wide).addScaledVector(b.fwd, -back);
    L.target.y = b.terrain.height(L.target.x, L.target.z, b.groundY + 0.1, b.groundY) + ANKLE_H * cos(tip) + TOE * sin(tip);
    const T = max(((down ? 0.85 : 1) - L.s) * time, 0.05), up = (0.45 - L.s) * time;
    glide(P.p, P.v, P.a, L.target, 0, T, dt, 'x', down ? 60 : 30); glide(P.p, P.v, P.a, L.target, 0, T, dt, 'z', down ? 60 : 30);
    v4.copy(L.target); if (up > 0.04) { v4.y += down ? CROUCH.clear : STAND.clear; glide(P.p, P.v, P.a, v4, 0, up, dt, 'y', 40); } else { v4.y -= 0.02 + max(0, L.s - 1) * 0.3; glide(P.p, P.v, P.a, v4, -0.1, T, dt, 'y', 40); }
    this.aimLeg(L);
    const F = b.muscles.targets[L.foot.i], pitch = 0.25 * sin(PI * clamp(L.s * 1.6, 0, 1)) + tip * smooth(L.s / 0.7);                                 // the toes leave last
    F.q.setFromAxisAngle(UP, L.liftYaw + wrap(b.heading + L.side * L.out - L.liftYaw) * smooth(L.s / 0.8)).multiply(q1.setFromAxisAngle(X, pitch)); F.w.set(0, 0, 0); F.kp = 900; F.kd = 60;
  }

  // Coming to a stop out of a run on both feet. halt.js has the plan: one foot stands, the other one closes up beside it
  #twoFeet() {
    const { b, legs } = this, { muscles, halt } = b;
    if (!halt.tick()) return b.mode === 'stand' ? this.stand() : this.drive();       // he stands, or walks on
    const { N } = halt, W = muscles.weights; W.Fh = 1; W.Mtilt = HALT.tilt; W.Myaw = 1.8; muscles.legInertia = 1; muscles.legShare = 0;
    this.want.copy(halt.press); muscles.wantAcc.copy(halt.acc); this.hSmooth = b.pelvisY; this.hRate = b.pelvis.v.y;
    muscles.contacts.length = 0;
    for (const L of legs) {
      const up = L.state === 'swing'; if (!up) { L.state = 'stance'; L.floating = L.air > 0.012; }
      for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = !up && !L.floating;
      if (!up && !L.floating) { this.#plant(L, null); continue; }
      rig0(b, L); for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; }
      if (up) this.#closeUp(N); else this.#reachDown(L);
    }
  }

  #closeUp(L) {
    const { b } = this, { halt } = b, P = L.path;
    L.s += dt / halt.swing;
    if (L.s > 0.55 && L.touch && L.force > 20 && this.#toesFirst(L) < 0.5 && (L.s > 1.3 || this.#sweeps(L) < WALK.landSlow)) { this.#touchDown(L); return; }
    const t = max(0.03, (1 - L.s) * halt.swing);
    L.target.copy(halt.spot); L.landY = ANKLE_H; L.target.y = b.groundY + ANKLE_H; L.aimed = true;
    glide(P.p, P.v, P.a, L.target, 0, t, dt, 'x', 100); glide(P.p, P.v, P.a, L.target, 0, t, dt, 'z', 100);
    v4.copy(L.target); const up = (0.5 - L.s) * halt.swing;                    // over the floor first, then down: dragged along it he stands on it before it is there
    if (up > 0.02 && P.p.y < v4.y + HALT.clear + 0.05) { v4.y += HALT.clear; glide(P.p, P.v, P.a, v4, 0, up, dt, 'y', 150); }
    else { if (L.s > 1) v4.y -= 0.02 + (L.s - 1) * 0.2; glide(P.p, P.v, P.a, v4, -0.3, t, dt, 'y', 120); }
    this.aimLeg(L); this.#turnFoot(L, lerp(L.liftPitch, 0, smooth(L.s / 0.5)), t, 0);
  }

  // Turning round on the spot. pivot.js has the plan, the legs do it: one foot carries him, the other swings round it.
  #turnRound() {
    const { legs, b } = this, { muscles, balance, pivot } = b, { com, omega } = balance, N = pivot.N;
    const press = pivot.tick(); if (!pivot.on) return this.drive();          // off he goes
    const W = muscles.weights; W.Myaw = 1; W.Mtilt = TURN.tilt; muscles.legInertia = 0; this.down = this.stepOut = false;
    this.want.copy(press);
    const acc = muscles.wantAcc.set(com.x - press.x, 0, com.z - press.z).multiplyScalar(omega * omega).clampLength(0, 5);
    let h = STAND.h - max(0, this.low);                                      // (still deep in his knees from a stop? Up gently, also while he turns: shooting up took the weight off his feet)
    for (const L of legs) if (L.state !== 'swing') { v3.copy(L.thigh.jointPos).sub(L.ankle); h = min(h, sqrt((LEG * STAND.leg) ** 2 - min(0.3, v3.x * v3.x + v3.z * v3.z)) + ANKLE_H + HIP_DROP); }
    this.#followHeight(acc, h);
    muscles.contacts.length = 0;
    if (N.state !== 'swing' && pivot.free) this.#swingRound(N);
    for (const L of legs) {
      const up = L.state === 'swing'; if (!up) { L.state = 'stance'; L.floating = L.air > 0.012; }
      for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = !up && !L.floating;
      if (up) this.#swingRound(L); else if (L.floating) { for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; } rig0(b, L); this.#reachDown(L); } else this.#plant(L, null);
    }
  }

  // The path of that foot, seen from the standing one: round it at a distance, never through it
  #swingRound(L) {
    const { b } = this, { pivot } = b, S = pivot.S, P = L.path, T = pivot.step;
    if (L.state !== 'swing') {
      L.state = 'swing'; L.s = 0; L.floating = false; L.lift.copy(L.ankle); P.p.copy(L.ankle); P.v.set(0, 0, 0); P.a.set(0, 0, 0); L.liftYaw = L.yaw = yawOf(L.foot.q); L.landY = ANKLE_H;
      const x = L.ankle.x - S.ankle.x, z = L.ankle.z - S.ankle.z; L.arc = { p: { x: atan2(x, z), y: hypot(x, z) }, v: { x: 0, y: 0 }, a: { x: 0, y: 0 } };
      return;
    }
    L.s += dt / T;
    if (L.s > 0.75 && L.touch && !(L.s < 1 && pivot.turning(L))) { L.state = 'stance'; L.s = 0; L.ground = null; L.hit = 0; L.down = 1; L.peel = 0; pivot.landed(L); return; }
    rig0(b, L); for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; }
    const o = L.arc, x = pivot.spot.x - S.ankle.x, z = pivot.spot.z - S.ankle.z, t = max((0.92 - L.s) * T, 0.05), up = (0.4 - L.s) * T;
    L.target.copy(pivot.spot); L.target.y = b.terrain.height(L.target.x, L.target.z, b.groundY + 0.1, b.groundY) + ANKLE_H;
    glide(o.p, o.v, o.a, v4.set(o.p.x + wrap(atan2(x, z) - o.p.x), hypot(x, z), 0), 0, t, dt, 'x', 150); glide(o.p, o.v, o.a, v4, 0, t, dt, 'y', 40);
    const s = sin(o.p.x), c = cos(o.p.x), R = o.p.y;
    P.p.x = S.ankle.x + s * R; P.p.z = S.ankle.z + c * R; P.v.x = s * o.v.y + c * R * o.v.x; P.v.z = c * o.v.y - s * R * o.v.x;
    v4.copy(L.target); if (up > 0.04) { v4.y += TURN.clear; glide(P.p, P.v, P.a, v4, 0, up, dt, 'y', 40); } else { v4.y -= 0.015 + max(0, L.s - 1) * 0.3; glide(P.p, P.v, P.a, v4, -0.1, t, dt, 'y', 40); }
    // the foot turns while it is in the air, the knee goes with it as far as the hip allows
    const was = L.yaw, k = smooth(L.s / (T > TURN.step + 0.02 ? 0.74 : 0.85)), face = L.liftYaw + wrap(pivot.yaw - L.liftYaw) * k; L.yaw = face;
    const hips = yawOf(b.pelvis.q), knee = hips + clamp(wrap(face - hips), -0.7, 0.7);
    this.aimLeg(L, v6.set(sin(knee), 0, cos(knee)));
    const F = b.muscles.targets[L.foot.i], pitch = 0.2 * sin(PI * clamp(L.s * 1.6, 0, 1));
    F.q.setFromAxisAngle(UP, face).multiply(q1.setFromAxisAngle(X, pitch)); F.w.set(0, clamp((face - was) / dt, -9, 9), 0); F.kp = 900; F.kd = 60;
  }

  #plant(L, other) {
    const { now, b, G } = this, { rig, muscles } = b;
    const load = this.running || other?.state !== 'toeoff' ? 1 : smooth(0.1 + 0.9 * other.u);
    for (const c of L.sole) { c.load = load; muscles.contacts.push(c); }
    // At rest in a crouch the foot remembers which way it points. Aiming at where it points NOW let it creep round by 30° in five seconds, until he had to step
    L.points = !other && this.apart > 0 ? L.points ?? yawOf(L.foot.q) : null;
    q1.setFromAxisAngle(UP, L.points ?? yawOf(L.foot.q));
    const T = muscles.targets[L.foot.i]; T.tip = 0;
    // On a ramp "flat" means lying on the ramp. Held level there, the ankles pushed him down the slope and he could not stand still
    if (!this.running) { L.ground ??= b.terrain.tilt(L, {}); if (L.ground.pitch || L.ground.roll) q1.multiply(q2.setFromAxisAngle(X, L.ground.pitch)).multiply(q2.setFromAxisAngle(Z, L.ground.roll)); }
    if (this.running) { // the heel leaves the ground well before the toes do
      const jump = this.leap && !this.leap.armed, from = jump ? 0.35 : G.heelFrom, span = jump ? 0.5 : 1 - from, heel = jump ? LEAP.heel : G.heel;  // (sooner and higher in a jump: the calf adds the last bit of push)
      const u = L.phase / now.duty, off = smooth((u - from + 0.05) / G.heelTime), was = L.peel;
      if (off > 0) {
        T.pivot.set(0, -ANKLE_H, G.toeEdge).applyQuaternion(L.foot.q).add(L.ankle);                     // the edge the foot tips over
        // on time, and in any case before the leg runs out of length
        L.peel = clamp(max(heel * smooth((u - from) / span), this.#heelNeed(L, T.pivot, G.toeEdge, G.legMax)), 0, 1.1);
        q1.multiply(q2.setFromAxisAngle(X, L.peel));
        T.q.copy(q1); T.w.copy(b.left).multiplyScalar(clamp((L.peel - was) / dt, -12, 12)); T.kp = G.heelKp; T.kd = G.heelKd; T.cap = 400; T.tip = off;
        for (const c of L.sole) {
          if (c.sz < 0) c.load = max(0.001, 1 - off);
          else c.p.set(c.sx * SOLE.half, -ANKLE_H, lerp(SOLE.toe, G.toeEdge, off)).applyQuaternion(L.foot.q).add(L.ankle);
        }
      } else L.peel = 0;
    }
    else this.#heelEarly(L, other);
    // hip and foot fix where the knee CAN be; this spring picks "pointing forward" out of that circle
    const face = other ? b.heading : yawOf(b.pelvis.q);                   // (standing, the knees go with the hips. Held towards the heading they wound him up like a spring)
    v1.set(sin(face), 0, cos(face)).add(v2.set(0, 0, 1).applyQuaternion(L.foot.q).setY(0));
    twoBone(L.thigh.jointPos, L.ankle, v1, THIGH, SHIN, L.ik); const act = b.actions.stance, deep = act ? 1 : b.crouch;   // (an action moves his weight about: these springs are not in the plan, and stiff ones push him off his balance)
    rig.holdSwivel(L.thigh, L.ik.upper, v2.copy(L.ankle).sub(L.thigh.jointPos).normalize(), act && L.peel > 0.5 ? 0 : lerp(140, CROUCH.knee[0], deep), lerp(6, CROUCH.knee[1], deep));   // (a leg bent this deep turns the hips along with its knee, so hold it loosely)
    // (a deep crouch: the foot helps to keep the knee over it. The hip alone would turn the hips instead)
    rig.holdWorld(L.foot, q1, act ? lerp(lerp(ANKLE.stiffness, ACT.ankle[0], act.soft), CROUCH.foot, smooth((L.peel - 0.2) / 0.4)) : L.points === null ? ANKLE.stiffness : CROUCH.foot, act ? ACT.ankle[1] : ANKLE.damping, b.crouch > 0 ? q2.copy(L.shin.q).slerp(q3.copy(L.ik.upper).multiply(q4.setFromAxisAngle(X, L.ik.angle)), L.points === null ? 0 : CROUCH.kneeFoot * b.crouch) : null);            // glue the sole flat with an implicit spring
  }

  // How far must the heel come up (rad) so that a leg of length `most` still reaches from the hip to a foot that stands on its toes?
  #heelNeed(L, pivot, toe, most) {
    const d = v1.copy(L.thigh.jointPos).sub(pivot), up = d.y, ahead = d.dot(this.b.fwd), D2 = up * up + ahead * ahead, R2 = toe ** 2 + ANKLE_H ** 2, R = sqrt(R2);
    return PI - atan2(ANKLE_H, toe) - atan2(up, ahead) - acos(clamp((R2 + D2 - most ** 2) / (2 * R * sqrt(D2)), -1, 1));
  }

  // Deep in a crouch the shin leans so far forward that a flat foot would need more ankle than there is. Lift the heel by what is missing
  #stiffAnkle(L) { return clamp(asin(clamp(v2.set(0, 1, 0).applyQuaternion(L.shin.q).dot(this.b.fwd), -1, 1)) - CROUCH.ankle, 0, 0.8); }

  // Walking: the heel comes up BEFORE the other foot lands, as soon as the hips are well past this foot. The leg grows longer
  // by it, so the hips need not dip into the next step, and the calf pushes. It follows the hips, not the clock: no hips ahead, no heel.
  #heelEarly(L, other) {
    const { b, G } = this, was = L.peel;
    const back = v1.copy(L.thigh.jointPos).sub(L.ankle).dot(b.fwd), aside = v1.dot(b.left);
    const rest = !other && this.down && L.side !== this.lead ? CROUCH.heel * b.crouch * clamp((CROUCH.heelFrom - b.pelvisY) / 0.16, 0, 1) * clamp((abs(this.ahead()) - CROUCH.heelApart) / 0.1, 0, 1) : 0;      // resting in a crouch: up on the toes of the rear foot, as far as the hips have come down. Any sooner and the straight leg drags the foot forward. And only if that foot is well behind: up on its toes right under him it leaves nothing to stand on behind his weight
    // Pushing off, his weight is soon so far ahead that the leg is straight. Then the heel has to come up, or the flat foot pulls his hips down
    const drives = (this.launch.on || this.launch.rush > 0) && back > 0.1 ? clamp(this.#heelNeed(L, v6.set(0, -ANKLE_H, SOLE.toe).applyQuaternion(L.foot.q).add(L.ankle), SOLE.toe, sqrt(START.leg ** 2 - min(0.3, aside * aside))), 0, 1) : 0;      // (a foot out to the side uses up leg too)
    const goal = drives > 0 ? drives : b.actions.stance ? max(b.actions.heel[L.i], this.#stiffAnkle(L)) : rest > 0 ? rest : !other && this.apart > 0 ? this.#stiffAnkle(L) : other?.state !== 'swing' ? 0 : b.crouch > 0.5 ? max(other.s > CROUCH.walkFrom ? CROUCH.walkHeel * smooth((back + 0.04) / 0.22) : 0, this.#stiffAnkle(L)) : other.s > 0.5 && !b.crouch ? G.heelUp * min(1, b.speed / G.heelFull) * smooth((back - G.heelFrom) / G.heelSpan) : 0;
    L.peel = max(0, was + clamp(goal - was, -4 * dt, (rest ? CROUCH.heelRate : 6) * dt));
    if (L.peel < 1e-3) { // flat on the floor, or still rolling down from the heel: the toes come down softly instead of slapping
      L.peel = 0; L.down = min(1, L.down + dt / G.footDown);
      const hit = L.hit - L.ground.pitch; if (this.ways.toeFirst(L, hit, q1)) return;
      if (L.down < 1 && hit < 0) { q1.multiply(q2.setFromAxisAngle(X, hit * (1 - smooth(L.down)))); for (const c of L.sole) if (c.sz > 0) c.load *= max(0.02, smooth(L.down)); }
      return;
    }
    const off = smooth(L.peel / 0.06), T = b.muscles.targets[L.foot.i];
    q1.multiply(q2.setFromAxisAngle(X, L.peel));
    if (G.heelDrive > 0) { // tell the muscles that the foot is MEANT to turn over its toes, and how fast. The soft ankle spring alone was pressed flat again by his weight
      T.pivot.set(0, -ANKLE_H, SOLE.toe).applyQuaternion(L.foot.q).add(L.ankle);
      T.q.copy(q1); T.w.copy(b.left).multiplyScalar((L.peel - was) / dt); T.kp = G.heelKp; T.kd = G.heelKd; T.cap = 400; T.tip = off * G.heelDrive;
    }
    for (const c of L.sole) {
      if (c.sz < 0) c.load = max(0.001, c.load * (1 - off));
      else c.p.set(c.sx * SOLE.half, -ANKLE_H, lerp(SOLE.toe, RUN.toeEdge, b.crouch > 0 ? clamp(L.peel * 2.5, 0, 1) : 0)).applyQuaternion(L.foot.q).add(L.ankle);
    }
  }

  // Walking = rolling over a planted foot like an inverted pendulum, once per step.
  // Work out where ξ should be when the next foot takes over, and which pressure point under the
  // current foot (`want`) steers it there. What the foot cannot fix, the next foothold will.
  #rollOver(acc, down) {
    const { now, legs, G, b } = this, { com, omega, icp } = b.balance;
    const T = now.step, Tds = (2 * now.duty - 1) * T, E = exp(omega * T), W = this.stepWidth;
    let S = down[0];                                                      // S = the foot we roll over
    if (down.length === 2) S = legs[0].phase < legs[1].phase ? legs[0] : legs[1];
    const N = legs[1 - S.i];                                              // N = the one that steps next
    const p0 = v1.copy(S.ankle).addScaledVector(b.fwd, G.copFwd); p0.y = b.groundY;
    const left = this.swapIn = (max(0, 0.5 - S.phase) * 2 * T + Tds * 0.5) / max(1, this.rate);
    // ξ at the hand-over, for a steady walk at the wanted velocity
    const end = v2.copy(p0).addScaledVector(this.vCmd, T + T / (E - 1)).addScaledVector(b.left, N.side * (W - W / (1 + E)));
    this.ways.inReach(end, S, E);
    if (this.apart > 0) end.addScaledVector(b.fwd, this.lead * N.side * this.apart * 0.5);          // getting down: fall gently towards the foot that goes in front
    const e = max(1.35, exp(omega * left));
    const want = this.want.copy(end).addScaledVector(icp, -e).multiplyScalar(1 / (1 - e));
    const d = v3.copy(want).sub(S.ankle);
    want.copy(S.ankle).addScaledVector(b.fwd, clamp(d.dot(b.fwd), lerp(G.copBack, G.goBack, max(this.eager, this.ways.heels(), this.apart > 0 ? 1 : 0)), min(this.ending ? G.stopFront : G.copFront, S.front))).addScaledVector(b.left, clamp(d.dot(b.left), -G.copSide, G.copSide));
    if (G.roll > 0) { // relaxed: the pressure rolls from heel to toe by itself, and steers only a little. The next foothold looks after the speed
      const at = lerp(G.rollFrom, G.rollTo, clamp(S.phase * 2, 0, 1)), pace = (G.rollTo - G.rollFrom) / T * max(1, this.rate) + 1e-6, lag = pace / omega;
      const free = at + pace * left + lag + (v3.copy(icp).sub(S.ankle).dot(b.fwd) - at - lag) * exp(omega * left);     // where ξ gets to with that alone
      const steer = clamp((v3.copy(end).sub(S.ankle).dot(b.fwd) - free) / (1 - e), -G.steer, G.steer);
      want.addScaledVector(b.fwd, G.roll * (clamp(at + steer, -SOLE.heel, S.front) - v3.copy(want).sub(S.ankle).dot(b.fwd)));
    }
    if (N.state !== 'swing') {
      // Both feet down: the pressure may sit anywhere between the old toes and the new sole, by far the
      // best moment to steer ξ. Aim for where a steady walk would have it when the old foot lifts.
      const u = N.state === 'toeoff' ? N.u : 0.3, ed = exp(omega * max(0.09, (1 - u) * Tds));
      const p = v4.copy(end).sub(p0).multiplyScalar(exp(-omega * (T - Tds * 0.5))).add(p0).addScaledVector(icp, -ed).multiplyScalar(1 / (1 - ed));
      const old = v5.copy(N.state === 'toeoff' ? N.toe : N.ankle); old.y = b.groundY;
      if (N.state !== 'toeoff') old.addScaledVector(b.fwd, G.copFwd);
      const span = v6.copy(p0).sub(old);
      const k = clamp(this.ways.share(p.sub(old), span) ?? p.dot(span) / max(1e-4, span.lengthSq()), smooth((u - 0.25) / 0.75), 1);
      if (k < 1) want.copy(old).addScaledVector(span, k);
    }
    if (this.setOff) { // both soles down: press where it throws him forward AND just inside the front foot. Pushing off the back foot alone threw him past it, sideways
      const R = this.setOff, F = legs[1 - R.i], ahead = v3.copy(icp).sub(F.ankle).dot(b.fwd), aside = v3.dot(b.left), span = v4.copy(F.ankle).sub(R.ankle), wide = span.dot(b.left);
      const k = clamp((aside - STAND.pushAside * (R.side * 0.03 - aside) + wide) / (abs(wide) > 0.05 ? wide : 1), 0, 1), back = ahead - 3 * (STAND.over + 0.05 - ahead);     // k: 0 = back foot, 1 = front foot
      want.copy(R.ankle).addScaledVector(span, k).addScaledVector(b.fwd, G.goBack); want.addScaledVector(b.fwd, clamp(back - v3.copy(want).sub(F.ankle).dot(b.fwd), 0, SOLE.toe));
    }
    const Q = this.launch;
    if (Q.on) { // off he goes: under whichever sole he presses, he presses with the heel
      const k = N.state === 'swing' ? 1 : clamp(v3.copy(want).sub(N.ankle).dot(b.left) / (v4.copy(S.ankle).sub(N.ankle).dot(b.left) || 1), 0, 1);
      const at = lerp(N.ankle.dot(b.fwd), S.ankle.dot(b.fwd), k) + START.heel;
      // …but a walk starts gently: no further back than the push he may have
      const gentle = min(com.dot(b.fwd) - lerp(Q.steps ? START.most[0] : START.firstMost, START.most[1], Q.hard) / (omega * omega), S.ankle.dot(b.fwd) + 0.1); want.addScaledVector(b.fwd, max(at, gentle) - want.dot(b.fwd));
    }
    this.ways.press(want);
    want.y = b.groundY;
    acc.set(com.x - want.x, 0, com.z - want.z).multiplyScalar(omega * omega).clampLength(0, 6); // pendulum law
    // A leg that is thrown forward tips him backwards, and that lets the standing foot push harder than the pendulum knows. So ask for the push he wants
    if (Q.on) { const more = Q.push - acc.dot(b.fwd); if (more > 0) acc.addScaledVector(b.fwd, more); }
  }

  // Walking height: the hips ride a shallow arc, lowest while both feet are down, highest over a straight leg.
  #carry(acc, Tsw) {
    const { now, b, G } = this;
    const len = (this.launch.on ? min(b.speed, max(0, b.balance.vel.dot(b.fwd)) + 0.3) : b.speed) * now.step, reach = sqrt(LEG * LEG * 0.984 - (len * 0.42) ** 2) + ANKLE_H + HIP_DROP + 0.015;
    let h = lerp(min(now.h, reach), now.h, sin(PI * frac(this.phase * 2 - (now.duty * 2 - 1) * 0.5 + G.riseLead / now.step)) ** 2);
    for (const L of this.legs) if (L.state === 'stance' && G.sag) { // a leg that leans far out reaches less high: come down with it, or he hops
      const hip = v1.copy(L.thigh.jointPos).addScaledVector(b.balance.vel, 0.08).sub(L.ankle), side = hip.dot(b.left), along = max(0, abs(hip.dot(b.fwd)) - 0.12);
      h = min(h, max(now.h - G.sag, sqrt(max(0.05, (LEG * 0.99) ** 2 - side * side - along * along)) + ANKLE_H + HIP_DROP));
    }
    for (const L of this.legs) if (L.state === 'swing' && L.aimed && L.s > (L.target.y - L.landY < b.groundY - 0.06 ? G.lowerFrom : 0.4)) { // …and low enough to reach the next foothold. A stair down: start bending the standing knee early
      const hip = v1.copy(L.thigh.jointPos).addScaledVector(b.balance.vel, (1 - L.s) * Tsw);
      const d = hypot(hip.x - L.target.x, hip.z - L.target.z), down = L.target.y - ANKLE_H - b.groundY;
      const r = sqrt(max(0.05, (LEG * 0.99) ** 2 - d * d)) + HIP_DROP + (L.target.y - b.groundY) + 0.08 * (1 - smooth((L.s - 0.4) / 0.5));
      h = min(h, max(r, now.h - max(0.07, G.sag * smooth((this.stretch - 0.8) / 0.3)) + min(0, down)));
    }
    this.#followHeight(acc, max(h, 0.5));
    if (G.rise > 0) { // relaxed: one smooth wave per step, lowest just after the front foot lands. So the way up starts with the rear leg: that is the push-off
      const deep = clamp(now.h - reach + G.dip, 0, 0.05), w = this.legs.some((L) => L.late > 0) ? 0 : this.rate / now.step, a = 2 * PI * (frac(this.phase * 2) - G.lowAt);
      const y = now.h - deep * (1 + cos(a)) / 2, v = deep * PI * sin(a) * w, up = 2 * PI * PI * deep * cos(a) * w * w;
      acc.y = lerp(acc.y, clamp(up + G.heightKp * (y - b.pelvisY) + G.heightKd * (v - b.pelvis.v.y), -4, 6), G.rise);
    }
  }

  #followHeight(acc, h) {
    const { b, G } = this;
    this.dropped = max(0, this.dropped - dt);
    if (this.falls) { // let go, and catch the fall evenly just before he is low
      const was = this.hRate, far = max(0, this.hSmooth - h);
      this.hRate = max(was - CROUCH.drop * dt, -sqrt(2 * CROUCH.catch * far)); this.hSmooth += this.hRate * dt; this.falls = false;
      acc.y = clamp((this.hRate - was) / dt + G.heightKp * (this.hSmooth - b.pelvisY) + G.heightKd * (this.hRate - b.pelvis.v.y), -CROUCH.drop, 22); return;
    }
    this.hRate += (400 * (h - this.hSmooth) - 40 * this.hRate) * dt; this.hSmooth += this.hRate * dt;
    const fast = clamp(-b.pelvis.v.y - 0.8, 0, 1) * 16;                   // landing from a jump may push much harder
    acc.y = clamp(G.heightKp * (this.hSmooth - b.pelvisY) + G.heightKd * (this.hRate - b.pelvis.v.y), -max(b.stepped > 0 ? WALK.sinkAcc : 2.5, b.low ? CROUCH.drop : 0), 6 + fast);
  }

  // Running = bouncing on one leg at a time. The push is a half-sine whose average carries the body
  // through the flight that follows; the pressure point under the foot trims the speed.
  #bounce(acc, L, Tst) {
    const { now, G, b } = this, { com, vel } = b.balance;
    const u = clamp(L.phase / now.duty, 0, 1), Ts = now.step, Tf = Ts - Tst, t = u * Tst;
    let v0 = -g * Tf / 2, vEnd = g * Tf / 2, y0 = now.h;
    const leap = this.leap && !this.leap.armed;
    if (leap) { v0 = clamp(L.v0 ?? 0, -1.5, 0); vEnd = this.leap.v; y0 = L.y0 ?? now.h; this.aimSpin(u, vEnd, LEAP.fold, L.side * LEAP.roll); }
    else { // the spin he leaves the ground with stays with him until he lands: leave with just enough to have the chest at its lean by then
      const { muscles, chest, left, fwd } = b, up = v1.set(0, 1, 0).applyQuaternion(chest.q), k = LEAP.inertia / max(0.08, Tf), most = lerp(G.spinMost, G.quickSpin, this.brisk);
      muscles.spinGoal.copy(left).multiplyScalar(clamp(k * (now.lean - this.tips * (1 - this.brisk) - asin(up.dot(fwd))), -most, most)).addScaledVector(fwd, clamp(k * asin(up.dot(left)), -most, most));
      muscles.spinHold = lerp(now.spin, G.spinHold, this.brisk) * smooth((u - lerp(now.spinFrom, G.spinFrom, this.brisk)) / 0.3);
    }
    // Braking or turning hard he lands lower than planned. Coming up again at once would throw him into the air: take the whole stance for it.
    // And running straight on, his leg reaches the floor while the hips are still a little higher than planned. That is no mistake: told to come down first, he gave way and lost the push
    if (!leap && L.y0) { const off = L.y0 - y0, k = min(1, max(this.halt, abs(this.side))) * (1 - (this.firm && off > 0 ? HALT.sinks : 1) * smooth(u)); y0 += off * k + clamp(off, 0, 0.04) * (1 - this.brisk) * (1 - k); }
    // a = how the push is spread over the stance (its mean is 1), v and y = its sums. Even for a run. Braking, most of it comes early, while the foot is still far out in front:
    // how hard he can brake is weight on the foot × how far ahead the foot is. More than that and he pitches over it
    const k0 = !leap && this.firm ? min(1, this.halt) * G.stopEarlyPush : 0, mix = (x, y) => x + (y - x) * k0;
    const wave = (v0, vEnd) => { const A = (vEnd - v0) / Tst + g; return [-g + A * mix((PI / 2) * sin(PI * u), 12 * u * (1 - u) ** 2), v0 - g * t + A * Tst * mix((1 - cos(PI * u)) / 2, u * u * (6 - 8 * u + 3 * u * u)), v0 * t - g * t * t / 2 + A * Tst * Tst * mix(u / 2 - sin(PI * u) / (2 * PI), u ** 3 * (2 - 2 * u + 0.6 * u * u))]; };
    let [aPlan, vPlan, yPlan] = wave(v0, vEnd), keep = 1, rest = 0; yPlan += y0;
    // Running straight on, the push is planned from how he really came down to where a long leg can throw him: `rise` higher than he lands.
    // The old plan wanted him back at landing height when he left. So just as leg and calf stretched, it pulled him down again, the push died away with the knee still bent, and a third of the flight was gone
    const even = leap || !L.vy0 || b.rough > 0 ? 0 : (1 - smooth((this.brisk - 0.3) / 0.4)) * (1 - min(1, max(this.halt, abs(this.side) - 0.3, 0))), rise = now.rise * (1 - this.brisk);
    if (even > 0) {
      // (how high above his landing height will he leave? Leaving high he needs less speed for the same time in the air. Without this one step flew long, the next one short, and he limped)
      const high = lerp(rise, clamp(b.pelvisY + max(0, vel.y) * (1 - u) * Tst - now.h, -0.06, 0.1), smooth((u - 0.4) / 0.2));
      const vA = clamp(L.vy0, -2, 0), vB = max(0.2, g * Tf / 2 - high / Tf), W = pushAt(u), A2 = (vB - vA) / Tst + g;
      const more = clamp(now.h + rise - L.y0 - (vA * Tst - g * Tst * Tst / 2 + A2 * Tst * Tst * WAVE.all), -0.02, G.riseMost) / Tst, w = 2 * PI * u;      // the rest of the way up: push a little earlier, with the same speed at the end
      aPlan = lerp(aPlan, -g + A2 * W.f + more * 2 * PI / Tst * sin(w), even);
      vPlan = lerp(vPlan, vA - g * t + A2 * Tst * W.v + more * (1 - cos(w)), even);
      yPlan = lerp(yPlan, L.y0 + vA * t - g * t * t / 2 + A2 * Tst * Tst * W.y + more * Tst * (u - sin(w) / (2 * PI)), even);
      keep = 1 - even * smooth((u - 0.5) / 0.4);                                           // near the end only the speed counts
      // …and what is still missing is asked for in the time that is left: the same soft wave, scaled so that it ends at the wanted speed
      const z = pushAt(min(u, 0.9)); rest = min(G.pushPeak * g, max(0.25 * g * (1 - u) * Tst, vB - vel.y + g * (1 - u) * Tst) / Tst * z.f / (1 - z.v)) * min(1, (1 - u) / 0.1) - g; this.after = even * smooth((u - 0.4) / 0.2);
    } else this.after = 0;
    // How long he flies depends on the whole body, not on the hips. The hips rise first and the legs still hang behind them: judged by the hips he was
    // always "fast enough", stopped pushing and glided along with hardly any bounce
    const up = leap ? b.pelvis.v.y : lerp(b.pelvis.v.y, vel.y, G.bounce * (1 - this.brisk) * smooth(u * 1.5));
    acc.y = clamp(aPlan + G.heightKp * (yPlan - b.pelvisY) * (leap ? 0 : keep) + G.heightKd * (vPlan - up), -g * 0.9, leap ? 45 : 32);
    if (this.after > 0) acc.y = lerp(acc.y, rest, this.after);
    // pressure rolls from mid-foot to toes; shift it back to speed up, forward to slow down
    const err = v1.copy(this.vCmd).sub(vel);
    let f = clamp(lerp(G.copStart, G.copEnd, smooth(u)) - G.copGain * err.dot(b.fwd), -SOLE.heel, SOLE.toe);
    // braking: once his balance point is over the foot he presses there and no further ahead, or he stops short of the foot and falls back
    if (this.firm) f = min(f, max(-SOLE.heel, v2.copy(b.balance.icp).sub(L.ankle).dot(b.fwd) + 0.01));
    const l = clamp(-G.copGain * err.dot(b.left), -SOLE.half, SOLE.half);
    const want = this.want.copy(L.ankle).addScaledVector(b.fwd, f).addScaledVector(b.left, l);
    const k = (g + acc.y) / max(0.5, com.y - b.groundY);
    acc.x = k * (com.x - want.x); acc.z = k * (com.z - want.z);
    this.hSmooth = b.pelvisY; this.hRate = b.pelvis.v.y;
    this.swapIn = (1 - u) * Tst + Tf; this.landIn = this.swapIn;
  }

  // The spin we leave the ground with is the spin we keep until we land. So ask the take-off foot for just enough of
  // it to have the chest upright by then. `fold` makes up for the legs: folding them in the air turns the chest too.
  // `roll` does the same sideways: off one foot, the knee that comes up tips him over towards the foot he left with.
  aimSpin(u, v, fold = LEAP.fold, roll = 0) {
    const { muscles, chest, left, fwd } = this.b, W = muscles.weights, up = v1.set(0, 1, 0).applyQuaternion(chest.q), k = LEAP.inertia * g / (2 * v);
    muscles.spinGoal.copy(left).multiplyScalar(k * (LEAP.lean - asin(up.dot(fwd))) + fold).addScaledVector(fwd, k * asin(up.dot(left)) + roll);
    muscles.spinHold = smooth((u - LEAP.from) / (LEAP.till - LEAP.from)); W.Mtilt = LEAP.tilt; W.Myaw = LEAP.yaw;
  }

  // ── where should the foot come down? ────────────────────────────────────────
  #foothold(L, tr, Tst) {
    const { now, G, b } = this, { com, vel, omega } = b.balance;
    const other = this.legs[1 - L.i], W = this.stepWidth, p = v3;
    if (!this.running) {          // under the predicted capture point, offset so the walk keeps its speed and width
      const xi = b.balance.predict(this.want, this.swapIn, v4), E = exp(omega * now.step);
      if (G.roll > 0) { const pace = (G.rollTo - G.rollFrom) / now.step, t = this.swapIn; xi.addScaledVector(b.fwd, G.roll * (pace * t + pace / omega * (1 - exp(omega * t)))); }  // the pressure keeps rolling until then
      this.ways.short(xi, L, tr);
      this.past = xi.dot(b.left);
      p.copy(xi).addScaledVector(this.vCmd, -now.step / (E - 1)).addScaledVector(b.left, L.side * W / (1 + E));
      this.ways.place(p, xi, L, other, E);
      if (this.launch.on) p.addScaledVector(b.fwd, this.launch.share * (this.launch.spot(tr, other, L) + G.copFwd - p.dot(b.fwd)));
    } else {                      // half a stance ahead of the body, a bit further to brake, a bit less to speed up
      if (!this.leap) Tst = lerp(this.nominal, Tst, min(1, max(this.boost, this.halt)));       // (this stance is cut short? The next one is meant to be a whole one again. Else short begets short)
      // (a jump keeps the speed it has: no braking or chasing with the feet, and take off from almost under the hips)
      p.copy(com).addScaledVector(vel, tr + Tst * G.half).addScaledVector(v4.copy(vel).sub(this.vCmd), this.leap || this.flying ? 0 : lerp(G.brakeEven, G.brake, max(this.brisk, min(1, abs(b.vDes.dot(b.fwd) - this.pace) / G.evenWithin)))).addScaledVector(b.fwd, -this.back * (this.firm ? G.stopPlant : this.halt > 0 ? G.bendPlant : G.pushBack));
      p.addScaledVector(b.fwd, -this.trim);
      // Sideways he will be further over and faster by then than he is now, and this foot pushes too
      const at = vel.dot(b.left) * tr + this.coming * max(0, tr - this.comes) + (this.slide + this.side * now.step / 2) * Tst * G.half;
      const wider = this.firm && !this.leap ? HALT.wider * clamp((HALT.widerAt - vel.dot(b.fwd)) / 0.4, 0, 1) + HALT.slowWider * clamp((HALT.slowAt - vel.dot(b.fwd)) / 0.3, 0, 1) : 0;    // (the foot he will stop on lands a little to the side: it pushes him over towards the other one, which has to share the braking)
      p.addScaledVector(b.left, at - this.out + L.side * (W * (this.leap ? LEAP.width : 0.5) + wider) - v5.copy(p).sub(com).dot(b.left));
      if (this.halt > 0) { // never so far out that the body would stop short of the foot and tip over backwards
        const v = vel.dot(b.fwd), over = v5.copy(p).sub(com).dot(b.fwd) - v * tr - (this.firm ? G.stopCatch : G.bendCatch) * v;
        if (over > 0) p.addScaledVector(b.fwd, -over);
      }
      if (this.leap) p.addScaledVector(b.fwd, LEAP.plant);                // plant ahead: speed turns into height
    }
    p.addScaledVector(b.fwd, -G.copFwd);                                  // pressure point → ankle
    // Coming to a stop: put the braking foot down firmly, beyond the spot where he would just come to rest over it. Any shorter and he rolls on over it and needs another step.
    // The last foot only closes up: beyond his balance point it would push him back again
    const roll = this.ending ? smooth((v5.copy(b.balance.icp).sub(other.ankle).dot(b.fwd) - 0.1) / 0.15) : 0;
    if (roll > 0) p.addScaledVector(b.fwd, G.stopFirm * roll);
    if (this.apart > 0 && !this.running) {                                // coming to rest in a crouch: the leading foot goes well in front, the other stays well behind. He is caught between them either way
      const front = this.lead * L.side, gone = v4.copy(p).sub(other.ankle).dot(b.fwd) * front;
      if (gone < this.apart) p.addScaledVector(b.fwd, front * (this.apart - gone));
    }
    // (Not when he falls backwards: then the foot has to go behind him, and holding it in front made him run away backwards.)
    // Setting off, the pendulum law would put the first foot down BEHIND him: good for falling forward, but nobody walks like that. The way he wants to go is forward, so step forward
    if (this.fresh && !this.launch.on && !this.running && other.state !== 'swing' && !(b.rough > 0 || b.alert > 0) && !b.crouch) {
      const go = b.vDes.dot(b.fwd), least = WALK.goStep * clamp((go - 0.15) / 0.3, 0, 1) * clamp(1.5 - abs(b.headingRate), 0, 1), at = v4.copy(p).sub(other.ankle).dot(b.fwd);
      if (at < least) p.addScaledVector(b.fwd, (least - at) * clamp(1 + (vel.dot(b.fwd) + 0.05) / 0.15, 0, 1));
    }
    if (b.skills.vault.pending) b.skills.vault.adjustStride(p, now.step);  // like a hurdler: shorten or stretch to hit the mark
    // do not tangle the legs (a long step may land slightly across the midline, as people do in a turn)
    if (other.state !== 'swing') {
      const lat = v4.copy(p).sub(other.ankle).dot(b.left) * L.side, apart = abs(v4.dot(b.fwd));
      let least = lerp(G.crossShort, G.crossLong, smooth((apart - 0.15) / 0.25));
      // Shoved over the standing foot? Then cross in front of it, as far as he is falling past it: the only way to catch himself at once
      if (!this.running) least -= clamp((v5.copy(b.balance.icp).sub(other.ankle).dot(b.left) * -L.side - (this.ways.stalk.crosses ?? G.crossFrom)) * G.crossGain, 0, G.crossMax);
      else least -= clamp((-L.side * vel.dot(b.left) - G.crossFrom) * G.crossGain, 0, G.crossMax);   // sliding over it at a run: the same
      if (this.apart > 0 && !this.running) least = max(least, CROUCH.wide);
      if (this.ending) least = lerp(G.stopWide[1], G.stopWide[0], roll);   // the braking foot under him, the last one comes down beside it
      if (lat < least) p.addScaledVector(b.left, L.side * (least - lat));
      // …and the last one far enough out that his fall ends between his feet. In a walk it lands just past his balance point, enough to send him back to the other side, but not to hold him
      if (this.ending) { const out = (p.dot(b.left) - this.past) * L.side, need = G.stopOut * (1 - roll); if (out < need) p.addScaledVector(b.left, L.side * (need - out)); }
    }
    // do not over-reach
    const hip = v5.copy(L.thigh.jointPos).addScaledVector(vel, tr);
    v4.set(p.x - hip.x, 0, p.z - hip.z);
    const d = v4.length();
    this.stretch = d / G.reach;
    let most = this.running || b.rough > 0 ? G.reach : lerp(G.aimReach, G.reach, this.ending ? 1 : b.crouch);      // …nor aim where the leg cannot get to: it would shoot out straight, stop dead and shake the whole body
    if (this.halt > 0 || this.running && (abs(this.side) > G.sideFrom || this.boost < 0.5 && this.brisk < 0.5)) { // braking, far out in front: only as far as the leg gets from where the hips will be by then
      const up = (other.state === 'swing' ? b.pelvisY + b.pelvis.v.y * tr - g * tr * tr / 2 : min(b.pelvisY, now.h)) - HIP_DROP - ANKLE_H;
      most = min(most, sqrt(max(0.04, (this.firm ? (this.brakes ? G.stopLeg : lerp(...G.stopLeg1, clamp(vel.dot(b.fwd) - 3.5, 0, 1))) : G.reachLeg) ** 2 - up * up)));
    }
    if (d > most) p.set(hip.x + v4.x * most / d, 0, hip.z + v4.z * most / d);
    if (!this.running && roll < 0.5) b.rest.place(L, other, p, b);                      // about to stand still: a relaxed stance, one foot ahead
    return p;
  }

  #swing(L, Tsw, Tst) {
    if (this.leap?.vault) return this.b.skills.vault.kneeUp(L);
    const { now, G, b } = this, other = this.legs[1 - L.i];
    const flight = this.running && other.state === 'swing';
    if (this.flying && flight && L.s < other.s) return this.#trail(L);
    let tr = (1 - L.s) * Tsw / max(1, this.rate);
    if (this.running) tr = L.s > other.s || !flight ? (flight ? this.landIn : tr) : this.landIn + now.step;
    const p = this.#foothold(L, tr, Tst);
    L.far = this.stretch * G.reach; L.aside = v4.dot(b.left);
    // Overdue on a slope: the body has already come further than planned, and the planned spot runs away with it. Put the foot down where it is
    if (L.late > G.downNow && abs(b.ahead.slope) > 0.08 && !this.running) { const y = p.y; p.lerp(L.ankle, smooth((L.late - G.downNow) / 0.04)); p.y = y; }
    // a pitched foot touches heel (or toe) first, so its ankle is a little higher when it lands
    L.landY = ANKLE_H * cos(now.strike) + (now.strike < 0 ? -0.07 : 0.2) * sin(now.strike);
    p.y = b.terrain.foothold(p, b, L) + L.landY;
    const rough = b.rough > 0 && !this.running;
    // Nearly down between stairs or bars? Then the choice is made: only sideways may it still move. A spot that slides on would drag
    // the foot back against the edge it has just cleared, or ask it over the next one with no time left to rise
    if (!L.aimed) { L.target.copy(p); L.aimed = true; }
    else {
      const k = 1 - exp(-dt * (this.running ? 40 : G.aimRate));
      if (b.stepped > 0 && !this.running && L.s > G.commit) L.target.addScaledVector(b.left, k * v4.copy(p).sub(L.target).dot(b.left)); else L.target.lerp(p, this.firm ? 1 : k);      // (braking the spot moves with the hips. Trailing behind it by 25 ms puts it out of reach)
    }

    // A leap: knee high for the first part of the flight, but already on the side where the foot will have to land (in a turn that is well outside)
    if (this.flying && flight && this.landIn > LEAP.reach) {
      const side = v6.copy(L.target).sub(L.thigh.jointPos).addScaledVector(b.balance.vel, -tr).dot(b.left);
      this.hang(L, v6.set(0, -LEAP.knee.down, 0).addScaledVector(b.fwd, LEAP.knee.out).addScaledVector(b.left, clamp(side, -0.25, 0.25)), 14, LEAP.knee.toes); return;
    }

    // The ankle glides along a least-effort path that is re-planned every tick from where the path is NOW
    // to where the foot is needed. A push mid-step bends the path smoothly instead of snapping it.
    const T = max(tr - 0.01, this.running ? this.firm ? min(now.soonest, HALT.soonest) : now.soonest : G.soonest), P = L.path, vf = this.running ? lerp(G.land, G.quickLand, this.brisk) : G.land;
    // With both feet in the air there is nothing to push against: whip one leg forward and the trunk is
    // thrown forward too. So a runner's trailing leg only "follows through" until the other foot is down.
    const A = !this.running ? G.footAcc : flight && L.s < 0.5 ? G.airAcc : G.footAcc + G.footAccV * b.speed;
    // Edges on the way (stairs, bars)? Rise just in time for each of them: up first, then forward.
    if (rough) { // the foot got caught and the plan went on without it? Plan again from where the foot really is, or it will never come free
      const lead = v4.copy(P.p).sub(L.ankle).setY(0), far = lead.length();
      if (far > G.leash) { P.p.addScaledVector(lead, G.leash / far - 1); lead.multiplyScalar(1 / far); const go = P.v.dot(lead); if (go > 1) P.v.addScaledVector(lead, 1 - go); }
    }
    if (L.s < L.was) { L.did = L.folds = this.#mayFold(L); L.leg = null; } L.was = L.s;      // chosen once per swing…
    if (!this.even || L.s > G.foldTo) L.folds = false;                                  // …until half-way, or until he brakes or jumps
    const folds = L.folds && this.running;
    if (folds) this.#foldRun(L, tr, Tsw, T);
    const lift = rough ? this.#clearEdges(L, P, Tsw) : -1e9;
    // Toes caught on the floor on the way? Then pull the foot up and turn the toes up at once, however far the step is, or he drags it behind him and falls over it
    // (Just given up a long step, this foot stood on its toes with the heel high up. The toes that leave the floor then are not caught. Taken for that, the foot flew up to 37 cm and came down 0.15 s late, and he was gone by then)
    const hasty = this.ways.stalk.catches && !rough;
    L.caught = !hasty && (!this.running || this.halt > 0 || b.crouch > 0 || L.s > 0.4) && !rough && L.touch && L.s > 0.12 && !this.ways.landing(L) && this.#toesFirst(L) > WALK.foldCaught ? 0.1 : max(0, L.caught - dt);
    // Sliding on out of a run, sideways out of a turn, or backwards after a shove? Then this step has to catch him: no time to fold the knee first
    // The knee folds less and less the more he slides, so that two steps after each other never look like two different walks. A turn always slides a little, and coming to a stop he always rolls on: that does not count. Nor does setting off, where he is meant to be ahead of the plan
    const slip = max(this.ending && !this.ran || this.launch.knee > 0 ? 0 : b.balance.vel.dot(b.fwd) - min(b.vDes.dot(b.fwd), b.wanted), min(0, b.vDes.dot(b.fwd)) - b.balance.vel.dot(b.fwd), abs(b.balance.vel.dot(b.left) - b.vDes.dot(b.left)) - G.foldTurn * abs(b.headingRate) * b.speed);
    if (slip > G.foldCalm + (this.launch.knee > 0 ? START.sway : 0)) L.plain = true;
    const loose = clamp((G.foldCalm - slip) / G.foldFade, 0, 1) * clamp(b.balance.vel.dot(b.fwd) / G.foldPace, 0, 1);
    const onward = this.running && !!L.fold && this.launch.on;        // (he turns into a runner half-way through this step? The knee is up already: the leg finishes what it began)
    if (!onward) L.loose = this.ways.fold(L.fold ? min(L.loose, loose) : loose, slip);
    if (onward || G.fold > 0 && !L.plain && !this.running && !rough && !b.crouch && !this.flying) return this.#foldSwing(L, tr, Tsw, Tst, T, A);
    L.fold = null;
    if (folds); else if (lift < 150) {
      glide(P.p, P.v, P.a, L.target, b.vDes.x * vf, T, dt, 'x', A);
      glide(P.p, P.v, P.a, L.target, b.vDes.z * vf, T, dt, 'z', A);
    } else { P.v.x *= 0.95; P.v.z *= 0.95; }
    // Toes still dragging over the floor? Lift the foot off them, or they catch and the foot rolls under
    L.scuff = !this.running && !(b.rough > 0) && L.s < 0.6 ? min(0.08, (L.scuff ?? 0) + (L.touch && L.s > 0.04 ? dt : 0)) : 0;
    // Walking on level ground the heel peel has already carried the ankle up, so clearance counts from the FLOOR. Broken ground gets the high step
    v4.y = hasty ? max(L.lift.y, L.target.y + now.lift) : this.running || b.rough > 0 || b.crouch ? max(L.lift.y, L.target.y) + now.lift : max(L.lift.y + G.swingUp + L.scuff, max(L.floorY, L.target.y - L.landY) + ANKLE_H + G.clear);
    const big = clamp((v4.y - L.lift.y - 0.14) / 0.25, 0, 1), Tup = (0.4 + (L.leg && !(this.halt > 0) ? 0 : 0.2 * big) - L.s) * Tsw;       // a big lift gets more time
    if (L.leg && Tup > 0.04) v4.y = min(v4.y, max(P.p.y, L.floorY + G.foldHigh));   // gave up the folded swing half-way: high enough is enough, or the knee flies up to the chest
    if (folds);
    else if (L.caught > 0) { v4.y = L.ankle.y + 0.12; glide(P.p, P.v, P.a, v4, 0, 0.1, dt, 'y', A * 1.5); }
    else if (Tup > 0.04) glide(P.p, P.v, P.a, v4, 0, Tup, dt, 'y', A * 1.5);
    else { v4.y = L.target.y - (L.late ? 0.03 + L.late * 0.5 : 0); glide(P.p, P.v, P.a, v4, this.running ? -this.#downAt(tr) : -0.2, T, dt, 'y', A * 1.5); }
    if (lift > P.a.y) { // …but never faster than he can stop again just above the edge: without this the foot flew up to hip height and came down anywhere
      const most = sqrt(2 * A * 1.5 * max(0, this.over + G.overEdge - P.p.y)), more = min(min(lift, 140) - P.a.y, (most - P.v.y) / dt);
      if (more > 0) { P.a.y += more; P.v.y += more * dt; }
    }
    if (this.running) { // the landing spot is where the body WILL be. Until then, never stretch further than the leg is long
      const hip = L.thigh.jointPos, d = v5.copy(P.p).sub(hip), len = d.length();
      if (len > G.legMax) {
        d.multiplyScalar(1 / len); P.p.copy(hip).addScaledVector(d, G.legMax);
        const out = v6.copy(P.v).sub(b.pelvis.v).dot(d); if (out > 0) P.v.addScaledVector(d, -out);
      }
    }
    this.aimLeg(L);

    // foot: from toe-off pitch, through level, to heel-strike; landing pointed where the body will face
    const level = b.ahead.edge > 0 && !this.running ? 0.25 : 0.5;           // near steps and bars the toes come up sooner
    let pitch = L.s < 0.5 ? lerp(L.liftPitch, 0, smooth(L.s / level)) : lerp(0, now.strike, smooth((L.s - 0.5) / 0.4));
    if (this.running) { // a runner's foot hangs from the shin, toes trailing. Only for the landing does it turn level
      v4.set(0, -1, 0).applyQuaternion(L.shin.q);
      const k = min(1, max(this.boost, L.push, this.firm ? this.halt : 0)), from = lerp(G.trailFrom, G.pushToes[0], k), till = lerp(0.95, G.pushToes[1], k);
      // …but never so steep that the toes brush the floor. Hips low from braking, that is what tripped him
      const high = L.ankle.y - max(L.floorY, L.target.y - L.landY) - G.toeRoom, steepest = asin(clamp(high / hypot(0.2, ANKLE_H), -1, 1)) - atan2(ANKLE_H, 0.2);
      const hang = min(atan2(-v4.dot(b.fwd), -v4.y) + G.trail, G.trailMax, max(0, steepest));
      pitch = lerp(lerp(L.liftPitch, hang, smooth(L.s / 0.15)), now.strike, smooth((L.s - from) / (till - from)));
    }
    this.#turnFoot(L, L.caught > 0 ? 0 : pitch, tr, Tst);
  }

  // How fast a runner's foot comes down at the end (m/s). It has to come down WITH the body: slower, it hung just above the floor on a leg already
  // straight, touched far too soon, and right under him instead of ahead of him
  #downAt(tr) { const { G, b } = this; return max(G.landDown, this.now.landWith * (1 - max(this.brisk, min(1, this.boost))) * min(2, g * tr - b.balance.vel.y)); }

  // The swinging foot: pitched like this, and turned to where the body will face when it lands
  #turnFoot(L, pitch, tr, Tst) {
    const { b } = this, rate = clamp((pitch - (L.pitch ?? pitch)) / dt, -12, 12); L.pitch = pitch;
    const turn = wrap(b.heading + b.headingRate * (tr + Tst * 0.35) + (this.running ? 0 : L.side * L.out) - L.liftYaw);
    const T3 = b.muscles.targets[L.foot.i];
    T3.q.setFromAxisAngle(UP, L.liftYaw + turn * smooth(L.s / 0.8)).multiply(q1.setFromAxisAngle(X, pitch));
    T3.w.copy(b.left).multiplyScalar(rate); T3.kp = 900; T3.kd = 60;
    this.ways.freeAnkle(L, T3.q);
  }

  // Walking on good ground, the way a relaxed leg swings: first the knee folds and the heel comes up behind, then the thigh carries
  // the short leg through, and only then it reaches out for the floor. So the path is planned as seen from the HIP: how far the leg
  // points forward (x, rad), how long it is from hip to ankle (y, m) and how far out to the side (z, m).
  #foldSwing(L, tr, Tsw, Tst, T, A) {
    const { b, walk: G, now } = this, P = L.path, hip = L.thigh.jointPos, go = b.pelvis.v, F = b.fwd, W = b.left;
    if (!L.fold) { // take over from wherever the ankle is
      const r = v5.copy(P.p).sub(hip), w = v6.copy(P.v).sub(go), x = r.dot(F), n = max(0.2, hypot(x, r.y));
      L.fold = { p: { x: atan2(x, -r.y), y: n, z: r.dot(W) }, v: { x: (x * w.y - r.y * w.dot(F)) / (n * n), y: (x * w.dot(F) + r.y * w.y) / n, z: w.dot(W) }, a: { x: 0, y: 0, z: 0 } };
    }
    const o = L.fold, r = v5.copy(L.target).sub(hip).addScaledVector(b.balance.vel, -tr);
    const drop = hip.y - L.target.y + (L.late ? 0.03 + L.late * 0.5 : 0), most = sqrt(max(0.04, G.legReach ** 2 - drop * drop)), far = clamp(r.dot(F), -most, most), n = hypot(far, drop);   // too far for the leg? Then land shorter, not hang in the air
    const end = { x: atan2(far, drop), y: L.late ? n : min(n, G.legReach), z: r.dot(W) };
    // the foot lands while it still moves forward a little over the ground, so seen from the hip it already goes back
    const back = (b.vDes.dot(F) * G.foldLand - b.balance.vel.dot(F)) / n;
    const knee = this.launch.knee, wait = (lerp(G.foldTill, START.kneeTill, knee) - L.s) * Tsw;       // (setting off the knee comes up high: that is what a start looks like, and the leg thrown forward lets the other one push harder)
    if (L.s >= G.foldHold) glide(o.p, o.v, o.a, end, back, T, dt, 'x', A * 1.3); else { o.p.x += o.v.x * dt; o.a.x = 0; }
    glide(o.p, o.v, o.a, end, 0, T, dt, 'z', A);
    if (L.caught > 0) { v4.y = max(0.5, min(o.p.y, v5.copy(L.ankle).sub(hip).length()) - 0.12); glide(o.p, o.v, o.a, v4, 0, 0.1, dt, 'y', A * 1.5); }
    // (hips low after a shove? Then fold more, or the foot drags over the floor and never gets to where it has to catch him)
    else if (wait > 0.03) { v4.y = min(lerp(lerp(G.foldLeast, G.foldLen, L.loose), lerp(...START.knee, this.launch.hard), knee), max(G.foldMost, hip.y - max(L.floorY, L.target.y - L.landY) - ANKLE_H - G.clear)); glide(o.p, o.v, o.a, v4, 0, wait, dt, 'y', A * 1.5); }
    else glide(o.p, o.v, o.a, end, 0.1, T, dt, 'y', A * 1.5);
    const s = sin(o.p.x), c = cos(o.p.x), R = o.p.y;
    P.p.copy(hip).addScaledVector(F, s * R).addScaledVector(W, o.p.z); P.p.y = hip.y - c * R;
    P.v.copy(go).addScaledVector(F, s * o.v.y + c * R * o.v.x).addScaledVector(W, o.v.z); P.v.y = go.y - c * o.v.y + s * R * o.v.x;
    this.aimLeg(L);
    // the foot hangs loose from the shin, toes down, and comes up in time to land on the heel
    v4.set(0, -1, 0).applyQuaternion(L.shin.q);
    // …but never so steep that they touch the floor, that is what trips him: from the toe tip (0.2 m ahead of the ankle) up to the ankle is all the height he has
    const high = min(P.p.y, L.ankle.y) - max(L.floorY, L.target.y - L.landY) - G.foldToe, steepest = asin(clamp(high / hypot(0.2, ANKLE_H), -1, 1)) - atan2(ANKLE_H, 0.2);
    const hang = clamp(atan2(-v4.dot(F), -v4.y) + G.foldTrail, 0, this.ways.hang(max(0, steepest)));
    this.#turnFoot(L, L.caught > 0 ? 0 : lerp(lerp(L.liftPitch, hang, smooth(L.s / 0.2)), now.strike, smooth((L.s - G.foldToes) / (0.92 - G.foldToes))), tr, Tst);
  }

  // A leap flies four times longer than a running step. Left on its usual path the leg that pushed off would stay
  // behind in the world, end up stretched out level behind us and tip the chest over. So it travels with the hips.
  #trail(L) { this.hang(L, v6.set(0, -LEAP.trail.down, 0).addScaledVector(this.b.fwd, -LEAP.trail.back), 9, 0.6); L.pitch = 0.6; }

  // Hang a leg in the air: move the ankle toward `rel` (offset from the hip) along a soft path
  hang(L, rel, rate, pitch = 0) {
    const { b } = this, P = L.path, hip = L.thigh.jointPos;
    if (L.state !== 'swing') { L.state = 'swing'; L.s = 0.5; P.p.copy(L.ankle); P.v.set(0, 0, 0); L.pitch = pitch; L.off = v4.copy(L.ankle).sub(hip).clone(); }
    L.off ??= L.ankle.clone().sub(hip);
    const old = v3.copy(P.p);
    L.off.lerp(rel, 1 - exp(-dt * rate));
    P.p.copy(hip).add(L.off);
    P.v.copy(P.p).sub(old).multiplyScalar(1 / dt).clampLength(0, 12);
    this.aimLeg(L);
    const T = b.muscles.targets[L.foot.i];
    T.w.copy(b.left).multiplyScalar(clamp((pitch - (L.pitch ?? pitch)) / dt, -12, 12)); L.pitch = pitch; euler(T.q, b.heading, pitch); T.kp = 700; T.kd = 50;
  }

  // Upward acceleration that gets the sole over every edge between here and the landing spot in time.
  #clearEdges(L, P, Tsw) {
    const { terrain } = this.b;
    if ((L.look = (L.look ?? 0) - 1) <= 0 || !L.floorPlan) { L.look = 5; terrain.profile(L, P.p, L.target, this.b.groundY); }
    const F = L.floorPlan, here = v5.copy(P.p).sub(F.o).dot(F.dir), speed = max(P.v.dot(F.dir), 0.9);
    const toes = TOE * max(0, -v6.set(0, 0, 1).applyQuaternion(L.foot.q).y); // pointing down, they hang lower than the ankle tells
    let a = -1e9, last = 9; this.over = -9;                                // over = height the ankle needs for the tallest edge on the way
    for (let i = 0; i < F.s.length; i++) {
      const { d, h } = F.s[i], next = F.s[i + 1];
      const front = h > last + 0.05; last = h;                             // the front of a step: clear it, even if he lands right behind it
      if (d + 0.07 < here) continue;                                       // the heel is past it
      // the front of a step, or the lip he steps down from. A slope has neither: there the foot may come down at any time
      const edge = front || h + ANKLE_H > F.level + 0.02 && !!next && next.h < h - 0.05, need = h + ANKLE_H + (front ? 0.04 + toes : edge ? 0.04 : -0.02) - P.p.y, gap = d - 0.21 - here;
      if (need > -0.05) this.over = max(this.over, need + P.p.y);
      if (gap > 0.012) { const t = gap / speed; a = max(a, 2 * (need - P.v.y * t) / (t * t)); }
      else if (need > 0) a = max(a, edge && need > 0.03 && gap > -0.12 ? 200 : 60);
    }
    return a;
  }

  // No big swing for a foot that has to land across the other one: it needs its whole time to get there. And none while the player throws him about
  #mayFold(L) { const { b, G } = this; return this.even && -L.side * b.balance.vel.dot(b.left) < lerp(G.foldSway, G.foldCross, this.brisk) && this.twist < G.foldTurn; }

  // Running: plan the swinging LEG, not a path for the foot. Seen from the hip it has an angle and a length. First fold it, so it is short and
  // light, and drive it forward. Half-way #swing takes over and lets the FOOT glide to its spot: left to angle and length alone the leg came
  // down stiff, a hand's breadth beside the spot, and in a slalom he pole-vaulted over it.
  #foldRun(L, tr, Tsw, T) {
    const { b, G, now } = this, P = L.path, hip = L.thigh.jointPos, hv = b.pelvis.v, f = b.fwd, l = b.left, v = b.balance.vel;
    let o = L.leg;
    if (!o) {
      const r = v5.copy(P.p).sub(hip), w = v6.copy(P.v).sub(hv), x = r.dot(f), y = -r.y, len = hypot(x, y), u = w.dot(f);
      o = L.leg = { p: { x: atan2(x, y), y: len, z: r.dot(l) }, v: { x: (u * y + x * w.y) / (len * len), y: (x * u - y * w.y) / len, z: w.dot(l) }, a: { x: 0, y: 0, z: 0 }, yaw: b.heading };
    }
    const turned = wrap(b.heading - o.yaw), side = o.p.y * sin(o.p.x); o.yaw = b.heading;     // he turns, the leg does not: look at it from his new direction
    o.p.x += turned * o.p.z * cos(o.p.x) / o.p.y; o.p.z -= turned * side;
    const r = v5.copy(L.target).sub(hip).addScaledVector(v, -tr), x = r.dot(f), up = max(0.4, now.h - HIP_DROP - L.target.y);
    const goal = { x: atan2(x, up), y: min(G.legMax, hypot(x, up)), z: r.dot(l) };
    const back = -(v.dot(f) - G.landAt * b.vDes.dot(f)) / goal.y;                    // swinging back when it lands (rad/s)
    // first the heel comes up behind him while the thigh still swings on backwards. Only then does the knee drive forward: the short leg is lighter
    if (L.s < now.hold * (1 - this.brisk)) { o.p.x += o.v.x * dt; o.a.x = 0; } else glide(o.p, o.v, o.a, goal, back, T, dt, 'x', G.legAcc);
    glide(o.p, o.v, o.a, goal, 0, T, dt, 'z', G.sideLeg);
    const Tf = (now.till - L.s) * Tsw;
    if (Tf > 0.03) glide(o.p, o.v, o.a, { y: now.fold }, 0, Tf, dt, 'y', G.foldAcc); else glide(o.p, o.v, o.a, goal, 0, T, dt, 'y', G.foldAcc);
    const s = sin(o.p.x), c = cos(o.p.x), R = o.p.y;
    P.p.copy(hip).addScaledVector(f, s * R).addScaledVector(l, o.p.z); P.p.y = hip.y - c * R;
    P.v.copy(hv).addScaledVector(f, s * o.v.y + c * R * o.v.x).addScaledVector(l, o.v.z); P.v.y = hv.y - c * o.v.y + s * R * o.v.x;
  }

  #peel(L) {
    const { now, G } = this, Tds = max(0.04, (2 * now.duty - 1) * now.step), P = L.path;
    L.u = clamp((L.phase - 0.5) / (now.duty - 0.5), 0, 1);
    const more = L.peel - L.peel0, k = L.peel0 > 0.02 ? 1 : 0;       // from rest: gather speed. Already lifting: keep going
    const even = k ? this.running ? 1 : G.evenPeel : 0;                 // how evenly it goes on. Gathering speed gives the leg a running start: a swing that starts from nothing needs a jerk
    const th = L.peel0 + more * lerp(L.u * L.u, L.u, even), dth = more * lerp(2 * L.u, 1, even) / Tds;
    const s = sin(th), c = cos(th);
    P.p.copy(L.toe).addScaledVector(L.footFwd, -TOE * c + ANKLE_H * s); P.p.y += TOE * s + ANKLE_H * c;
    P.v.copy(L.footFwd).multiplyScalar((TOE * s + ANKLE_H * c) * dth); P.v.y = (TOE * c - ANKLE_H * s) * dth;
    this.aimLeg(L);
    const T = this.b.muscles.targets[L.foot.i];
    T.q.setFromAxisAngle(UP, L.liftYaw).multiply(q1.setFromAxisAngle(X, th));
    T.w.copy(this.b.left).multiplyScalar(dth); T.kp = 900; T.kd = 60;
    L.pitch = th;
  }

  #reachDown(L) {
    L.ground = null;
    const P = L.path, T = this.b.muscles.targets[L.foot.i];
    P.p.copy(L.ankle); P.p.y -= 0.03 + L.air * 0.6; P.v.set(0, -0.5, 0);
    this.aimLeg(L);
    T.q.setFromAxisAngle(UP, yawOf(L.foot.q)); T.w.set(0, 0, 0); T.kp = 900; T.kd = 60;
  }

  // Walking on good ground: a path that asks for more leg than there is slams the knee straight, and the foot hangs in the air
  // like a soldier's on parade. So give up distance, not height, and slow the foot down softly before the leg is straight.
  #inReach(hip, p) {
    const { G } = this, x = p.x - hip.x, z = p.z - hip.z, far = hypot(x, z), most = sqrt(max(0.0025, G.legReach ** 2 - (hip.y - p.y) ** 2)), from = most * G.slowFrom;
    if (far <= from) return;
    const k = (from + (most - from) * (1 - exp((from - far) / (most - from)))) / far;
    p.x = hip.x + x * k; p.z = hip.z + z * k;
  }

  // Thigh and knee targets that put the ankle on its path, including the speed of the path
  aimLeg(L, bend = this.b.fwd) {
    const { G, b } = this, { targets } = b.muscles, P = L.path, hip = L.thigh.jointPos;
    const hip2 = v1.copy(b.pelvis.w).cross(v5.copy(hip).sub(b.pelvis.p)).add(b.pelvis.v).multiplyScalar(dt).add(hip);
    const next = v2.copy(P.p).addScaledVector(P.v, dt);
    const goal = v4.copy(P.p);
    // A spring falls behind a leg that has to speed up or stop hard: by acceleration ÷ stiffness, 10 cm here. Braking, that much overshoot kicked the foot up in front of him
    if ((this.firm || b.halt.on) && L.state === 'swing') { goal.addScaledVector(P.a, 1 / G.legKp); next.addScaledVector(P.a, 1 / G.legKp); }
    if (!this.running && L.state === 'swing' && !(b.rough > 0)) { this.#inReach(hip, goal); this.#inReach(hip2, next); }
    twoBone(hip, goal, bend, THIGH, SHIN, L.ik); twoBone(hip2, next, bend, THIGH, SHIN, L.ik2);
    const T1 = targets[L.thigh.i], T2 = targets[L.shin.i];
    T1.q.copy(L.ik.upper); rotationError(L.ik2.upper, L.ik.upper, T1.w).multiplyScalar(1 / dt).clampLength(0, 14);
    T2.angle = L.ik.angle; T2.rate = clamp((L.ik2.angle - L.ik.angle) / dt, -18, 18);
    if (this.running && G.legAhead > 0) { // a spring always comes a little late when the path speeds up or slows down. So tell the muscles that too, or the foot shoots past its path and stamps on the floor
      const F = L.ff ??= { w: new Vector3(), a: new Vector3(), r: 0, b: 0, t: -1 };
      if (b.time - F.t > 1.5 * dt || L.s < 0.05) { F.a.set(0, 0, 0); F.b = 0; }
      else { F.a.lerp(v3.copy(T1.w).sub(F.w).multiplyScalar(1 / dt).clampLength(0, 150), 0.3); F.b = lerp(F.b, clamp((T2.rate - F.r) / dt, -300, 300), 0.3); }
      F.t = b.time; F.w.copy(T1.w); F.r = T2.rate; const k = G.legAhead * (1 - max(this.brisk, min(1, this.boost))) / G.legKd; T1.w.addScaledVector(F.a, k); T2.rate += F.b * k;       // (in the first quick steps the foot has to be down as soon as it can: there a little too fast is right)
    }
    T1.kp = T2.kp = G.legKp; T1.kd = T2.kd = G.legKd;
    const k = this.running ? 0 : this.ending && this.ran || b.halt.on ? 1 : G.fastLegs * clamp((b.balance.vel.dot(b.fwd) - 1.5) / 0.4, 0, 1);   // just out of a run the leg still swings at running speed: it takes a runner's strength to catch it, or it kicks out in front
    T1.cap = this.running && this.firm ? HALT.capThigh : lerp(G.capThigh, RUN.capThigh, k); T2.cap = lerp(G.capKnee, RUN.capKnee, k);
  }
}

const rig0 = (b, L) => { b.rig.setTone(L.foot, 0, 0.5); b.rig.setTone(L.thigh, 0, 1); };
