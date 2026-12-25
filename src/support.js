// ─────────────────────────────────────────────────────────────────────────────
// support.js — the optional "hand on the hip".
//
// This is the ONLY place where the character is touched by a force that does not come from its own
// muscles or from the floor. `amount` = 0 (the default) means fully self-balancing; raise it while you
// tune. The get-up skill borrows it for about a second (`help`), because standing up from the floor
// without a hand needs a planned motion of its own.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS } from './config.js';
import { clamp, min, max, euler, rotationError } from './util.js';

const v1 = new Vector3(), q = new Quaternion(), g = PHYSICS.gravity;

export class HipSupport {
  constructor(body) {
    this.b = body;
    this.amount = 0;                       // 0..1, the player's slider
    this.roughHand = 0.75;                 // …raised to this on stairs, bars and broken ground (0 = never)
    //   (standing still with both feet on one level he gets none: held upright by the hips he slowly tipped over backwards in front of every stair)
    this.climbHand = 0.4;                  // …and to this while he climbs (climb.js)
    this.slopeHand = 0.2;                  // …but no more than this on a smooth ramp, where he hardly needs it
    this.now = 0;                          // what is in use this moment
    this.help = 0;                         // 0..1, borrowed by the get-up, fades out by itself
    this.steady = 0;                       // seconds of trunk-righting torque left (after a vault)
    this.force = new Vector3(); this.torque = new Vector3();
    this.active = false;
  }

  apply() {
    if (this.spotting) { this.spotting = false; return; }   // a skill has already set this tick's wrench
    const { b } = this;
    const want = clamp(max(this.amount, this.help, b.gait.climb.active ? min(this.roughHand, this.climbHand) * b.gait.climb.hand : b.mode === 'stand' && b.gait.level ? 0 : b.stepped > 0 ? this.roughHand : b.rough > 0 ? min(this.roughHand, this.slopeHand) : 0), 0, 1);
    const k = this.now += clamp(want - this.now, -1.5 * b.dt, 4 * b.dt);
    this.help = max(0, this.help - b.dt / 0.8);
    if (this.steady > 0) { // just after a vault: soften the drop, keep the hips upright, damp sideways drift
      this.steady -= b.dt;
      const f = clamp(this.steady * 4, 0, 1), m = b.rig.totalMass, drift = b.balance.vel.dot(b.left);
      this.force.copy(b.left).multiplyScalar(-m * 4 * drift * f); this.force.y = m * clamp(14 * (-1.4 - b.pelvis.v.y), 0, 1.2 * g) * f;
      this.steer(euler(q, b.heading, b.posture.lean * 0.6, b.posture.bank), 500, 60, 280 * f);
      this.push(); return;
    }
    if (k < 0.002) { this.release(); return; }
    const m = b.rig.totalMass, P = b.pelvis;
    // hold the hips up when they sag, resist drifting off course, keep the pelvis upright
    this.force.set(-m * 4 * (b.balance.vel.x - b.vDes.x), clamp(m * (50 * (b.gait.hSmooth - b.pelvisY) - 8 * (P.v.y - (b.gait.climb.active ? b.gait.hRate : 0))), 0, m * g), -m * 4 * (b.balance.vel.z - b.vDes.z)).multiplyScalar(k);
    this.steer(euler(q, b.heading, b.posture.lean * 0.6, b.posture.bank), 1000, 70, 550 * k, k);
    this.push();
  }

  // how hard this hand really works right now, 0..1 (shown on screen): its force as a share of his weight, or its turning pull as a share of 400 N·m, whichever is more.
  // Not how firmly it is ALLOWED to hold (`now`): on stairs that is 0.4, but it carries only 2% of him
  get level() { return this.active ? clamp(max(this.force.length() / (this.b.rig.totalMass * g), this.torque.length() / 400), 0, 1) : 0; }

  // torque that turns the pelvis toward an orientation
  steer(target, kp, kd, limit, k = 1) {
    rotationError(target, this.b.pelvis.q, this.torque).multiplyScalar(kp).addScaledVector(this.b.pelvis.w, -kd).multiplyScalar(k).clampLength(0, limit);
  }

  // hand the wrench to Rapier, and tell the muscles about it so the legs do not push twice
  push() {
    const { b } = this, P = b.pelvis, out = b.muscles.outside;
    P.body.resetForces(false); P.body.addForce(this.force, true); this.active = true;
    out.F.copy(this.force);
    out.M.copy(v1.copy(P.p).sub(b.balance.com).cross(this.force)).add(this.torque);
  }

  addTorque() { if (this.active) this.b.pelvis.torque.add(this.torque); }

  release() {
    if (!this.active) return;
    this.b.pelvis.body.resetForces(false); this.active = false;
    this.b.muscles.outside.F.set(0, 0, 0); this.b.muscles.outside.M.set(0, 0, 0);
  }
}
