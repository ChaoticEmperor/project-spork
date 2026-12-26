// ─────────────────────────────────────────────────────────────────────────────
// launch.js — the first steps out of a stand.
//
// How hard he speeds up is g × (how far his weight is ahead of the spot he presses on) ÷ height. Standing, his weight is over his feet, so
// there is nothing to push with. The old start stepped first and fell forward later: he bent his chest, marched on the spot for a second,
// and only then got going. A person does it the other way round: he presses back with his heels, falls forward from the ankles as one
// piece, and puts the first foot down short, still behind or under his weight, so that it drives him on at once.
// gait.js asks this file where to press, how hard to push and where the foot goes. The steps themselves are the ordinary ones.
// ─────────────────────────────────────────────────────────────────────────────
import { START } from './config.js';
import { clamp, lerp, min, max, abs, atan2, wrap } from './util.js';

export class Launch {
  constructor(gait) { this.g = gait; this.on = this.back = this.near = false; this.k = this.hard = this.way = this.time = this.rush = 0; this.drives = this.stick = null; this.swung = 0; }

  // Allowed at all? Only out of a real stand, on good ground, roughly the way he faces. Everywhere else the careful start.
  may() {
    const { b, ways } = this.g;
    return START.on && b.wish > START.from && !(b.rough > 0 || b.alert > 0) && !(b.crouch > 0) && !ways.on && b.turnLeft < START.turn && b.balance.vel.length() < START.still && b.trouble < START.trouble && this.swung < START.swung && !b.skills.vault.pending;
  }
  // Returns the foot that goes first. One foot ahead already? Then the one behind drives him, for it is the one that has his weight ahead of it.
  // The front foot takes a short step meanwhile
  // Feet side by side and he wants to run? Then one foot goes back first, as everybody does it: from under his weight there is nothing to push off from
  begin(L) {
    const { g } = this, { b, legs } = g; this.on = this.may(); this.time = this.rush = 0; this.back = this.near = false; if (!this.on) return null; this.way = atan2(b.input.move.x, b.input.move.z);
    this.hard = clamp((b.wish - START.walk) / (START.run - START.walk), 0, 1);
    const R = legs[legs[0].ankle.dot(b.fwd) < legs[1].ankle.dot(b.fwd) ? 0 : 1], far = b.balance.com.dot(b.fwd) - R.ankle.dot(b.fwd);
    if (this.hard > 0.3 && far < START.backFrom) { this.back = true; return abs(legs[0].ankle.dot(b.fwd) - legs[1].ankle.dot(b.fwd)) < 0.04 ? L : R; }
    this.near = far > START.frontFrom; this.drives = R; return this.near ? legs[1 - R.i] : L;
  }
  // how much of all this still counts: the nearer he is to the speed he wants, the more he walks as ever
  get share() { const { b } = this.g; return this.back ? 1 : clamp((START.till - b.balance.vel.dot(b.fwd) / b.wish) / lerp(...START.blend, this.hard), 0, 1); }
  // the foot that is to push is still on its way down? Wait for it
  waits() { return this.on && this.near && !this.drives.touch && this.time < START.wait; }
  // where the next ankle comes down, along his way (m)
  spot(t, other, L) {
    const { b } = this.g; if (this.back) return other.ankle.dot(b.fwd) - START.back;
    const at = b.balance.com.dot(b.fwd) + b.balance.vel.dot(b.fwd) * t + this.push * 0.6 * t * t / 2 - lerp(...START.behind, this.hard);
    return this.near ? max(at, L.lift.dot(b.fwd) + START.first) : at;                    // (never back again behind where it stood)
  }

  // every tick: go on, or is he under way (or something came up)?
  tick(dt) {
    const { b } = this.g, M = b.input.move, stick = M.lengthSq() > 0.01 ? atan2(M.x, M.z) : null;
    this.swung = this.swung * (1 - dt / START.calm) + (stick === null || this.stick === null ? 0 : abs(wrap(stick - this.stick))); this.stick = stick;      // how far the stick has swung round lately (rad)
    // steering while he sets off? Then he has to push sideways too, and all this forward push throws him off his feet: at once the careful start again
    const steers = stick !== null && abs(wrap(stick - this.way)) > START.steer; if (steers) this.on = false;
    if (this.on) { this.time += dt; if (this.time > START.time || b.balance.vel.dot(b.fwd) > START.till * b.wish || b.wish < START.from * 0.5 || b.rough > 0 || b.alert > 0 || b.crouch > 0 || b.turnLeft > START.turn * 1.4 || b.trouble > START.trouble * 2 || b.mode !== 'walk') this.on = false; }
    this.k += clamp((this.on ? 1 : 0) - this.k, -dt / (steers ? START.quit : START.fade), dt / START.lean);
  }
  // Let go in the middle of it? He leans far ahead of the foot he stands on by now, and nobody can stop out of that. So he first catches himself:
  // he goes on at the speed he has until `rush` more feet are down, and only then he stops. Returns the speed to go for
  rolls(wish) {
    const { b } = this.g; if (wish > START.from * 0.5 || b.mode !== 'walk' || b.input.crouch) { this.rush = 0; return wish; }
    if (this.on || this.k > 0.5 && !this.rush) { this.rush = START.rush; this.on = false; this.k = min(this.k, 0.49); }
    return this.rush > 0 ? clamp(b.balance.vel.dot(b.fwd), 0.5, START.roll) : wish;
  }
  // wanted push forward (m/s²)
  get push() { const { b } = this.g; return lerp(...START.push, this.hard) * clamp((b.wish - b.balance.vel.dot(b.fwd)) / 0.5, 0, 1); }
  landed() { this.back = this.near = false; if (this.rush > 0) this.rush--; }
}
