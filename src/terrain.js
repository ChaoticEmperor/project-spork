// ─────────────────────────────────────────────────────────────────────────────
// terrain.js — the character's eyes: a few short rays that find footholds, things to step over and
// things to vault.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { GROUPS, SIZE } from './config.js';
import { clamp, max, abs } from './util.js';

const STEP_UP = 0.42, EASY = 0.24, LOOK = 0.80;  // higher than STEP_UP is a wall, not a step
const v = new Vector3();

export class Terrain {
  constructor(RAPIER, world) {
    this.world = world;
    this.down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.ahead = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.tick = 0;
  }

  // Height of the first surface below `fromY`
  height(x, z, fromY, fallback = 0) {
    const r = this.down; r.origin.x = x; r.origin.y = fromY; r.origin.z = z;
    const hit = this.world.castRay(r, 6, true, undefined, GROUPS.onlyWorld);
    return hit ? fromY - hit.timeOfImpact : fallback;
  }

  // Floor height for a planned step. May slide `p` along the walking direction so the whole sole lands on
  // one level (stairs!), and notes how high the foot must be lifted to clear what lies in between.
  foothold(p, b, L) {
    const base = b.groundY, from = base + LOOK, H = (d) => this.height(p.x + b.fwd.x * d, p.z + b.fwd.z * d, from, base - 0.6);
    if ((this.tick++ & 7) < 2 || L.nudge === undefined || !L.aimed) {
      L.nudge = this.#levelSpot(H, base);
      // what is in the way between the lift-off point and the landing?
      let top = -Infinity;
      for (const k of [0.15, 0.28, 0.41, 0.54, 0.67, 0.8, 0.93]) {
        const x = L.lift.x + (p.x - L.lift.x) * k, z = L.lift.z + (p.z - L.lift.z) * k;
        const h = this.height(x + b.fwd.x * 0.1, z + b.fwd.z * 0.1, from, base);
        if (h < from - 0.01) top = max(top, h);
      }
      L.clear = top > max(L.lift.y - SIZE.ANKLE_H, base) + 0.03 ? top + SIZE.ANKLE_H + 0.09 : 0;
    }
    p.addScaledVector(b.fwd, L.nudge);
    let y = H(0);
    if (y < base - 0.3 && L.side) for (const s of [-0.12, -0.24, -0.36]) {  // about to step off a ledge? stay on it if we can
      const e = this.height(p.x + b.left.x * L.side * s, p.z + b.left.z * L.side * s, from, base - 0.6);
      if (e > base - 0.3) { p.addScaledVector(b.left, L.side * s); y = e; break; }
    }
    return y > base + STEP_UP ? base : max(y, base - 0.5);
  }

  // How far to slide a foothold (− = shorter step) so that heel, arch and toes all rest on one level?
  #levelSpot(H, base) {
    const D = 0.06, N = 9, flat = (at, i) => {                 // samples from 6 cm behind the ankle to 18 cm ahead
      const c = at(i);
      for (const k of [3, -1, 1, 2]) if (abs(at(i + k) - c) > 0.035) return false;
      return true;
    };
    if (H(0) < base + EASY && flat((i) => H(i * D), 0)) return 0;                                  // the usual case
    const row = []; for (let i = -N; i <= N + 3; i++) row.push(H(i * D));
    const at = (i) => row[i + N] ?? -9;
    for (const most of [EASY, STEP_UP])                                                            // one stair at a time if possible
      for (let n = 1; n < 2 * N; n++) { const i = n & 1 ? -(n + 1) / 2 : n / 2; if (i > 5 || i < 1 - N) continue; if (at(i) < base + most && at(i) > base - 0.45 && flat(at, i)) return i * D; }
    return 0;
  }

  // Stairs, kerbs or bars within the next few steps? Nobody runs into those without looking: returns the
  // size of the sharpest edge ahead (0 on flat floor and on ramps).
  edgeAhead(b, far) {
    const { x, z } = b.pelvis.p, y = b.groundY + 0.6;
    let last = null, edge = 0;
    for (let d = 0.25; d < far; d += 0.11) {
      const h = this.height(x + b.fwd.x * d, z + b.fwd.z * d, y, b.groundY - 0.6);
      if (last !== null) { const s = abs(h - last); if (s > 0.06 && s < STEP_UP + 0.02) edge = max(edge, s); }
      last = h;
    }
    return edge;
  }

  // Is there something ahead worth vaulting? → { dist, top, depth, normal } or null
  obstacleAhead(b, reach = 2.2) {
    const r = this.ahead, o = r.origin, d = r.dir, base = b.groundY;
    d.x = b.fwd.x; d.y = 0; d.z = b.fwd.z;
    let dist = Infinity;
    for (const h of [0.5, 0.72]) {
      o.x = b.pelvis.p.x; o.y = base + h; o.z = b.pelvis.p.z;
      const hit = this.world.castRay(r, reach, true, undefined, GROUPS.onlyWorld);
      if (hit) dist = Math.min(dist, hit.timeOfImpact);
    }
    if (dist === Infinity) return null;
    const at = (k) => this.height(o.x + d.x * (dist + k), o.z + d.z * (dist + k), base + 1.9, base);
    const top = at(0.08) - base;
    if (top < 0.45 || top > 1.25) return null;
    let depth = 0.08;
    while (depth < 1.6 && at(depth + 0.1) - base > top - 0.12) depth += 0.1;
    return { dist, top, depth: depth + 0.05, beyond: at(depth + 0.5) - base, y: base + top };
  }
}
