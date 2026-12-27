// ─────────────────────────────────────────────────────────────────────────────
// terrain.js — the character's eyes: a few short rays that find footholds, things to step over and
// things to vault. Footsteps are planned on what is fixed; loose things (crates, balls) get kicked aside.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { GROUPS, SIZE, FLOOR } from './config.js';
import { clamp, min, max, abs, sqrt } from './util.js';

const STEP_UP = 0.42, EASY = 0.24, LOOK = 0.80;  // higher than STEP_UP is a wall, not a step
const PASSES = [1, 1.5, 1.7, 2, 3];              // see #levelSpot
const v = new Vector3();

export class Terrain {
  constructor(RAPIER, world) {
    this.world = world;
    this.down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.ahead = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this.tick = 0;
  }

  // Height of the first surface below `fromY`
  height(x, z, fromY, fallback = 0, what = GROUPS.onlyWorld) {
    const r = this.down; r.origin.x = x; r.origin.y = fromY; r.origin.z = z;
    const hit = this.world.castRay(r, 6, true, undefined, what);
    return hit ? fromY - hit.timeOfImpact : fallback;
  }

  // Floor height for a planned step. May slide `p` along the walking direction so the whole sole lands on
  // one level (stairs!).
  foothold(p, b, L) {
    const base = b.groundY, from = base + LOOK, H = (d) => this.height(p.x + b.fwd.x * d, p.z + b.fwd.z * d, from, base - 0.6, GROUPS.fixed);
    if ((this.tick++ & 7) < 2 || L.nudge === undefined || !L.aimed) {
      if (!L.aimed) L.tread = null;
      const back = b.speed > 0.3 ? (L.ankle.x - p.x) * b.fwd.x + (L.ankle.z - p.z) * b.fwd.z : -9;       // how far behind the plan the foot is now
      L.nudge = this.#levelSpot(H, base, back, L);
    }
    p.addScaledVector(b.fwd, L.nudge);
    let y = H(0);
    if (y < base - 0.3 && L.side) for (const s of [-0.12, -0.24, -0.36]) {  // about to step off a ledge? stay on it if we can
      const e = this.height(p.x + b.left.x * L.side * s, p.z + b.left.z * L.side * s, from, base - 0.6, GROUPS.fixed);
      if (e > base - 0.3) { p.addScaledVector(b.left, L.side * s); y = e; break; }
    }
    return y > base + STEP_UP ? base : max(y, base - 0.5);
  }

  // How far to slide a foothold (− = shorter step) so that heel, arch and toes all rest on one level?
  // A slope counts as level: what matters is that the sole lies ON it, without a kink underneath.
  #levelSpot(H, base, back, L) {
    const D = 0.06, flat = (at, i) => {                 // samples from 6 cm behind the ankle to 18 cm ahead
      const c = at(i), tilt = (at(i + 3) - at(i - 1)) / 4;
      if (abs(tilt) > FLOOR.steepest * D) return false;
      for (const k of [3, -1, 1, 2]) if (abs(at(i + k) - c - k * tilt) > 0.015) return false;
      return at(i + 4) - c < 0.10;                               // …and room for the toe tips: jammed against the next stair, a foot never lands
    };
    const here = H(0);
    if (here < base + EASY && here > base - FLOOR.drop && !L.tread && flat((i) => H(i * D), 0)) return 0;   // the usual case
    const N = here < base - FLOOR.drop ? 14 : 9, row = []; for (let i = -N; i <= N + 4; i++) row.push(H(i * D));
    const at = (i) => row[i + N] ?? -9;
    // nearest spot first. Best is the stair he has already chosen, then one stair up or down, and only then a big step.
    // But better a big step up or down than one that stops dead at a kerb: the body does not stop with it, and falls over the edge
    for (const pass of L.tread ? [0, ...PASSES] : PASSES) {
      const up = base + (pass === 3 || pass === 1.5 ? STEP_UP : EASY), low = base - (pass === 1 || pass === 1.7 ? FLOOR.drop : 0.45);
      for (let n = 0; n < 2 * N; n++) {
        const i = n & 1 ? -(n + 1) / 2 : n / 2, y = at(i);
        if (i > 5 || i < 1 - N || !flat(at, i) || y > up || y < low) continue;
        const higher = y > base + 0.06, lower = y < base - 0.06;
        // Walking on, never look behind the foot: he would step back over the kerb he has just passed. Down a stair he may pull it back a little
        if (i < 0 && i * D < back - (higher ? FLOOR.again : lower && (pass === 0 || y > here + 0.06) ? FLOOR.retreat : 0)) continue;
        if (pass === 0 ? abs(y - L.tread.y) > 0.03 : pass === 1 && i < -FLOOR.short || pass === 1.5 && (abs(i) > FLOOR.short || y < base + EASY && y > base - FLOOR.drop) || pass === 1.7 && i < -FLOOR.back) continue;
        if (lower) L.tread = { y };
        return i * D;
      }
    }
    return 0;
  }

  // The floor between a swinging foot and its landing spot, one sample every 7 cm from heel to toes.
  profile(L, from, to, base) {
    const F = L.floorPlan ??= { o: new Vector3(), dir: new Vector3(), s: [], level: 0 };
    F.o.copy(from); F.dir.copy(to).sub(from).setY(0);
    const D = F.dir.length(); F.s.length = 0; F.level = to.y;
    if (D < 0.03) return;
    F.dir.multiplyScalar(1 / D);
    const y = max(from.y, to.y) + 0.5;
    for (let d = -0.06; d < D + 0.2; d += 0.07) {
      const h = this.height(from.x + F.dir.x * d, from.z + F.dir.z * d, y, -9, GROUPS.fixed);
      if (h < base + STEP_UP) F.s.push({ d, h });                          // (nobody lifts a foot over a wall)
    }
  }

  // Does the whole sole have floor under it, or did only the heel or the toes catch an edge?
  // Measured from the lowest point of the foot: a tipped foot on flat ground is fine, the ankle will level it.
  // Going down (`down`), toes over the edge will do, as people do on stairs. Then only the part up to the edge carries him (L.front).
  soleFits(L, down = false) {
    const f = v.set(0, 0, 1).applyQuaternion(L.foot.q), { x, y, z } = L.ankle, low = y - SIZE.ANKLE_H * sqrt(1 - f.y * f.y) - max(0.05 * f.y, -0.18 * f.y);
    f.setY(0).normalize();
    const under = (d) => low - this.height(x + f.x * d, z + f.z * d, y + 0.1, -9) < 0.07;
    L.front = SIZE.SOLE.toe;
    if (!under(0)) return false;
    if (under(0.13)) return true;
    for (let d = 0.10; down && d >= FLOOR.toesOver; d -= 0.02) if (under(d)) { L.front = d; return true; }
    return false;
  }

  // How does the floor under this sole lie? pitch: + = the toes are lower, roll: + = the left side is higher. A kink or an edge counts as level.
  tilt(L, out) {
    const f = v.set(0, 0, 1).applyQuaternion(L.foot.q).setY(0).normalize(), { x, y, z } = L.ankle, H = (d, s) => this.height(x + f.x * d + f.z * s, z + f.z * d - f.x * s, y + 0.1, -9, GROUPS.fixed);
    const c = H(0.05, 0), a = H(-0.05, 0), e = H(0.15, 0), l = H(0.05, 0.045), r = H(0.05, -0.045);
    const p = (a - e) / 0.2, s = (l - r) / 0.09;
    out.pitch = abs(a + e - 2 * c) < 0.01 && abs(p) > 0.02 && abs(p) <= FLOOR.steepest ? Math.atan(p) : 0;
    out.roll = abs(l + r - 2 * c) < 0.01 && abs(s) > 0.02 && abs(s) <= FLOOR.steepest ? Math.atan(s) : 0;
    return out;
  }

  // Read the ground ahead: `edge` = tallest step, kerb or bar within reach (0 if smooth), `slope` = steepest stretch, rise per metre,
  // `away` = how far the floor gets above or below where he stands (m): a stair is a long way up or down, a kerb or a bar is not
  // An edge he straddles counts too: speeding up while the rear foot is still behind a kerb leaves that foot hanging there (a runner is past it before he could slow down)
  scan(b, far, out) {
    const { x, z } = b.pelvis.p, S = 0.11;
    let y = b.groundY, last = null, bend = 0, n = 0; out.edge = out.slope = out.away = 0;
    let rear = 0.2; if (!b.gait.running) for (const L of b.gait.legs) rear = min(rear, (L.ankle.x - x) * b.fwd.x + (L.ankle.z - z) * b.fwd.z);
    for (let d = max(rear, -0.6); d < far; d += S) {
      const h = this.height(x + b.fwd.x * d, z + b.fwd.z * d, y + 0.6, y - 0.6), s = last === null ? 0 : h - last;
      if (abs(s) > 0.06) { if (abs(s) < STEP_UP + 0.02) { out.edge = max(out.edge, abs(s)); } bend = n = 0; }
      else { // a slope only counts once it holds for half a metre: a lip or a tile is none
        if (abs(s - bend) > 0.03) n = 0;                                      // uneven tiles go up and down: no slope either
        bend += (s - bend) * 0.4;
        if (++n > 4 && abs(bend / S) > abs(out.slope)) out.slope = bend / S;
        if (abs(h - y) < 0.4 || n > 4) y = h;                                 // the eyes follow the ground, so a long ramp stays in view
      }
      last = h; out.away = max(out.away, abs(y - b.groundY));
    }
    if (out.edge) out.slope = 0;
    return out;
  }

  // Something too high to step on, closer than `reach`?
  wallAhead(b, reach) {
    const r = this.ahead, o = r.origin, d = r.dir; d.x = b.fwd.x; d.y = 0; d.z = b.fwd.z;
    o.x = b.pelvis.p.x; o.y = b.groundY + STEP_UP + 0.1; o.z = b.pelvis.p.z;
    return !!this.world.castRay(r, reach, true, undefined, GROUPS.onlyWorld);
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
