// ─────────────────────────────────────────────────────────────────────────────
// muscles.js — turns "where each limb should be" into joint torques.
//
// Every tick:
//   1. each limb gets a damped spring toward its target →  a wanted acceleration
//   2. we work out what push from the ground those accelerations need
//   3. the ground push is shared between the planted feet (friction + foot size respected)
//   4. torques are summed from finger-tips to pelvis (Newton-Euler), so every joint also
//      carries the weight and the ground reaction of everything beyond it
//
// Step 1 is the "spring" people think of as an active ragdoll. Steps 2-4 are what let the
// springs stay SOFT and still hold 75 kg up.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS, ANKLE } from './config.js';
import { rotationError } from './util.js';

const t1 = new Vector3(), t2 = new Vector3(), t3 = new Vector3(), t4 = new Vector3();
const qa = new Quaternion(), qb = new Quaternion();
const X = new Vector3(1, 0, 0);
const TWIST = 0.07;  // m: twisting grip of each contact patch, relative to its sliding grip
const MAX_ACC = 500; // rad/s² — no limb is ever asked to snap harder than this
const SPIN_RATE = 15; // 1/s: how fast the spin is brought to its goal during a take-off
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Muscles {
  constructor(rig) {
    this.rig = rig;
    this.strength = 1; // scales every torque ceiling
    // One target per part. Ball joints and the pelvis aim for a WORLD orientation, hinges for an angle.
    this.targets = rig.parts.map((p) => ({
      q: new Quaternion().copy(p.q), w: new Vector3(), angle: 0, rate: 0,
      kp: 200, kd: 28,           // (rad/s²)/rad and (rad/s²)/(rad/s): critically damped when kd = 2√kp
      cap: MAX_ACC,              // never ask for more angular acceleration than this
      planted: false,            // part of a leg that is standing on the ground
      tip: 0, pivot: new Vector3(), // a standing foot that rolls over its toes: how free it is (0..1) and the point it turns about
    }));
    this.wantAcc = new Vector3(); // wanted linear acceleration of the whole body's centre of mass …
    this.pelvisHeight = false;    // … except that the vertical part is about the pelvis while this is true
    this.contacts = [];           // [{ part, p: world point, f: solved force, load: 0..1, mu }]
    this.D = new Float64Array(16);
    this._d = new Vector3(); this._cu = new Vector3(); this._cn = new Vector3(); this._w0 = new Vector3(); this.K = new Float64Array(9);
    this._e = new Vector3(); this._r = new Vector3(); this._g = new Vector3(); this._a = new Vector3(); this._w1 = new Vector3(); this.K2 = new Float64Array(9);
    // which leg (if any) each part belongs to
    this.limbs = ['L', 'R'].map((s) => ({ root: rig.byName['thigh' + s], m: 0, c: new Vector3(), h: new Vector3(), g: new Vector3(), sum: new Vector3() }));
    this.limbOf = rig.parts.map((p) => /^(thigh|shin|foot)/.test(p.name) ? this.limbs[p.name.endsWith('L') ? 0 : 1] : null);
    this.dual = new Float64Array(6); this.trial = new Float64Array(6);
    this.grad = new Float64Array(6); this.stepv = new Float64Array(6); this.hess = new Float64Array(36);
    this.com = new Vector3(); this.head = rig.byName.head; this.level = false;     // level: running, the neck holds the head against the world (posture.js)
    for (const k of ['_n', '_r0', '_r1', '_r2', '_a1', '_c1', '_c2', '_ch', '_ea']) this[k] = new Vector3();
    this.outside = { F: new Vector3(), M: new Vector3() }; // wrench about the centre of mass from the hip support
    this.effort = { F: new Vector3(), M: new Vector3() };  // what our own hands are pushing against right now
    this.need = { F: new Vector3(), M: new Vector3() };
    this.got = { F: new Vector3(), M: new Vector3() };
    // How much we care about each part of the wrench when the feet cannot deliver all of it.
    this.weights = { Fh: 1, Fv: 1, Mtilt: 2, Myaw: 1 };
    this.legShare = 0;            // in the air: how much of the leftover spin the legs take instead of the trunk
    this.legInertia = 0;          // 0..1: how much of a standing leg's own inertia the plan includes
    this.spin = new Vector3();    // spin (angular momentum) of the whole body about its centre of mass
    this.spinGoal = new Vector3(); this.spinHold = 0; // 0..1: ask the ground for this spin instead of for a steady trunk
    this.ask = { F: this.need.F, M: new Vector3() };  // what we ask of the feet: `need`, except for the spin goal
    this.acc = rig.parts.map(() => ({ lin: new Vector3(), ang: new Vector3(), f: new Vector3(), n: new Vector3(), fs: new Vector3(), ts: new Vector3() }));
  }

  // World-space inertia × vector
  #inertia(part, vec, out) {
    out.copy(vec).applyQuaternion(qb.copy(part.q).conjugate());
    out.multiply(part.inertia);
    return out.applyQuaternion(part.q);
  }

  solve() {
    const { parts } = this.rig, g = PHYSICS.gravity;

    // 1 ─ wanted accelerations, root → tips
    for (const p of parts) {
      const T = this.targets[p.i], A = this.acc[p.i];
      if (p.type === 'hinge') {
        const par = parts[p.parentIndex];
        const axis = t1.copy(X).applyQuaternion(par.q);
        p.axis = (p.axis ??= new Vector3()).copy(axis);
        // hinge angle from the relative rotation about X
        qa.copy(par.q).conjugate().multiply(p.q);
        p.angle = 2 * Math.atan2(qa.x, qa.w);
        if (p.angle > Math.PI) p.angle -= 2 * Math.PI; else if (p.angle < -Math.PI) p.angle += 2 * Math.PI;
        p.rate = t2.copy(p.w).sub(par.w).dot(axis);
        const acc = clamp(T.kp * (T.angle - p.angle) + T.kd * (T.rate - p.rate), -T.cap, T.cap);
        A.ang.copy(this.acc[par.i].ang).addScaledVector(axis, acc);
        A.ang.add(t2.copy(par.w).cross(t3.copy(axis).multiplyScalar(p.rate)));
      } else {
        rotationError(T.q, p.q, t1).multiplyScalar(T.kp);
        A.ang.copy(T.w).sub(p.w).multiplyScalar(T.kd).add(t1).clampLength(0, T.cap);
      }
      if (T.planted) A.ang.set(0, 0, 0);

      if (p.parentIndex < 0) A.lin.set(0, 0, 0); // relative to the pelvis for now, shifted below
      else if (T.planted) A.lin.set(0, 0, 0);
      else {
        const par = parts[p.parentIndex], B = this.acc[par.i];
        // joint acceleration from the parent, then out to this part's centre
        t1.copy(p.jointPos).sub(par.p);
        A.lin.copy(B.lin).add(t2.copy(B.ang).cross(t1)).add(t2.copy(par.w).cross(t3.copy(par.w).cross(t1)));
        t1.copy(p.p).sub(p.jointPos);
        A.lin.add(t2.copy(A.ang).cross(t1)).add(t2.copy(p.w).cross(t3.copy(p.w).cross(t1)));
      }
    }

    // Slide the whole tree so the CENTRE OF MASS gets the wanted acceleration. A leg swinging forward
    // therefore nudges the hips back a little, exactly as it does in a real walker.
    let free = 0; const rel = t4.set(0, 0, 0);
    for (const p of parts) if (!this.targets[p.i].planted) { free += p.mass; rel.addScaledVector(this.acc[p.i].lin, p.mass); }
    const root = t1.copy(this.wantAcc).multiplyScalar(this.rig.totalMass).sub(rel).multiplyScalar(1 / free);
    if (this.pelvisHeight) root.y = this.wantAcc.y;
    for (const p of parts) if (!this.targets[p.i].planted) this.acc[p.i].lin.add(root);
    if (this.legInertia > 0) this.#standingLegs(free);

    for (const p of parts) {
      const A = this.acc[p.i];
      // Newton + Euler for this part alone
      A.f.copy(A.lin); A.f.y += g; A.f.multiplyScalar(p.mass);
      this.#inertia(p, A.ang, A.n);
      this.#inertia(p, p.w, t1); A.n.add(t2.copy(p.w).cross(t1));
    }

    // 2 ─ the total push + twist the ground has to supply, about the centre of mass
    const { F, M } = this.need;
    F.set(0, 0, 0); M.set(0, 0, 0);
    for (const p of parts) {
      const A = this.acc[p.i];
      F.add(A.f);
      M.add(A.n).add(t2.copy(p.p).sub(this.com).cross(A.f));
    }

    // an outside helper (the optional hip support) already carries part of it
    F.sub(this.outside.F).sub(this.effort.F); M.sub(this.outside.M).sub(this.effort.M);

    // About to take off? Then the ground must give us the right spin NOW: in the air nothing can change it any more.
    this.ask.M.copy(M);
    if (this.spinHold > 0) this.ask.M.lerp(this.#spin().sub(this.spinGoal).multiplyScalar(-SPIN_RATE), this.spinHold);
    this.spinHold = 0;            // (has to be asked for again every tick)

    // 3 ─ share it between contact points
    this._share();

    // 3b ─ whatever the feet could NOT supply becomes a small acceleration of the whole body instead of a
    // violent kick on the pelvis: the body sinks, drifts or leans as one piece and is corrected later.
    this.#absorbShortfall();

    // 4 ─ sum torques tips → root and hand them to the bodies
    for (const p of parts) p.torque.set(0, 0, 0);
    for (let i = parts.length - 1; i > 0; i--) {
      const p = parts[i], A = this.acc[i];
      const fs = A.fs.copy(A.f), ts = A.ts.copy(A.n).add(t1.copy(p.p).sub(p.jointPos).cross(A.f));
      for (const c of this.contacts) if (c.part === p) {
        fs.sub(c.f);
        ts.sub(t1.copy(c.p).sub(p.jointPos).cross(c.f)); ts.y -= TWIST * c.w;
      }
      for (const ch of this.rig.children[i]) {
        const C = this.acc[ch.i];
        fs.add(C.fs);
        ts.add(C.ts).add(t1.copy(ch.jointPos).sub(p.jointPos).cross(C.fs));
      }
      // ts is the full torque the joint must carry; muscles only act along free axes
      const tau = t2.copy(ts);
      if (p.type === 'hinge') tau.copy(p.axis).multiplyScalar(ts.dot(p.axis));
      const cap = p.max * this.strength, len = tau.length();
      if (len > cap) tau.multiplyScalar(cap / len);
      this.strands?.make(p, tau, this.strength, PHYSICS.dt);               // …and only what the named muscles can really pull
      // The ankle can push no harder than the floor pushes back. With the full pull of the calf on a foot that has just lost the floor, one tick spins it like a top
      if (p.load !== undefined) tau.clampLength(0, ANKLE.free + ANKLE.lever * p.load);
      p.torque.add(tau);
      parts[p.parentIndex].torque.sub(tau);
    }
  }

  // A standing leg is not dead weight: ankle fixed, hip moving, so thigh and shin are flung along with the body.
  // At a run that costs as much as a third of the push. Which accelerations fit "hip goes there, ankle stays"?
  // One unknown spin per bone; look along the shin and the thigh's drops out, and the other way round.
  // The leg's share changes what is left for the rest of the body, so go round a few times.
  #standingLegs(free) {
    const { parts } = this.rig, P = parts[0], B = this.acc[0], n = this._n, r0 = this._r0, r1 = this._r1, r2 = this._r2, a = this._a1, c1 = this._c1, c2 = this._c2, e = this._ea;
    for (const l of this.limbs) l.sum.set(0, 0, 0);
    for (let it = 0; it < 3; it++) {
      const change = this._ch.set(0, 0, 0);
      for (const l of this.limbs) {
        const T = l.root, S = this.rig.children[T.i][0], F = this.rig.children[S.i][0], A = this.acc[T.i], C = this.acc[S.i], D = this.acc[F.i], G = this.targets[F.i];
        if (!this.targets[T.i].planted) continue;
        n.copy(X).applyQuaternion(T.q);
        r1.copy(S.jointPos).sub(T.jointPos); r2.copy(F.jointPos).sub(S.jointPos);
        r0.copy(T.jointPos).sub(P.p);
        a.copy(B.lin).add(t2.copy(B.ang).cross(r0)).add(t2.copy(P.w).cross(t3.copy(P.w).cross(r0)));   // the hip joint
        c1.copy(T.w).cross(t3.copy(T.w).cross(r1)); c2.copy(S.w).cross(t3.copy(S.w).cross(r2));
        e.set(0, 0, 0); D.ang.set(0, 0, 0); D.lin.set(0, 0, 0);
        if (G.tip > 0) { // the heel is coming up: the foot turns about its toes and takes the ankle along
          const x = clamp(G.kp * rotationError(G.q, F.q, t1).dot(n) + G.kd * (G.w.dot(n) - F.w.dot(n)), -G.cap, G.cap) * G.tip;
          D.ang.copy(n).multiplyScalar(x);
          t1.copy(F.jointPos).sub(G.pivot); e.copy(D.ang).cross(t1).add(t2.copy(F.w).cross(t3.copy(F.w).cross(t1)));
          t1.copy(F.p).sub(G.pivot); D.lin.copy(D.ang).cross(t1).add(t2.copy(F.w).cross(t3.copy(F.w).cross(t1)));
        }
        const bend = Math.max(0.03, n.dot(t2.copy(r1).cross(r2))), k = this.legInertia; t3.copy(a).add(c1).add(c2).sub(e);
        const x1 = clamp(-t3.dot(r2) / bend, -300, 300), x2 = clamp(t3.dot(r1) / bend, -300, 300);
        A.ang.copy(n).multiplyScalar(x1 * k); C.ang.copy(n).multiplyScalar(x2 * k);
        // centres of thigh and shin, measured from the hip and from the ankle
        t1.copy(T.p).sub(T.jointPos); A.lin.copy(a).add(t2.copy(n).multiplyScalar(x1).cross(t1)).add(t2.copy(T.w).cross(t3.copy(T.w).cross(t1))).multiplyScalar(k);
        t1.copy(S.p).sub(F.jointPos); C.lin.copy(n).multiplyScalar(x2).cross(t1).add(t2.copy(S.w).cross(t3.copy(S.w).cross(t1))).add(e).multiplyScalar(k);
        t1.copy(A.lin).multiplyScalar(T.mass).addScaledVector(C.lin, S.mass).addScaledVector(D.lin, F.mass);
        change.add(t1).sub(l.sum); l.sum.copy(t1);
      }
      change.multiplyScalar(-1 / free);
      for (const p of parts) if (!this.targets[p.i].planted) this.acc[p.i].lin.add(change);
    }
  }

  // Spin of the whole body: every part flying around the centre of mass plus every part turning on the spot
  #spin() {
    const L = this.spin.set(0, 0, 0), V = t3.set(0, 0, 0);
    for (const p of this.rig.parts) V.addScaledVector(p.v, p.mass / this.rig.totalMass);
    for (const p of this.rig.parts) L.add(t1.copy(p.p).sub(this.com).cross(t2.copy(p.v).sub(V)).multiplyScalar(p.mass)).add(this.#inertia(p, p.w, t1));
    return t4.copy(L);
  }

  // The feet could not supply all of `need`. Newton still has to balance, so the difference shows up as
  // motion of the UPPER body: it drifts by a0 and rotates by w0, while a swinging leg keeps its course.
  // This is why the trunk sways a couple of degrees in each step, and why arms and torso "windmill"
  // when a push is too big for the feet.
  #absorbShortfall() {
    const { parts } = this.rig, { need, got, com } = this;
    let mu = 0, mn = 0;
    const cu = this._cu.set(0, 0, 0), cn = this._cn.set(0, 0, 0);
    for (const l of this.limbs) { l.m = 0; l.c.set(0, 0, 0); }
    for (const p of parts) {
      if (this.targets[p.i].planted) continue;
      mn += p.mass; cn.addScaledVector(p.p, p.mass);
      const l = this.limbOf[p.i];
      if (l) { l.m += p.mass; l.c.addScaledVector(p.p, p.mass); } else { mu += p.mass; cu.addScaledVector(p.p, p.mass); }
    }
    cu.multiplyScalar(1 / mu); cn.multiplyScalar(1 / mn);
    // inertia of the upper body about its own centre
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
    for (const p of parts) {
      if (this.limbOf[p.i]) continue;
      const x = p.p.x - cu.x, y = p.p.y - cu.y, z = p.p.z - cu.z, k = (p.inertia.x + p.inertia.y + p.inertia.z) / 3;
      xx += p.mass * (y * y + z * z) + k; yy += p.mass * (x * x + z * z) + k; zz += p.mass * (x * x + y * y) + k;
      xy -= p.mass * x * y; xz -= p.mass * x * z; yz -= p.mass * y * z;
    }
    const K = this.K; K[0] = xx; K[1] = xy; K[2] = xz; K[3] = xy; K[4] = yy; K[5] = yz; K[6] = xz; K[7] = yz; K[8] = zz;
    const cross2 = (g, h, s) => { // K += s · [ (g·h) I − h gᵀ ]   (the matrix of  g × (w × h))
      const d = g.dot(h) * s;
      K[0] += d - s * h.x * g.x; K[1] -= s * h.x * g.y; K[2] -= s * h.x * g.z;
      K[3] -= s * h.y * g.x; K[4] += d - s * h.y * g.y; K[5] -= s * h.y * g.z;
      K[6] -= s * h.z * g.x; K[7] -= s * h.z * g.y; K[8] += d - s * h.z * g.z;
    };
    const H = t3.set(0, 0, 0), d = t4.copy(cn).sub(com);
    for (const l of this.limbs) if (l.m) {
      l.h.copy(l.root.jointPos).sub(cu); H.addScaledVector(l.h, l.m);
      cross2(l.g.copy(l.c).multiplyScalar(1 / l.m).sub(com), l.h, l.m);
    }
    cross2(d, H, -1);
    const eF = t1.copy(got.F).sub(need.F), eM = t2.copy(got.M).sub(need.M);
    if (this.legShare > 0) this.#spinLegs(this._e.copy(eM).multiplyScalar(this.legShare)), eM.multiplyScalar(1 - this.legShare);
    eM.sub(this._d.copy(d).cross(eF));
    const w0 = solve3(K, eM, this._w0);
    const a0 = eF.sub(this._d.copy(w0).cross(H)).multiplyScalar(1 / mn);
    this.slack = w0.length();
    for (const p of parts) {
      if (this.targets[p.i].planted) continue;
      const A = this.acc[p.i], l = this.limbOf[p.i];
      A.f.addScaledVector(a0, p.mass);
      A.f.addScaledVector(this._d.copy(w0).cross(l ? l.h : t2.copy(p.p).sub(cu)), p.mass);
      if (!l && !(p === this.head && this.level)) { this.#inertia(p, w0, t2); A.n.add(t2); }      // (not the head: the neck keeps it level while the trunk rocks under it, or it nods with every push)
    }
  }

  // Airborne, nothing outside can take the spin, but it is our choice who gets it. Letting the legs swing with
  // it keeps the chest quiet, as a long jumper does by "running" through the air.
  #spinLegs(eM) {
    const { parts } = this.rig, K = this.K2.fill(0), r = this._r, g = this._g;
    let sx = 0, sy = 0, sz = 0;
    for (const p of parts) {
      const l = this.limbOf[p.i]; if (!l || this.targets[p.i].planted) continue;
      r.copy(p.p).sub(l.root.jointPos); g.copy(p.p).sub(this.com);
      const m = p.mass, d = r.dot(g) * m, I = (p.inertia.x + p.inertia.y + p.inertia.z) / 3;
      K[0] += d + I - m * r.x * g.x; K[1] -= m * r.x * g.y; K[2] -= m * r.x * g.z;
      K[3] -= m * r.y * g.x; K[4] += d + I - m * r.y * g.y; K[5] -= m * r.y * g.z;
      K[6] -= m * r.z * g.x; K[7] -= m * r.z * g.y; K[8] += d + I - m * r.z * g.z;
      sx += m * r.x; sy += m * r.y; sz += m * r.z;
    }
    K[4] += 1.5;                                                            // legs hanging straight down can hardly resist twisting
    const w = solve3(K, eM, this._w1).clampLength(0, 120), M = this.rig.totalMass;
    const a = this._a.set(-(w.y * sz - w.z * sy) / M, -(w.z * sx - w.x * sz) / M, -(w.x * sy - w.y * sx) / M);
    for (const p of parts) {
      if (this.targets[p.i].planted) continue;
      const A = this.acc[p.i], l = this.limbOf[p.i];
      A.f.addScaledVector(a, p.mass);
      if (l) { A.f.addScaledVector(g.copy(w).cross(r.copy(p.p).sub(l.root.jointPos)), p.mass); this.#inertia(p, w, r); A.n.add(r); }
    }
  }

  // Share the wanted push + twist between the contact points.
  //
  //   minimise  | wanted − Σ(force, arm × force) |²_W  +  (1/s_k)·|force_k|²      force_k ∈ friction cone
  //
  // With only 6 numbers wanted, the dual problem has 6 unknowns however many contacts there are:
  // Newton's method on y ∈ R⁶ nails it in a handful of cheap iterations (warm-started each tick).
  // `load` (0..1) fades a foot in at touch-down and out before lift-off without any force jump.
  _share() {
    const { F, M } = this.ask, W = this.weights, C = this.contacts, y = this.dual, H = this.hess, g = this.grad;
    const want = [F.x, F.y, F.z, M.x, M.y, M.z];
    const iw = [1 / W.Fh, 1 / W.Fv, 1 / W.Fh, 1 / W.Mtilt, 1 / W.Myaw, 1 / W.Mtilt];
    if (!C.length) { y.fill(0); this.got.F.set(0, 0, 0); this.got.M.set(0, 0, 0); return; }
    for (const c of C) { c.x = c.p.x - this.com.x; c.y = c.p.y - this.com.y; c.z = c.p.z - this.com.z; }
    const S = 500; // 1 / regularisation

    // value of the dual function; also leaves the contact forces for this y in c.f
    const evaluate = (yy) => {
      let phi = 0;
      for (let i = 0; i < 6; i++) phi += 0.5 * iw[i] * yy[i] * yy[i] - want[i] * yy[i];
      for (const c of C) {
        const s = S * c.load, { x, y: h, z, mu } = c;
        // Aᵀy : how much this point would like to push, given the leftover error y
        const px = s * (yy[0] + z * yy[4] - h * yy[5]);
        const pn = s * (yy[1] - z * yy[3] + x * yy[5]);
        const pz = s * (yy[2] + h * yy[3] - x * yy[4]);
        const pt = s * TWIST * yy[4];     // a sole is a patch, not a point: it can also resist twisting
        const t = Math.hypot(px, pz, pt);
        if (t <= mu * pn) { c.zone = 1; c.f.set(px, pn, pz); c.w = pt; }
        else if (mu * t <= -pn || s === 0) { c.zone = 0; c.f.set(0, 0, 0); c.w = 0; }
        else {
          const k = (pn + mu * t) / (1 + mu * mu); c.zone = 2; c.tx = px / t; c.tz = pz / t; c.tw = pt / t; c.k = k; c.t = t;
          c.f.set(mu * k * c.tx, k, mu * k * c.tz); c.w = mu * k * c.tw;
        }
        if (s > 0) phi += (c.f.lengthSq() + c.w * c.w) / (2 * s);
      }
      return phi;
    };

    let phi = evaluate(y);
    for (let it = 0; it < 12; it++) {
      // gradient = achieved − wanted (+ softness)
      for (let i = 0; i < 6; i++) g[i] = iw[i] * y[i] - want[i];
      for (const c of C) {
        const f = c.f;
        g[0] += f.x; g[1] += f.y; g[2] += f.z;
        g[3] += c.y * f.z - c.z * f.y; g[4] += c.z * f.x - c.x * f.z + TWIST * c.w; g[5] += c.x * f.y - c.y * f.x;
      }
      let err = 0; for (let i = 0; i < 6; i++) err = Math.max(err, Math.abs(g[i]));
      if (err < 0.05) break;
      // Hessian
      H.fill(0); for (let i = 0; i < 6; i++) H[i * 7] = iw[i];
      for (const c of C) {
        if (!c.zone) continue;
        const s = S * c.load, { x, y: h, z, mu } = c;
        // rows of A for the (x, normal, z, twist) components
        const a = [[1, 0, 0, 0, z, -h], [0, 1, 0, -z, 0, x], [0, 0, 1, h, -x, 0], [0, 0, 0, 0, TWIST, 0]];
        const D = this.D; D.fill(0);
        if (c.zone === 1) D[0] = D[5] = D[10] = D[15] = 1;
        else { // derivative of the projection onto the friction cone
          const q = 1 / (1 + mu * mu), r = mu * c.k / c.t, m2 = q * mu * mu, T = [c.tx, 0, c.tz, c.tw];
          for (let p = 0; p < 4; p++) for (let q2 = 0; q2 < 4; q2++) {
            D[p * 4 + q2] = p === 1 && q2 === 1 ? q : p === 1 ? q * mu * T[q2] : q2 === 1 ? q * mu * T[p] : (m2 - r) * T[p] * T[q2] + (p === q2 ? r : 0);
          }
        }
        for (let p = 0; p < 4; p++) for (let q2 = 0; q2 < 4; q2++) {
          const d = s * D[p * 4 + q2]; if (!d) continue;
          const ap = a[p], aq = a[q2];
          for (let i = 0; i < 6; i++) { const e = d * ap[i]; if (e) for (let j = 0; j < 6; j++) H[i * 6 + j] += e * aq[j]; }
        }
      }
      const step = solve6(H, g, this.stepv);
      // damped Newton: halve until the dual value goes down
      let a = 1, slope = 0; for (let i = 0; i < 6; i++) slope -= g[i] * step[i];
      const trial = this.trial;
      for (let ls = 0; ls < 12; ls++) {
        for (let i = 0; i < 6; i++) trial[i] = y[i] - a * step[i];
        const v = evaluate(trial);
        if (v <= phi + 1e-4 * a * slope + 1e-9 * Math.abs(phi)) { phi = v; break; }
        a *= 0.5;
      }
      y.set(trial);
    }
    const G = this.got; G.F.set(0, 0, 0); G.M.set(0, 0, 0);
    for (const c of C) { G.F.add(c.f); G.M.add(t1.set(c.x, c.y, c.z).cross(c.f)); G.M.y += TWIST * c.w; }
  }
}

// 3×3 solve (Cramer)
function solve3(K, b, out) {
  const [a, c, d, e, f, g, h, i, j] = K;
  const A = f * j - g * i, B = g * h - e * j, C = e * i - f * h, det = 1 / (a * A + c * B + d * C);
  const { x, y, z } = b;
  return out.set(det * (A * x + (d * i - c * j) * y + (c * g - d * f) * z),
    det * (B * x + (a * j - d * h) * y + (d * e - a * g) * z),
    det * (C * x + (c * h - a * i) * y + (a * f - c * e) * z));
}

// 6×6 symmetric positive definite solve (Cholesky)
const L6 = new Float64Array(36);
function solve6(A, b, x) {
  for (let i = 0; i < 6; i++) for (let j = 0; j <= i; j++) {
    let s = A[i * 6 + j];
    for (let k = 0; k < j; k++) s -= L6[i * 6 + k] * L6[j * 6 + k];
    L6[i * 6 + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L6[j * 7];
  }
  for (let i = 0; i < 6; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L6[i * 6 + k] * x[k]; x[i] = s / L6[i * 7]; }
  for (let i = 5; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < 6; k++) s -= L6[k * 6 + i] * x[k]; x[i] = s / L6[i * 7]; }
  return x;
}
