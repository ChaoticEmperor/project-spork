// ─────────────────────────────────────────────────────────────────────────────
// character.js — ties sense → decide → pull together, once per physics step.
//
//   rig.read()      where is every limb?
//   balance         where am I falling?
//   gait / skills   what should legs and body do about it?
//   posture         where should spine, head and arms point?
//   muscles.solve() which joint torques make that happen?
//
// Nothing in this file (or below it) ever sets a position or a velocity.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { PHYSICS, SIZE, RUN, WALK, STAND, FLOOR, CROUCH, LEAP, FALL } from './config.js';
import { Rig } from './rig.js';
import { Muscles } from './muscles.js';
import { Strands } from './strands.js';
import { Balance } from './balance.js';
import { Terrain } from './terrain.js';
import { Gait } from './gait.js';
import { Posture } from './posture.js';
import { Pivot } from './pivot.js';
import { Rest } from './rest.js';
import { Jump, Vault, Fall, Shove } from './skills.js';
import { HipSupport } from './support.js';
import { clamp, lerp, smooth, wrap, yawOf, min, max, abs, exp, sin, cos, atan2, UP } from './util.js';

const v1 = new Vector3();

export class Character {
  constructor(RAPIER, world, position = new Vector3(), heading = 0, groups = undefined) {
    this.world = world; this.dt = PHYSICS.dt;
    this.rig = new Rig(RAPIER, world, position, heading, groups);
    this.muscles = new Muscles(this.rig);
    this.muscles.strands = new Strands(this.rig);
    this.balance = new Balance(this.rig);
    this.terrain = new Terrain(RAPIER, world);
    this.pelvis = this.rig.byName.pelvis; this.chest = this.rig.byName.chest;

    // the player's wishes
    this.input = { move: new Vector3(), heading, strafe: false, crouch: false, jump: false, aim: null };

    this.careful = false;                // extra solver passes switched on? (see tick)
    this.mode = 'stand';                 // stand | walk | jump | vault | fall
    this.time = 0; this.standTime = 0;
    this.heading = heading; this.headingRate = 0;
    this.fwd = new Vector3(sin(heading), 0, cos(heading)); this.left = new Vector3(cos(heading), 0, -sin(heading));
    this.speed = 0; this.wish = 0; this.braking = this.about = false; this.vDes = new Vector3();
    this.crouch = 0; this.sneaky = 1; this.aim = null;
    this.groundY = position.y; this.pelvisY = SIZE.HIP;
    this.alert = 0;                      // seconds of extra stiffness left (after a landing or a hit)
    this.trouble = 0;                    // 0 = relaxed … 1 = about to go down
    this.over = {};                      // pose overrides from the active skill
    this.gaze = null;                    // something to look at (world position)
    this.ahead = { edge: 0, slope: 0 }; this.look = 0; this.rough = 0; this.stepped = 0; // what the ground ahead looks like

    this.gait = new Gait(this);
    this.rest = new Rest(this, 1 + abs(position.x * 131 + position.z * 71)); // how he stands about when nobody wants anything
    this.posture = new Posture(this);
    this.pivot = new Pivot(this);        // turning round on the spot
    this.support = new HipSupport(this); // optional external help, 0 by default
    this.skills = { jump: new Jump(this), vault: new Vault(this), fall: new Fall(this), shove: new Shove(this) };
    this.events = [];                    // 'step' | 'land' | 'jump' | 'fall' | 'up' … for sound and dust
    for (const p of this.rig.parts) this.rig.setTone(p, 0, 1); // a little passive damping in every joint
  }

  tick() {
    const { rig, balance, muscles, gait } = this;
    this.time += this.dt;
    rig.read();
    balance.groundY = this.groundY;
    balance.measure();
    muscles.com.copy(balance.com);
    gait.sense();
    this.#watch();
    this.over = {};

    if (this.mode === 'fall') { if (this.skills.fall.phase !== 'rise') muscles.strands.relax(this.dt); this.skills.fall.tick(); this.input.jump = false; return; }

    this.#steer();
    this.#decide();
    this.rest.tick();
    // Standing for seconds needs a more careful solver than walking: with 6 passes the soles creep outward until he has to take a step he never wanted.
    if (this.careful !== (this.mode === 'stand')) { this.careful = !this.careful; this.pelvis.body.setAdditionalSolverIterations(this.careful ? STAND.passes : 0); }
    if (this.mode === 'stand') gait.stand();
    else if (this.mode === 'walk') { gait.drive(); if (gait.leap?.vault) this.skills.vault.reachOut(); else this.skills.jump.lean(); }
    else this.skills[this.mode].tick();
    if (this.mode === 'fall') return;

    this.skills.shove.tick();
    this.posture.drive(this.over);
    this.support.apply();
    muscles.solve();
    this.support.addTorque();
    rig.applyTorques();
  }

  setMode(mode) {
    this.mode = mode; if (mode === 'stand') this.standTime = 0; else this.pivot.stop();
    this.muscles.legShare = 0;   // only a run in full flight uses this. Left on, the next step on the ground divides by zero and he freezes for good
  }

  // ── body sense ──────────────────────────────────────────────────────────────
  #watch() {
    const { gait, balance, dt } = this;
    let y = 0, n = 0;
    for (const L of gait.legs) if (L.state === 'stance' && L.touch) { y += L.ankle.y - SIZE.ANKLE_H; n++; }
    if (n) this.groundY += (y / n - this.groundY) * (1 - exp(-dt * 12));
    this.pelvisY = this.pelvis.p.y - this.groundY;
    balance.updateSupport(gait.supportPoints());

    const up = v1.set(0, 1, 0).applyQuaternion(this.chest.q);
    const tilt = Math.acos(clamp(up.y, -1, 1)) - abs(this.posture.lean);
    const drift = abs(balance.vel.dot(this.left) - this.vDes.dot(this.left));
    const t = clamp(max(0, tilt - 0.12) * 0.9 + max(0, drift - 0.45) * 0.5, 0, 1);
    this.alert = max(0, this.alert - dt);
    this.trouble += (t - this.trouble) * (1 - exp(-dt * (t > this.trouble ? 10 : 3)));

    // past the point of no return → let go
    if (this.mode !== 'fall') {
      const low = this.mode === 'vault' || this.mode === 'jump' ? -1 : 0.42;
      if (up.y < (this.mode === 'vault' ? 0.05 : cos(FALL.tilt + max(0, this.posture.lean - 0.3) * FALL.leaning)) || this.pelvisY < low || (this.mode === 'walk' && this.pelvis.v.y < -4.5)) this.skills.fall.start();
    }
  }

  // ── steering: turn the player's wish into a speed and heading a body can follow ─
  #steer() {
    const { input, dt } = this;
    this.aim = input.aim;
    this.crouch += clamp((input.crouch && !this.rest.busy ? 1 : 0) - this.crouch, -2.4 * dt, 3.2 * dt);
    // the deep lean is for a slow man. Braking out of a run he keeps his chest up, or it folds over the front leg
    this.sneaky += clamp(clamp((CROUCH.slow - this.balance.vel.length()) / 0.5, 0, 1) - this.sneaky, -6 * dt, 2.5 * dt);
    let wish = input.move.length();
    if (this.crouch > 0.3) wish = min(wish, CROUCH.fastest);
    if (this.aim || input.strafe) wish = min(wish, 0.9);
    const run = this.skills.vault.pace();                 // running up to a wall? then the vault sets speed and direction
    // watch your step: nobody runs up stairs or over bars without slowing down first
    if ((this.look -= 1) <= 0) { this.look = 10; this.terrain.scan(this, 0.8 + this.speed, this.ahead); }
    const { edge, slope } = this.ahead;
    this.rough = edge > 0 || abs(slope) > 0.08 ? 1.2 : max(0, this.rough - dt);                       // seconds of rough ground left…
    this.stepped = edge > 0 ? 1.2 : max(0, this.stepped - dt);                                       // …and of the kind with steps, bars or kerbs in it
    if (run === null && !this.gait.leap) {
      if (edge > 0) wish = min(wish, lerp(1.2, FLOOR.pace, clamp((edge - 0.06) / 0.1, 0, 1)));
      else if (abs(slope) > 0.1) wish = min(wish, 1.3);
    }
    const goal = v1.copy(input.move).setLength(wish || 1e-9);
    if (run !== null) { const d = this.skills.vault.dir; wish = abs(run); goal.copy(d).multiplyScalar(run || 1e-6); input.heading = atan2(d.x, d.z); }

    const strafe = run !== null ? run < 0 : !!this.aim || input.strafe;
    if (this.aim && run === null) input.heading = atan2(this.aim.x - this.pelvis.p.x, this.aim.z - this.pelvis.p.z);
    const e = wrap((strafe || wish < 0.05 ? input.heading : atan2(goal.x, goal.z)) - this.heading);

    // Nobody turns on a dime at speed: side force is limited, so the turn rate drops as speed goes up,
    // and a sharp turn makes the runner slow down first.
    const v = max(this.speed, this.balance.vel.length() * 0.8);
    const fast = this.gait.running || this.balance.vel.length() > 1.6;   // running, or a walk that has only just stopped being one
    // wants to run back the way he came, from all but standing? Then swing right round, quicker than in an ordinary turn
    this.about = wish > 1.8 && !this.gait.running && abs(e) > (this.about ? 0.4 : RUN.turnFrom);
    const fastest = min(this.about ? RUN.turnMost : this.speed < 0.3 ? 2.3 : 2.0, (fast ? RUN.sideAcc : 3.4) / max(v, 0.6), this.crouch > 0.3 ? CROUCH.turnRate : 9, this.gait.flying ? LEAP.turn : 9);   // (in the air there is nothing to turn against)
    if (this.pivot.on) this.headingRate = this.pivot.rate(this.headingRate);
    else this.headingRate += clamp(clamp(e * 4, -fastest, fastest) - this.headingRate, -9 * dt, 9 * dt);
    // the hips can lag behind (they turn on a planted foot): never let the plan run away from them
    const lead = wrap(this.heading + this.headingRate * dt - yawOf(this.pelvis.q));
    if (abs(lead) > 0.5 && lead * this.headingRate > 0) this.headingRate *= 0.5;
    // running, the body keeps flying the old way for a while: wait for it, or the feet have to land out of reach
    if (fast && !strafe && this.headingRate * this.balance.vel.dot(this.left) < 0 && abs(this.balance.vel.dot(this.left)) > RUN.slip * max(1, this.balance.vel.dot(this.fwd))) this.headingRate *= 1 - 12 * dt;
    this.heading += this.headingRate * dt;
    this.fwd.set(sin(this.heading), 0, cos(this.heading));
    this.left.set(cos(this.heading), 0, -sin(this.heading));

    const wasBraking = this.braking; this.wish = 0; this.braking = false;
    if (this.pivot.on) { this.wish = wish; this.speed = 0; this.vDes.set(0, 0, 0); this.gait.pick(); return; }   // first the feet turn, then he goes
    if (strafe) { // facing one way, moving another
      const d = goal.sub(this.vDes), step = 2.4 * dt;
      this.vDes.addScaledVector(d, min(1, step / max(d.length(), 1e-6)));
      this.speed = this.vDes.length();
    } else {
      // let go just as a foot comes down? That step is still a running step: land it first, then brake (at most 0.06 s later). Changing the plan under a landing foot made him trip
      if (this.gait.running && wish < RUN.stopBelow && !wasBraking && !input.crouch && this.speed > RUN.stopBelow && (this.gait.phase * 2 + RUN.stopEarly * 2) % 1 < (RUN.stopWait + RUN.stopEarly) * 2) wish = this.speed;
      this.wish = wish;
      // wants to go behind him and is all but standing? Then the feet set off that way at once and the body turns on the way
      const free = this.gait.running ? 0 : clamp((WALK.stepOff[1] - v) / 0.4, 0, 1) * smooth((abs(e) - WALK.stepOff[2]) / 0.6);
      // (running through a bend he slows down to an easy run, not to a walk: slowing right down and speeding up again made him swap between walk and run all the way round a circle, until he tripped)
      wish *= max(clamp(1.25 - abs(e) * 0.75, this.gait.running && abs(e) < RUN.bendTill ? min(1, RUN.bendPace / max(wish, 0.1)) : 0.15, 1), free * min(1, WALK.stepOff[0] / max(wish, 0.01)));
      wish = min(wish, max(this.speed - 0.01, max(this.balance.vel.dot(this.fwd), free * this.balance.vel.length()) + RUN.ahead + (this.gait.running ? RUN.aheadSlow * clamp(3 - this.balance.vel.dot(this.fwd), 0, 1) : 0)));             // never ask for much more than the body has reached
      // stopping at a run, the wish drops at once, so that the very next foot brakes, but never far below the speed the body still has
      this.braking = this.gait.running && this.wish < RUN.stopBelow && !input.crouch && this.crouch < 0.3;      // (braking hard AND folding down throws him over the front foot: with crouch he runs out softly)
      const drop = this.braking ? max(RUN.slowAcc, min(RUN.stopAcc, (this.speed - this.balance.vel.dot(this.fwd) + RUN.behind) / dt)) : fast ? RUN.slowAcc : 4.2;
      this.speed += clamp(wish - this.speed, -drop * dt, lerp(2.8, WALK.goAcc, this.gait.eager) * dt);
      this.vDes.copy(this.fwd).applyAxisAngle(UP, free * e).multiplyScalar(this.speed);
    }
    this.gait.pick();
  }

  // ── which behaviour runs this tick? ─────────────────────────────────────────
  #decide() {
    const { gait, balance, input, skills } = this;
    const wait = this.pivot.on && !this.pivot.square;        // half-way through a turn on the spot his feet point apart: he brings the other one round first, then he jumps
    if (input.jump && !wait && (this.mode === 'stand' || this.mode === 'walk')) {
      if (skills.vault.pending || skills.vault.gather) ; // already on it
      else if (skills.vault.wants()) skills.vault.start();
      else if (this.mode === 'stand' || (this.speed < 0.3 && gait.canStop())) skills.jump.start();
      else skills.jump.leap();
    }
    if (!wait) input.jump = false;

    if (this.mode === 'stand') {
      this.standTime += this.dt;
      if (this.pivot.wants()) { if (!this.pivot.on) this.pivot.start(); }
      if (this.pivot.on) { if (!this.pivot.lost && this.crouch < 0.05) return; this.pivot.stop(); this.mode = 'walk'; gait.startStepping(); return; }
      if (this.time < 0.15) return;                       // let the soles settle on the floor first
      const [A, B] = gait.legs, d = v1.copy(A.ankle).sub(B.ankle), wide = d.dot(this.left), apart = gait.apart > 0 ? 0 : abs(d.dot(this.fwd));   // (after a jump or a crouch one foot may stay well in front, people stand like that)
      const awkward = wide < 0.13 || wide > 0.42 || apart > STAND.ahead + 0.14, twisted = gait.footTwist() > (gait.apart > 0 ? 0.8 : 0.45);
      // deep in a crouch there is no room to swing a leg: come up a little first, then go
      if (this.crouch > 0.5 && balance.margin > 0.012 && gait.apart === 0 && (gait.leaving() || this.pelvisY < CROUCH.walkH - CROUCH.goFrom)) { this.speed = min(this.speed, 0.08); return; }
      if (this.speed > 0.08 || balance.margin < (this.rest.step?.state === 'swing' ? -STAND.wide * 0.8 : gait.apart > 0 && this.standTime < 0.4 ? -CROUCH.sway : 0.012) || (this.standTime > 0.5 && awkward) || gait.stepOut || (this.standTime > 0.1 && twisted)) {
        this.rest.step = null; this.mode = 'walk'; gait.startStepping();         // ← step-catching: the capture point left the feet
      }
    } else if (this.mode === 'walk') {
      gait.clock();
      if (this.speed < 0.05 && gait.canStop()) { this.setMode('stand'); gait.plantBoth(); }
    }
  }

  // give the body a shove (tests, explosions, bumping into things)
  push(impulse, part = 'chest', point = null) {
    this.alert = max(this.alert, 0.35);
    const body = this.rig.byName[part].body;
    if (point) body.applyImpulseAtPoint(impulse, point, true); else body.applyImpulse(impulse, true);
  }

  // after the rig has been put back on its feet by hand
  revive(heading = 0) {
    this.heading = this.input.heading = heading; this.headingRate = 0; this.speed = 0; this.vDes.set(0, 0, 0);
    this.support.release(); this.support.help = this.support.steady = 0; this.trouble = this.alert = 0; this.crouch = 0;
    this.gait.leap = null; this.pivot.stop(); this.skills.vault.cancel(); this.gait.running = false; this.gait.plantBoth(); this.gait.bias.set(0, 0, 0); this.gait.gain = 0;
    this.gait.hSmooth = SIZE.HIP; this.gait.hRate = 0; this.time = 0; this.groundY = 0;
    for (const p of this.rig.parts) this.rig.setTone(p, 0, 1);
    this.setMode('stand');
  }

  onStep(L) { this.events.push({ type: 'step', side: L.side, p: L.ankle.clone(), v: this.balance.vel.length() }); }
  remove() { this.rig.remove(); }
}
