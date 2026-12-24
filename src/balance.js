// ─────────────────────────────────────────────────────────────────────────────
// balance.js — "where am I falling, and where must the foot go?"
//
// The body is treated as an inverted pendulum. Its CAPTURE POINT is the spot on the floor where a
// foot would have to be for the body to come to rest above it:   ξ = x + v·√(h/g)
//   ξ inside the feet  → ankles can hold it, stay put
//   ξ outside the feet → no muscle can save this stance, take a step to where ξ is heading
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { PHYSICS } from './config.js';

export class Balance {
  constructor(rig) {
    this.rig = rig;
    this.com = new Vector3(); this.vel = new Vector3();
    this.icp = new Vector3();       // capture point, on the ground
    this.groundY = 0;
    this.omega = 3.2;               // pendulum rate √(g/h)
    this.hull = [];                 // support polygon, CCW list of {x,z}
    this.margin = 0;                // signed distance of ξ inside (+) / outside (−) the polygon
  }

  measure() {
    const { parts, totalMass } = this.rig;
    this.com.set(0, 0, 0); this.vel.set(0, 0, 0);
    for (const p of parts) {
      this.com.addScaledVector(p.p, p.mass / totalMass);
      this.vel.addScaledVector(p.v, p.mass / totalMass);
    }
    const h = Math.max(0.35, this.com.y - this.groundY);
    this.omega = Math.sqrt(PHYSICS.gravity / h);
    this.icp.set(this.com.x + this.vel.x / this.omega, this.groundY, this.com.z + this.vel.z / this.omega);
  }

  // Convex hull of the ground contact points + how far ξ is inside it
  updateSupport(points) {
    const pts = points.map((p) => ({ x: p.x, z: p.z })).sort((a, b) => a.x - b.x || a.z - b.z);
    const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
    const half = (list) => {
      const h = [];
      for (const p of list) {
        while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
        h.push(p);
      }
      h.pop();
      return h;
    };
    this.hull = pts.length < 3 ? pts : half(pts).concat(half(pts.reverse()));
    this.margin = this.insideBy(this.icp);
  }

  insideBy(p) {
    const H = this.hull;
    if (H.length < 3) return -1;
    let m = Infinity;
    for (let i = 0; i < H.length; i++) {
      const a = H[i], b = H[(i + 1) % H.length];
      const ex = b.x - a.x, ez = b.z - a.z, L = Math.hypot(ex, ez) || 1;
      m = Math.min(m, (ex * (p.z - a.z) - ez * (p.x - a.x)) / L);
    }
    return m;
  }

  // Pendulum prediction: pushing the ground at `cop`, where is ξ after t seconds?
  predict(cop, t, out) {
    const k = Math.exp(this.omega * Math.max(0, t));
    return out.set(cop.x + (this.icp.x - cop.x) * k, this.icp.y, cop.z + (this.icp.z - cop.z) * k);
  }
}
