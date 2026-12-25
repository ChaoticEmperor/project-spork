// ─────────────────────────────────────────────────────────────────────────────
// posture.js — everything above the hips: spine, head, arms and aiming.
// All of it is "aim for this orientation"; the muscles decide how hard to pull.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { SPINE, SIZE, STAND, TURN, CROUCH, PHYSICS } from './config.js';
import { clamp, lerp, max, sin, cos, atan2, asin, PI, UP, X, Z, euler, basis, twoBone } from './util.js';

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion(), rel = new Quaternion();
const dt = PHYSICS.dt;
const ik = { upper: new Quaternion(), angle: 0 };

export class Posture {
  constructor(body) {
    this.b = body;
    const n = body.rig.byName;
    this.n = n;
    this.arms = ['L', 'R'].map((s, i) => ({ side: i ? -1 : 1, i, upper: n['upperArm' + s], fore: n['forearm' + s] }));
    this.lean = 0; this.bank = 0;
    this.aimDir = new Vector3(0, 0, 1); this.sight = new Vector3(0, 0, 1); this.trim = new Vector3();
    this.breath = 0; this.turn = 0; this.nod = 0; this.side = 0; this.peek = 0; this.twist = 0; this.hips = 0.6; this.first = 0;
  }

  // Skills may override parts of the pose for this tick: { lean, hips: share of the lean the hips take, twist: chest turn, roll, arms: fn(arm) → true if handled }
  drive(over) {
    const { b, n } = this, T = b.muscles.targets, now = b.gait.now, G = b.gait.G;
    const moving = b.mode === 'walk' ? clamp(b.speed / lerp(1.2, 0.4, b.crouch), 0, 1) : 0;
    const c = cos(2 * PI * b.gait.phase);                   // +1 when the left foot lands, −1 when the right does
    const twist = b.aim ? 0.3 : 1;
    const yawP = G.twistHips * moving * c, swingC = G.twistChest * (1 - b.crouch), yawC = swingC * moving * c * twist;     // hips and shoulders turn against each other
    // How fast those turns go (the slope of the cosine). Without it the muscles are told to hold the trunk still, and fight every turn they are asked for.
    const slope = -moving * sin(2 * PI * b.gait.phase) * PI / now.step, spinP = G.twistHips * slope, spinC = swingC * slope * twist, sneak = CROUCH.swing * b.crouch;
    this.breath += b.dt * 1.6;

    // turning on the spot: eyes and head first, the shoulders right behind them, and only then the hips
    const turnTo = b.pivot.on && !b.aim ? b.pivot.left : 0, early = (clamp(turnTo * TURN.chest[0], -TURN.chest[1], TURN.chest[1]) - this.first) * TURN.chest[2]; this.first += early * dt;

    // lean into speed changes and turns
    const push = clamp(v1.copy(b.vDes).sub(b.balance.vel).dot(b.fwd), -1.5, 1.5);
    let lean = over.lean ?? now.lean + 0.03 * push + (moving ? 0 : lerp(0.008, STAND.breath, b.rest.k) * sin(this.breath));
    let bank = over.roll ?? clamp(b.speed * b.headingRate / 9.81, -0.35, 0.35) * 0.8;
    const was = this.lean, wasTwist = this.twist;
    this.lean += (lean - this.lean) * 0.08; this.bank += (bank - this.bank) * 0.08;
    lean = this.lean; bank = this.bank;
    this.hips += ((over.hips ?? lerp(G.hipLean, CROUCH.hips, b.crouch)) - this.hips) * 0.08;
    this.twist += ((over.twist ?? CROUCH.twist * b.crouch * (1 - moving) * -b.gait.lead) - this.twist) * 0.06;
    // A lean or a turn that a skill asks for is a movement: tell the muscles its speed too, or they brake it
    const nodding = over.lean === undefined ? 0 : clamp((lean - was) / dt, -8, 8), turning = clamp((this.twist - wasTwist) / dt, -6, 6) + sneak * slope, turned = this.twist + sneak * moving * c, H = this.hips, B = over.hips === undefined && !b.crouch ? 0.85 : (1 + H) * 0.5;

    // tense up when in trouble or just after a landing
    const tense = max(clamp((b.trouble - 0.1) * 2.5, 0, 1), clamp(b.alert * 3, 0, 1));
    const kp = over.kp ?? lerp(G.trunkKp, max(G.trunkKp, 170), tense), kd = over.kd ?? lerp(G.trunkKd, max(G.trunkKd, 26), tense);
    const cap = over.cap ?? lerp(G.trunkCap, max(G.trunkCap, 120), tense);
    // (turned: about the spine itself, not about the vertical. Bent over, a turn about the vertical would throw head and shoulders from side to side)
    const set = (part, yaw, spin, share, roll, turn = 0, more = 0) => {
      const t = T[part.i];
      euler(t.q, b.heading + yaw, lean * share + more, roll); t.w.set(0, b.headingRate + spin, 0).addScaledVector(b.left, nodding * share);
      if (turn) { t.w.addScaledVector(v2.set(0, 1, 0).applyQuaternion(t.q), turning * turn); t.q.multiply(q1.setFromAxisAngle(UP, turned * turn)); } t.kp = kp; t.kd = kd; t.cap = cap;
    };
    // standing relaxed (r): hips and chest turn towards the foot behind, the back curves, the hip over the loaded leg is the higher one
    const { rest } = b, r = over.lean === undefined ? rest.k : 0, side = this.side += ((b.pivot.on ? 0 : -rest.front) - this.side) * 0.01, hip = 2 * r * STAND.hip * (rest.weight - 0.5) / STAND.lean[1], tip = r * STAND.hip * rest.rate / STAND.lean[1];
    const peek = this.peek += (r * 0.18 * rest.yaw - this.peek) * 0.006;           // the chest goes along a little when he looks round
    set(n.pelvis, yawP + r * side * STAND.turnHips, spinP, H, bank + hip, 0, r * STAND.hips);
    set(n.abdomen, (yawP + yawC + this.first) * 0.5 + r * side * (STAND.turnHips + STAND.turnChest) / 2 + peek * 0.4, (spinP + spinC + early) * 0.5, B, bank + hip * 0.4, 0.5, r * STAND.belly);
    set(n.chest, yawC + this.first + r * side * STAND.turnChest + peek, spinC + early, 1, bank - hip * 0.35, 1, r * STAND.chest);
    if (r) { T[n.pelvis.i].w.addScaledVector(b.fwd, 2 * tip); T[n.abdomen.i].w.addScaledVector(b.fwd, 0.8 * tip); T[n.chest.i].w.addScaledVector(b.fwd, -0.7 * tip); }
    // the spine itself is a stiff implicit spring, so pelvis, belly and chest move as one column
    b.rig.holdRelative(n.abdomen, rel.copy(T[n.pelvis.i].q).conjugate().multiply(T[n.abdomen.i].q), SPINE.stiffness, SPINE.damping);
    b.rig.holdRelative(n.chest, rel.copy(T[n.abdomen.i].q).conjugate().multiply(T[n.chest.i].q), SPINE.stiffness, SPINE.damping);

    // head: level, looking where we go (or aim)
    const h = T[n.head.i];
    let nod = b.aim ? -asin(clamp(this.aimDir.y, -0.7, 0.7)) : lean * (over.head ?? lerp(G.headLean, CROUCH.head, b.crouch)), turn = 0;
    const seen = rest.gaze;
    if (seen && !b.aim) { // turn the head toward whatever is interesting, as far as a neck goes
      const d = v1.copy(seen).sub(n.head.p), side = atan2(d.dot(b.left), d.dot(b.fwd));
      if (d.lengthSq() > 0.16 && Math.abs(side) < 1.9) { turn = clamp(side, -1.0, 1.0); nod = clamp(-atan2(d.y, Math.hypot(d.x, d.z)), -0.5, 0.6); }
    }
    else if (r) { turn = r * rest.yaw; nod += r * (STAND.head + rest.nod); }           // nothing special to see: look around
    if (turnTo) turn = clamp(turnTo, -TURN.look[0], TURN.look[0]);
    const swing = turnTo ? clamp((turn - this.turn) * TURN.look[1], -TURN.look[2], TURN.look[2]) * dt : (turn - this.turn) * lerp(0.03, 0.014, r); this.turn += swing; this.nod += (nod - this.nod) * lerp(0.05, 0.02, r);      // (at ease he turns his head without hurry)
    euler(h.q, b.heading + this.turn, this.nod, bank * 0.4); h.w.set(0, b.headingRate + swing / b.dt, 0); h.kp = 220; h.kd = 28; h.cap = 200;

    if (b.aim) this.#takeAim();
    for (const A of this.arms) {
      if (over.arms?.(A, this)) continue;
      if (b.aim) this.#aimArm(A); else this.#swingArm(A);
    }
  }

  // Set one arm by shoulder pitch (− = forward/up), sideways spread and elbow bend
  arm(A, pitch, spread, elbow, kp = 140, kd = 20) {
    const T = this.b.muscles.targets, t = T[A.upper.i], f = T[A.fore.i], chest = this.n.chest;
    t.q.copy(chest.q).multiply(q1.setFromAxisAngle(X, pitch)).multiply(q2.setFromAxisAngle(Z, A.side * spread));
    t.w.copy(chest.w); t.kp = kp; t.kd = kd; t.cap = 400;
    f.angle = -elbow; f.rate = 0; f.kp = kp; f.kd = kd; f.cap = 500;
  }

  // The same for an arm on the move: the muscles hear where it should be AND how fast it should get there
  swing(A, pitch, spread, elbow, kp, kd) {
    const T = this.b.muscles.targets, on = this.b.time - A.at < dt * 1.5, r = (now, was, most) => (on ? clamp((now - was) / dt, -most, most) : 0);
    this.arm(A, pitch, spread, elbow, kp, kd);
    T[A.upper.i].w.addScaledVector(v2.set(1, 0, 0).applyQuaternion(this.n.chest.q), r(pitch, A.pitch, 16)).addScaledVector(v2.set(0, 0, 1).applyQuaternion(this.n.chest.q), A.side * r(spread, A.spread, 10));
    T[A.fore.i].rate = -r(elbow, A.elbow, 12);
    A.pitch = pitch; A.spread = spread; A.elbow = elbow; A.at = this.b.time;
  }

  // Each arm swings with the OPPOSITE thigh, so its rhythm and size come for free from the legs.
  #swingArm(A) {
    const { b } = this, now = b.gait.now, G = b.gait.G;
    const thigh = b.gait.legs[A.side > 0 ? 1 : 0].thigh;
    v1.set(0, -1, 0).applyQuaternion(thigh.q);
    const swing = atan2(v1.dot(b.fwd), -v1.y);
    // stumbling? spread the arms like a tightrope walker
    const wobble = clamp((b.trouble - 0.12) * 4, 0, 1);
    const pitch = -(now.arm * 0.75 * swing) + lerp(G.armBack, CROUCH.armFwd, b.crouch);
    // standing relaxed: arms hang loose, a little off the body, the two of them never quite the same, and rise a touch with each breath
    const { rest } = b, r = rest.k, a = STAND.arms, f = 0.5 - 0.5 * A.side * this.side, mixed = (x) => lerp(x[1], x[0], f), drift = 0.03 * sin(rest.time * 0.7 + A.i * 2);
    this.arm(A, lerp(lerp(pitch, mixed(a.back) + drift, r), -0.3, wobble), lerp(lerp(lerp(G.armOut, CROUCH.armOut, b.crouch), mixed(a.out) + 0.012 * sin(this.breath), r), 0.95, wobble), lerp(now.elbow + max(0, -pitch) * 0.6, mixed(a.elbow) + drift, r));
    // The target moves, so tell the muscles how fast. Aiming at where the target IS makes the arm trail behind it, too late to cancel the twist of the legs.
    const rate = clamp(now.arm * 0.75 * thigh.w.dot(b.left), -12, 12) * (1 - wobble) * b.gait.G.armLead, T = b.muscles.targets;
    T[A.upper.i].w.addScaledVector(v2.set(1, 0, 0).applyQuaternion(this.n.chest.q), rate);
    if (pitch < 0) T[A.fore.i].rate = 0.6 * rate;
  }

  // Point a hand at a world position (vaulting, bracing, supporting the gun)
  reach(A, goal, bend, kp = 260, kd = 30) {
    const T = this.b.muscles.targets, t = T[A.upper.i], f = T[A.fore.i];
    twoBone(A.upper.jointPos, goal, bend, SIZE.UPPER_ARM, SIZE.FORE_ARM, ik, true);
    t.q.copy(ik.upper); t.w.copy(this.n.chest.w); t.kp = kp; t.kd = kd; t.cap = 500;
    f.angle = ik.angle; f.rate = 0; f.kp = kp; f.kd = kd; f.cap = 600;
  }

  // ── aiming ──────────────────────────────────────────────────────────────────
  #takeAim() {
    const { b, n } = this, F = n.forearmR, d = this.aimDir;
    // the line of fire runs through the elbow, along the forearm: aim THAT line at the target
    d.copy(b.aim).sub(F.jointPos).sub(v1.set(0, 0, 0.045).applyQuaternion(F.q)).normalize();
    // Springs always sag a little. Like an eye watching the sights, slowly trim away what is left.
    const now = v1.set(0, -1, 0).applyQuaternion(F.q);
    if (now.dot(d) > 0.9) this.trim.addScaledVector(v2.copy(d).sub(now), 3 * b.dt).clampLength(0, 0.2); else this.trim.set(0, 0, 0);
    this.sight.copy(d).add(this.trim).normalize();
  }

  // The gun is held in line with the right forearm, so the forearm must point exactly at the target.
  // That fixes the elbow; the left hand then reaches across to steady the grip.
  #aimArm(A) {
    const T = this.b.muscles.targets, d = this.sight, { b } = this;
    if (A.side < 0) {
      const out = v2.copy(d).multiplyScalar(0.80).addScaledVector(UP, -0.30).addScaledVector(b.left, 0.34).normalize(); // shoulder → elbow
      const axis = v3.copy(d).cross(out).normalize();                       // hinge axis (points left when the elbow hangs below)
      if (axis.dot(b.left) < 0) axis.negate();
      const up = v4.copy(out).negate(), fwd = v5.copy(axis).cross(up);
      const t = T[A.upper.i], f = T[A.fore.i];
      basis(axis, up, fwd, t.q); t.w.copy(this.n.chest.w); t.kp = 420; t.kd = 38; t.cap = 600;
      const bend = Math.acos(clamp(out.dot(d), -1, 1));
      f.angle = -bend; f.rate = 0; f.kp = 420; f.kd = 38; f.cap = 700;
    } else {
      const F = this.n.forearmR; // steady hand: just behind the right fist
      v2.set(0, -0.13, 0).applyQuaternion(F.q).add(F.p).addScaledVector(b.left, 0.05).addScaledVector(UP, -0.03);
      this.reach(A, v2, v3.copy(b.left).multiplyScalar(0.8).addScaledVector(UP, -0.6), 300, 32);
    }
  }
}
