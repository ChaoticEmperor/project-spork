// ─────────────────────────────────────────────────────────────────────────────
// climb.js — stairs and kerbs, up and down. A way of moving of its own, next to walking and running.
//
// A walk goes where the body falls: the foot follows the balance. On stairs it is the other way round.
// The treads say where the feet go, so the body has to follow the feet:
//   1. read the treads ahead with a few rays          (#read)
//   2. pick the next footholds, one foot per stair    (#next)
//   3. work out where the balance point must be when each foot takes over (#ahead) and steer it there with
//      the pressure under the sole. Not there yet? Then both feet stay down and the rear foot goes on pushing.
//   4. raise or lower the hips by one stair per step, and lift the free foot just high enough
// Everything still goes through the joint muscles. Nothing here moves a body part by itself.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS, SIZE, CLIMB, ANKLE, GROUPS } from './config.js';
import { clamp, lerp, smooth, frac, wrap, min, max, abs, sin, cos, exp, asin, atan2, ceil, UP, X, yawOf, twoBone } from './util.js';

const { THIGH, SHIN, ANKLE_H, SOLE, TOE } = SIZE, dt = PHYSICS.dt, C = CLIMB;
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), end = new Vector3(), c0 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion();
const even = (s) => { s = clamp(s, 0, 1); return s * s * s * (10 + s * (6 * s - 15)); };          // smoothest way from 0 to 1
const bump = (s) => (s < 0.6 ? Math.sin(s / 0.6 * Math.PI) ** 2 : 0);                                // there and back again in the first part of the swing
const stride = (s) => { s = clamp(s, 0, 1); return lerp(even(s), s * s * (3 - 2 * s), C.brisk); };  // the way forward, with a lower top speed: a foot flung forward too fast flies past its mark
const strideRate = (s) => (s <= 0 || s >= 1 ? 0 : lerp(30 * s * s * (1 - s) * (1 - s), 6 * s * (1 - s), C.brisk));

export class Climb {
  constructor(gait) {
    this.g = gait; this.b = gait.b;
    this.active = false; this.flat = this.behind = false; this.held = 0;
    this.midway = false;                 // he has climbed and has not got to the end of the stairs yet (even if he stands or walks for a moment)
    this.S = this.N = null;              // S = the foot that carries (or is about to), N = the one that steps next
    this.t = 0; this.T = C.step;         // time into this step and its length (s)
    this.dir = 0;                        // +1 up, −1 down, 0 level
    this.held = 0;                       // how long he has been waiting on both feet for his weight to come over (s)
    this.from = this.to = this.hip = 0;  // height of the hips (world, m): start and end of this step, and right now
    this.plan = [0, 1, 2].map(() => ({ p: new Vector3(), kind: '', x: 0, y: 0, lo: 0, hi: 0, edge: 9 }));     // the next three footholds: kind = up | down | flat, x = metres ahead of the foot before, y = floor height, lo … hi = where on the tread it may be
    this.path = { a: new Vector3(), v: new Vector3(), top: 0, wait: 0, pitch: 0, at: C.topAt };
    this.end = new Vector3(); this.want = new Vector3();   // where the balance point should be when the next foot takes over, and the pressure point that brings it there
    this.flat = false;                   // both soles full on the floor
    this.halting = this.turning = this.stop = this.behind = false; this.falls = 0; this.slant = this.askew = 0; this.wide = C.wide; this.far = C.reachStair; this.lean = 0; this.fast = Infinity;
  }

  // how much of the steady hand he needs: none while he comes to a halt with both feet on one stair
  get hand() { return this.halting ? 0 : 1; }

  // slowest sensible speed on these treads: the stick may ask for less, never for more
  get pace() { return this.active ? this.fast : Infinity; }

  // ── the eyes ────────────────────────────────────────────────────────────────
  // The floor along the line one foot will travel, as a list of level pieces { a, b, y }: from a to b metres ahead of `o`.
  // Two rays side by side, so that a stair he meets at an angle counts only where the whole width of the sole fits.
  #read(o, side, back = 0.5, far = C.look) {
    const { b } = this, { fwd, left, terrain } = b, D = C.grid, base = o.y - ANKLE_H, top = base + 0.75, x = o.x + left.x * side, z = o.z + left.z * side;
    const ray = (d, s) => terrain.height(x + fwd.x * d + left.x * s, z + fwd.z * d + left.z * s, top, base - 9, GROUPS.fixed);
    const level = (d) => { const l = ray(d, C.half), r = ray(d, -C.half); return abs(l - r) < 0.015 ? (l + r) / 2 : null; };
    const list = []; let now = null, was = null;
    for (let d = -back; d < far; d += D) {
      const h = level(d);
      if (h !== null && was !== null && abs(h - was) < 0.013) now.b = d;
      else {
        if (now && list.length < 12) { let lo = now.b, hi = lo + D; for (let i = 0; i < 3; i++) { const m = (lo + hi) / 2, y = level(m); if (y !== null && abs(y - was) < 0.013) lo = m; else hi = m; } now.b = lo; }   // exactly where does it end?
        now = null;
        if (h !== null) { let lo = d - D, hi = d; if (d > -back) for (let i = 0; i < 3; i++) { const m = (lo + hi) / 2, y = level(m); if (y !== null && abs(y - h) < 0.013) hi = m; else lo = m; } now = { a: hi, b: d, y: h, y1: h }; list.push(now); }
      }
      if (now) now.y1 = h;
      was = h;
    }
    if (now) now.open = true;
    return { list };
  }

  // Where on level piece i may an ankle come down, and where best?
  #spot(list, i) {
    const s = list[i], p = list[i - 1], n = list[i + 1], len = s.b - s.a;
    const lo = s.a + (!p ? 0 : p.y > s.y + 0.03 ? C.heelRoom : C.heelOver), hi = s.b - (s.open || !n ? 0.05 : n.y > s.y + 0.03 ? C.toeRoom + (len > 0.5 ? 0.05 : 0) : C.ball);
    if (len < C.narrow || hi < lo - 0.03) return null;
    const best = s.a + (p && p.y > s.y ? C.onDown : C.onUp) + 0.25 * max(0, min(len, 0.5) - 0.3);
    return { lo: min(lo, hi), hi, best: clamp(best, min(lo, hi), hi), y: s.y };
  }

  // Does he meet the stairs at an angle? Under a sole of some width an edge then takes up a longer piece of the way (k: how much of the new look counts).
  // Going up askew, a wide walk puts one foot far ahead and the other far behind on every stair. So he keeps his feet closer together and reaches a little further (not going down: there a long step ends on the edge)
  #slanted(k, list) {
    let sum = 0, n = 0, up = 0;
    if (k) for (let i = 1; i < list.length; i++) { const w = list[i].a - list[i - 1].b, d = list[i].y - list[i - 1].y1; if (w < 0.1 && abs(d) > C.least) { sum += w; n++; up += d > 0 ? 1 : -1; } }
    if (!k) this.slant = this.askew = 0; else { const now = n && sum / n / (2 * C.half); this.slant += (now - this.slant) * k; this.askew += ((up > 0 ? now : 0) - this.askew) * k; }
    const s = smooth((this.askew - C.askew[0]) / (C.askew[1] - C.askew[0])); this.wide = lerp(C.wide, C.askew[2], s); this.far = lerp(C.reachStair, C.askew[3], s);
  }

  // The next foothold after a foot at `o` (level y), in the lane `side` metres to the left of it
  #next(o, side, out, scan) {
    const { b } = this, F = scan ?? this.#read(o, side), { list } = F, y = o.y - ANKLE_H;
    let c = -1, near = 9; list.forEach((s, i) => { const d = max(0, s.a - 0.02, -s.b) + (abs(s.y - y) < 0.03 ? 0 : 0.25); if (d < near) { near = d; c = i; } });
    out.scan = F; out.kind = 'flat'; out.y = y; out.lo = -0.1; out.hi = 0.4; let x = 0;
    if (c >= 0) {
      const here = this.#spot(list, c); let i = c + 1, there = null;
      while (i < list.length && !(there = this.#spot(list, i))) i++;
      // far too fast for steps this short? Then two low stairs at once, as people do, rather than a stumble
      if (there && this.rush > C.twoAtOnce && i + 1 < list.length) { const more = this.#spot(list, i + 1); if (more && more.best < this.far + 0.08 && abs(more.y - y) < 0.24) there = more; }
      const most = C.highest + 0.06;                                                          // (a foot that has just come down on its toes still stands a little high)
      if (there && abs(there.y - y) > most) there = null;      // a wall or a ledge is no stair
      if (this.stop || this.falls) { // next to the other foot, or, falling back, on the stair below: whatever spot is nearest to where he is going
        const to = this.falls; let best = 9; x = to;
        for (let j = 0; j < list.length; j++) { const s = this.#spot(list, j); if (!s || abs(s.y - y) > C.highest + 0.06) continue; const at = clamp(to, s.lo, max(s.lo, s.hi - (this.falls ? 0 : 0.03))), cost = abs(at - to) + (abs(s.y - y) < 0.03 ? 0 : 0.05); if (cost < best) { best = cost; x = at; out.y = s.y; out.lo = s.lo; out.hi = s.hi; } }
        out.kind = out.y > y + 0.03 ? 'up' : out.y < y - 0.03 ? 'down' : 'flat';
      }
      else if (there && there.best <= this.far + this.stretch) { x = max(there.best, min(there.hi, 0.1)); out.kind = abs(there.y - y) < 0.03 ? 'flat' : there.y > y ? 'up' : 'down'; out.y = there.y; out.lo = there.lo; out.hi = there.hi; }
      else {
        const gap = there ? there.best : 9, n = ceil(gap / (C.reach + this.stretch));
        x = there ? gap / n : min(C.reach, max(0.12, b.speed * this.T));
        if (here) { x = clamp(x, here.lo, here.hi); out.y = here.y; out.lo = here.lo; out.hi = here.hi; }
      }
      out.edge = there && there.y !== undefined && abs(there.y - y) > C.least ? there.best : 9;
    } else out.edge = 9;
    out.x = x;
    out.p.copy(o).addScaledVector(b.fwd, x).addScaledVector(b.left, side); out.p.y = out.y + ANKLE_H;
    return out;
  }

  // ── when does it begin and end? ─────────────────────────────────────────────
  // Asked each time a walking foot lands, and when he sets off from a stand
  begins(S, N, stood = false) {
    const { b, g } = this;
    if (this.active || !C.on || g.running || g.leap || b.skills.vault.pending || b.skills.vault.gather || b.crouch > 0.1 || b.input.strafe || b.aim || !stood && (b.wish < 0.05 || b.speed < 0.02) || !(b.stepped > 0) || abs(b.ahead.slope) > 0.08) return false;
    if (b.balance.vel.dot(b.fwd) > C.fastest) return false;
    if (b.wish >= 0.05 && abs(wrap(atan2(b.input.move.x, b.input.move.z) - b.heading)) > C.turnTill || abs(b.headingRate) > 0.35) return false;
    // out of a walk only when that walk is in order. Half-way through a turn or a stumble (going sideways, feet crossed or far apart, hips low) the ordinary steps catch him better
    if (!stood) {
      const V = b.balance.vel, apart = v1.copy(N.ankle).sub(S.ankle).dot(b.left) * N.side, behind = -v1.dot(b.fwd);
      if (V.dot(b.fwd) < C.steady.go || abs(V.dot(b.left)) > C.steady.aside || apart < C.steady.feet[0] || apart > C.steady.feet[1] || behind > C.steady.long || b.pelvis.p.y - min(S.ankle.y, N.ankle.y) < C.steady.tall || v1.copy(b.balance.icp).sub(S.ankle).dot(b.fwd) < C.steady.over) return false;
    }
    this.stop = false; this.T = C.step; this.rush = this.stretch = 0;
    this.#slanted(0); const q = this.#next(S.ankle, N.side * C.wide, this.plan[0]);
    if (this.#firstEdge(q.scan.list, S.ankle.y - ANKLE_H) > C.from || abs(S.ankle.y - N.ankle.y) > 0.25) return false;
    this.#slanted(1, q.scan.list); if (this.slant > C.steepest) return false;            // almost along the stairs: the ordinary small steps are better at that
    this.active = true; this.dir = 0; this.lean = b.posture.lean;
    this.hip = this.to = b.pelvis.p.y; this.hipRate = b.pelvis.v.y;
    this.aside = this.wide; this.omega = b.balance.omega; this.rate = this.pulse = 1; this.Tds = this.T * C.both;
    this.S = S; this.N = N; N.state = 'stance'; S.state = 'stance';
    this.#land(S, false);
    if (stood) { this.flat = true; N.state = 'stance'; N.peel = 0; }      // from a stand both soles stay flat until his weight has moved over the first foot
    this.#ahead(this.omega);
    return true;
  }

  // How far to the first edge of something to climb? A flight of stairs is regular and goes one way, a kerb stands alone.
  // Loose tiles, bars and walls are neither: those he crosses walking.
  #firstEdge(list, y) {
    let at = Infinity, rise = 0, count = 0, was = y, end = 0;
    for (const s of list) {
      if (s.b < 0.05) { was = s.y1; end = s.b; continue; }
      const d = s.y - was; was = s.y1;
      if (s.a > 0 && s.a - end > 0.08) return Infinity;                                   // a gap or a slope in between
      end = s.b;
      if (abs(d) < 0.03) { if (abs(s.y1 - s.y) > 0.05) return Infinity; continue; }
      if (abs(d) < C.least || abs(d) > C.highest || s.b - s.a < C.narrow && !s.open || count && abs(d - rise) > C.regular) return count > 2 ? at : Infinity;
      if (!count++) { at = s.a; rise = d; }
    }
    return at;
  }

  // Something else takes over (a fall, a jump)
  quit() {
    if (!this.active) return;
    this.active = this.flat = this.behind = this.halting = false; this.held = 0;
    for (const L of this.g.legs) for (const c of L.sole) c.mu = 0.8;
  }

  // …or he is done: back to walking, or to standing still
  #leave(stand) {
    if (stand) { this.#handOver(0); this.b.setMode('stand'); this.g.plantBoth(); return; }
    this.#handOver(2e-4); if (this.N.state !== 'toeoff') this.N.state = 'stance';
  }

  // The walking clock goes on from here, `done` = how much of this step is over (0 … 1)
  #handOver(done) {
    const { g, b, S } = this; this.quit();
    g.hSmooth = b.pelvisY; g.hRate = b.pelvis.v.y; g.low = 0; g.gain = 0.25; g.bias.set(0, 0, 0); g.sum.set(0, 0, 0); g.count = 0; g.hold = 0; g.rate = 1;
    g.phase = frac((S.i ? 0.5 : 0) + 0.5 * done); for (const L of g.legs) L.phase = frac(g.phase + (L.i ? 0.5 : 0));
  }

  // S has just come down: a new step begins
  #land(S, real = true) {
    const { b, g } = this, N = this.N = g.legs[1 - S.i]; this.S = S;
    this.t = 0; this.held = 0; this.flat = this.halting = false; this.scanIn = 0; S.late = 0;
    S.state = 'stance'; S.air = 0; S.ground = null; S.peel = 0; S.down = 0;
    v2.set(0, 0, 1).applyQuaternion(S.foot.q); S.hit = -asin(clamp(v2.y, -1, 1));
    if (real) { g.sum.set(0, 0, 0); g.count = 0; b.onStep?.(S); }
    this.rush = v4.copy(b.balance.icp).sub(S.ankle).dot(b.fwd); this.stretch = clamp(this.rush - 0.08, 0, 0.12);     // how far his weight is ahead of this foot already
    this.#look();
    // done? Both feet on one level and nothing ahead
    const q = this.plan[0];
    if (real && abs(S.ankle.y - N.ankle.y) < 0.03 && q.edge > C.till && q.kind === 'flat' && !this.stop) { this.midway = false; this.#leave(false); g.heelOff(N); return; }
    // wants to go another way: turning round on a stair is a job for the ordinary small steps
    if (real && this.turning) { this.#leave(false); g.heelOff(N); return; }
    g.heelOff(N); N.u = 0;
    this.from = this.hip; this.#rise();
  }

  // How high must the hips be when the next foot lands? Tall over the foot that carries, but low enough for the next one to reach
  #rise() {
    const q = this.plan[0], base = this.S.ankle.y - ANKLE_H;
    this.to = min(base + C.tall, q.y + C.tall + (q.kind === 'down' ? 0 : 0.02));
  }

  // ── plan the next three steps ───────────────────────────────────────────────
  #look() {
    const { b, S, N, plan } = this, W = this.wide, s = N.side;
    this.scanIn = 8;
    const off = abs(wrap(atan2(b.input.move.x, b.input.move.z) - b.heading));
    const still = b.input.move.length() < 0.05, was = this.stop, q = plan[0], { kind: k0, x: x0, y: y0, lo, hi, edge } = q; this.turning = off > C.turnFirst && !still || still && abs(b.headingRate) > 0.4; this.stop = still || this.turning;
    // his weight has gone far behind the foot he stands on: no way forward now, step back to catch it
    const back = v4.copy(b.balance.icp).sub(S.ankle).dot(b.fwd); this.behind = back < -C.backStep && (N.state === 'swing' || this.flat && v3.copy(b.balance.icp).sub(N.ankle).dot(b.fwd) < -0.02); this.falls = this.behind ? max(-0.45, back * 1.7) : this.stop && back > C.oneMore ? min(0.45, back * 1.6) : 0;      // (or he wants to stop but still goes too fast: one more step)
    this.#next(S.ankle, s * (this.aside ?? W), plan[0]); this.falls = 0; this.#slanted(0.3, q.scan.list);
    // the foot is on its way already and he still wants the same? Then it keeps its stair. A foothold that jumps to another stair in the middle of the swing is one he never reaches
    if (N.state === 'swing' && !this.behind && was === this.stop && abs(q.y - y0) > 0.03) { q.kind = k0; q.x = x0; q.y = y0; q.lo = lo; q.hi = hi; q.edge = edge; q.p.copy(S.ankle).addScaledVector(b.fwd, x0).addScaledVector(b.left, s * (this.aside ?? W)); q.p.y = y0 + ANKLE_H; }
    const { rush, stretch } = this; this.rush = this.stretch = 0; this.#next(plan[0].p, -s * W, plan[1]); this.#next(plan[1].p, s * W, plan[2]); this.rush = rush; this.stretch = stretch;
    const kind = plan[0].kind !== 'flat' ? plan[0].kind : plan[1].kind; this.dir = kind === 'up' ? 1 : kind === 'down' ? -1 : 0; if (this.dir) this.midway = true;
    // the tread sets the pace. The stick only says whether he takes his time
    const wish = this.stop ? 1 : clamp(b.input.move.length() / 1.2, 0, 1), rise = abs(plan[0].y - (S.ankle.y - ANKLE_H));
    this.T = lerp(C.slow, this.stop ? C.stepFlat : this.dir < 0 ? C.stepDown : this.dir ? C.step : C.stepFlat, wish) + C.perRise * max(0, rise - 0.17);
    this.fast = max(0.2, plan[0].x / this.T);
  }

  // Where must the balance point be when the next foot takes over? Work back from the last planned step: each step lets it run away
  // from its foot by a known factor, so it has to start that much closer to it
  #ahead(omega) {
    const { b, S, N, plan } = this, s = N.side, E = exp(omega * this.T), W = this.wide, foot = (q, side, out) => out.copy(q).addScaledVector(b.fwd, C.press).addScaledVector(b.left, -side * C.inside);
    if (this.stop) return this.end.copy(plan[0].p).add(S.ankle).multiplyScalar(0.5).addScaledVector(b.fwd, C.press);
    const e = this.end.copy(foot(plan[2].p, s, v1)).addScaledVector(b.fwd, plan[2].x / (E - 1)).addScaledVector(b.left, -s * W / (1 + E));
    foot(plan[1].p, -s, v1); e.sub(v1).multiplyScalar(1 / E).add(v1);
    foot(plan[0].p, s, v1); e.sub(v1).multiplyScalar(1 / E).add(v1);
    // The feet never deliver quite the push he plans while a leg swings through, so on the way up he leans on it a little ahead of time
    e.addScaledVector(b.fwd, this.dir < 0 ? C.leadDown : this.dir ? C.leadUp * clamp((plan[0].y - S.ankle.y + ANKLE_H) / 0.17, 0, 1) * (1 - smooth(this.rush / 0.12)) : 0);
    // sideways a steady walk with the usual width, whatever the next foothold is: a step out to the side is there to come back to it
    return e.addScaledVector(b.left, s * (W - W / (1 + E) - C.inside) - v1.copy(e).sub(S.ankle).dot(b.left));
  }

  // ── once per tick, instead of the walking clock ─────────────────────────────
  clock() {
    const { b, g } = this;
    if (g.leap || g.running || b.skills.vault.pending || b.crouch > 0.3 || b.aim || b.input.strafe) { this.#leave(false); return; }
    const { S, N, plan } = this, Tds = this.Tds = this.T * C.both, { icp, omega } = b.balance;
    if ((this.scanIn -= 1) <= 0 && (N.state !== 'swing' || N.s < C.commit)) { const T = this.T; this.#look(); if (N.state === 'swing') this.T = T; this.#rise(); }
    this.omega = omega; this.#ahead(omega);
    let rate = 1;
    const left = this.T - this.t + this.T * C.both / 2, E = exp(omega * left);
    const need = v1.copy(this.end).addScaledVector(icp, -E).multiplyScalar(1 / (1 - E)).sub(S.ankle), f = need.dot(b.fwd), a = need.dot(b.left) * N.side;   // the pressure point that would do it on this foot alone
    this.f = f; this.a = a;
    // His weight is far away from the foot he stands on, and the other one is still on its way up? No foothold on the stairs catches that any more:
    // over to the ordinary walk and its quick steps to wherever they are needed. He climbs on once that walk is in order
    if (N.state === 'swing' && this.t > this.T * 0.3 && N.s < 0.6) {
      const o = v2.copy(icp).sub(S.ankle), z = o.dot(b.fwd), l = o.dot(b.left) * N.side;
      if (z < C.lost.back || z > C.lost.ahead || l < C.lost.out || l > C.lost.in) { this.#handOver(this.t / this.T); return; }
    }
    if (N.state !== 'swing') {
      // coming to a halt: both feet on one stair, so stand on both until the weight is between them. Only a real fall makes him step again
      const halt = this.stop && !this.turning && g.footTwist() < 0.35 && abs(N.ankle.y - S.ankle.y) < 0.03 && abs(v2.copy(N.ankle).sub(S.ankle).dot(b.fwd)) < 0.2;
      this.halting = halt;
      if (halt) {
        if (!this.flat) this.#down(N);
        if (b.balance.margin > 0.03 && b.balance.vel.length() < 0.12 && b.speed < 0.05 && abs(v2.set(0, 1, 0).applyQuaternion(b.chest.q).dot(b.fwd)) < 0.06) { this.#leave(true); return; }
        if (b.balance.margin > -0.04 && !this.behind) { this.rate = 0; return; }
      }
      const lost = !this.flat && !N.touch && this.t > Tds * 0.4 && f > C.goFlat || (this.flat ? b.balance.margin < C.flatFall : a > C.tooFar || a < -C.outside) || this.behind;     // the rear foot no longer presses, or he falls to its side: only a step helps now. (On two flat soles his weight may well be in the middle: that is no fall, and lifting a foot then would make it one)
      const ready = S.air < 0.012 && (f > (plan[0].kind === 'flat' ? C.goFlat : C.go) && a < C.side + C.lean || f > C.toe || lost);        // (running away forward already? Then waiting only makes it worse)
      if (this.t > Tds * 0.5 && !ready && this.held < C.patience * (this.flat ? 3 : 1)) {
        rate = 0; this.held += dt;
        // falling back over the toes of the rear foot? Then its heel comes down again: from there it can push him forward
        if (!this.flat && v2.copy(icp).sub(N.toe).dot(b.fwd) < C.heelBack) this.#down(N);
      }
      else if (this.t >= Tds || this.flat && ready) this.#lift(N);
    } else {
      const lim = clamp(f, C.heel, C.toe), go = v2.copy(icp).sub(S.ankle).dot(b.fwd) - lim, goal = v2.copy(this.end).sub(S.ankle).dot(b.fwd) - lim;
      const most = C.hurry + clamp((f - C.toe) * C.hurryMore, 0, 0.5);                                 // running away forward? The further ahead, the quicker the step
      if (f > C.toe || f < C.heel) rate = go > 0.005 && goal > go ? clamp(left / (Math.log(goal / go) / omega), C.wait, most) : go > goal ? most : C.wait;
      const tip = max(a - C.side - 0.03, -a - C.side);                                                 // falling to the side? A quick step is the cure, whatever the stairs say
      if (tip > 0) rate = max(rate, 1 + min(C.hurrySide, tip * 4));
    }
    this.rate = rate; this.pulse += (rate - this.pulse) * 0.15; this.t = min(this.t + rate * dt, this.T);
    const tau = this.t / this.T;
    g.phase = frac((S.i ? 0.5 : 0) + 0.5 * min(tau, 0.9999)); S.phase = 0.5 * tau; N.phase = 0.5 + 0.5 * min(tau, 0.9999); g.swapIn = left;
    if (N.state !== 'swing') return;
    N.s = clamp((this.t - Tds) / (this.T - Tds), 0, 1); if (N.s >= 1) N.late += dt;
    // Caught on the edge of a stair? Lift it free and take it on from there, or it stays behind while the body goes on.
    // Or he tips over backwards with one foot in the air? Then that foot is needed behind him, not on the next stair
    const P = this.path, caught = N.touch && N.force > 30 && P.again < 3 && (N.s > 0.4 && N.ankle.y > N.target.y + C.caught || N.late > 0.06 && v2.copy(N.target).sub(N.ankle).setY(0).length() > 0.1);
    const tips = !P.saved && N.s > 0.3 && v2.copy(icp).sub(S.ankle).dot(b.fwd) < -C.backStep && b.balance.vel.dot(b.fwd) < 0;
    if (caught || tips) {
      if (tips) { P.saved = true; this.#look(); this.#aim(N); }
      P.again++; P.s0 = N.s = 0.4; this.t = Tds + 0.4 * (this.T - Tds); N.late = 0;
      v2.set(0, 0, 1).applyQuaternion(N.foot.q); N.liftPitch = -asin(clamp(v2.y, -1, 1)); P.a.copy(N.ankle); P.v.set(0, 0, 0); this.#route(N);
    }
    if (N.touch && N.force > 15 && (N.s > 0.65) && (abs(N.ankle.y - N.target.y) < 0.06 || N.late > 0.08) && b.terrain.soleFits(N, true)) {
      this.#land(N);
    }
  }

  // the heel of the rear foot goes down again: both soles carry
  #down(N) { this.flat = true; N.state = 'stance'; N.peel = clamp(N.pitch, 0, 0.6); N.hit = 0; N.down = 1; N.front = SOLE.toe; }

  #lift(N) {
    const { b, Tds } = this, P = this.path, O = N.path;
    N.state = 'swing'; N.s = 0; N.late = 0; N.aimed = true; N.front = SOLE.toe; N.landY = ANKLE_H; N.floorY = b.groundY; N.liftYaw = yawOf(N.foot.q);
    v2.set(0, 0, 1).applyQuaternion(N.foot.q); N.liftPitch = -asin(clamp(v2.y, -1, 1));
    if (O.p.distanceTo(N.ankle) > 0.04) O.p.copy(N.ankle);
    P.flat = this.flat;                                                  // from flat on the floor, perhaps with the toes right in front of the next stair
    if (this.flat) { O.p.copy(N.ankle); O.v.set(0, 0, 0); this.flat = false; this.t = Tds; }
    N.lift.copy(O.p);
    this.#aim(N); P.saved = false;
    P.s0 = 0; P.again = 0; P.a.copy(O.p); P.v.copy(O.v).clampLength(0, 1); this.#route(N);
  }

  // the foothold, and how the foot is to come down on it: flat, or going down on the ball
  #aim(N) {
    const P = this.path, q = this.plan[0];
    P.pitch = q.kind === 'down' ? C.toesFirst : 0; P.at = q.kind === 'down' ? C.topDown : C.topAt; N.target.copy(q.p);
    N.target.y = q.y + ANKLE_H * cos(P.pitch) + 0.17 * sin(P.pitch);
  }

  // The lowest path from where the foot is to its foothold that clears every edge: try to wait a little before going forward, to
  // draw the foot back a little, and to go a little higher
  #route(N) {
    const { b, S, plan } = this, P = this.path, q = plan[0];
    const F = this.#read(v3.copy(S.ankle), v4.copy(N.target).sub(S.ankle).dot(b.left), 0.75, 0.9), at = (d) => { let y = -9, was = null; for (const g of F.list) { if (d > g.a - 0.004 && d < g.b + 0.004) y = max(y, g.y1); else if (was && d >= was.b && d <= g.a) y = max(y, was.y1, g.y1); was = g; } return y; };     // (between two level pieces, an edge he meets at an angle or a crack: as high as the higher one)
    const x0 = v4.copy(P.a).sub(S.ankle).dot(b.fwd), x1 = v4.copy(N.target).sub(S.ankle).dot(b.fwd), low = max(P.a.y, N.target.y) + 0.01;
    const from = N.ankle.y - ANKLE_H * cos(N.liftPitch) - (N.liftPitch > 0 ? 0.17 : -0.055) * sin(N.liftPitch);
    let best = 1e9; P.top = low + 0.1; P.wait = 0.15;
    const at0 = P.at; let bestAt = at0; P.back = 0; P.early = 0;
    const down = q.kind === 'down';     // down: over the edge first, then down. Up: up first, a little back if need be, then forward
    // For each way of going forward: how high must the top of the path be, so that heel, middle and toes stay clear at every moment? (its height at any moment grows in proportion to the top)
    const e0 = even(0.25);
    for (const when of [at0, at0 + 0.08, at0 - 0.1, at0 + 0.16]) for (const early of down ? [0, 0.1, 0.2] : [0]) for (const back of down ? [0] : P.flat ? [0, 0.03, 0.06, 0.09, 0.12] : [0, 0.03, 0.06, 0.09]) for (let w = 0; w <= 0.28; w += 0.07) {
      const extra = w * 0.12 + abs(when - at0) * 0.3 + back * 0.4 + early * 0.15; if (extra >= best) break;
      let top = low;
      for (let i = 0, s = 0.12; i < 16 && top - low + extra < best; s = 0.12 + 0.055 * ++i) {
        const x = x0 + (x1 - x0) * stride((s - w) / (1 - w - early)) - back * bump(s), p = this.#pitch(s, N.liftPitch, P.pitch), c = cos(p), n = sin(p);
        const up = s < when ? (even(0.25 + 0.75 * s / when) - e0) / (1 - e0) : 1 - even((s - when) / (1 - when)), rest = (1 - up) * (s < when ? P.a.y : N.target.y);      // ankle height = rest + up × top
        for (let j = 0; j < 3; j++) { // heel, middle and toes, each a little longer than the real foot
          const d = j ? j > 1 ? 0.2 : 0.065 : -0.07, floor = at(x + d * c - ANKLE_H * n + (j ? (P.flat && !down && s < when ? C.toeLag : 0.01) : -0.01)), own = abs(floor - (s < 0.3 ? from : s > (down ? 0.6 : 0.8) ? q.y : -9)) < 0.02;     // (the tread it leaves and the one it lands on need no room)
          const lack = floor + (own ? -0.02 : j ? C.clear : C.clearHeel) + ANKLE_H * c + d * n - rest;
          if (lack > up * top) top = up > 0.05 ? lack / up : 9;
        }
      }
      if (top - low < 0.24 && top - low + extra < best) { best = top - low + extra; P.top = top; P.wait = w; P.back = back; P.early = early; bestAt = when; }
    }
    P.at = bestAt;
  }

  // height of the ankle on its way: rising at once (the heel is already on its way up), softly over the top and softly down
  #height(s, a, top, z) { const m = this.path.at, e0 = even(0.25); return s < m ? lerp(a, top, (even(0.25 + 0.75 * s / m) - e0) / (1 - e0)) : lerp(top, z, even((s - m) / (1 - m))); }
  #pitch(s, a, z) { return s < 0.28 ? lerp(a, C.toesUp, smooth(s / 0.28)) : lerp(C.toesUp, z, smooth((s - 0.45) / 0.4)); }

  // ── every tick: what should the legs do? ────────────────────────────────────
  drive() {
    const { b, g, S, N, omega } = this, { muscles, rig, balance } = b, { icp, com } = balance, acc = muscles.wantAcc;
    muscles.legInertia = 0; muscles.legShare = 0; muscles.weights.Mtilt = C.tilt;
    const Tds = this.Tds, left = max(0.05, this.T - this.t + Tds / 2) / max(1, this.pulse);
    // 1 ─ pressure point
    const e = max(1.35, exp(omega * left)), want = this.want.copy(this.end).addScaledVector(icp, -e).multiplyScalar(1 / (1 - e)), d = v1.copy(want).sub(S.ankle);
    want.copy(S.ankle).addScaledVector(b.fwd, clamp(d.dot(b.fwd), C.heel, min(C.toe, S.front))).addScaledVector(b.left, clamp(d.dot(b.left), -C.side, C.side));
    if (N.state !== 'swing') {
      const u = clamp(this.t / Tds, 0, 1), rest = max(0.1, Tds - this.t), ed = exp(omega * rest);
      const cS = c0.copy(S.ankle).addScaledVector(b.fwd, C.press).addScaledVector(b.left, -S.side * C.inside);
      const p = v2.copy(this.end).sub(cS).multiplyScalar(exp(-omega * (this.T - Tds / 2))).add(cS).addScaledVector(icp, -ed).multiplyScalar(1 / (1 - ed));
      const old = this.flat ? v3.copy(N.ankle).addScaledVector(b.fwd, C.press) : v3.copy(N.toe), span = v4.copy(cS).sub(old).setY(0), along = span.dot(b.fwd), aside = span.dot(b.left);
      p.sub(old); const pf = p.dot(b.fwd), pa = p.dot(b.left), W = lerp(C.sideFirst, C.sideLess, clamp(this.held / 0.3, 0, 1)),   // sideways comes first. But stuck on both feet he has to get forward, even if it sends him a little to the side
        k = clamp((pf * along + W * pa * aside) / max(1e-4, along * along + W * aside * aside), smooth((u - 0.5) / 0.5), 1);
      if (k < 1) want.copy(old).addScaledVector(span, k).addScaledVector(b.fwd, (this.flat ? 1 : k) * clamp(pf - k * along, (this.flat ? -SOLE.heel : C.heel) - C.press, C.toe - C.press));
    }
    want.y = 0;
    // 2 ─ height of the hips, one stair per step
    const tau = clamp(this.t / this.T, 0, 1); let goal = lerp(this.from, this.to, lerp(tau, smooth(tau), 0.5)) - (N.state === 'swing' ? min(0.1, N.late * 0.5) : 0);
    // both feet down: no higher than the rear leg reaches, or it hangs in the air and has nothing to push with
    if (N.state !== 'swing') { const p = this.flat ? N.ankle : N.path.p, h = N.thigh.jointPos; goal = max(goal - C.legSink, min(goal, p.y + Math.sqrt(max(0.1, C.legPush ** 2 - (h.x - p.x) ** 2 - (h.z - p.z) ** 2)) + SIZE.HIP_DROP)); }
    this.hipRate += (C.hipK * (goal - this.hip) - 2 * Math.sqrt(C.hipK) * this.hipRate) * dt; this.hip += this.hipRate * dt;
    acc.set(com.x - want.x, 0, com.z - want.z);
    acc.multiplyScalar(omega * omega).clampLength(0, 6);
    acc.y = clamp(C.heightKp * (this.hip - b.pelvis.p.y) + C.heightKd * (this.hipRate - b.pelvis.v.y), -5, 7);
    g.hSmooth = this.hip - b.groundY; g.hRate = this.hipRate; g.want.copy(want);

    // 3 ─ the feet
    muscles.contacts.length = 0;
    const planted = S.air < 0.02; S.floating = !planted; N.floating = false;
    for (const part of [S.thigh, S.shin, S.foot]) muscles.targets[part.i].planted = planted;
    for (const part of [N.thigh, N.shin, N.foot]) muscles.targets[part.i].planted = false;
    if (planted) this.#stand(S, N); else { rig.setTone(S.foot, 0, 0.5); rig.setTone(S.thigh, 0, 1); for (const c of S.sole) { c.f.set(0, 0, 0); c.w = 0; } g.reachDown(S); }
    rig.setTone(N.foot, 0, 0.5); rig.setTone(N.thigh, 0, 1);
    if (this.flat && N.air < 0.02) { for (const part of [N.thigh, N.shin, N.foot]) muscles.targets[part.i].planted = true; this.#stand(N, S); }
    else if (this.flat) { for (const c of N.sole) { c.f.set(0, 0, 0); c.w = 0; } g.reachDown(N); }
    else if (N.state === 'toeoff') {
      for (const c of N.sole) if (c.sz < 0) { c.f.set(0, 0, 0); c.w = 0; } else { c.p.copy(N.toe).addScaledVector(b.left, c.sx * SOLE.half); c.load = 1 - smooth(this.t / Tds); muscles.contacts.push(c); }
      this.#tiptoe(N);
    } else { for (const c of N.sole) { c.f.set(0, 0, 0); c.w = 0; } this.#swing(N, (this.T - this.t) / max(1, this.pulse)); }
  }

  // The foot that carries. Going down it lands on the ball and the heel follows; when the shin leans further than the ankle bends, the heel comes up again
  #stand(L, N) {
    const { b } = this, { muscles, rig } = b, T = muscles.targets[L.foot.i]; T.tip = 0;
    const load = N.state === 'toeoff' ? smooth(0.15 + 0.85 * this.t / this.Tds) : 1;
    L.down = min(1, L.down + dt / (L.hit > 0 ? C.heelDown : 0.1));
    const lean = asin(clamp(v2.set(0, 1, 0).applyQuaternion(L.shin.q).dot(b.fwd), -1, 1)), stiff = clamp(lean - C.ankle, 0, 0.7);
    L.peel += clamp(stiff - L.peel, -4 * dt, 4 * dt);
    const pitch = max(L.peel, 0) + L.hit * (1 - smooth(L.down)), off = smooth(pitch / 0.12);
    q1.setFromAxisAngle(UP, yawOf(L.foot.q)).multiply(q2.setFromAxisAngle(X, pitch));
    for (const c of L.sole) {
      c.load = load; c.mu = N.state === 'swing' ? 0.8 : lerp(C.gripFirst, 0.8, smooth((load - 0.4) / 0.6));     // a foot that has only just landed presses straight down. Asked to brake at once, it slides away under him
      if (c.sz < 0) c.load = max(0.001, load * (1 - off)); else if (pitch < 0) c.load = max(0.02, load * smooth(L.down)); else if (off > 0) c.p.set(c.sx * SOLE.half, -ANKLE_H, L.front).applyQuaternion(L.foot.q).add(L.ankle);
      muscles.contacts.push(c);
    }
    v1.copy(b.fwd).add(v2.set(0, 0, 1).applyQuaternion(L.foot.q).setY(0));
    twoBone(L.thigh.jointPos, L.ankle, v1, THIGH, SHIN, L.ik);
    rig.holdSwivel(L.thigh, L.ik.upper, v2.copy(L.ankle).sub(L.thigh.jointPos).normalize(), 140, 6);
    rig.holdWorld(L.foot, q1, ANKLE.stiffness, ANKLE.damping);
  }

  // The rear foot in the time both feet are down: the heel comes up over the toes while they still push. While he waits, it stands still
  #tiptoe(L) {
    const u = L.u = clamp(this.t / this.Tds, 0, 1), th = L.peel0 + (L.peel - L.peel0) * u, dth = (L.peel - L.peel0) / this.Tds * this.rate, s = sin(th), c = cos(th), P = L.path, T = this.b.muscles.targets[L.foot.i];
    P.p.copy(L.toe).addScaledVector(L.footFwd, -TOE * c + ANKLE_H * s); P.p.y += TOE * s + ANKLE_H * c;
    P.v.copy(L.footFwd).multiplyScalar((TOE * s + ANKLE_H * c) * dth); P.v.y = (TOE * c - ANKLE_H * s) * dth;
    this.g.aimLeg(L);
    T.q.setFromAxisAngle(UP, L.liftYaw).multiply(q1.setFromAxisAngle(X, th)); T.w.copy(this.b.left).multiplyScalar(dth); T.kp = 900; T.kd = 60; L.pitch = th;
  }

  #swing(L, tr) {
    const { b, S, plan } = this, P = this.path, O = L.path, q = plan[0], s = clamp((L.s - P.s0) / (1 - P.s0), 0, 1), Tsw = (this.T - this.Tds) * (1 - P.s0);     // s: 0 → 1 along this route
    // still time to choose: sideways follow the balance, along the tread give way a little
    if (s < 0.85) {
      const { icp } = b.balance, E = exp(this.omega * this.T), xi = v1.copy(icp).sub(this.want).multiplyScalar(exp(this.omega * (tr + this.Tds / 2 / max(1, this.pulse)))).add(this.want);
      const off = v2.copy(xi).sub(S.ankle), W = this.wide, aside = this.stop ? clamp(off.dot(b.left) * L.side + C.beside, C.stand, C.widest) : clamp(off.dot(b.left) * L.side + W / (1 + E) + C.inside, C.narrowest - clamp((v3.copy(icp).sub(S.ankle).dot(b.left) * -L.side - 0.03) * 2.5, 0, 0.35), C.widest);
      this.aside += (aside - this.aside) * (1 - exp(-dt * 25));
      const x = clamp(q.x + clamp((off.dot(b.fwd) - v3.copy(this.end).sub(S.ankle).dot(b.fwd)) * (q.kind === 'flat' ? 1 : 0.7), q.kind === 'flat' ? -0.3 : -C.nearer, q.kind === 'flat' ? 0.2 : q.kind === 'up' ? C.furtherUp : C.further), min(q.lo, q.x), max(q.hi, q.x));
      v4.copy(S.ankle).addScaledVector(b.fwd, x).addScaledVector(b.left, L.side * this.aside); v4.y = q.y + ANKLE_H * cos(P.pitch) + 0.17 * sin(P.pitch);
      L.target.lerp(v4, 1 - exp(-dt * 30));
    }
    const span = 1 - P.wait - P.early, w = (s - P.wait) / span, k = stride(w), dk = strideRate(w) / span / Tsw * this.rate, soft = s * (1 - s) ** 3 * Tsw;
    for (const c of ['x', 'z']) { O.p[c] = lerp(P.a[c], L.target[c], k) + P.v[c] * soft; O.v[c] = (L.target[c] - P.a[c]) * dk; }
    if (P.back) { const k = -P.back * bump(s), k1 = -P.back * bump(s + 0.02); O.p.addScaledVector(b.fwd, k); O.v.addScaledVector(b.fwd, (k1 - k) / 0.02 / Tsw * this.rate); }   // toes right in front of the next stair: up and a little back first
    const y = this.#height(s, P.a.y, P.top, L.target.y), y1 = this.#height(min(1, s + 0.02), P.a.y, P.top, L.target.y);
    O.p.y = y - (s >= 1 ? 0.02 + L.late * 0.5 : 0); O.v.y = s >= 1 ? -0.4 : (y1 - y) / 0.02 / Tsw * this.rate;
    // A stair further down than the leg is long? Then the foot waits above it, straight under its path, until the other knee has let him down
    const hip = L.thigh.jointPos, far = (O.p.x - hip.x) ** 2 + (O.p.z - hip.z) ** 2, low = hip.y - Math.sqrt(max(0.05, C.legMost ** 2 - far));
    if (O.p.y < low) { O.p.y = low; O.v.y = max(O.v.y, b.pelvis.v.y); }
    this.g.aimLeg(L);
    const pitch = this.#pitch(min(1, s + C.footLead), L.liftPitch, P.pitch), rate = clamp((pitch - (L.pitch ?? pitch)) / dt, -12, 12); L.pitch = pitch;
    const T = b.muscles.targets[L.foot.i], turn = wrap(b.heading + b.headingRate * tr - L.liftYaw);
    T.q.setFromAxisAngle(UP, L.liftYaw + turn * smooth(s / 0.8)).multiply(q1.setFromAxisAngle(X, pitch));
    T.w.copy(b.left).multiplyScalar(rate); T.kp = 900; T.kd = 60;
  }

  // what the rest of the body is told: trunk, arms and the walking numbers other files read
  style(now) {
    const { dir } = this, k = 1 - exp(-dt * 5);
    now.step = this.T; now.duty = 0.5 + C.both / 2; now.h = C.tall; now.strike = 0;
    this.lean += ((this.stop ? 0.01 : dir > 0 ? C.leanUp : dir < 0 ? C.leanDown : 0.05) - this.lean) * k; now.lean = this.lean;
    now.arm = C.arm; now.elbow = C.elbow;
  }
}
