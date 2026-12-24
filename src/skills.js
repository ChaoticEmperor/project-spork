// ─────────────────────────────────────────────────────────────────────────────
// skills.js — short scripted INTENTIONS (never scripted motion): jump, vault, fall and get up.
// Each one only changes what the body aims for; the muscles still have to do the work.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS, SIZE } from './config.js';
import { clamp, lerp, smooth, max, min, abs, sqrt, sin, cos, exp, atan2, PI, UP, X, yawOf, wrap, euler, rotationError } from './util.js';

const { ANKLE_H, HIP_DROP } = SIZE;
const g = PHYSICS.gravity, dt = PHYSICS.dt;
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion();

const fallTime = (y, vy, land) => (vy + sqrt(max(0, vy * vy + 2 * g * (y - land)))) / g; // seconds until height `land`

// Hang a leg in the air: move the ankle toward `rel` (offset from the hip) along a soft path
function hang(b, L, rel, rate, pitch = 0) {
  const P = L.path, hip = L.thigh.jointPos;
  if (L.state !== 'swing') { L.state = 'swing'; L.s = 0.5; P.p.copy(L.ankle); P.v.set(0, 0, 0); L.pitch = pitch; L.off = v4.copy(L.ankle).sub(hip).clone(); }
  L.off ??= L.ankle.clone().sub(hip);
  const old = v3.copy(P.p);
  L.off.lerp(rel, 1 - exp(-dt * rate));
  P.p.copy(hip).add(L.off);
  P.v.copy(P.p).sub(old).multiplyScalar(1 / dt).clampLength(0, 12);
  b.gait.aimLeg(L);
  const T = b.muscles.targets[L.foot.i];
  euler(T.q, b.heading, pitch); T.w.set(0, 0, 0); T.kp = 700; T.kd = 50;
}

// ── JUMP ─────────────────────────────────────────────────────────────────────
// Standing: sink, push with both legs, tuck, reach for the floor, absorb.
// Moving: one stronger stride ("leap") — the next push simply carries a higher take-off speed.
export class Jump {
  constructor(body) { this.b = body; this.phase = ''; this.t = 0; this.up = 2.7; this.fwd = 0; this.straight = -0.25; this.tuck = -0.12; this.hang = -0.62; }

  start(up = 2.7) {
    const { b } = this;
    b.setMode('jump'); b.gait.plantBoth(); b.gait.running = false; b.gait.pick();
    this.phase = 'load'; this.t = 0; this.up = up;
    this.fwd = clamp(b.input.move.dot(b.fwd), -0.6, 1.6);
  }

  leap(up = 2.35) {
    const { b } = this, gait = b.gait;
    if (gait.leap) return;
    gait.leap = { v: up, armed: true };
  }

  tick() {
    const { b } = this, { gait, muscles, over } = b, acc = muscles.wantAcc;
    this.t += dt;
    const inAir = gait.legs.every((L) => L.air > 0.02);

    if (this.phase === 'load') {
      const k = smooth(this.t / 0.24);
      const shift = 0.025 + 0.085 * clamp(this.fwd, -0.4, 1.3);           // lean the weight where we want to go
      gait.stand(shift, lerp(SIZE.HIP, 0.72, k));
      acc.x *= 2.2; acc.z *= 2.2;
      over.lean = lerp(0.05, 0.55, k);
      over.arms = (A, P) => { P.arm(A, lerp(0, 0.95, k), 0.15, 0.25, 160, 22); return true; };
      if (this.t > 0.27 && b.pelvisY < 0.79) { this.phase = 'push'; this.t = 0; this.y0 = b.pelvisY; }
      if (this.t > 0.6) { this.phase = 'push'; this.t = 0; this.y0 = b.pelvisY; }
    } else if (this.phase === 'push') {
      gait.stand(0.05);
      const travel = max(0.1, 1.0 - this.y0), k = clamp((b.pelvisY - this.y0) / travel, 0, 1);
      acc.y = clamp((this.up * this.up) / (2 * travel), 5, 26) * (k < 0.85 ? 1 : 0.8);
      v1.copy(b.fwd).multiplyScalar(this.fwd).sub(b.balance.vel);
      acc.x = clamp(v1.x * 9, -8, 8); acc.z = clamp(v1.z * 9, -8, 8);
      for (const L of gait.legs) { // up on the toes at the end
        b.rig.holdWorld(L.foot, euler(q1, yawOf(L.foot.q), 0.7 * smooth((k - 0.6) / 0.4)), 220, 5);
        for (const c of L.sole) if (c.sz < 0) c.load = max(0.001, 1 - smooth((k - 0.45) / 0.3));
      }
      over.lean = lerp(0.5, this.straight, k); over.kp = 170; over.kd = 26; over.cap = 110;
      over.arms = (A, P) => { P.arm(A, lerp(0.9, -2.2, smooth(k * 1.15)), 0.12, 0.35, 300, 32); return true; };
      if (b.pelvisY > 1.0 || b.pelvis.v.y > this.up || inAir || this.t > 0.45) { this.phase = 'air'; this.t = 0; b.events.push({ type: 'jump' }); }
    } else { // air
      acc.set(0, -g, 0); muscles.contacts.length = 0;
      const { x: px, z: pz } = b.pelvis.p, vel = b.balance.vel;
      const floor = b.terrain.height(px + vel.x * 0.2, pz + vel.z * 0.2, b.pelvis.p.y - 0.3, b.groundY);
      const tl = fallTime(b.pelvis.p.y, b.pelvis.v.y, floor + 0.93), k = smooth(1 - tl / 0.24); // 0 tuck → 1 reach
      for (const L of gait.legs) {
        for (const part of [L.thigh, L.shin, L.foot]) muscles.targets[part.i].planted = false;
        for (const c of L.sole) { c.f.set(0, 0, 0); c.w = 0; }
        b.rig.setTone(L.foot, 0, 0.5); b.rig.setTone(L.thigh, 0, 1);
        v1.set(0, lerp(this.hang, -0.80, k), 0).addScaledVector(b.left, L.side * lerp(0.02, 0.03, k))
          .addScaledVector(b.fwd, lerp(this.tuck, -0.02, k)).addScaledVector(vel, k * 0.13);
        hang(b, L, v1, lerp(14, 22, k), lerp(0.35, -0.02, k));
      }
      over.lean = lerp(0.25, 0.12, k);
      over.arms = (A, P) => { P.arm(A, lerp(-1.5, -0.5, k), 0.55, 0.5, 160, 22); return true; };
      if (this.t > 0.08 && b.pelvis.v.y < 0.3 && gait.legs.some((L) => L.touch && L.force > 60)) this.land();
      if (this.t > 2.5) this.land();
    }
  }

  land() {
    const { b } = this, gait = b.gait;
    b.groundY = min(...gait.legs.filter((L) => L.touch).map((L) => L.ankle.y - ANKLE_H), b.pelvis.p.y - 0.6);
    b.pelvisY = b.pelvis.p.y - b.groundY;
    gait.plantBoth(); gait.hSmooth = b.pelvisY; gait.hRate = b.pelvis.v.y * 0.8;
    b.setMode('stand'); b.alert = 0.7; b.events.push({ type: 'land', v: -b.pelvis.v.y });
    b.speed = clamp(b.balance.vel.dot(b.fwd), 0, 2);
  }
}

// ── VAULT (stub, written next) ───────────────────────────────────────────────
export class Vault { constructor(b) { this.b = b; } wants() { return false; } start() {} tick() {} }

// ── FALL & GET UP ────────────────────────────────────────────────────────────
export class Fall {
  constructor(body) { this.b = body; this.phase = ''; this.t = 0; this.still = 0; }

  start() {
    const { b } = this;
    if (b.mode === 'fall') return;
    b.setMode('fall'); this.phase = 'brace'; this.t = 0; this.still = 0;
    b.gait.leap = null; b.events.push({ type: 'fall' });
    this.dir = v1.copy(b.balance.vel).setY(0).normalize().clone();
    this.#limp(1);
  }

  // No balance any more: the joints become soft springs toward a protective pose, the rest is a ragdoll.
  #limp(k) {
    const { b } = this, { rig } = b, n = rig.byName;
    for (const p of rig.parts) p.torque.set(0, 0, 0);
    rig.applyTorques();
    b.pelvis.body.resetForces(false);
    rig.setTone(n.abdomen, 60 * k + 15, 6); rig.setTone(n.chest, 60 * k + 15, 6); rig.setTone(n.head, 25 * k + 6, 2.5);
    const front = this.dir.dot(v2.set(0, 0, 1).applyQuaternion(b.chest.q)) > 0;     // falling forward? arms out in front
    for (const s of ['L', 'R']) {
      const side = s === 'L' ? 1 : -1;
      rig.setTone(n['upperArm' + s], 45 * k, 3, v1.set(front ? -1.5 : 0.5, 0, side * (front ? 0.35 : 0.7)));
      rig.setTone(n['forearm' + s], 25 * k, 2, -0.7);
      rig.setTone(n['thigh' + s], 40 * k, 4, v1.set(-0.55, 0, side * 0.12));
      rig.setTone(n['shin' + s], 35 * k, 3, 0.8);
      rig.setTone(n['foot' + s], 10 * k, 1, v1.set(0.2, 0, 0));
    }
  }

  tick() {
    const { b } = this;
    this.t += dt;
    if (this.phase === 'brace') {
      if (this.t > 0.5) this.#limp(0.45), this.phase = 'limp';
    } else if (this.phase === 'limp') {
      const quiet = b.balance.vel.length() < 0.35 && b.chest.w.length() < 1.2;
      this.still = quiet ? this.still + dt : 0;
      if (this.still > 0.45 || this.t > 5) this.#rise();
    } else this.#getUp();
  }

  #rise() { this.phase = 'done'; }
  #getUp() {}
}
