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
import { PHYSICS, SIZE, RUN, WALK, STAND, FLOOR, CROUCH, JUMP, LEAP, FALL, CLIMB, RUN_FROM, STRAFE, SNEAK, QUIET } from './config.js';
import { Rig } from './rig.js';
import { Muscles } from './muscles.js';
import { Strands } from './strands.js';
import { Balance } from './balance.js';
import { Terrain } from './terrain.js';
import { Gait } from './gait.js';
import { Posture } from './posture.js';
import { Pivot } from './pivot.js';
import { Halt } from './halt.js';
import { Rest } from './rest.js';
import { Jump, Vault, Fall, Shove } from './skills.js';
import { HipSupport } from './support.js';
import { Actions } from './actions.js';
import { clamp, lerp, smooth, wrap, yawOf, min, max, abs, exp, sin, cos, sqrt, sign, asin, atan2, UP } from './util.js';

const v1 = new Vector3(), v2 = new Vector3();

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
    this.input = { move: new Vector3(), heading, strafe: false, crouch: false, jump: false, aim: null, act: null };

    this.careful = 0;                    // extra solver passes switched on right now (see tick)
    this.mode = 'stand';                 // stand | walk | jump | vault | fall
    this.time = 0; this.standTime = 0;
    this.heading = heading; this.headingRate = 0;
    this.fwd = new Vector3(sin(heading), 0, cos(heading)); this.left = new Vector3(cos(heading), 0, -sin(heading));
    this.speed = 0; this.wish = this.wanted = this.turnLeft = 0; this.braking = this.about = this.back = false; this.vDes = new Vector3();
    this.vGoal = new Vector3(); this.vRate = 0;   // running: the velocity he will end up with, and how fast the wish moves there (m/s²)
    this.strain = 0;                     // running: 1 = he has been turning hard for a while
    this.bowed = 0;                      // how far he was bent forward on purpose just now (rad)
    this.jumpIn = 0;                     // asked to jump, but one foot is still on its way down: seconds he has waited for it
    this.spread = false;                 // his feet are still far apart from a crouch
    this.crouch = 0; this.low = this.quiet = false; this.sneaky = 1; this.aim = null;
    this.groundY = position.y; this.pelvisY = SIZE.HIP;
    this.alert = 0;                      // seconds of extra stiffness left (after a landing or a hit)
    this.trouble = 0;                    // 0 = relaxed … 1 = about to go down
    this.over = {};                      // pose overrides from the active skill
    this.asked = new Vector3();          // running: how much of the last change of the stick he may still be busy with (m/s)
    this.gaze = null;                    // something to look at (world position)
    this.ahead = { edge: 0, slope: 0 }; this.look = 0; this.rough = 0; this.stepped = 0; // what the ground ahead looks like

    this.gait = new Gait(this);
    this.rest = new Rest(this, 1 + abs(position.x * 131 + position.z * 71)); // how he stands about when nobody wants anything
    this.posture = new Posture(this);
    this.pivot = new Pivot(this);        // turning round on the spot
    this.halt = new Halt(this);          // the last footfall of a stop out of a run
    this.support = new HipSupport(this); // optional external help, 0 by default
    this.skills = { jump: new Jump(this), vault: new Vault(this), fall: new Fall(this), shove: new Shove(this) };
    this.actions = new Actions(this, RAPIER);   // waving, punching, picking things up …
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

    this.actions.ballTick();
    if (this.mode === 'fall') { this.actions.fell(); if (this.skills.fall.phase !== 'rise') muscles.strands.relax(this.dt); this.skills.fall.tick(); this.input.jump = false; return; }

    this.#steer();
    this.actions.tick();
    this.#decide();
    this.rest.tick();
    // Standing for seconds needs a more careful solver than walking: with 6 passes the soles creep outward until he has to take a step he never wanted.
    const passes = this.gait.ways.stalk.on ? SNEAK.passes : this.mode !== 'stand' ? 0 : this.low ? CROUCH.passes : STAND.passes;
    if (this.careful !== passes) { this.careful = passes; this.pelvis.body.setAdditionalSolverIterations(passes); }
    if (this.mode === 'stand') gait.stand();
    else if (this.mode === 'walk') { if (gait.climb.active) gait.climb.drive(); else gait.drive(); if (gait.leap?.vault) this.skills.vault.reachOut(); else this.skills.jump.lean(); }
    else this.skills[this.mode].tick();
    if (this.mode === 'fall') return;

    this.skills.shove.tick();
    this.posture.drive(this.over);
    this.support.apply();
    muscles.solve();
    this.actions.knees();
    this.support.addTorque();
    rig.applyTorques();
  }

  setMode(mode) {
    if (mode !== 'walk') this.gait.climb.quit();
    this.mode = mode; if (mode === 'stand') this.standTime = 0; else this.pivot.stop();
    this.halt.on = false;
    this.muscles.legShare = 0;   // only a run in full flight uses this. Left on, the next step on the ground divides by zero and he freezes for good
  }

  // ── body sense ──────────────────────────────────────────────────────────────
  #watch() {
    const { gait, balance, dt } = this;
    let y = 0, n = 0;
    for (const L of gait.legs) if (L.state === 'stance' && L.touch) { y += gait.running && gait.brisk < 0.5 || this.actions.stance ? this.#under(L) : L.ankle.y - SIZE.ANKLE_H; n++; }
    if (n) this.groundY += (y / n - this.groundY) * (1 - exp(-dt * 12));
    this.pelvisY = this.pelvis.p.y - this.groundY;
    balance.updateSupport(gait.supportPoints());

    const up = v1.set(0, 1, 0).applyQuaternion(this.chest.q);
    // Only what he did NOT mean to do is trouble. In a bend he leans in on purpose, and it takes a moment until he moves the way the stick says.
    const { lean, bank } = this.posture, roll = -asin(clamp(up.dot(this.left), -1, 1)), over = bank * roll > 0 ? max(0, abs(roll) - abs(bank)) : abs(roll);
    const tilt = sqrt(max(0, Math.acos(clamp(up.y, -1, 1)) ** 2 - roll * roll) + over * over) - abs(lean + this.actions.lean);
    const lag = this.vDes.dot(this.left) - balance.vel.dot(this.left), drift = max(0, abs(lag) - max(0, this.asked.dot(this.left) * sign(lag)));
    this.asked.multiplyScalar(this.gait.running ? exp(-dt / RUN.turnTime) : 0);
    const t = clamp(max(0, tilt - 0.12) * 0.9 + max(0, drift - 0.45) * 0.5, 0, 1);
    this.alert = max(0, this.alert - dt);
    this.trouble += (t - this.trouble) * (1 - exp(-dt * (t > this.trouble ? 10 : 3)));

    // past the point of no return → let go
    if (this.mode !== 'fall') {
      const low = this.mode === 'vault' || this.mode === 'jump' ? -1 : 0.42;
      this.bowed = max(this.posture.lean + this.actions.lean, this.bowed - FALL.upAgain * dt);         // (told to straighten up, a back that is bent on purpose needs a moment. That is no fall)
      if (up.y < (this.mode === 'vault' ? 0.05 : cos(FALL.tilt + max(0, this.bowed - 0.3) * FALL.leaning)) || this.pelvisY < low || (this.mode === 'walk' && this.pelvis.v.y < -4.5)) this.skills.fall.start();
    }
  }

  // Height of the floor under a runner's foot. His heel comes up while he still pushes: measured from the ankle, the floor seemed to
  // rise under him in every step, so he took himself for lower than he was and pushed at the wrong moments.
  // (With quick steps, in a turn or after a shove, the old way is the safer one: he then runs a little higher.)
  #under(L) { const y = (z) => v1.set(0, -SIZE.ANKLE_H, z).applyQuaternion(L.foot.q).y; return L.ankle.y + min(y(-SIZE.SOLE.heel), y(RUN.toeEdge)); }

  // ── steering: turn the player's wish into a speed and heading a body can follow ─
  #steer() {
    const { input, dt } = this; if (this.mode !== 'stand') this.gait.soon = false;
    this.aim = input.aim;
    // letting himself drop takes both feet and all his weight: told to come up again half-way, he first arrives and then comes up
    this.ducks = input.crouch && !this.gait.stopping;                     // half-way through a hard stop? That comes first (0.5 s or so)
    this.low = this.ducks || this.mode === 'stand' && this.gait.dropped > CROUCH.settle - CROUCH.arrive && input.move.lengthSq() < 0.01 && !input.jump;
    // still on the way out of a walk or a run? Then he only ducks, and goes all the way down once he stands: folded up deep he has no legs left to stop with
    // Crouch and the stick pushed all the way: not deeper but quieter. He stays half-way up and goes on long soft steps (stalk.js)
    this.quiet = input.crouch && !this.aim && !input.strafe && (!!input.quiet || input.move.length() > QUIET.push) && input.move.lengthSq() > 0.01;
    const duck = this.quiet ? QUIET.low : this.mode === 'walk' && input.move.lengthSq() < 0.01 && this.crouch <= CROUCH.duck + 0.02 ? CROUCH.duck : 1;
    this.crouch += clamp((this.low && !this.gait.soon ? duck : this.gait.soon ? min(this.crouch, CROUCH.duck) : 0) - this.crouch, -2.4 * dt, 3.2 * dt);
    // the deep lean is for a slow man. Braking out of a run he keeps his chest up, or it folds over the front leg
    this.sneaky += clamp(clamp((CROUCH.slow - this.balance.vel.length()) / 0.5, 0, 1) - this.sneaky, -6 * dt, 2.5 * dt);
    let wish = input.move.length();
    if (this.crouch > 0.3) wish = min(wish, this.quiet ? QUIET.fastest : CROUCH.fastest);
    if (this.aim || input.strafe) wish = min(wish, 0.9);
    const run = this.skills.vault.pace();                 // running up to a wall? then the vault sets speed and direction
    // watch your step: nobody runs up stairs or over bars without slowing down first
    if ((this.look -= 1) <= 0) { this.look = 10; this.terrain.scan(this, 0.8 + this.speed, this.ahead); }
    const { edge, slope } = this.ahead;
    this.rough = edge > 0 || abs(slope) > 0.08 ? 1.2 : max(0, this.rough - dt);                       // seconds of rough ground left…
    this.stepped = edge > 0 ? 1.2 : max(0, this.stepped - dt); if (!this.stepped) this.gait.climb.midway = false;                                       // …and of the kind with steps, bars or kerbs in it
    if (run === null && !this.gait.leap) {
      if (edge > 0) wish = min(wish, lerp(1.2, FLOOR.pace, clamp((edge - 0.06) / 0.1, 0, 1)));
      else if (abs(slope) > 0.1) wish = min(wish, 1.3);
    }
    wish = min(wish, this.gait.climb.pace);                                                          // on stairs the treads set the pace
    const goal = v1.copy(input.move).setLength(wish || 1e-9);
    if (run !== null) { const d = this.skills.vault.dir; wish = abs(run); goal.copy(d).multiplyScalar(run || 1e-6); input.heading = atan2(d.x, d.z); }
    if (run === null && !this.aim && !input.strafe && !this.gait.leap) this.gait.launch.letGo(wish);
    this.wanted = wish;                                                 // the speed the player asks for right now (m/s)

    // Aim pressed in the middle of a run? His arm goes up at once, but his feet first run out the way they are going. Turned sideways at 3 m/s he had to throw one leg
    // over the other, and every other fall while switching Aim began like that
    const runOut = run === null && (!!this.aim || input.strafe) && this.gait.running && this.balance.vel.length() > STRAFE.from;
    const strafe = run !== null ? run < 0 : (!!this.aim || input.strafe) && !runOut;
    this.sidles = strafe && wish > 0.05;                                 // on his way with Aim or strafe held: he faces one way and goes another. (`this.wish` stays 0 all that time)
    if (this.aim && run === null) input.heading = atan2(this.aim.x - this.pelvis.p.x, this.aim.z - this.pelvis.p.z);
    const e = wish < 0.05 && (runOut || this.gait.ways.stalk.stays()) ? 0 : wrap((strafe || wish < 0.05 ? input.heading : atan2(goal.x, goal.z)) - this.heading);

    this.turnLeft = abs(e);                                              // how far he still has to turn (rad)
    // Nobody turns on a dime at speed: side force is limited, so the turn rate drops as speed goes up,
    // and a sharp turn makes the runner slow down first.
    const v = max(this.speed, this.balance.vel.length() * 0.8);
    const fast = this.gait.running || this.balance.vel.length() > 1.6;   // running, or a walk that has only just stopped being one
    // wants to run back the way he came, from all but standing? Then swing right round, quicker than in an ordinary turn
    this.about = wish > 1.8 && !this.gait.running && abs(e) > (this.about ? 0.4 : RUN.turnFrom);
    const fastest = min(this.about ? RUN.turnMost : this.speed < 0.3 ? 2.3 : 2.0, (fast ? RUN.sideAcc : 3.4) / max(v, 0.6), this.crouch > 0.3 ? this.gait.ways.stalk.on ? this.gait.ways.stalk.turns(e) : CROUCH.turnRate : 9, this.stepped > 0 && this.gait.climb.midway && !this.gait.running ? CLIMB.turnRate : 9, this.gait.flying ? LEAP.turn : 9);   // (in the air there is nothing to turn against)
    // an action has the legs: he sets off and turns only when he has them back. Half turned and half under way already, his first step would miss
    if (this.actions.stance) { this.headingRate = this.speed = 0; this.vDes.set(0, 0, 0); this.vGoal.set(0, 0, 0); this.wish = wish; this.braking = false; this.gait.pick(); return; }
    if (this.gait.running && run === null && !strafe && !this.gait.leap && !this.gait.flying && !this.pivot.on) { this.#cut(goal, wish, e); return; }
    if (this.pivot.on) this.headingRate = this.pivot.rate(this.headingRate);
    else if (this.halt.on) this.headingRate -= clamp(this.headingRate, -9 * dt, 9 * dt);      // coming to a stop on both feet he stays square to them: the body that turned away already had nothing left to brake with
    else this.headingRate += clamp(clamp(e * (this.gait.running || wish > RUN_FROM ? 4 : 2.5), -fastest, fastest) - this.headingRate, -9 * dt, 9 * dt);
    // the hips can lag behind (they turn on a planted foot): never let the plan run away from them
    const lead = wrap(this.heading + this.headingRate * dt - yawOf(this.pelvis.q));
    if (abs(lead) > 0.5 && lead * this.headingRate > 0) this.headingRate *= 0.5;
    // running, the body keeps flying the old way for a while: wait for it, or the feet have to land out of reach
    if (fast && !strafe && this.headingRate * this.balance.vel.dot(this.left) < 0 && abs(this.balance.vel.dot(this.left)) > RUN.slip * max(1, this.balance.vel.dot(this.fwd))) this.headingRate *= 1 - 12 * dt;
    // walking too: a heading that runs on while the feet still carry him the old way winds the hips up like a spring, and they swing far past the new direction
    if (!fast && !strafe && !(this.rough > 0)) this.headingRate *= 1 - min(0.25, 60 * dt * max(0, -this.balance.vel.dot(this.left) * Math.sign(this.headingRate) - WALK.turnSlip - WALK.turnMore * clamp(this.turnLeft - 1, 0, 1)));
    this.heading += this.headingRate * dt;
    this.fwd.set(sin(this.heading), 0, cos(this.heading));
    this.left.set(cos(this.heading), 0, -sin(this.heading));

    const wasBraking = this.braking; this.wish = 0; this.braking = false;
    if (this.pivot.on) { this.wish = wish; this.speed = 0; this.vDes.set(0, 0, 0); this.gait.pick(); return; }   // first the feet turn, then he goes
    if (strafe) { // facing one way, moving another
      const aside = goal.dot(this.left); goal.addScaledVector(this.left, clamp(aside, -STRAFE.fastest, STRAFE.fastest) - aside);     // his legs do not cross, so sideways he is slower
      const d = goal.sub(this.vDes), step = 2.4 * dt;
      this.vDes.addScaledVector(d, min(1, step / max(d.length(), 1e-6)));
      this.speed = this.vDes.length();
    } else {
      // let go just as a foot comes down? That step is still a running step: land it first, then brake (at most 0.06 s later). Changing the plan under a landing foot made him trip
      if (this.gait.running && wish < RUN.stopBelow && !wasBraking && !this.ducks && this.speed > RUN.stopBelow && (this.gait.phase * 2 + RUN.stopEarly * 2) % 1 < (RUN.stopWait + RUN.stopEarly) * 2) wish = this.speed;
      if (this.gait.finishing()) wish = 0;                                  // still stopping: this foot lands first
      this.wish = wish;
      // wants to go behind him and is all but standing? Then the feet set off that way at once and the body turns on the way
      const free = this.gait.running ? 0 : clamp((WALK.stepOff[1] - v) / 0.4, 0, 1) * smooth((abs(e) - WALK.stepOff[2]) / 0.6);
      // (running through a bend he slows down to an easy run, not to a walk: slowing right down and speeding up again made him swap between walk and run all the way round a circle, until he tripped)
      wish *= max(clamp(1.25 - abs(e) * 0.75, this.gait.running && abs(e) < RUN.bendTill ? min(1, RUN.bendPace / max(wish, 0.1)) : 0.15, 1), free * min(1, WALK.stepOff[0] / max(wish, 0.01)));
      wish = min(wish, max(this.speed - 0.01, max(this.balance.vel.dot(this.fwd), free * this.balance.vel.length()) + RUN.ahead + (this.gait.running ? RUN.aheadSlow * clamp(3 - this.balance.vel.dot(this.fwd), 0, 1) : 0)));             // never ask for much more than the body has reached
      // stopping at a run, the wish drops at once, so that the very next foot brakes, but never far below the speed the body still has
      this.braking = this.gait.running && this.wish < RUN.stopBelow && !this.ducks && this.crouch < 0.3;      // (braking hard AND folding down throws him over the front foot: with crouch he runs out softly)
      // (let go at a walk, the plan may not run on ahead of him either: he never had that speed, and the next foot came down behind him to keep it up)
      // (not in a crouch: there he comes to rest in his own way, and slowing down harder made him fall in 12 of 300 jumps right after a sneak instead of 1)
      const least = this.wish < 0.05 && !this.gait.running && !this.gait.soft && !(this.crouch > 0) ? WALK.stopAcc : fast ? RUN.slowAcc : 4.2, ahead = this.wish < 0.05 && !(this.crouch > 0) && !(this.rough > 0) ? (this.speed - max(0, this.balance.vel.dot(this.fwd))) / dt : 0;
      const drop = this.braking ? max(RUN.slowAcc, min(RUN.stopAcc, (this.speed - this.balance.vel.dot(this.fwd) + RUN.behind) / dt)) : this.gait.running ? least : max(least, ahead);
      this.speed += clamp(wish - this.speed, -drop * dt, lerp(2.8, WALK.goAcc, this.gait.eager) * dt);
      const way = v2.set(sin(this.heading + e), 0, cos(this.heading + e)), V = this.balance.vel, along = V.dot(way);
      // On his way already, and now back where he came from? Then he does it like a runner: the wish goes straight from the old way to the new one, while the body turns round. Tied to where he
      // faces, it sent him on the old way for another third of a second and then off to the side, where nobody wanted to go. His feet followed, crossed over, and he fell half a turn later
      this.back = !this.gait.running && this.wanted > 1.8 && abs(e) > WALK.backTill && (this.back || this.about && along < -WALK.backFrom);
      if (this.back) {
        const d = way.multiplyScalar(max(WALK.stepOff[0], min(this.wish, along + RUN.ahead) * cos(e))).sub(this.vDes), lag = v1.copy(this.vDes).sub(V), far = lag.length();
        if (along < 0 && far > WALK.backAhead && lag.dot(d) < 0) this.vDes.addScaledVector(lag, WALK.backAhead / far - 1);       // (the old wish was far ahead of him: that part is dropped at once)
        this.vDes.addScaledVector(d, min(1, (along < 0 ? WALK.backAcc : 2.8) * dt / max(d.length(), 1e-6)));
        this.speed = max(0.1, this.vDes.length());                     // (never quite zero, or he takes himself for standing in the middle of it)
      } else this.vDes.copy(this.fwd).applyAxisAngle(UP, free * e).multiplyScalar(this.speed);
    }
    this.vGoal.copy(this.vDes); this.vRate = 0;
    this.gait.pick();
  }

  // At a run the wish is a velocity over the floor, not just a speed: it goes straight from the old one to the new one, as fast as feet can push.
  // For a right angle that means brake and push sideways at the same time. The body faces the way the wish is going.
  #cut(goal, wish, e) {
    if (abs(this.vDes.length() - this.speed) > 0.01) this.vDes.copy(this.fwd).multiplyScalar(this.speed);      // a vault or a fall has set a new speed: start from there
    const { dt } = this, V = this.balance.vel, off = abs(wrap(atan2(goal.x, goal.z) - atan2(V.x, V.z)));
    if (wish > RUN.cutPace) goal.setLength(lerp(wish, RUN.cutPace, smooth((off - 0.15) / 0.3)));    // a sprinter lets go a little for the bend and is fast again after it
    if (this.gait.brakesOn) { goal.set(0, 0, 0); wish = 0; }          // the stick comes back in the middle of a hard stop: the braking foot in the air lands first, then he goes
    this.asked.add(v2.copy(goal).sub(this.vGoal));
    const early = wish < RUN.stopBelow && !this.braking && !this.ducks && this.speed > RUN.stopBelow && (this.gait.phase * 2 + RUN.stopEarly * 2) % 1 < (RUN.stopWait + RUN.stopEarly) * 2;
    if (early) { goal.copy(this.vDes); wish = this.speed; }                                                               // a foot is just coming down: finish this step, then brake
    const d = v2.copy(goal).sub(this.vDes), far = d.length();
    this.wish = wish;
    const along = this.speed > 0.5 ? d.dot(this.vDes) / (far * this.speed + 1e-9) : 1, aside = sqrt(max(0, 1 - along * along));   // which part of the change is speed, which is direction
    const stop = wish < RUN.stopBelow && !this.ducks && this.crouch < 0.3, back = goal.dot(V) < -RUN.brakeFrom * wish * V.length(), side = lerp(RUN.cutAcc, RUN.sideAcc, smooth(this.strain));
    const most = min((along < 0 ? (stop || back ? RUN.stopAcc : lerp(RUN.slowAcc, RUN.cutSlow, smooth(off / 0.8))) : 2.8) / max(0.05, abs(along)), side / max(0.05, aside));
    if (this.gait.firm) this.strain = max(this.strain, RUN.stopTired);            // out of a hard braking step, knees deep, he has no strength left for a sharp bend
    this.strain = clamp(this.strain + (far * aside > 0.6 ? 1 / RUN.cutLong : -1 / RUN.cutRest) * dt, 0, 1);   // one hard push to the side is fine, but nobody holds it all the way round a circle
    if (far > 1e-6) this.vDes.addScaledVector(d, min(1, most * dt / far));
    this.vGoal.copy(goal); this.vRate = most;
    // …but the wish never runs far away from what the body really does
    const lag = d.copy(this.vDes).sub(V), f = lag.dot(this.fwd), l = lag.dot(this.left), ahead = stop ? 0 : RUN.ahead + RUN.aheadSlow * clamp(3 - V.dot(this.fwd), 0, 1);      // (let go while he still speeds up? The wish is far ahead of him then. Left there, he pushed on for another 0.2 s and got faster instead of slower)
    this.vDes.addScaledVector(this.fwd, clamp(f, -RUN.behind, ahead) - f).addScaledVector(this.left, clamp(l, -RUN.asideMost, RUN.asideMost) - l);
    this.speed = this.vDes.length();
    this.braking = stop || back;
    const moving = this.speed > 0.8, swing = back && V.length() < RUN.swingFrom, face = moving && !swing ? wrap(atan2(this.vDes.x, this.vDes.z) - this.heading) : e;
    const quickest = moving || swing ? RUN.faceMost : min(RUN.faceMost, RUN.turnSlow / max(V.length(), 0.6));   // going back the way he came: stop first, then turn round
    this.headingRate += clamp(clamp(face * RUN.faceGain, -quickest, quickest) - this.headingRate, -RUN.faceUp * dt, RUN.faceUp * dt);
    if (back && this.headingRate * V.dot(this.left) < 0 && abs(V.dot(this.left)) > RUN.swingSlide) this.headingRate *= 1 - 20 * dt;       // sideways on he can only brake so much: slow the turn until that is done
    this.heading += this.headingRate * dt;
    this.fwd.set(sin(this.heading), 0, cos(this.heading)); this.left.set(cos(this.heading), 0, -sin(this.heading));
    this.gait.pick();
  }

  // the wished velocity this many seconds from now
  wishIn(t, out) { out.copy(this.vGoal).sub(this.vDes); const far = out.length(); return out.multiplyScalar(far > 1e-6 ? min(1, this.vRate * t / far) : 0).add(this.vDes); }

  // ── which behaviour runs this tick? ─────────────────────────────────────────
  #decide() {
    const { gait, balance, input, skills } = this;
    // in the last step before he stands? That foot comes down first. Off one leg with no run-up there is hardly any jump
    const landing = this.mode === 'walk' && !gait.running && !gait.leap && this.speed < 0.1 && this.wanted < 0.05 && balance.vel.length() < 0.8 && (!gait.canStop() || balance.vel.length() > JUMP.still || gait.unready)
      || this.mode === 'stand' && !this.rest.busy && this.standTime < JUMP.patience && this.wanted < 0.05 && balance.vel.length() > JUMP.still
      || this.mode === 'stand' && !this.rest.busy && this.standTime < JUMP.evenFor && this.wanted < 0.05 && gait.unready;    // …and just landed, he first catches himself: a foot without weight on it slides away as he drops
    if (input.jump) gait.settle = 0;                                    // (no leisure now: straight to the middle of both feet)
    this.jumpIn = input.jump && landing ? this.jumpIn + this.dt : 0;
    const springs = input.jump && this.halt.springs;
    const wait = !springs && (this.jumpIn > 0 && this.jumpIn < JUMP.patience || this.pivot.on && !this.pivot.square || this.halt.back || this.gait.committed || input.jump && gait.ways.stalk.jumps());        // half-way through a turn on the spot his feet point apart: he brings the other one round first, then he jumps
    if (input.jump && !wait && (this.mode === 'stand' || this.mode === 'walk')) {
      if (skills.vault.pending || skills.vault.gather) ; // already on it
      else if (skills.vault.wants()) skills.vault.start();
      else if (springs) { this.halt.stop(); skills.jump.start(); }
      else if (this.mode === 'stand' || (this.speed < 0.3 && gait.canStop())) skills.jump.start();
      else skills.jump.leap();
    }
    if (!wait) input.jump = false;

    if (this.mode !== 'walk') gait.climb.quit();
    if (this.mode === 'stand') {
      this.standTime += this.dt;
      if (this.actions.stance) return;                      // an action has the legs. It lets go of them by itself when he loses his balance
      if (this.pivot.wants()) { if (!this.pivot.on) this.pivot.start(); }
      if (this.pivot.on) { if (!this.pivot.lost && this.crouch < 0.05) return; this.pivot.stop(); this.mode = 'walk'; gait.startStepping(); return; }
      if (this.time < 0.15) return;                       // let the soles settle on the floor first
      const [A, B] = gait.legs, d = v1.copy(A.ankle).sub(B.ankle), wide = d.dot(this.left), apart = gait.apart > 0 ? 0 : abs(d.dot(this.fwd));   // (after a jump or a crouch one foot may stay well in front, people stand like that)
      // …and after a crouch they stand wider for a moment, until he has taken the easy step that brings them together
      this.spread = this.crouch > 0.3 || this.spread && (wide > 0.42 || apart > STAND.ahead + 0.14);
      const awkward = wide < 0.13 || wide > (this.spread ? STAND.most[1] : 0.42) || apart > (this.spread ? STAND.most[0] : STAND.ahead + 0.14), twisted = gait.footTwist() > (gait.apart > 0 ? 0.8 : 0.45);
      if (gait.ways.stalk.sets()) return;                  // off into a sneak (stalk.js)
      // deep in a crouch there is no room to swing a leg: come up a little first, then go
      if (this.crouch > 0.5 && balance.margin > 0.012 && gait.apart === 0 && (gait.leaving() || this.pelvisY < CROUCH.walkH - CROUCH.goFrom)) { this.speed = min(this.speed, 0.08); return; }
      if (this.speed > 0.08 || balance.margin < (this.rest.step?.state === 'swing' ? -STAND.wide * (this.rest.step.deep ? 1.2 : 0.8) : gait.dropped > 0 ? -CROUCH.swayDrop : gait.apart > 0 && (this.standTime < 0.4 || this.pelvisY > CROUCH.h + 0.1) ? -CROUCH.sway : gait.settle > 0 ? -0.005 : 0.012) || (this.standTime > 0.5 && awkward) || gait.stepOut || (this.standTime > 0.1 && twisted && !(gait.settle > 0 && this.speed < 0.05))) {
        const up = this.rest.busy ? this.rest.step : null;                       // a foot in the air? It comes down where it is, pushes, and takes the first step
        this.rest.step = null; this.mode = 'walk'; gait.startStepping(up);       // ← step-catching: the capture point left the feet
      }
    } else if (this.mode === 'walk') {
      if (gait.climb.active) gait.climb.clock(); else gait.clock();
      if (this.mode === 'walk' && !gait.climb.active && !this.halt.on && this.speed < 0.05 && gait.canStop()) { this.setMode('stand'); gait.plantBoth(); }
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
    this.asked.set(0, 0, 0); this.vGoal.set(0, 0, 0);
    this.support.release(); this.support.help = this.support.steady = 0; this.trouble = this.alert = this.strain = 0; this.crouch = 0; this.low = this.spread = false; this.jumpIn = this.bowed = this.gait.dropped = 0;
    this.actions.stop(); this.gait.leap = null; this.pivot.stop(); this.skills.vault.cancel(); this.gait.running = false; this.gait.plantBoth(); this.gait.bias.set(0, 0, 0); this.gait.gain = 0;
    this.gait.hSmooth = SIZE.HIP; this.gait.hRate = 0; this.time = 0; this.groundY = 0;
    for (const p of this.rig.parts) this.rig.setTone(p, 0, 1);
    this.setMode('stand');
  }

  onStep(L) { this.events.push({ type: 'step', side: L.side, p: L.ankle.clone(), v: this.balance.vel.length() }); }
  remove() { this.rig.remove(); }
}
