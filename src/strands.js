// ─────────────────────────────────────────────────────────────────────────────
// strands.js — the named muscles.
//
// muscles.js works out which torque every joint needs. Here that torque is made the way a body makes it: by
// strands that are fixed to two bones, run past a joint, and can only PULL. Each one has
//   · a lever arm    how far it runs from the joint centre: torque = pull × arm
//   · a limit        how hard it can pull, so bending a knee is weaker than straightening it
//   · inertia        it needs a few milliseconds to tense up and a little longer to let go
//   · a speed limit  the faster it shortens, the less it can pull
// What the strands cannot deliver, the joint does not get.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { STRAND } from './config.js';
import { clamp, max } from './util.js';

// [name, joint, axis, direction, lever arm (m), strongest torque (N·m), upper bone, point, lower bone, point]
// Points are given on the standing body (left side; the right side is mirrored). Directions, seen on the lower bone:
//   x: − swings it forward/up (hip, shoulder, elbow), + backward     z: + away from the middle (left side)
const SIDES = [
  ['glutes', 'thigh', 'x', 1, 0.060, 450, 'pelvis', [0.09, 1.04, -0.105], 'thigh', [0.11, 0.80, -0.080]],
  ['hip flexor', 'thigh', 'x', -1, 0.055, 380, 'pelvis', [0.07, 1.05, 0.090], 'thigh', [0.09, 0.80, 0.078]],
  ['outer hip', 'thigh', 'z', 1, 0.055, 320, 'pelvis', [0.145, 1.06, 0.0], 'thigh', [0.165, 0.82, 0.0]],
  ['inner thigh', 'thigh', 'z', -1, 0.050, 260, 'pelvis', [0.025, 0.93, 0.0], 'thigh', [0.040, 0.64, 0.0]],
  ['quads', 'shin', 'x', -1, 0.050, 560, 'thigh', [0.095, 0.88, 0.090], 'shin', [0.095, 0.465, 0.072]],
  ['hamstrings', 'shin', 'x', 1, 0.045, 340, 'thigh', [0.095, 0.90, -0.088], 'shin', [0.095, 0.450, -0.068]],
  ['calf', 'foot', 'x', 1, 0.050, 380, 'shin', [0.095, 0.475, -0.070], 'foot', [0.095, 0.060, -0.062]],
  ['shin muscle', 'foot', 'x', -1, 0.040, 170, 'shin', [0.105, 0.440, 0.068], 'foot', [0.090, 0.080, 0.100]],
  ['outer ankle', 'foot', 'z', 1, 0.035, 110, 'shin', [0.150, 0.400, 0.0], 'foot', [0.142, 0.060, 0.030]],
  ['inner ankle', 'foot', 'z', -1, 0.035, 110, 'shin', [0.042, 0.400, 0.0], 'foot', [0.048, 0.060, 0.030]],
  ['front shoulder', 'upperArm', 'x', -1, 0.045, 110, 'chest', [0.150, 1.505, 0.105], 'upperArm', [0.245, 1.360, 0.062]],
  ['back shoulder', 'upperArm', 'x', 1, 0.045, 110, 'chest', [0.140, 1.460, -0.115], 'upperArm', [0.245, 1.360, -0.062]],
  ['top shoulder', 'upperArm', 'z', 1, 0.045, 90, 'chest', [0.170, 1.555, 0.0], 'upperArm', [0.300, 1.370, 0.0]],
  ['chest muscle', 'upperArm', 'z', -1, 0.045, 100, 'chest', [0.060, 1.420, 0.112], 'upperArm', [0.205, 1.390, 0.045]],
  ['biceps', 'forearm', 'x', -1, 0.040, 80, 'upperArm', [0.245, 1.460, 0.060], 'forearm', [0.245, 1.150, 0.052]],
  ['triceps', 'forearm', 'x', 1, 0.030, 70, 'upperArm', [0.245, 1.460, -0.060], 'forearm', [0.245, 1.190, -0.052]],
  ['belly', 'abdomen', 'x', 1, 0.090, 160, 'pelvis', [0.045, 1.020, 0.104], 'chest', [0.055, 1.290, 0.120]],
  ['lower back', 'abdomen', 'x', -1, 0.060, 160, 'pelvis', [0.040, 1.040, -0.104], 'chest', [0.045, 1.420, -0.120]],
  ['waist', 'abdomen', 'z', -1, 0.120, 220, 'pelvis', [0.150, 1.050, 0.020], 'chest', [0.175, 1.290, 0.040]],
  ['neck front', 'head', 'x', 1, 0.040, 25, 'chest', [0.050, 1.525, 0.085], 'head', [0.045, 1.640, 0.040]],
  ['neck back', 'head', 'x', -1, 0.040, 25, 'chest', [0.055, 1.535, -0.085], 'head', [0.045, 1.660, -0.080]],
];

const t = new Vector3(), w = new Vector3(), q = new Quaternion();

export class Strands {
  constructor(rig) {
    this.rig = rig; this.list = [];
    for (const side of ['L', 'R']) for (const [name, joint, axis, dir, arm, torque, up, a, low, b] of SIDES) {
      const m = side === 'L' ? 1 : -1, part = (n) => rig.byName[n + side] ?? rig.byName[n], P = part(up), C = part(low), J = part(joint);
      const at = (p, v) => new Vector3(v[0] * m, v[1], v[2]).sub(p.at0);
      // sideways pulls mirror from left to right, forward/backward ones do not
      this.list.push({ name: name + ' ' + side, joint: J, axis, dir: axis === 'z' ? dir * m : dir, arm, limit: torque / arm, size: max(0.5, Math.sqrt(torque / arm / 8000)), pull: 0, wish: 0, upper: P, a: at(P, a), lower: C, b: at(C, b) });
    }
    for (const s of this.list) s.rest = s.upper.at0.clone().add(s.a).distanceTo(s.lower.at0.clone().add(s.b));
    // strands per joint and axis; two that do the same job (left and right belly) share it
    this.of = rig.parts.map((p) => ({ x: this.list.filter((s) => s.joint === p && s.axis === 'x'), z: this.list.filter((s) => s.joint === p && s.axis === 'z') }));
    for (const j of this.of) for (const g of [j.x, j.z]) for (const s of g) s.share = 1 / g.filter((o) => o.dir === s.dir).length;
  }

  // `tau`: torque the joint above `part` should produce (world axes). Changed in place to what the strands really give.
  make(part, tau, strength, dt) {
    const group = this.of[part.i], up = this.rig.parts[part.parentIndex];
    if (!group.x.length && !group.z.length) return;
    q.copy(up.q).conjugate(); t.copy(tau).applyQuaternion(q); w.copy(part.w).sub(up.w).applyQuaternion(q);
    for (const k of ['x', 'z']) {
      if (!group[k].length) continue;
      let got = 0;
      for (const s of group[k]) {
        const speed = max(0, w[k] * s.dir) / STRAND.fastest;                              // how fast it shortens, 0..1
        const most = s.limit * strength * clamp((1 - speed) / (1 + 3 * speed), 0.15, 1);
        const wish = clamp(t[k] * s.dir * s.share / s.arm, 0, most);
        const lag = wish > s.pull ? STRAND.tense : STRAND.relax;
        const order = clamp(wish + STRAND.foresight * lag * (wish - s.wish) / dt, 0, most);  // the brain knows about the delay and orders ahead
        s.wish = wish; s.pull += (order - s.pull) * clamp(dt / lag, 0, 1);
        got += s.pull * s.arm * s.dir;
      }
      t[k] = got;
    }
    tau.copy(t).applyQuaternion(up.q);
  }

  // limp: let go
  relax(dt) { for (const s of this.list) s.pull -= s.pull * clamp(dt / STRAND.relax, 0, 1); }
}
