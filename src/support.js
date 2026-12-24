// ─────────────────────────────────────────────────────────────────────────────
// support.js — the optional "hand on the hip".
//
// This is the ONLY place where the character is touched by a force that does not come from its own
// muscles or from the floor. `amount` = 0 (default): fully self-balancing. Raise it while you tune.
// The get-up skill borrows it for a second, because standing up from the floor unaided needs a
// planned motion of its own.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS } from './config.js';
import { clamp, euler, rotationError } from './util.js';

const v1 = new Vector3(), v2 = new Vector3(), q = new Quaternion();

export class HipSupport {
  constructor(body) { this.b = body; this.amount = 0; this.winch = null; this.force = new Vector3(); this.torque = new Vector3(); this.used = false; }

  apply() {
    const { b } = this, out = b.muscles.outside;
    out.F.set(0, 0, 0); out.M.set(0, 0, 0);
    if (this.used) { b.pelvis.body.resetForces(false); this.used = false; }
    const k = clamp(this.amount, 0, 1);
    if (k <= 0.001) return;
    const m = b.rig.totalMass, P = b.pelvis;
    // spring the hips toward their target height, damp sideways drift, keep the pelvis upright
    this.force.set(-m * 3 * (b.balance.vel.x - b.vDes.x), clamp(m * (60 * (b.gait.now.h - b.pelvisY) - 10 * P.v.y), 0, m * PHYSICS.gravity), -m * 3 * (b.balance.vel.z - b.vDes.z)).multiplyScalar(k);
    rotationError(euler(q, b.heading, b.posture.lean * 0.6, b.posture.bank), P.q, this.torque).multiplyScalar(500).addScaledVector(P.w, -50).clampLength(0, 260).multiplyScalar(k);
    this.push();
  }

  push() {
    const { b } = this, P = b.pelvis, out = b.muscles.outside;
    P.body.resetForces(false); P.body.addForce(this.force, true); this.used = true;
    out.F.copy(this.force);
    out.M.copy(v1.copy(P.p).sub(b.balance.com).cross(this.force)).add(this.torque);
    this.extraTorque = v2.copy(this.torque);
  }
}
