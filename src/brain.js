// ─────────────────────────────────────────────────────────────────────────────
// brain.js — decides targets. It never moves a body: it only tells the muscles what to aim for.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS } from './config.js';
import { Balance } from './balance.js';
import { rotationError } from './muscles.js';

const { sin, cos, min, max, sqrt, abs, PI, acos, atan2, hypot, exp } = Math;
const clamp = (x, a, b) => min(b, max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const smoother = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };
const frac = (x) => x - Math.floor(x);
const RUN_FROM = 2.0;            // m/s: below this we walk
const UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);

const THIGH = 0.43, SHIN = 0.42, LEG = THIGH + SHIN;
const ANKLE_H = 0.09;            // ankle height when the foot is flat
const HIP_DROP = 0.055;          // pelvis centre is this far above the hip joints
const COP_FWD = 0.05;            // neutral pressure point: a little ahead of the ankle
const ANKLE_K = 300, ANKLE_D = 6; // N·m/rad, N·m·s/rad
const TOE = 0.17;                // toe pivot, ahead of the ankle
const SOLE = { heel: 0.055, toe: 0.165, half: 0.036 }; // usable sole around the ankle

// Gait table: how a human changes step time, ground contact etc. with speed.
const GAIT = [
  // v     step   duty  lift   hNom   lean   arm   elbow pitchTD
  { v: 0.0, step: 0.42, duty: 0.60, lift: 0.07, h: 0.985, lean: 0.02, arm: 0.5, elbow: 0.25, strike: 0.00 },
  { v: 0.7, step: 0.50, duty: 0.61, lift: 0.07, h: 0.985, lean: 0.03, arm: 0.8, elbow: 0.25, strike: -0.12 },
  { v: 1.4, step: 0.51, duty: 0.59, lift: 0.08, h: 0.985, lean: 0.04, arm: 1.0, elbow: 0.35, strike: -0.22 },
  { v: 2.0, step: 0.45, duty: 0.56, lift: 0.10, h: 0.975, lean: 0.07, arm: 1.0, elbow: 0.60, strike: -0.22 },
  { v: 2.2, step: 0.36, duty: 0.40, lift: 0.20, h: 0.930, lean: 0.09, arm: 0.9, elbow: 1.40, strike: -0.05 },
  { v: 3.4, step: 0.345, duty: 0.34, lift: 0.27, h: 0.925, lean: 0.12, arm: 0.9, elbow: 1.55, strike: -0.03 },
  { v: 5.6, step: 0.285, duty: 0.28, lift: 0.34, h: 0.925, lean: 0.20, arm: 0.9, elbow: 1.60, strike: 0.10 },
];
export function gaitAt(v, out = {}) {
  let i = 0;
  while (i < GAIT.length - 2 && v > GAIT[i + 1].v) i++;
  const a = GAIT[i], b = GAIT[i + 1], t = clamp((v - a.v) / (b.v - a.v), 0, 1);
  for (const k in a) out[k] = lerp(a[k], b[k], t);
  return out;
}

const a1 = new Vector3(), a2 = new Vector3(), a3 = new Vector3(), a4 = new Vector3(), a5 = new Vector3(), a6 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion();
const bx = new Vector3(), by = new Vector3(), bz = new Vector3();

function basis(x, y, z, out) { // quaternion from three orthonormal axes
  const m00 = x.x, m10 = x.y, m20 = x.z, m01 = y.x, m11 = y.y, m21 = y.z, m02 = z.x, m12 = z.y, m22 = z.z;
  const tr = m00 + m11 + m22; let s;
  if (tr > 0) { s = 0.5 / sqrt(tr + 1); return out.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s); }
  if (m00 > m11 && m00 > m22) { s = 2 * sqrt(1 + m00 - m11 - m22); return out.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s); }
  if (m11 > m22) { s = 2 * sqrt(1 + m11 - m00 - m22); return out.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s); }
  s = 2 * sqrt(1 + m22 - m00 - m11); return out.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s);
}

// Two-bone IK in world space. Returns the thigh orientation and the knee angle.
function legIK(hip, ankle, forward, out) {
  a1.copy(ankle).sub(hip);
  const d = clamp(a1.length(), 0.25, LEG * 0.998);
  a1.normalize();                                    // hip → ankle
  const cosK = clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1);
  out.knee = PI - acos(cosK);
  const alpha = acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
  // hinge axis: perpendicular to the leg, pointing to the character's left
  bx.copy(a1).cross(forward).negate();               // (down × forward) = -left... see note
  if (bx.lengthSq() < 1e-6) bx.set(1, 0, 0); bx.normalize();
  // rotate "down the leg" forward by alpha about the hinge to get the thigh direction
  a2.copy(a1).applyAxisAngle(bx, -alpha);
  by.copy(a2).negate();                              // thigh +Y points from knee to hip
  bz.copy(bx).cross(by);
  basis(bx, by, bz, out.thigh);
  return out;
}

// One tick of a minimum-acceleration move: from the current state (p, v) to `goal`, arriving with speed `vf`
// after T seconds. Re-solved every tick, so the goal may drift while the foot is in the air.
function glide(p, v, a, goal, vf, T, dt, k, limit) {
  a[k] = clamp((6 * (goal[k] - p[k]) - (4 * v[k] + 2 * vf) * T) / (T * T), -limit, limit);
  p[k] += v[k] * dt + 0.5 * a[k] * dt * dt;
  v[k] += a[k] * dt;
}

export class Brain {
  constructor(rig, muscles, terrain) {
    this.rig = rig; this.muscles = muscles; this.terrain = terrain;
    this.balance = new Balance(rig);
    this.input = { move: new Vector3(), heading: 0, crouch: 0 };
    this.mode = 'stand';
    this.time = 0;
    this.phase = 0;                     // gait clock 0..1, one full cycle = left step + right step
    this.heading = 0; this.headingRate = 0;
    this.vDes = new Vector3();          // smoothed desired velocity
    this.gait = gaitAt(0);
    this.cop = new Vector3();           // centre of pressure we are actually asking for
    this.vCmd = new Vector3();          // vDes plus a slow correction for steady speed error
    this.want = new Vector3();          // pressure point the pendulum needs
    this.stepWidth = 0.2; this.swapIn = 0;
    this.wantMin = -0.02; this.wantMax = 0.13;   // keep some sole in reserve for posture
    this.vBias = new Vector3(); this.vSum = new Vector3(); this.vN = 0;
    this.runAcc = { air: 4, ground: 40 };
    this.running = false; this.speed = 0;
    this.turnLead = 1; this.cross = { run: 0.0, short: 0.11, long: -0.03 }; this.maxStep = { walk: 0.46, run: 0.62 };
    this.legCap = { walk: [120, 250], run: [350, 700] };
    this.runK = { kp: 90, kd: 14 }; this.runFoot = { half: 0.5, k: 0.08 };
    this.landSpeed = 0.5; this.Tmin = 0.07; this.accMax = 40; this.swingK = { kp: 900, kd: 60 };
    this.trunkGain = { kp: 60, kd: 15, cap: 30, spine: 1000, spineD: 40 }; this.runTrunk = { kp: 120, kd: 22, cap: 70 };
    this.groundY = 0;
    const n = rig.byName;
    this.pelvis = n.pelvis; this.chest = n.chest;
    this.legs = ['L', 'R'].map((s, i) => ({
      side: i ? -1 : 1, i,
      thigh: n['thigh' + s], shin: n['shin' + s], foot: n['foot' + s],
      state: 'stance', t: 1, s: 0, load: 1, unload: 1,
      toe: new Vector3(), footFwd: new Vector3(), peel: 0, u: 0,
      lift: new Vector3(), liftPitch: 0, liftYaw: 0, path: { p: new Vector3(), v: new Vector3(), a: new Vector3() },
      target: new Vector3(), targetN: new Vector3(0, 1, 0), targetSet: false, yaw: 0,
      ankle: new Vector3(), force: 0,
      sole: [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ part: n['foot' + s], sx, sz, p: new Vector3(), f: new Vector3(), w: 0, load: 0, mu: 0.8 })),
      ik: { thigh: new Quaternion(), knee: 0 }, ik2: { thigh: new Quaternion(), knee: 0 },
    }));
    this.arms = ['L', 'R'].map((s, i) => ({ side: i ? -1 : 1, upper: n['upperArm' + s], fore: n['forearm' + s] }));
    this.fwd = new Vector3(0, 0, 1); this.left = new Vector3(1, 0, 0);
    this.debug = {};
  }

  get dt() { return PHYSICS.dt; }

  // ── main entry: call once per physics step, before world.step() ─────────────
  tick() {
    const { rig, balance, muscles } = this;
    this.time += this.dt;
    rig.read();
    balance.groundY = this.groundY;
    balance.measure();
    muscles.com.copy(balance.com);
    this.#senseFeet();
    this.#steer();
    this.#clock();
    this.#legs();
    this.#trunk();
    this.#arms();
    muscles.solve();
    rig.applyTorques();
  }

  // ── what the feet feel, straight from the physics engine ────────────────────
  #senseFeet() {
    const w = this.rig.world;
    for (const L of this.legs) {
      const col = L.foot.collider;
      L.force = 0; L.touch = false;
      w.contactPairsWith(col, (other) => {
        w.contactPair(col, other, (m) => {
          for (let k = 0; k < m.numContacts(); k++) L.force += m.contactImpulse(k) / this.dt;
          if (m.numSolverContacts() > 0) L.touch = true;
        });
      });
      L.air = L.touch ? 0 : (L.air ?? 0) + this.dt; // seconds since this foot last felt the floor
      L.ankle.copy(L.foot.jointPos);
      // The sole we WANT to stand on: a flat rectangle under the ankle. Using this (not the raw contact
      // points) means a tipped foot is automatically pressed flat again. It is a little smaller than the
      // real sole so the pressure never sits right on an edge, where the foot would start to roll.
      const yaw = this.#yawOf(L.foot);
      const fx = sin(yaw), fz = cos(yaw), lx = cos(yaw), lz = -sin(yaw);
      for (const c of L.sole) {
        const z = c.sz < 0 ? -SOLE.heel : SOLE.toe, x = c.sx * SOLE.half;
        c.p.set(L.ankle.x + fx * z + lx * x, L.ankle.y - ANKLE_H, L.ankle.z + fz * z + lz * x);
      }
    }
  }
  #yawOf(part) { a2.set(0, 0, 1).applyQuaternion(part.q); return atan2(a2.x, a2.z); }

  // ── steering: turn the player's wish into a speed and heading a body can follow ─
  #steer() {
    const { input, dt } = this;
    const wish = input.move.length();
    let speedGoal = wish, headGoal = input.strafe ? input.heading : wish > 0.05 ? atan2(input.move.x, input.move.z) : input.heading;
    let e = headGoal - this.heading; e = atan2(sin(e), cos(e));

    // Nobody turns on a dime at speed: side force is limited, so the turn rate drops as speed goes up,
    // and a sharp turn makes the runner slow down first.
    const v = max(this.speed, this.balance.vel.length() * 0.8);
    const maxRate = min(this.speed < 0.3 ? 2.4 : 1.9, 3.4 / max(v, 0.6));
    const want = clamp(e * 4, -maxRate, maxRate);
    this.headingRate += clamp(want - this.headingRate, -9 * dt, 9 * dt);
    this.heading += this.headingRate * dt;
    this.fwd.set(sin(this.heading), 0, cos(this.heading));
    this.left.set(cos(this.heading), 0, -sin(this.heading));

    if (input.strafe) { // facing one way, moving another (aiming)
      a1.copy(input.move).sub(this.vDes);
      const d = a1.length(), step = 2.4 * dt;
      if (d <= step) this.vDes.copy(input.move); else this.vDes.addScaledVector(a1, step / d);
      this.speed = this.vDes.length();
    } else {
      speedGoal *= clamp(1.25 - abs(e) * 0.75, 0.15, 1);
      this.speed += clamp(speedGoal - this.speed, -4.2 * dt, 2.8 * dt);
      this.vDes.copy(this.fwd).multiplyScalar(this.speed);
    }
    // velocity to walk for: turned half a step ahead, plus the learned correction
    const lead = this.headingRate * this.gait.step * this.turnLead;
    this.vCmd.copy(this.vDes).applyAxisAngle(UP, lead).addScaledVector(this.fwd, this.vBias.z).addScaledVector(this.left, this.vBias.x);
    this.#pickGait();
  }

  // Walking and running are different machines; #changeGait decides when it is safe to swap them.
  #pickGait() {
    const v = this.speed;
    gaitAt(this.running ? max(v, RUN_FROM + 0.2) : min(v, RUN_FROM - 0.1), this.gait);
    const side = abs(this.vDes.dot(this.left));
    this.stepWidth = max(lerp(0.24, 0.09, clamp(v / 2.5, 0, 1)), side * this.gait.step + 0.12);
  }

  // ── gait clock, lift-off and touch-down events ──────────────────────────────
  #clock() {
    const { legs, balance, gait, dt } = this;
    const pts = [];
    for (const L of legs) if (L.state !== 'swing') for (const c of L.sole) pts.push(c.p);
    balance.updateSupport(pts);

    if (this.mode === 'stand') {
      this.standTime = (this.standTime ?? 0) + dt;
      const spread = a1.copy(legs[0].ankle).sub(legs[1].ankle);
      const lat = spread.dot(this.left), fore = spread.dot(this.fwd);
      const badStance = lat < 0.13 || lat > 0.38 || abs(fore) > 0.16;
      const yawOff = max(...legs.map((L) => abs(this.#footYaw(L))));
      if (this.time < 0.15) return; // let the soles settle on the floor first
      if (this.speed > 0.08 || balance.margin < 0.015 || (this.standTime > 0.5 && (badStance || yawOff > 0.5))) this.#startStepping();
      return;
    }

    this.vSum.add(balance.vel); this.vN++;
    // advance the clock (held for a moment when starting, while the weight shifts off the first foot)
    const T = gait.step * 2;
    if (this.hold > 0) this.hold -= dt; else this.phase = frac(this.phase + dt / T);
    for (const L of legs) {
      const ph = frac(this.phase + (L.i ? 0.5 : 0));
      L.phase = ph; L.t += dt;
      if (L.state !== 'swing') {
        const O = legs[1 - L.i];
        if (L.state === 'stance' && !this.running && ph >= 0.5 && O.state === 'stance' && !(this.hold > 0)) this.#heelOff(L);
        if (ph >= gait.duty && ph < 0.98) this.#liftOff(L);
      } else {
        const s = (ph - gait.duty) / (1 - gait.duty);
        const wrapped = ph < gait.duty;
        if (L.touch && L.force > 20 && (L.s > 0.55 || wrapped)) {
          this.phase = frac((L.i ? 0.5 : 0) + 0.0001); // this foot's stance begins now
          this.#touchDown(L);
          for (const O of legs) O.phase = frac(this.phase + (O.i ? 0.5 : 0));
          break;
        } else if (wrapped) {        // late: hold the clock and keep reaching for the floor
          this.phase = frac(1 - 1e-4 + (L.i ? 0.5 : 0));
          L.phase = 1 - 1e-4; L.s = 1; L.late = (L.late ?? 0) + dt;
        } else L.s = clamp(s, 0, 1);
      }
    }

    this.#changeGait();

    // stop when nothing asks us to move and the capture point is safely inside the feet
    if (this.speed < 0.05 && legs[0].state !== 'swing' && legs[1].state !== 'swing') {
      const lat = a1.copy(legs[0].ankle).sub(legs[1].ankle).dot(this.left);
      const fore = abs(a1.dot(this.fwd));
      if (balance.margin > 0.03 && lat > 0.13 && lat < 0.36 && fore < 0.14) {
        this.mode = 'stand'; this.standTime = 0;
        for (const L of legs) L.state = 'stance';
      }
    }
  }

  #footYaw(L) { // foot heading relative to the body heading
    const y = this.#yawOf(L.foot) - this.heading;
    return atan2(sin(y), cos(y));
  }

  #startStepping() {
    const { legs, balance, gait } = this;
    // step with the foot on the side we are falling to; if falling straight, the one further behind
    const mid = a1.copy(legs[0].ankle).add(legs[1].ankle).multiplyScalar(0.5);
    const off = a2.copy(balance.icp).sub(mid);
    const latOff = off.dot(this.left);
    let i;
    if (abs(latOff) > 0.07) i = latOff > 0 ? 0 : 1;
    else {
      const dir = this.speed > 0.05 ? a3.copy(this.vDes).normalize() : a3.copy(off).normalize();
      i = legs[0].ankle.dot(dir) < legs[1].ankle.dot(dir) ? 0 : 1;
    }
    this.mode = 'walk';
    // enter the cycle just before this foot's lift-off, leaving a moment to shift weight off it
    const urgent = balance.margin < 0.0;
    this.hold = urgent ? 0 : 0.10;
    const at = urgent || gait.duty < 0.5 ? gait.duty : 0.5; // phase of the stepping foot
    this.phase = frac(at + (i ? 0.5 : 0));
    for (const L of legs) { L.t = 1; L.phase = frac(this.phase + (L.i ? 0.5 : 0)); }
  }

  // Pre-swing: the other foot has landed, so this heel peels off while the toes still push.
  // The ankle travels on a circle around the toes, which gives the leg a running start into the swing.
  #heelOff(L) {
    L.state = 'toeoff'; L.u = 0;
    const yaw = this.#yawOf(L.foot);
    L.liftYaw = yaw; L.footFwd.set(sin(yaw), 0, cos(yaw));
    L.toe.copy(L.ankle).addScaledVector(L.footFwd, TOE); L.toe.y = L.ankle.y - ANKLE_H;
    const back = a1.copy(L.thigh.jointPos).sub(L.ankle).dot(this.fwd);
    L.peel = clamp(back / 0.36, 0.05, 1) * 0.75;     // how far the heel will rise (rad)
  }
  #liftOff(L) {
    if (L.state !== 'toeoff') { // straight from a flat foot (first step, running, emergency step)
      L.path.p.copy(L.ankle); L.path.a.set(0, 0, 0);
      L.path.v.copy(L.foot.w).cross(a2.copy(L.ankle).sub(L.foot.p)).add(L.foot.v).clampLength(0, 2.5);
      L.liftYaw = this.#yawOf(L.foot);
    }
    L.path.a.set(0, 0, 0);
    L.state = 'swing'; L.t = 0; L.s = 0; L.late = 0;
    L.lift.copy(L.path.p);
    a2.set(0, 0, 1).applyQuaternion(L.foot.q);
    L.liftPitch = -Math.asin(clamp(a2.y, -1, 1));
    L.targetSet = false;
  }
  #touchDown(L) {
    L.state = 'stance'; L.t = 0; L.s = 0;
    // once per step: learn the steady speed error (integral action at step rate, in body axes so it turns with us)
    if (this.vN > 20) {
      const avg = this.vSum.multiplyScalar(1 / this.vN), lim = this.running ? 1.6 : 0.45, B = this.vBias;
      a2.copy(this.vDes).sub(avg);
      const turning = clamp(1 - abs(this.headingRate), 0, 1);
      B.x = clamp(B.x + 0.25 * turning * a2.dot(this.left), -0.2, 0.2);
      B.z = clamp(B.z + 0.25 * a2.dot(this.fwd), -lim, lim);
      this.vSum.set(0, 0, 0); this.vN = 0;
    }
  }

  // Swap between walking and running half-way through a step: one leg is straight under the body and the
  // other is passing it, which is the one instant both gaits have in common.
  #changeGait() {
    const want = this.running ? !(this.speed < RUN_FROM - 0.05 && this.balance.vel.length() < 2.7) : this.speed > RUN_FROM + 0.05;
    if (want === this.running) return;
    const B = this.legs.find((L) => L.state === 'swing'), A = this.legs[B ? 1 - B.i : 0];
    if (!B || A.state !== 'stance' || B.s < 0.35 || B.s > 0.65) return;
    this.running = want; this.#pickGait();
    B.phase = this.gait.duty + B.s * (1 - this.gait.duty);
    this.phase = frac(B.phase - (B.i ? 0.5 : 0)); A.phase = frac(B.phase + 0.5);
  }

  // ── legs: stance pushes, swing reaches for the foothold ─────────────────────
  #legs() {
    const { legs, balance, gait, dt, muscles, rig } = this;
    const stance = legs.filter((L) => L.state !== 'swing' && !(L.air > 0.012));
    const Tst = gait.duty * 2 * gait.step, Tsw = (1 - gait.duty) * 2 * gait.step;

    // floor height under the body, from the planted feet
    if (stance.length) {
      let y = 0, w = 0;
      for (const L of stance) { if (L.state === 'toeoff') continue; const k = clamp(L.t / 0.12, 0.05, 1); y += k * (L.ankle.y - ANKLE_H); w += k; }
      if (w) this.groundY += (min(y / w, this.groundY + 0.5) - this.groundY) * (1 - exp(-dt * 12));
    }

    // centre of pressure the pendulum is currently rolling over
    let fx = 0, fz = 0, fn = 0;
    for (const c of muscles.contacts) { fx += c.p.x * c.f.y; fz += c.p.z * c.f.y; fn += c.f.y; }
    if (fn > 50) { a1.set(fx / fn, this.groundY, fz / fn); this.cop.lerp(a1, this.cop.lengthSq() ? 0.2 : 1); }

    // ── wanted acceleration of the body ──
    const { com, vel } = balance;
    const acc = muscles.wantAcc.set(0, 0, 0);
    const pelY = this.pelvis.p.y - this.groundY, pelV = this.pelvis.v.y;
    if (this.mode === 'stand') {
      const mid = a1.set(0, 0, 0);
      for (const L of legs) mid.addScaledVector(L.ankle, 0.5);
      mid.addScaledVector(this.fwd, 0.045);
      acc.x = 22 * (mid.x - com.x) - 9 * vel.x; acc.z = 22 * (mid.z - com.z) - 9 * vel.z;
    } else if (!this.running) this.#rollOver(acc, stance);
    // height
    let hDes = gait.h, vDes = 0, ff = 0;
    if (!this.running) {
      // walking: the hips ride a shallow arc, lowest while both feet are down, highest over a straight leg
      if (this.mode === 'walk') {
        const len = this.speed * gait.step, reach = sqrt(LEG * LEG * 0.984 - (len * 0.42) ** 2) + ANKLE_H + HIP_DROP + 0.015;
        const low = min(hDes, reach), sigma = frac(this.phase * 2 - (gait.duty * 2 - 1) * 0.5);
        hDes = lerp(low, hDes, sin(PI * sigma) ** 2);
      }
      // and must be low enough for the swing foot to reach its foothold
      for (const L of legs) if (L.state === 'swing' && L.targetSet && L.s > 0.4) {
        const hip = a1.copy(L.thigh.jointPos).addScaledVector(vel, (1 - L.s) * Tsw);
        const d = hypot(hip.x - L.target.x, hip.z - L.target.z);
        const reach = sqrt(max(0.05, (LEG * 0.99) ** 2 - d * d)) + HIP_DROP + (L.target.y - this.groundY) + 0.08 * (1 - smooth((L.s - 0.4) / 0.5));
        hDes = min(hDes, max(reach, gait.h - 0.07));
      }
      hDes = max(hDes, 0.55);
      // critically damped follower → a smooth height with a matching speed
      this.hSmooth ??= pelY; this.hRate ??= 0;
      const ha = 400 * (hDes - this.hSmooth) - 40 * this.hRate;
      this.hRate += ha * dt; this.hSmooth += this.hRate * dt;
      acc.y = clamp(90 * (this.hSmooth - pelY) + 18 * (this.hRate - pelV), -2.5, 6);
    } else if (stance.length) this.#bounce(acc, stance[0], Tst, pelY, pelV);
    else { acc.set(0, -PHYSICS.gravity, 0); this.hSmooth = pelY; this.hRate = pelV; }  // in the air: nothing to push on
    acc.y = clamp(acc.y, -PHYSICS.gravity, 35);

    // ── contacts offered to the muscle solver ──
    muscles.contacts.length = 0;
    for (const L of legs) {
      // a "standing" foot that has lost the floor must not push: it reaches back down instead
      const planted = L.state === 'stance' && L.air < 0.012;
      L.floating = L.state === 'stance' && !planted;
      for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = planted;
      if (!planted) rig.setTone(L.foot, 0, 0.5);
      if (L.state === 'swing' || L.floating) { for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; } continue; }
      if (planted) {
        const other = legs[1 - L.i];
        const load = this.running || other.state !== 'toeoff' ? 1 : smooth(0.1 + 0.9 * other.u);
        for (const c of L.sole) { c.load = load; muscles.contacts.push(c); }
        // keep the sole parallel to the ground with a stiff IMPLICIT spring at the ankle
        q1.setFromAxisAngle(UP, this.#yawOf(L.foot));
        const u = L.phase / gait.duty, peel = this.running ? 0.75 * smooth((u - 0.5) / 0.5) : 0;
        if (peel > 0) { // running: the heel leaves the ground well before the toes do
          q1.multiply(q2.setFromAxisAngle(X, peel));
          for (const c of L.sole) if (c.sz < 0) c.load = max(0.001, 1 - smooth((u - 0.45) / 0.2));
        }
        rig.holdWorld(L.foot, q1, ANKLE_K, ANKLE_D);
      } else {
        for (const c of L.sole) { // only the toes still push, and they fade out
          if (c.sz < 0) { { c.f.set(0, 0, 0); c.w = 0; } continue; }
          c.p.copy(L.toe).addScaledVector(this.left, c.sx * SOLE.half);
          c.load = 1 - smooth(L.u); muscles.contacts.push(c);
        }
      }
    }

    for (const L of legs) {
      if (L.state === 'toeoff') this.#peel(L);
      else if (L.state === 'swing') this.#swing(L, Tsw, Tst);
      else if (L.floating) this.#reachDown(L);
    }
  }

  // Walking = rolling over a planted foot like an inverted pendulum, once per step.
  // Work out where ξ should be when the next foot takes over, and which pressure point under the
  // current foot (`want`) steers it there. What the foot cannot fix, the next foothold will.
  #rollOver(acc, stance) {
    const { balance, gait, legs } = this, { com, omega, icp } = balance;
    const T = gait.step, Tds = (2 * gait.duty - 1) * T, E = exp(omega * T);
    const W = this.stepWidth;
    // S = the foot we are rolling over: the most recently planted one
    let S = stance[0] ?? legs[0];
    if (stance.length === 2) S = legs[0].phase < legs[1].phase ? legs[0] : legs[1];
    const N = legs[1 - S.i];
    const p0 = a1.copy(S.ankle).addScaledVector(this.fwd, COP_FWD); p0.y = this.groundY;
    // time until the other foot takes over
    const tr = max(0, 0.5 - S.phase) * 2 * T + Tds * 0.5;
    this.swapIn = tr;
    const e = max(1.35, exp(omega * tr));
    // where ξ should be at that moment for a steady walk at the wanted velocity
    const vc = this.vCmd;
    const end = a2.copy(p0).addScaledVector(vc, T + T / (E - 1)).addScaledVector(this.left, N.side * (W - W / (1 + E)));
    const want = this.want.copy(end).addScaledVector(icp, -e).multiplyScalar(1 / (1 - e));
    // clip to the sole
    const d = a3.copy(want).sub(S.ankle);
    const f = clamp(d.dot(this.fwd), this.wantMin, this.wantMax), l = clamp(d.dot(this.left), -SOLE.half * 0.9, SOLE.half * 0.9);
    want.copy(S.ankle).addScaledVector(this.fwd, f).addScaledVector(this.left, l); want.y = this.groundY;
    if (N.state !== 'swing') {
      // Double support: the pressure may sit anywhere between the old toes and the new sole, which is by far
      // the best moment to steer ξ. Aim for where a steady walk would have it when the old foot lifts.
      const u = N.state === 'toeoff' ? N.u : 0.3, left = max(0.09, (1 - u) * Tds);
      const ref = a4.copy(end).sub(p0).multiplyScalar(exp(-omega * (T - Tds * 0.5))).add(p0);
      const ed = exp(omega * left);
      const p = ref.addScaledVector(icp, -ed).multiplyScalar(1 / (1 - ed));
      const old = a5.copy(N.state === 'toeoff' ? N.toe : N.ankle); old.y = this.groundY;
      if (N.state !== 'toeoff') old.addScaledVector(this.fwd, COP_FWD);
      const span = a6.copy(p0).sub(old), len2 = max(1e-4, span.lengthSq());
      const lam = clamp(p.sub(old).dot(span) / len2, smooth((u - 0.25) / 0.75), 1);
      if (lam < 1) want.copy(old).addScaledVector(span, lam);
    }
    want.y = this.groundY;
    const w2 = omega * omega;
    acc.x = w2 * (com.x - want.x); acc.z = w2 * (com.z - want.z);
    acc.clampLength(0, 6);
  }

  // Running = bouncing on one leg at a time. The push is a half-sine whose average carries the body
  // through the flight that follows; the pressure point under the foot trims the speed.
  #bounce(acc, L, Tst, pelY, pelV) {
    const { gait, balance } = this, { com, vel } = balance, g = PHYSICS.gravity;
    const u = clamp(L.phase / gait.duty, 0, 1), Ts = gait.step, Tf = Ts - Tst, t = u * Tst;
    const aFF = g * ((Ts / Tst) * (PI / 2) * sin(PI * u) - 1);
    const vRef = -g * Tf / 2 + g * (Ts / 2) * (1 - cos(PI * u)) - g * t;
    const yRef = gait.h - g * Tf / 2 * t + g * (Ts / 2) * (t - (Tst / PI) * sin(PI * u)) - g * t * t / 2;
    acc.y = aFF + this.runK.kp * (yRef - pelY) + this.runK.kd * (vRef - pelV);
    acc.y = clamp(acc.y, -g * 0.9, 32);
    // pressure rolls from mid-foot to toes; shift it back to speed up, forward to slow down
    const err = a1.copy(this.vCmd).sub(vel);
    const f = clamp(lerp(0.03, 0.14, smooth(u)) - 0.06 * err.dot(this.fwd), -SOLE.heel, SOLE.toe);
    const l = clamp(-0.06 * err.dot(this.left), -SOLE.half, SOLE.half);
    const want = this.want.copy(L.ankle).addScaledVector(this.fwd, f).addScaledVector(this.left, l);
    const k = (g + acc.y) / max(0.5, com.y - this.groundY);
    acc.x = k * (com.x - want.x); acc.z = k * (com.z - want.z);
    this.hSmooth = pelY; this.hRate = pelV;
    this.swapIn = max(0, (1 - u) * Tst) + Tf;
  }

  #foothold(L, tr, Tst) {
    const { balance, gait, legs } = this;
    const { com, vel, omega } = balance;
    const other = legs[1 - L.i];
    const W = this.stepWidth;
    const p = a3;
    if (!this.running) {
      const xi = balance.predict(this.want, this.swapIn, a4);
      const E = exp(omega * gait.step);
      p.copy(xi).addScaledVector(this.vCmd, -gait.step / (E - 1));
      p.addScaledVector(this.left, L.side * W / (1 + E));
    } else {
      p.copy(com).addScaledVector(vel, tr + Tst * this.runFoot.half);
      p.addScaledVector(a4.copy(vel).sub(this.vCmd), this.runFoot.k);
      p.addScaledVector(this.left, L.side * W * 0.5);
    }
    // the point is where the pressure should be: put the ankle a little behind it
    p.addScaledVector(this.fwd, -COP_FWD);
    // never cross the legs, never over-reach
    const base = other.state === 'stance' ? other.ankle : a5.copy(com).addScaledVector(this.left, -L.side * W * 0.5);
    const lat = a4.copy(p).sub(base).dot(this.left) * L.side;
    // (a long step may land a little across the midline, as people do in a turn; a short one may not)
    const apart = abs(a6.copy(p).sub(base).dot(this.fwd));
    const minLat = this.running ? this.cross.run : lerp(this.cross.short, this.cross.long, smooth((apart - 0.15) / 0.25));
    if (other.state === 'stance' && lat < minLat) p.addScaledVector(this.left, L.side * (minLat - lat));
    const hip = a5.copy(L.thigh.jointPos).addScaledVector(vel, tr);
    a4.set(p.x - hip.x, 0, p.z - hip.z);
    const maxD = this.running ? this.maxStep.run : this.maxStep.walk, dd = a4.length();
    if (dd > maxD) p.set(hip.x + a4.x * maxD / dd, p.y, hip.z + a4.z * maxD / dd);
    return p;
  }

  #peel(L) {
    const { gait, muscles, dt } = this;
    const Tds = max(0.04, (2 * gait.duty - 1) * gait.step);
    L.u = clamp((L.phase - 0.5) / (gait.duty - 0.5), 0, 1);
    const th = L.peel * L.u * L.u, dth = 2 * L.peel * L.u / Tds, ddth = 2 * L.peel / (Tds * Tds);
    const s = sin(th), c = cos(th), dx = TOE * s + ANKLE_H * c, dy = TOE * c - ANKLE_H * s; // d(ankle)/dθ
    const P = L.path;
    P.p.copy(L.toe).addScaledVector(L.footFwd, -TOE * c + ANKLE_H * s); P.p.y += TOE * s + ANKLE_H * c;
    P.v.copy(L.footFwd).multiplyScalar(dx * dth); P.v.y = dy * dth;
    P.a.copy(L.footFwd).multiplyScalar(dx * ddth); P.a.y = dy * ddth;
    this.#aimLeg(L);
    const Tft = muscles.targets[L.foot.i];
    Tft.q.setFromAxisAngle(UP, L.liftYaw).multiply(q1.setFromAxisAngle(X, th));
    Tft.w.copy(this.left).multiplyScalar(dth); Tft.kp = 900; Tft.kd = 60;
  }

  #reachDown(L) {
    const P = L.path, T = this.muscles.targets[L.foot.i];
    P.p.copy(L.ankle); P.p.y -= 0.03 + L.air * 0.6; P.v.set(0, -0.5, 0);
    this.#aimLeg(L);
    T.q.setFromAxisAngle(UP, this.#yawOf(L.foot)); T.w.set(0, 0, 0); T.kp = 900; T.kd = 60;
  }

  // Thigh and knee targets that put the ankle on its path, including the speed of the path
  #aimLeg(L) {
    const { muscles, dt } = this, P = L.path;
    const hip = L.thigh.jointPos, h2 = this._h ??= new Vector3(), next = this._b ??= new Vector3();
    h2.copy(this.pelvis.w).cross(a5.copy(hip).sub(this.pelvis.p)).add(this.pelvis.v).multiplyScalar(dt).add(hip);
    next.copy(P.p).addScaledVector(P.v, dt);
    legIK(hip, P.p, this.fwd, L.ik);
    legIK(h2, next, this.fwd, L.ik2);
    const Tth = muscles.targets[L.thigh.i], Tsh = muscles.targets[L.shin.i];
    Tth.q.copy(L.ik.thigh); rotationError(L.ik2.thigh, L.ik.thigh, Tth.w).multiplyScalar(1 / dt).clampLength(0, 14);
    const K = this.swingK; Tth.kp = K.kp; Tth.kd = K.kd;
    Tsh.angle = L.ik.knee; Tsh.rate = clamp((L.ik2.knee - L.ik.knee) / dt, -18, 18); Tsh.kp = K.kp; Tsh.kd = K.kd;
    const C = this.running ? this.legCap.run : this.legCap.walk; Tth.cap = C[0]; Tsh.cap = C[1];
  }

  #swing(L, Tsw, Tst) {
    const { gait, muscles, balance, dt } = this;
    const tr = (1 - L.s) * Tsw;
    const p = this.#foothold(L, tr, Tst);
    const y = this.terrain.height(p.x, p.z, this.groundY + 0.6, this.groundY);
    // a pitched foot touches heel (or toe) first, so its ankle is a little higher when it lands
    const land = gait.strike;
    p.y = y + ANKLE_H * cos(land) + (land < 0 ? -0.07 : 0.2) * sin(land); (this.debug.raw ??= new Vector3()).copy(p);
    if (!L.targetSet) { L.target.copy(p); L.targetSet = true; }
    else L.target.lerp(p, 1 - exp(-dt * 40));

    // The ankle glides along a least-effort path that is re-planned every tick from where the path is NOW
    // to where the foot is needed. A push mid-step bends the path smoothly instead of snapping it.
    const T = max(tr - 0.01, this.Tmin), P = L.path, k = this.landSpeed;
    // With both feet in the air there is nothing to push against: whip one leg forward and the trunk is
    // thrown forward too. So a runner's trailing leg only "follows through" until the other foot is down.
    let A = this.accMax;
    if (this.running) A = this.legs[1 - L.i].state === 'swing' && L.s < 0.5 ? this.runAcc.air : this.runAcc.ground + 12 * this.speed;
    glide(P.p, P.v, P.a, L.target, this.vDes.x * k, T, dt, 'x', A); glide(P.p, P.v, P.a, L.target, this.vDes.z * k, T, dt, 'z', A);
    const apex = max(L.lift.y, L.target.y) + gait.lift, Tup = (0.4 - L.s) * Tsw;
    if (Tup > 0.04) { a4.y = apex; glide(P.p, P.v, P.a, a4, 0, Tup, dt, 'y', A); }
    else { a4.y = L.target.y - (L.late ? 0.03 + L.late * 0.5 : 0); glide(P.p, P.v, P.a, a4, -0.2, T, dt, 'y', A); }

    this.#aimLeg(L);
    const Tft = muscles.targets[L.foot.i];

    // foot pitch: toe-off → level → heel-strike
    const pitchAt = (s) => s < 0.5 ? lerp(L.liftPitch, 0.0, smooth(s / 0.5)) : lerp(0.0, gait.strike, smooth((s - 0.5) / 0.4));
    // land pointing where the body will face halfway through the next stance
    let dy = this.heading + this.headingRate * (tr + Tst * 0.35) - L.liftYaw; dy = atan2(sin(dy), cos(dy));
    const yaw = L.liftYaw + dy * smooth(L.s / 0.8);
    Tft.q.setFromAxisAngle(UP, yaw).multiply(q1.setFromAxisAngle(X, pitchAt(L.s)));
    Tft.w.copy(this.left).multiplyScalar(clamp((pitchAt(L.s + dt / Tsw) - pitchAt(L.s)) / dt, -12, 12));
    Tft.kp = 900; Tft.kd = 60;
  }

  // ── pelvis, spine, head ─────────────────────────────────────────────────────
  #trunk() {
    const { muscles, gait, rig } = this;
    const n = rig.byName, T = muscles.targets;
    const moving = this.mode === 'walk' ? clamp(this.speed / 1.2, 0, 1) : 0;
    const c = cos(2 * PI * this.phase);
    const yawPelvis = -0.10 * moving * c, yawChest = 0.09 * moving * c;
    const accF = clamp(a1.copy(this.vDes).sub(this.balance.vel).dot(this.fwd), -1.5, 1.5);
    const lean = gait.lean + 0.03 * accF;
    const bank = clamp(this.speed * this.headingRate / 9.81, -0.35, 0.35) * 0.8; // lean into the turn
    const set = (part, yaw, pitch, roll, kp, kd) => {
      const t = T[part.i];
      t.q.setFromAxisAngle(UP, this.heading + yaw).multiply(q1.setFromAxisAngle(X, pitch)).multiply(q2.setFromAxisAngle(a1.set(0, 0, 1), roll));
      t.w.set(0, this.headingRate, 0); t.kp = kp; t.kd = kd; t.cap = this.running ? this.runTrunk.cap : this.trunkGain.cap;
    };
    const G = this.running ? { ...this.trunkGain, ...this.runTrunk } : this.trunkGain;
    set(n.pelvis, yawPelvis, lean * 0.6, bank, G.kp, G.kd);
    set(n.abdomen, (yawPelvis + yawChest) * 0.5, lean * 0.85, bank, G.kp, G.kd);
    set(n.chest, yawChest, lean, bank, G.kp, G.kd);
    // the spine itself is a stiff implicit spring, so pelvis, belly and chest move as one column
    const rel = this._rel ??= new Quaternion();
    rig.holdRelative(n.abdomen, rel.copy(T[n.pelvis.i].q).conjugate().multiply(T[n.abdomen.i].q), G.spine, G.spineD);
    rig.holdRelative(n.chest, rel.copy(T[n.abdomen.i].q).conjugate().multiply(T[n.chest.i].q), G.spine, G.spineD);
    set(n.head, 0, lean * 0.3, 0, 220, 28);
  }

  // ── arms: each arm swings with the OPPOSITE thigh, so the rhythm is free ────
  #arms() {
    const { muscles, gait } = this;
    for (const A of this.arms) {
      const opp = this.legs[A.side > 0 ? 1 : 0].thigh;
      // forward tilt of the opposite thigh relative to vertical, in the body's side plane
      a1.set(0, -1, 0).applyQuaternion(opp.q);
      const swing = atan2(a1.dot(this.fwd), -a1.y);
      const pitch = -(gait.arm * 0.75 * swing) + (this.running ? 0.25 : 0.02);
      const T = muscles.targets[A.upper.i];
      T.q.copy(this.chest.q).multiply(q1.setFromAxisAngle(X, pitch)).multiply(q2.setFromAxisAngle(a2.set(0, 0, 1), A.side * 0.10));
      T.w.copy(this.chest.w); T.kp = 140; T.kd = 20;
      const F = muscles.targets[A.fore.i];
      F.angle = -(gait.elbow + max(0, -pitch) * 0.6); F.rate = 0; F.kp = 140; F.kd = 20;
    }
  }
}
