// ─────────────────────────────────────────────────────────────────────────────
// posture.js — everything above the hips: spine, head, arms and aiming.
// All of it is "aim for this orientation"; the muscles decide how hard to pull.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { SPINE, SIZE, STAND, CROUCH, LOOK, RUN, START, PHYSICS } from './config.js';
import { clamp, lerp, wrap, max, abs, sin, cos, atan2, asin, PI, UP, X, Z, euler, basis, twoBone } from './util.js';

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
    this.lean = 0; this.leanRate = 0; this.bank = 0;
    this.aimDir = new Vector3(0, 0, 1); this.sight = new Vector3(0, 0, 1); this.trim = new Vector3();
    this.breath = 0; this.turn = 0; this.nod = 0; this.side = 0; this.peek = 0; this.twist = 0; this.hips = 0.6; this.ahead = 0; this.care = 0; this.style = {};
  }

  // Skills may override parts of the pose for this tick: { lean, hips: share of the lean the hips take, twist: chest turn, roll, arms: fn(arm) → true if handled }
  drive(over) {
    const { b, n } = this, T = b.muscles.targets, now = b.gait.now, G = b.gait.G;
    const moving = b.mode === 'walk' ? clamp(b.speed / lerp(1.2, 0.4, b.crouch), 0, 1) : 0;
    const c = cos(2 * PI * b.gait.phase);                   // +1 when the left foot lands, −1 when the right does
    const twist = b.aim ? 0.3 : 1;
    const run = b.gait.running, brisk = b.gait.brisk, hipTurn = run ? now.hips * (1 - brisk) : G.twistHips, swingC = (run ? lerp(now.chest, G.twistChest, brisk) : G.twistChest) * (1 - b.crouch);
    const yawP = hipTurn * moving * c, yawC = swingC * moving * c * twist;     // hips and shoulders turn against each other
    // How fast those turns go (the slope of the cosine). Without it the muscles are told to hold the trunk still, and fight every turn they are asked for.
    const slope = -moving * sin(2 * PI * b.gait.phase) * PI / now.step, spinP = hipTurn * slope, spinC = swingC * slope * twist, sneak = b.gait.ways.stalk.on ? b.gait.ways.stalk.style.swing : CROUCH.swing * b.crouch;
    // …and tip from side to side: the shoulder over the foot that lands sinks, the other one comes up
    const sway = (G.tipChest ?? 0) * moving * b.gait.calm * twist, hips = G.tipChest ? G.tipHips / G.tipChest : 0, tip = -sway * c, spinT = -sway * slope / (moving || 1);
    this.breath += b.dt * 1.6;

    // the shoulders turn towards the new way before the hips do (on stairs and ramps he keeps them square)
    const M = b.input.move, off = b.aim || b.input.strafe || over.yaw !== undefined || b.skills.vault.pending ? 0 : wrap((M.lengthSq() > 0.01 ? atan2(M.x, M.z) : b.input.heading) - b.heading);
    const early = (clamp((b.rough > 0 ? 0 : off) * LOOK.chest, -LOOK.chestMost, LOOK.chestMost) - this.ahead) * LOOK.chestSpeed; this.ahead += early * b.dt;

    // lean into speed changes and turns
    const push = clamp(v1.copy(b.vDes).sub(b.balance.vel).dot(b.fwd), -1.5, 1.5);
    // the relaxed lean belongs to walking FORWARD on good ground. Backwards or sideways he stays upright, on stairs and broken ground he straightens up
    this.care += ((b.rough > 0 && !b.gait.running && !b.gait.climb.active ? 1 : 0) - this.care) * 0.02;      // (climbing has its own lean)
    const ahead = b.gait.running || b.speed < 0.1 ? 1 : clamp(b.vDes.dot(b.fwd) / b.speed, 0, 1) * lerp(1, G.roughLean ?? 1, this.care);
    let lean = over.lean ?? now.lean * lerp(ahead, 1, b.crouch) + (push < 0 && !b.gait.running && b.wanted < 0.1 ? lerp(G.leanBack, 0.03, b.crouch) : 0.03) * push + (moving ? 0 : lerp(0.008, STAND.breath, b.rest.k) * sin(this.breath));
    let bank = over.roll ?? (b.gait.running && moving ? clamp(-b.gait.side / 9.81, -0.4, 0.4) * RUN.bank : b.gait.running ? 0 : clamp(b.speed * b.headingRate / 9.81, -0.35, 0.35) * G.bank);     // into the bend, as hard as the feet really push him round (+ = to the right)
    const was = this.lean, wasTwist = this.twist;
    // Down into a crouch the back bends as a movement with a speed and a push of its own: a goal that merely creeps along, told to the muscles
    // as if it stood still, took a whole second. Letting himself drop he starts to bend at once. (Not on the way up or when he sneaks: there he only got restless)
    let bow = 0; const bows = over.lean === undefined && b.crouch > 0 && b.low && b.mode === 'stand';
    if (bows) {
      if (b.gait.apart > 0 && !b.gait.soon) lean += (CROUCH.lean - now.lean) * (b.gait.dropped > 0 ? 1 : 0);
      bow = CROUCH.bend * CROUCH.bend * (lean - this.lean) - 2 * CROUCH.bend * this.leanRate; this.leanRate += bow * dt; this.lean += this.leanRate * dt;
    } else { this.lean += (lean - this.lean) * 0.08; this.leanRate = 0; }
    this.bank += (bank - this.bank) * 0.08;
    lean = this.lean; bank = this.bank;
    this.hips += ((over.hips ?? lerp(lerp(G.hipLean, START.hips, b.gait.launch.k), CROUCH.hips, b.crouch)) - this.hips) * 0.08;
    this.twist += ((over.twist ?? CROUCH.twist * b.crouch * (1 - moving) * -b.gait.lead) - this.twist) * 0.06;
    // A lean or a turn that a skill asks for is a movement: tell the muscles its speed too, or they brake it
    const nodding = bows ? this.leanRate + bow / (over.kd ?? G.trunkKd) : over.lean === undefined ? 0 : clamp((lean - was) / dt, -8, 8), turning = clamp((this.twist - wasTwist) / dt, -6, 6) + sneak * slope, turned = this.twist + sneak * moving * c, H = this.hips, B = over.hips === undefined && !b.crouch ? 0.85 : (1 + H) * 0.5;

    // tense up when in trouble or just after a landing
    const tense = max(clamp((b.trouble - 0.1) * 2.5, 0, 1), clamp(b.alert * 3, 0, 1), b.actions.trunk ? 1 : 0);
    const kp = over.kp ?? lerp(G.trunkKp, max(G.trunkKp, 170), tense), kd = over.kd ?? lerp(G.trunkKd, max(G.trunkKd, 26), tense);
    const cap = over.cap ?? lerp(G.trunkCap, max(G.trunkCap, 120), tense);
    // (turned: about the spine itself, not about the vertical. Bent over, a turn about the vertical would throw head and shoulders from side to side)
    // An action (actions.js) turns and leans the trunk on top of all this: place, speed and push, or the muscles brake it
    const act = b.actions.trunk, plus = (t, at) => { const h = 1 - at, u = (p, q, n) => p[n][0] * h + q[n][0] * at; t.w.y += u(act.hips, act.chest, 'v') + u(act.hips, act.chest, 'a') / kd; t.w.addScaledVector(b.left, u(act.bow, act.lean, 'v') + u(act.bow, act.lean, 'a') / kd); };
    const set = (part, yaw, spin, share, roll, turn = 0, more = 0, spinR = 0) => {
      const t = T[part.i], at = part === n.pelvis ? 0 : part === n.chest ? 1 : 0.5;
      if (act) { yaw += lerp(act.hips.x[0], act.chest.x[0], at); more += lerp(act.bow.x[0], act.lean.x[0], at); }
      euler(t.q, b.heading + yaw, lean * share + more, roll); t.w.set(0, b.headingRate + spin, 0).addScaledVector(b.left, nodding * share).addScaledVector(b.fwd, spinR);
      if (turn) { t.w.addScaledVector(v2.set(0, 1, 0).applyQuaternion(t.q), turning * turn); t.q.multiply(q1.setFromAxisAngle(UP, turned * turn)); } if (act) plus(t, at); t.kp = kp; t.kd = kd; t.cap = cap;
    };
    // standing relaxed (r): hips and chest turn towards the foot behind, the back curves, the hip over the loaded leg is the higher one
    const { rest } = b, r = over.lean === undefined ? rest.k : 0, side = this.side += ((b.pivot.on ? 0 : -rest.front) - this.side) * 0.01, hip = 2 * r * STAND.hip * (rest.weight - 0.5) / STAND.lean[1], rock = r * STAND.hip * rest.rate / STAND.lean[1];
    const peek = this.peek += (r * 0.18 * rest.yaw - this.peek) * 0.006;           // the chest goes along a little when he looks round
    set(n.pelvis, yawP + r * side * STAND.turnHips, spinP, H, bank + hip + tip * hips, 0, r * STAND.hips, spinT * hips);
    set(n.abdomen, (yawP + yawC + this.ahead) * 0.5 + r * side * (STAND.turnHips + STAND.turnChest) / 2 + peek * 0.4, (spinP + spinC + early) * 0.5, B, bank + hip * 0.4 + tip * (1 + hips) / 2, 0.5, r * STAND.belly, spinT * (1 + hips) / 2);
    set(n.chest, yawC + this.ahead + r * side * STAND.turnChest + peek, spinC + early, 1, bank - hip * 0.35 + tip, 1, r * STAND.chest, spinT);
    if (r) { T[n.pelvis.i].w.addScaledVector(b.fwd, 2 * rock); T[n.abdomen.i].w.addScaledVector(b.fwd, 0.8 * rock); T[n.chest.i].w.addScaledVector(b.fwd, -0.7 * rock); }
    // the spine itself is a stiff implicit spring, so pelvis, belly and chest move as one column
    b.rig.holdRelative(n.abdomen, rel.copy(T[n.pelvis.i].q).conjugate().multiply(T[n.abdomen.i].q), SPINE.stiffness, SPINE.damping, act ? b.actions.bend : undefined);
    b.rig.holdRelative(n.chest, rel.copy(T[n.abdomen.i].q).conjugate().multiply(T[n.chest.i].q), SPINE.stiffness, SPINE.damping, act ? b.actions.bend : undefined);

    // head: level, looking where we go (or aim)
    const h = T[n.head.i];
    let nod = b.aim ? -asin(clamp(this.aimDir.y, -0.7, 0.7)) : lean * (over.head ?? lerp(G.headLean, CROUCH.head, b.crouch)), turn = clamp(off, -LOOK.head, LOOK.head), quick = LOOK.headSpeed;
    const seen = abs(off) < 0.3 && !b.aim ? b.actions.sight ?? rest.gaze : null;                          // (in a turn the new way matters more)
    if (seen) { // turn the head toward whatever is interesting, as far as a neck goes
      const d = v1.copy(seen).sub(n.head.p), side = atan2(d.dot(b.left), d.dot(b.fwd));
      if (d.lengthSq() > 0.16 && abs(side) < 1.9) { quick = LOOK.gazeSpeed; turn = clamp(side, -1.0, 1.0); nod = clamp(-atan2(d.y, Math.hypot(d.x, d.z)), -0.5, 0.6); }
    } else if (r && abs(off) < 0.3) { quick = LOOK.gazeSpeed; turn = r * rest.yaw; nod += r * (STAND.head + rest.nod); }           // nothing special to see: look around
    if (quick === LOOK.gazeSpeed) quick = lerp(quick, LOOK.restSpeed, r);              // (at ease he turns his head without hurry)
    const swing = clamp((turn - this.turn) * quick, -LOOK.headMost, LOOK.headMost); this.turn += swing * b.dt; this.nod += (nod - this.nod) * lerp(0.05, 0.02, r);
    euler(h.q, b.heading + this.turn, this.nod, bank * 0.4); h.w.set(0, b.headingRate + swing, 0); h.kp = 220; h.kd = 28; h.cap = 200;
    // Running, the neck's own damping holds the head against the world, not against a chest that rocks with every step. Not in a walk: at a rail or a kerb
    // the head has to go along with the trunk, or it pushes him off balance (he then came through the harbour in 6 of 12 walks instead of 12)
    b.muscles.level = b.gait.running; if (b.muscles.level) b.rig.holdWorld(n.head, h.q, 0, 1);

    if (b.aim) this.#takeAim();
    for (const A of this.arms) {
      b.rig.moveTone(A.fore, 0, 1);              // the elbow's own damping at rest. Only #swingArm lets it move along: left at the speed of the last arm swing, it bent the elbow wrong for as long as he aimed
      if (over.arms?.(A, this)) continue;
      if (b.aim) this.#aimArm(A); else this.#swingArm(A);
      b.actions.mix(A);
    }
  }

  // Set one arm by shoulder pitch (− = forward/up), sideways spread and elbow bend
  // …and `turn`: the whole arm turned inwards about its own length, so that the forearm points towards the middle
  arm(A, pitch, spread, elbow, kp = 140, kd = 20, turn = 0) {
    const T = this.b.muscles.targets, t = T[A.upper.i], f = T[A.fore.i], chest = this.n.chest;
    t.q.copy(chest.q).multiply(q1.setFromAxisAngle(X, pitch)).multiply(q2.setFromAxisAngle(Z, A.side * spread)); if (turn) t.q.multiply(q2.setFromAxisAngle(UP, -A.side * turn));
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
    // stumbling? spread the arms like a tightrope walker. Half-way through a turn a walker always slides a little the old way: that is no stumble
    const wobble = clamp((b.trouble - 0.12 - (G.turnBrave ?? 0) * clamp(b.turnLeft, 0, 1)) * 4, 0, 1);
    // How he carries his arms. A walk and a run are two styles: change over within a few steps, or the arms fling out at the first running step
    const S = this.style, first = !S.arm, go1 = b.gait.launch.k * b.gait.launch.hard, k = first ? 1 : 0.5 * b.dt / lerp(0.15, START.armTime, go1), run = b.gait.running, quiet = b.gait.ways.stalk.on ? b.gait.ways.stalk.style : null, to = (key, x) => { S[key] = lerp(S[key] ?? x, x, k); };
    to('arm', now.arm * 0.75); to('back', run ? now.back : quiet?.armFwd ?? lerp(lerp(G.armBack, START.armBack, go1), CROUCH.armFwd, b.crouch)); to('out', run ? now.out : quiet?.armOut ?? lerp(G.armOut, CROUCH.armOut, b.crouch)); to('elbow', now.elbow); to('turn', run ? G.armTurn : 0); to('run', +run);
    // The arm follows the thigh through a soft copy of its swing (x, v, a). Told where to be, how fast AND how hard to speed up, it really gets there.
    // Without the last part it flew on past the mark, most of all at the first running steps: the upper arm level behind him
    // Both thighs far up in front, as when he brakes low? That is no swing: only what one has more than the other counts, or both fists fly up to his face
    const w = RUN.armSoft, O = b.gait.legs[A.side > 0 ? 0 : 1].thigh; v2.set(0, -1, 0).applyQuaternion(O.q);
    const both = (swing + atan2(v2.dot(b.fwd), -v2.y)) / 2 - RUN.armBoth, sits = both > 0 ? S.run : 0;
    const go = -thigh.w.dot(b.left) + sits * (thigh.w.dot(b.left) + O.w.dot(b.left)) / 2, at = swing - sits * both;
    if (A.x === undefined || Math.abs(at - A.x) > 1) { A.x = at; A.v = 0; }
    const acc = clamp(w * w * (at - A.x) + 2 * w * (go - A.v), -200, 200); A.v += acc * b.dt; A.x += A.v * b.dt;
    let pitch = S.back - S.arm * lerp(at, A.x, S.run), gives = 1, slows = 0;           // (walking, the arms are loose and simply follow)
    // A runner's upper arm stays below level behind him. The leg that pushes off the first steps goes far back while the chest still leans hard, and both together flung the arm up like a wing. So it slows down softly before that
    const room = pitch - (RUN.armMost - RUN.armSlow - this.lean), over = room > 0 ? Math.tanh(room / RUN.armSlow) : 0;
    if (over > 0) { pitch += S.run * (RUN.armSlow * over - room); gives = 1 - S.run * over * over; slows = -2 * S.run * over * (1 - over * over) / RUN.armSlow * (S.arm * A.v) ** 2; }
    // the elbow bends more as the hand comes up in front. A runner's opens a little again behind him
    const fore = pitch < 0 ? 0.6 : 0, more = lerp(fore, RUN.armBend, S.run), bend = -lerp(fore * pitch, RUN.armBend * (pitch - S.back), S.run);
    // standing relaxed: arms hang loose, a little off the body, the two of them never quite the same, and rise a touch with each breath
    const { rest } = b, r = rest.k, a = STAND.arms, front = 0.5 - 0.5 * A.side * this.side, mixed = (x) => lerp(x[1], x[0], front), drift = 0.03 * sin(rest.time * 0.7 + A.i * 2);
    this.arm(A, lerp(lerp(pitch, mixed(a.back) + drift, r), -0.3, wobble), lerp(lerp(S.out, mixed(a.out) + 0.012 * sin(this.breath), r), 0.95, wobble), lerp(S.elbow + bend, mixed(a.elbow) + drift, r), undefined, undefined, S.turn * (1 - wobble));
    // The target moves, so tell the muscles how fast. Aiming at where the target IS makes the arm trail behind it, too late to cancel the twist of the legs.
    const rate = (-S.arm * lerp(clamp(go, -14, 14), A.v + acc / 20, S.run) * gives + slows / 20) * (1 - wobble) * b.gait.G.armLead, T = b.muscles.targets;
    T[A.upper.i].w.addScaledVector(v2.set(1, 0, 0).applyQuaternion(this.n.chest.q), rate);
    // a runner keeps his elbows tight: soft ones were pulled open by the jerk of the first steps
    const f = T[A.fore.i]; f.rate = more * rate; f.kp = lerp(f.kp, RUN.elbowKp, S.run); f.kd = lerp(f.kd, 2 * Math.sqrt(RUN.elbowKp), S.run);
    // the elbow has a little damping of its own. Let it damp towards the speed the elbow should have, or it brakes every bend and the arm trails half open
    b.rig.moveTone(A.fore, f.rate * S.run, 1);
    // a relaxed arm is two pendulums, not a plank: the forearm lags behind and swings on a little after the upper arm has turned back
    const loose = G.armLoose * (1 - go1) * (1 - wobble) * (1 - b.crouch) * (1 - r); f.kp *= 1 - 0.85 * loose; f.kd *= 1 - 0.8 * loose;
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
