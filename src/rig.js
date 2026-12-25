// ─────────────────────────────────────────────────────────────────────────────
// rig.js — the box-limb ragdoll: Rapier bodies + joints, nothing else.
// No rendering and no brain in here. The renderer reads it, the muscles push it.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PARTS, GROUPS } from './config.js';

const AXES = [3, 4, 5]; // RAPIER.JointAxis.AngX / AngY / AngZ
const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });
const STILL = new Vector3(), _r = new Quaternion(), _w = new Vector3(), _x = new Vector3();
const _a = { x: 0, y: 0, z: 0 }, _q = { x: 0, y: 0, z: 0, w: 1 };

export class Rig {
  constructor(RAPIER, world, position = new Vector3(), heading = 0, groups = GROUPS.ragdoll) {
    this.RAPIER = RAPIER;
    this.world = world;
    this.parts = [];
    this.byName = {};
    this.totalMass = 0;
    const yaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), heading);

    PARTS.forEach((def, i) => {
      const at = new Vector3(...def.at).applyQuaternion(yaw).add(position);
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(at.x, at.y, at.z)
          .setRotation(yaw)
          .setCanSleep(false)
          .setCcdEnabled(false),
      );
      const [hx, hy, hz] = def.half;
      const isFoot = def.name.startsWith('foot');
      // Feet get slightly rounded edges so they do not snag on box seams.
      const r = isFoot ? 0.012 : 0.0;
      const shape = r
        ? RAPIER.ColliderDesc.roundCuboid(hx - r, hy - r, hz - r, r)
        : RAPIER.ColliderDesc.cuboid(hx, hy, hz);
      const collider = world.createCollider(
        shape.setMass(def.mass)
          .setFriction(isFoot ? 1.1 : 0.6)
          .setFrictionCombineRule(isFoot ? RAPIER.CoefficientCombineRule.Max : RAPIER.CoefficientCombineRule.Average)
          .setCollisionGroups(groups),
        body,
      );

      // Solid-box inertia, used by the muscles to turn "I want this acceleration" into torque.
      const k = def.mass / 3;
      const part = {
        ...def, i, body, collider,
        parentIndex: def.parent ? this.byName[def.parent].i : -1,
        inertia: new Vector3(k * (hy * hy + hz * hz), k * (hx * hx + hz * hz), k * (hx * hx + hy * hy)),
        // live state, refreshed by read()
        at0: new Vector3(...def.at),          // where it sits on the standing body
        p: at.clone(), q: yaw.clone(), v: new Vector3(), w: new Vector3(),
        jointPos: new Vector3(), torque: new Vector3(),
        // render interpolation
        p0: at.clone(), q0: yaw.clone(),
      };

      if (def.parent) {
        const parent = this.byName[def.parent];
        part.anchorP = new Vector3(...def.joint).sub(new Vector3(...parent.at));
        part.anchorC = new Vector3(...def.joint).sub(new Vector3(...def.at));
        part.jointHandle = this.#connect(parent, part, def);
      }
      this.parts.push(part);
      this.byName[def.name] = part;
      this.totalMass += def.mass;
    });

    this.children = this.parts.map((p) => this.parts.filter((c) => c.parentIndex === p.i));
    this.read();
  }

  #connect(parent, part, def) {
    const R = this.RAPIER;
    const a = part.anchorP, c = part.anchorC;
    let joint;
    if (def.type === 'hinge') {
      joint = this.world.createImpulseJoint(R.JointData.revolute(a, c, { x: 1, y: 0, z: 0 }), parent.body, part.body, true);
      joint.setLimits(def.limits[0], def.limits[1]);
      joint.configureMotorModel(R.MotorModel.ForceBased);
    } else {
      const raw = this.world.createImpulseJoint(R.JointData.spherical(a, c), parent.body, part.body, true);
      // rapier3d-compat 0.21 hands ball joints back as "Generic", which hides the per-axis motor API.
      // Re-wrapping the same handle gives us the methods; the joint itself is unchanged.
      joint = new R.SphericalImpulseJoint(raw.rawSet, raw.bodySet, raw.handle);
      AXES.forEach((axis, n) => {
        joint.configureMotorModel(axis, R.MotorModel.ForceBased);
        joint.rawSet.jointSetLimits(joint.handle, axis, def.limits[n][0], def.limits[n][1]);
      });
    }
    return joint;
  }

  // The passive "tissue" of a joint: an implicit spring-damper solved INSIDE Rapier's constraint
  // solver. Being implicit it cannot blow up, so all steady stiffness/damping belongs here.
  // target: hinge → angle, ball → Vector3 of per-axis angles.
  setTone(part, stiffness, damping, target = null) {
    const j = part.jointHandle;
    if (!j) return;
    if (part.type === 'hinge') j.configureMotorPosition(target ?? 0, stiffness, damping);
    else {
      j.configureMotorPosition(3, target ? target.x : 0, stiffness, damping);
      j.configureMotorPosition(4, target ? target.y : 0, stiffness, damping);
      j.configureMotorPosition(5, target ? target.z : 0, stiffness, damping);
    }
  }

  // A little damping in a hinge that is meant to move this fast (rad/s)
  moveTone(part, rate, damping) { part.jointHandle?.configureMotorVelocity(rate, damping); }

  // Same implicit spring, but aimed at a WORLD orientation (used to keep a planted sole glued flat).
  holdWorld(part, qWorld, stiffness, damping, qParent = null) {   // qParent: where the parent SHOULD point. The spring then pulls the parent there too
    const parent = this.parts[part.parentIndex], j = part.jointHandle;
    const rel = _r.copy(qParent ?? parent.q).conjugate();
    const w = _w.copy(parent.w).negate().applyQuaternion(rel); // turn against the shin to stay still in the world
    rel.multiply(qWorld);
    const s = rel.w < 0 ? -2 : 2;                              // Rapier measures ball joints as 2·asin(quaternion part)
    j.configureMotor(3, s * Math.asin(rel.x), w.x, stiffness, damping);
    j.configureMotor(4, s * Math.asin(rel.y), w.y, stiffness, damping);
    j.configureMotor(5, s * Math.asin(rel.z), w.z, stiffness, damping);
  }

  // A ball joint in a planted leg already has its bend decided by the hip and the foot. What is left is the
  // twist about the hip→ankle line (knee in / knee out): spring + damp only that.
  holdSwivel(part, qWorld, axisWorld, stiffness, damping) {
    const parent = this.parts[part.parentIndex], j = part.jointHandle;
    const inv = _r.copy(parent.q).conjugate();
    const w = _w.copy(part.w).sub(parent.w).applyQuaternion(inv), a = _x.copy(axisWorld).applyQuaternion(inv);
    w.addScaledVector(a, -w.dot(a));
    const rel = inv.multiply(qWorld), s = rel.w < 0 ? -2 : 2;
    j.configureMotor(3, s * Math.asin(rel.x), w.x, stiffness, damping);
    j.configureMotor(4, s * Math.asin(rel.y), w.y, stiffness, damping);
    j.configureMotor(5, s * Math.asin(rel.z), w.z, stiffness, damping);
  }

  // Implicit spring toward a parent-relative orientation (used to make the spine one springy column).
  // spin: how fast that orientation is meant to change (rad/s, seen from the parent). Without it the damping brakes every turn he means to make
  holdRelative(part, rel, stiffness, damping, spin = STILL) {
    const j = part.jointHandle, s = rel.w < 0 ? -2 : 2;
    j.configureMotor(3, s * Math.asin(rel.x), spin.x, stiffness, damping);
    j.configureMotor(4, s * Math.asin(rel.y), spin.y, stiffness, damping);
    j.configureMotor(5, s * Math.asin(rel.z), spin.z, stiffness, damping);
  }

  // Copy the physics state out of WASM once per step.
  read() {
    for (const p of this.parts) {
      p.p0.copy(p.p); p.q0.copy(p.q);
      p.p.copy(p.body.translation(_a));
      const q = p.body.rotation(_q); p.q.set(q.x, q.y, q.z, q.w);
      p.v.copy(p.body.linvel(_a));
      p.w.copy(p.body.angvel(_a));
    }
    for (const p of this.parts) {
      if (p.parentIndex < 0) continue;
      const parent = this.parts[p.parentIndex];
      p.jointPos.copy(p.anchorP).applyQuaternion(parent.q).add(parent.p);
    }
  }

  // Push the muscle torques into Rapier. Every joint torque is applied twice with opposite signs
  // (child +, parent −): muscles can bend the body but can never lift it by its bootstraps.
  applyTorques() {
    for (const p of this.parts) {
      p.body.resetTorques(false);
      p.body.addTorque(p.torque, true);
    }
  }

  remove() {
    for (const p of this.parts) this.world.removeRigidBody(p.body);
  }
}
