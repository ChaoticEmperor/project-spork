// util.js — the handful of math helpers everything else is written with.
import { Vector3, Quaternion } from 'three';

export const { sin, cos, min, max, sqrt, abs, PI, acos, asin, atan2, hypot, exp, sign, ceil } = Math;
export const clamp = (x, a, b) => min(b, max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const frac = (x) => x - Math.floor(x);
export const wrap = (a) => atan2(sin(a), cos(a));               // angle → −π..π
export const UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);

const t0 = new Vector3(), t1 = new Vector3(), bx = new Vector3(), by = new Vector3(), bz = new Vector3(), qe = new Quaternion();

export const yawOf = (q) => { t0.set(0, 0, 1).applyQuaternion(q); return atan2(t0.x, t0.z); };

// yaw · pitch · roll, in the body's own axes (pitch + = nose down, roll + = lean to the right)
const qp = new Quaternion(), qr = new Quaternion();
export const euler = (out, yaw, pitch, roll = 0) =>
  out.setFromAxisAngle(UP, yaw).multiply(qp.setFromAxisAngle(X, pitch)).multiply(qr.setFromAxisAngle(Z, roll));

// Shortest rotation that turns `from` into `to`, as axis × angle (world space).
export function rotationError(to, from, out) {
  qe.copy(from).conjugate().premultiply(to);
  if (qe.w < 0) { qe.x = -qe.x; qe.y = -qe.y; qe.z = -qe.z; qe.w = -qe.w; }
  const s = sqrt(max(0, 1 - qe.w * qe.w));
  const k = s > 1e-6 ? 2 * atan2(s, qe.w) / s : 2;
  return out.set(qe.x * k, qe.y * k, qe.z * k);
}

// Quaternion from three orthonormal axes
export function basis(x, y, z, out) {
  const m00 = x.x, m10 = x.y, m20 = x.z, m01 = y.x, m11 = y.y, m21 = y.z, m02 = z.x, m12 = z.y, m22 = z.z;
  const tr = m00 + m11 + m22; let s;
  if (tr > 0) { s = 0.5 / sqrt(tr + 1); return out.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s); }
  if (m00 > m11 && m00 > m22) { s = 2 * sqrt(1 + m00 - m11 - m22); return out.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s); }
  if (m11 > m22) { s = 2 * sqrt(1 + m11 - m00 - m22); return out.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s); }
  s = 2 * sqrt(1 + m22 - m00 - m11); return out.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s);
}

// Two-bone IK in world space: where must the upper bone point, and how far must the joint bend, so the
// tip lands on `goal`?  `bend` is the direction the joint should poke out (knee: forward, elbow: back/out).
//   out.upper : orientation of the upper bone (its +Y runs from the joint back to the root)
//   out.angle : hinge angle of the middle joint. Knees fold with a + angle, elbows with a − one.
export function twoBone(root, goal, bend, upperLen, lowerLen, out, elbow = false) {
  t1.copy(goal).sub(root);
  const d = clamp(t1.length(), abs(upperLen - lowerLen) + 0.02, (upperLen + lowerLen) * 0.998);
  t1.normalize();
  out.angle = PI - acos(clamp((upperLen ** 2 + lowerLen ** 2 - d * d) / (2 * upperLen * lowerLen), -1, 1));
  const alpha = acos(clamp((upperLen ** 2 + d * d - lowerLen ** 2) / (2 * upperLen * d), -1, 1));
  bx.copy(bend).cross(t1);                       // hinge axis = bend direction × limb direction
  if (bx.lengthSq() < 1e-6) bx.set(1, 0, 0);
  bx.normalize();
  by.copy(t1).applyAxisAngle(bx, -alpha).negate();
  if (elbow) { bx.negate(); out.angle = -out.angle; }  // same plane, hinge axis kept pointing to the left
  bz.copy(bx).cross(by);
  basis(bx, by, bz, out.upper);
  return out;
}

// One tick of a minimum-acceleration move of one coordinate: from the current state (p, v) to `goal`,
// arriving with speed `vf` after T seconds. Re-solved every tick, so the goal may drift while we move.
export function glide(p, v, a, goal, vf, T, dt, k, limit) {
  a[k] = clamp((6 * (goal[k] - p[k]) - (4 * v[k] + 2 * vf) * T) / (T * T), -limit, limit);
  p[k] += v[k] * dt + 0.5 * a[k] * dt * dt;
  v[k] += a[k] * dt;
}

// Linear interpolation in a table of rows sorted by `v`
export function row(table, v, out = {}) {
  let i = 0;
  while (i < table.length - 2 && v > table[i + 1].v) i++;
  const a = table[i], b = table[i + 1], t = clamp((v - a.v) / (b.v - a.v), 0, 1);
  for (const k in a) out[k] = lerp(a[k], b[k], t);
  return out;
}
