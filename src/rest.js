// ─────────────────────────────────────────────────────────────────────────────
// rest.js — what a relaxed person does while he stands: one foot ahead, weight on one leg and now and then on
// the other, chest a little turned, a look around. These are only WISHES in plain numbers (STAND in config.js).
// gait.js and posture.js aim for them and the muscles have to do the work. Nothing is recorded or played back:
// the times and directions come from a dice roll, so no two waits are the same.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { STAND as S } from './config.js';
import { clamp, lerp, smooth, max, min, abs, sin, wrap, yawOf } from './util.js';

const v = new Vector3();

export class Rest {
  constructor(body, seed = 1) {
    this.b = body; this.seed = seed | 0;
    this.ease = 0; this.k = 0;              // 0 = on duty, 1 = fully relaxed (k = the same with soft ends)
    this.front = 0;                         // which foot is ahead: 1 left, −1 right, 0 neither
    this.weight = 0.5; this.rate = 0;       // share of the weight on the LEFT leg, and how fast it moves (1/s)
    this.goal = 0.5; this.shiftIn = S.shift[0] * 0.5;
    this.yaw = 0; this.nod = 0; this.lookIn = 1; // where the head looks, seen from the body (rad)
    this.sight = null; this.away = false;   // …or a moving thing he follows with his eyes; away = a glance away from who he is with
    this.step = null; this.stepTime = 0;    // the leg that takes an easy step, and for how long he has been at it (s)
    this.time = 0; this.settled = false;    // settled = he has taken the one step that sorts out his feet
    this.asked = false;                     // an action needs one foot ahead (actions.js): that one step, now
  }

  dice() { this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff; return (this.seed >> 8) / 0x7fffff; }

  // Calm, on good ground and nobody wants anything from him?
  // In the middle of the one easy step? Whatever is asked now starts with that foot: it lands where the new move needs it
  get busy() { return this.step?.state === 'swing' && this.b.mode === 'stand'; }
  get idle() { const { b } = this; return b.speed < 0.05 && b.wish < 0.05 && !(b.rough > 0) && b.crouch < 0.05 && !b.aim && !(b.alert > 0) && b.trouble < 0.25; }

  tick() {
    const { b } = this, dt = b.dt, on = b.mode === 'stand' && this.idle && b.time > 0.3;
    if (b.mode !== 'stand') this.settled = this.settled && b.speed < 0.05;
    this.ease = clamp(this.ease + (on ? S.ease[0] : -S.ease[1]) * dt, 0, 1); this.k = smooth(this.ease);
    if (this.wantsStep) { this.settled = true; this.asked = false; this.step = b.gait.legs[this.long ? (this.front > 0 ? 1 : 0) : this.dice() < 0.5 ? 0 : 1]; this.stepTime = 0; }
    if (this.step && !on && !this.busy) this.step = null;                        // not lifted yet, and something else is wanted: never mind
    if (this.step) this.stepTime += dt;
    if (this.ease <= 0) { this.weight = this.goal = 0.5; this.rate = 0; this.shiftIn = 1 + this.dice(); this.lookIn = 1.5; this.yaw = this.nod = 0; this.sight = null; this.away = false; this.time = 0; return; }
    this.time += dt;

    // which foot is ahead?
    const [A, B] = b.gait.legs, d = (A.ankle.x - B.ankle.x) * b.fwd.x + (A.ankle.z - B.ankle.z) * b.fwd.z;
    this.front = abs(d) < 0.05 ? 0 : d > 0 ? 1 : -1; this.apart = abs(d);

    // weight: mostly on one leg. After a while over to the other, unhurried
    const move = this.step || abs(this.goal - this.weight) > 0.15 && this.time < 3 && this.settled ? 4 : S.move;
    if (this.step) this.goal = this.step.side > 0 ? 0.06 : 0.94;                 // off the foot that is to step
    else if (abs(this.goal - 0.5) > 0.4) { this.goal = 0.5 + (this.goal > 0.5 ? 1 : -1) * S.lean[0]; this.shiftIn = lerp(S.shift[0], S.shift[1], this.dice()); }
    else if ((this.shiftIn -= dt) <= 0) {
      const left = this.goal === 0.5 ? this.front <= 0 : this.goal < 0.5;       // (first onto the foot behind)
      this.goal = 0.5 + (left ? 1 : -1) * lerp(S.lean[0], S.lean[1], this.dice()); this.shiftIn = lerp(S.shift[0], S.shift[1], this.dice());
    }
    this.rate += (move * move * (this.goal - this.weight) - 2 * move * this.rate) * dt; this.weight += this.rate * dt;

    // look around: mostly ahead, sometimes over to one side, never in a rhythm
    if ((this.lookIn -= dt) <= 0) {
      const side = this.dice() < 0.4 ? 0 : this.dice() < 0.5 ? -1 : 1;
      this.yaw = side * lerp(0.3, S.look, this.dice()) + (this.dice() - 0.5) * 0.2; this.nod = lerp(-0.08, 0.14, this.dice());
      // something moves over there? Rather look at that. And nobody stares at one person all the time
      this.sight = b.sights?.length && this.dice() < S.curious ? b.sights[0] : null; this.away = this.dice() < S.away;
      this.lookIn = lerp(S.lookTime[0], S.lookTime[1], this.dice());
    }
  }

  // What he looks at right now: whoever he is with, unless he glances away, or something that moves. null = nothing in particular
  get gaze() { const { b } = this; return this.k < 0.5 ? b.gaze : this.away ? this.sight : b.gaze ?? this.sight; }

  // The last step before he stands still: where should this foot go, seen from the other one? Returns false if there is no time for looks.
  place(L, O, p, b) {
    if (!this.idle || abs(b.headingRate) > 0.6 || O.state === 'swing') { L.out = 0; return false; }
    const ahead = (p.x - O.ankle.x) * b.fwd.x + (p.z - O.ankle.z) * b.fwd.z;
    if (L.s < (b.gait.ending ? 0.8 : 0.4) || !L.lead) L.lead = ahead > (b.gait.ending ? 0.03 : L.lead > 0 ? -0.06 : -0.02) ? 1 : -1;
    // the nearest spot that still makes a relaxed stance. The further from where balance wants the foot, the more steps he needs to come to rest
    const wide = (p.x - O.ankle.x) * b.left.x + (p.z - O.ankle.z) * b.left.z, a = L.lead * clamp(ahead * L.lead, b.gait.ending ? S.aheadStop : S.aheadFrom, S.ahead), w = L.side * clamp(wide * L.side, S.wideFrom, S.wide);
    // …and only if that will be the last step: his fall must come to rest between the two feet
    const xi = b.balance.predict(b.gait.want, b.gait.swapIn, v), dx = xi.x - O.ankle.x, dz = xi.z - O.ankle.z, f = dx * b.fwd.x + dz * b.fwd.z, l = (dx * b.left.x + dz * b.left.z) * L.side;
    const near = Math.hypot(a - ahead, w - wide) < S.near && f > min(a, 0) - S.catch[0] && f < max(a, 0) + S.catch[1] && l > -0.02 && l < w * L.side + 0.02;
    L.out = !near ? S.out[1] * 0.4 : L.lead > 0 ? S.out[0] : S.out[1];           // the foot behind points outward, the one ahead nearly straight
    if (near) { p.x = O.ankle.x + b.left.x * w + b.fwd.x * a; p.z = O.ankle.z + b.left.z * w + b.fwd.z * a; }
    return near;
  }

  // How far is a foot turned from where a relaxed foot may point? Outward is fine for a while, inward is not.
  twist(L) { const out = wrap(yawOf(L.foot.q) - this.b.heading) * L.side; return max(out - S.out[1] * 1.15, -out, 0); }

  // Feet side by side like a soldier: after a moment, one easy step puts that right. Only one: he does not fidget.
  // Up again out of a deep crouch his feet are still far apart: the one behind comes along
  get long() { const [A, B] = this.b.gait.legs, w = (A.ankle.x - B.ankle.x) * this.b.left.x + (A.ankle.z - B.ankle.z) * this.b.left.z; return this.idle && this.front !== 0 && (this.apart > S.ahead + S.long || w > S.wide + S.long * 1.5) && this.b.pelvisY > S.up && this.b.balance.margin > 0.02 && this.b.balance.vel.length() < 0.15; }
  get wantsStep() { return !this.b.actions.on && (this.b.mode === 'stand' && !this.step && this.k > 0.1 && this.long || this.asked && this.idle && this.b.balance.vel.length() < 0.1
    || !this.settled && this.idle && this.b.standTime > S.after && this.b.balance.vel.lengthSq() < 0.0025 && abs(this.b.headingRate) < 0.05 && this.front === 0 && this.k > 0.3); }
}
