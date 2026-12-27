// ─────────────────────────────────────────────────────────────────────────────
// ways.js — walking backwards and sideways while he keeps facing ahead.
//
// The step clock, the balance law and the footholds are the same as in any walk (gait.js). What differs is the
// foot: going ahead it lands on the heel and leaves over the toes. Going back it is the other way round. The TOES
// land first, the heel sinks after them, and that gives the leg a soft spring: the ankle is still up while the
// foot already touches, so the knee is bent. Landing on the heel with the leg stretched out behind him was like
// walking into a pole: every step cost a quarter of his speed.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion } from 'three';
import { SIZE, WALK, BACK, STRAFE, CROUCH } from './config.js';
import { Stalk } from './stalk.js';
import { clamp, lerp, smooth, min, max, abs, sqrt, exp, X } from './util.js';

const q1 = new Quaternion(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3();

export class Ways {
  constructor(gait) { this.g = gait; this.back = this.side = 0; this.off = null; this.steps = 9; this.low = false; this.sure = 1; this.going = 0; this.quick = null; this.moves = new Vector3(); this.miss = { x: 0, z: 0 }; this.stalk = new Stalk(gait); }

  get on() { const { b } = this.g; return !this.g.running && !this.g.climb.active && (b.input.strafe || !!b.aim) && !b.skills.vault.pending && !(b.rough > 0) && !(b.crouch > 0); }

  // Setting off from a stand. The first foot may only leave once his weight is over the OTHER one. Lifted sooner, he fell to the
  // side of the foot in the air, had to throw it far out, and lurched half a metre sideways before he went anywhere.
  // Which one? The one that carries less: a person stands about on one leg, and the other is free to go. (null = no time for that, he is falling)
  first() {
    const { legs, b } = this.g, i = b.balance.icp; if (!this.on || b.speed < 0.05 || b.balance.vel.length() > STRAFE.still || !legs.every((L) => L.touch)) return null;
    const [A, B] = legs, at = v1.copy(i).addScaledVector(b.fwd, -STRAFE.middle).sub(B.ankle).dot(v2.copy(A.ankle).sub(B.ankle)) / v2.lengthSq();     // 0 = his weight is over the right foot, 1 = over the left one
    return at < -0.1 || at > 1.1 ? null : legs[at > 0.5 ? 1 : 0];
  }
  start(N, urgent) {
    const { g } = this; if (this.on || this.low) { this.steps = 0; this.miss.z = CROUCH.firstMiss; g.bias.set(0, 0, 0); g.sum.set(0, 0, 0); g.count = 0; }
    this.off = this.on && !urgent ? N : null; if (this.off) g.hold = STRAFE.shift;
  }
  // He learns from every step how far he drifts off. But the first two steps are the setting off itself, his weight goes to one side on purpose.
  // Learned from that he steered against a drift that was not there, and limped to one side for ten steps
  learns() { return ++this.steps > 2 || !(this.on || this.low) || (this.g.sum.set(0, 0, 0), this.g.count = 0, false); }
  wait() {
    const { g } = this; if (!this.off) return;
    if (!this.on || g.hold <= g.b.dt) { this.off = null; g.hold = 0; return; }
    const e = this.#short(v1), { b } = g, S = g.legs[1 - this.off.i], go = v2.copy(b.vDes).normalize();
    // past the outer edge of the foot that should carry him, or that foot has left the floor already? Then waiting only makes it worse: the ordinary clock has to catch him
    if (S.state !== 'stance' || !S.touch || e.dot(b.left) * this.off.side > STRAFE.inside + g.G.copSide + 0.01) { this.off = null; g.hold = 0; return; }
    if (abs(e.dot(b.left)) < STRAFE.near && e.dot(go) < STRAFE.near) { this.off = null; g.hold = 0; }
  }
  // how far his fall (the capture point) still has to go: to just inside the standing foot, and a little the way he wants to go
  #short(out) {
    const { g } = this, { b } = g, S = g.legs[1 - this.off.i];
    return out.copy(S.ankle).addScaledVector(b.left, this.off.side * STRAFE.inside).addScaledVector(b.fwd, STRAFE.middle).addScaledVector(v3.copy(b.vDes).normalize(), STRAFE.ahead).sub(b.balance.icp).setY(0);
  }
  // …and where both feet have to press to send it there: on the far side of it. The pressure can be anywhere between the two soles
  press(want) {
    this.stalk.press(want); if (!this.off) return;
    const N = this.off, S = this.g.legs[1 - N.i], { icp } = this.g.b.balance;
    // (about to tip over the standing foot? Then forward and back can wait. Pressing further inside for their sake tipped him right over it)
    const e = this.#short(v1), w = STRAFE.longFirst * clamp(1.5 - e.dot(this.g.b.left) * N.side / STRAFE.inside, 0, 1);
    this.#between(want, e.clampLength(0, STRAFE.most).multiplyScalar(-STRAFE.eager).add(icp), N, S, w);
  }

  // The spot under the two soles that comes closest to where he would like to press.
  // k: 0 = under the foot that leaves, 1 = under the one that stays. One foot ahead of the other? Then k also decides how far forward he can press, so weigh both wishes
  #between(out, p, N, S, w = 1) {
    const { b } = this.g, line = v2.copy(S.ankle).sub(N.ankle), wide = line.dot(b.left), long = line.dot(b.fwd), x = p.sub(N.ankle).dot(b.left), z = p.dot(b.fwd), ww = max(wide * wide, 0.0025);
    let k = clamp(x * wide / ww, 0, 1); const edge = clamp(x - wide * k, -this.g.G.copSide, this.g.G.copSide), off = z - long * k, more = off > 0.12 ? z - 0.12 : off < -0.04 ? z + 0.04 : null;
    if (more !== null) k = clamp((x * wide + w * more * long) / (ww + w * long * long), 0, 1);
    return out.copy(N.ankle).addScaledVector(line, k).addScaledVector(b.fwd, clamp(z - long * k, -0.04, 0.12)).addScaledVector(b.left, edge);      // (edge: a sole has a width too. Pressing under the ankle at most, he could not come back from 2 cm outside it, and tipped over that side)
  }

  // Changing feet, the pressure moves along the line from the old sole to the new one. That is one number for two wishes: forward and sideways.
  // The next step can put right what is missing forward. Sideways it cannot, for the legs do not cross, so sideways counts more (gait.js counts both the same)
  share(p, span) {
    const { g } = this, { b } = g, w = lerp(1, STRAFE.sideFirst, this.on ? this.sure : 1); if (!this.on && !this.low) return null;
    const wide = span.dot(b.left), long = span.dot(b.fwd); return (p.dot(b.left) * wide * w + p.dot(b.fwd) * long) / max(1e-4, wide * wide * w + long * long);
  }

  // Told to go sideways he used to plan at once for the full speed, whatever his feet were doing: the foot behind closed up, his weight was by then far past
  // the other one, and the next foot would have had to land 0.94 m out. No leg gets that far. He shot off at twice the speed and fell.
  // So look one step ahead. The pendulum multiplies his lean by E in a step. How far may he lean past the standing foot S when the foot N has closed up,
  // so that the step after that still ends within reach? Further than that is not worth planning: the next step looks after the rest.
  inReach(end, S, E) {
    if (!this.on) return;
    const { b, G } = this.g, over = v1.copy(end).sub(S.ankle).dot(b.left) * S.side - this.#past(E);
    if (over > 0) end.addScaledVector(b.left, -S.side * over);
  }
  #past(E) { return (STRAFE.widest + this.g.G.copSide * (E - 1)) / E - STRAFE.closest + STRAFE.spare * this.going; }
  // The same for the foot L that goes ahead: it lands far enough out, so that while it stands and the other foot closes up his weight gets no further past it than that. And never further out than the leg reaches
  place(p, xi, L, other, E) {
    if (!this.on || other.state === 'swing') return;
    const { b, G } = this.g, s = G.copSide, at = v1.copy(p).sub(other.ankle).dot(b.left) * L.side, need = v1.copy(xi).sub(other.ankle).dot(b.left) * L.side - (this.#past(E) - s) / E - s - (1 - this.side);
    p.addScaledVector(b.left, L.side * (min(max(at, need), STRAFE.widest + STRAFE.over * this.going + 1 - this.side) - at));
  }
  // Is he shoved, or just swaying, so that the foot in the air would come too late even so? Then it has to be down before the spot he needs is out of reach. How much faster must the clock run?
  soon(S, N, left) {
    if (!this.on) return 1;
    const { b, G } = this.g, { icp, omega } = b.balance, a = v1.copy(icp).sub(S.ankle).dot(b.left) * N.side - G.copSide;
    return a > 0.02 ? clamp(left / max(0.02, Math.log(max(1, (STRAFE.widest - G.copSide) / a)) / omega), 1, STRAFE.rush) : 1;
  }

  // The pendulum law knows nothing of the swinging leg. Braking it in the second half of the swing holds the body back too, and down in a crouch
  // he always ended a good part of a foot short of where the law said. The foot then stood too far ahead, and he rocked back behind it.
  // So he compares after every step, and counts on the same next time.
  short(xi, L, tr) {
    const { b } = this.g; if (!this.low) { this.miss.x = 0; this.miss.z = CROUCH.firstMiss; return; }
    if (L.s < 0.5) L.guess = null; else if (!L.guess) L.guess = b.balance.predict(this.g.want, tr, new Vector3());
    const k = min(1, (1 - L.s) * 2) * b.crouch;
    xi.addScaledVector(b.fwd, this.miss.z * k).addScaledVector(b.left, this.miss.x * L.side * k);
  }
  landed(L) {
    this.quick = null;
    if (!L.guess) return;
    const { b } = this.g, e = v1.copy(b.balance.icp).sub(L.guess), k = CROUCH.learnMiss; L.guess = null;
    this.miss.z = clamp(lerp(this.miss.z, e.dot(b.fwd), k), -0.15, 0.05); this.miss.x = clamp(lerp(this.miss.x, e.dot(b.left) * L.side, k), -CROUCH.mostMiss, CROUCH.mostMiss);
  }

  // Setting off in a crouch he presses with his heels until he moves, as he does standing up (`eager` in gait.js), and further back: his weight is lower and further behind
  heels() { const { b, pace } = this.g; return this.low ? CROUCH.heels * b.crouch * clamp((b.vDes.dot(b.fwd) - pace) / 0.2 - 0.5, 0, 1) : 0; }

  // Out of a staggered crouch into the sneak: his weight has to go over the FRONT foot, so that the rear one is free. Told "go forward" and "go
  // sideways" at once, the soles could not do both and he got only the sideways part. Then the wrong foot stepped, half a metre out to the side.
  // The feet stand one ahead of the other, so there is one straight way from the rear one to the front one: push him along that
  leanOver(acc, R, F) {
    const { b } = this.g, { com, icp, omega } = b.balance;
    const e = v1.copy(F.ankle).addScaledVector(b.fwd, CROUCH.goPast).addScaledVector(b.left, -F.side * CROUCH.goIn).sub(icp).setY(0).clampLength(0, STRAFE.most);
    const p = this.#between(v3, e.multiplyScalar(-STRAFE.eager).add(icp), R, F);
    acc.set(com.x - p.x, 0, com.z - p.z).multiplyScalar(omega * omega);
  }

  // every tick, after the numbers for his speed have been looked up
  pick(now) {
    if (this.g.b.mode !== 'walk') this.stalk.quit();
    const { g } = this, { b } = g; this.low = b.crouch > 0 && (this.low || b.input.crouch);      // down in a crouch because the player wants it (not half-way up from a fall)
    const on = this.on && b.mode === 'walk';
    // Still moving another way (the stick has just changed)? Then the ordinary careful steps have to catch him first, and all this fades in again as he comes round
    if (on) this.moves.lerp(b.balance.vel, STRAFE.follow); else this.moves.copy(b.balance.vel);      // (starts with the speed he HAS. Starting from zero, he took a slide out of a run for calm side steps)
    const want = max(0.1, b.vDes.length()), along = this.moves.dot(b.vDes) / want, astray = max(-along, along - want, sqrt(max(0, this.moves.lengthSq() - along * along)));
    this.sure = clamp(1 - (astray - STRAFE.astray[0]) / STRAFE.astray[1], 0, 1);
    this.going = on ? smooth(along / want * 1.5 - 0.5) : 0;                  // how far he has got up to the speed he wants (0 = setting off, 1 = there)
    this.back = on ? smooth(-b.vDes.dot(b.fwd) / BACK.full) * this.sure : 0;
    const v = abs(b.vDes.dot(b.left)); this.side = on ? min(smooth(v / BACK.full), 1 - smooth(-b.vDes.dot(b.fwd) / BACK.full)) * this.sure : 0;
    if (!this.side) this.quick = null;
    if (this.side) { // the further apart his legs go, the harder each step throws him from foot to foot. So the faster he goes, the more steps he takes, not the wider ones
      this.quick ??= lerp(1, clamp((STRAFE.widest - STRAFE.closest) / (2 * v * now.step), STRAFE.quickest / now.step, 1), this.side); now.step *= this.quick;     // (settled as a foot lands: a step that gets shorter while the foot is in the air does not get there)
      now.strike = lerp(now.strike, STRAFE.strike, this.side); now.h = min(now.h, lerp(now.h, STRAFE.h, this.side));
    }
    g.walk.hurryFrom = on ? STRAFE.hurryFrom : WALK.hurryFrom;
    g.walk.foldTill = lerp(WALK.foldTill, BACK.foldTill, this.back); g.walk.foldHold = lerp(WALK.foldHold, 0, this.back);     // going back, the foot is highest as it passes the other one
    g.walk.yaw = lerp(g.walk.yaw, max(g.walk.yaw, STRAFE.yaw), max(this.back, this.side));
    const k = this.back; if (!k) return;
    now.strike = lerp(now.strike, BACK.strike, k); now.h = min(now.h, lerp(now.h, BACK.h, k));
  }

  // A careful walk loses speed with every step, so ask for more than he wants (going ahead gait.js does the same: `extra` and `gain`)
  ask(v) { if (this.back || this.side) v.addScaledVector(this.g.b.vDes, BACK.extra * this.back + STRAFE.extra * this.side); }

  // Sideways the feet open and close and never pass each other. So the step width is: how far he gets in a step, and what stays between the closed feet
  width() { const { b, now } = this.g; return this.side ? this.side * (abs(b.vDes.dot(b.left)) * now.step + STRAFE.closest) : 0; }

  // Going back the toes hang between him and where the foot goes. They get more room over the floor
  hang(most) { return this.back || this.side ? min(most, BACK.hang * this.back + STRAFE.hang * this.side + most * max(0, 1 - this.back - this.side)) : most; }
  // …and the knee folds further. How far it folds going ahead depends on his speed ahead, and that is below zero here
  fold(loose, slip) { return this.back || this.side ? max(loose, (this.back * BACK.fold + this.side * STRAFE.fold) * clamp((BACK.calm - slip) / 0.2, 0, 1)) : loose; }

  // The ankle has a little damping of its own, and it drags the foot along with the shin: at the back of the swing the shin turns so fast that the toes
  // hung 13° lower than asked, and brushed the floor. So let it damp towards "keeps still in the world" instead of "goes along with the shin"
  freeAnkle(L, q) { if (this.back + this.side > 0) this.g.b.rig.holdWorld(L.foot, q, 0, 0.5); }

  // Toes on the floor in the second half of the swing? Going ahead they have got caught and the foot is pulled up at once. Going back that IS the landing
  // (Pulled up again he floated on for another 0.15 s, came down much too fast, and that is how the staggering began.)
  // The same down in a crouch when he falls back behind the standing foot: that foot has to be down at once. Pulled up it flew to 33 cm, came down a quarter of a second late, and by then he had run away backwards
  landing(L) { return L.s > 0.5 && (this.back + this.side > 0 || this.low && v1.copy(this.g.b.balance.icp).sub(this.g.legs[1 - L.i].ankle).dot(this.g.b.fwd) < CROUCH.fallsBack); }

  // Landed on the toes: only they carry him at first, and the heel comes down softly. `hit` = pitch of the foot when it touched
  toeFirst(L, hit, q) {
    if (!(hit > BACK.from) || !(this.back + this.side > 0)) return false;
    if (L.down >= 1) return true;
    L.down = min(1, L.down + this.g.b.dt * (1 / BACK.heelDown - 1 / this.g.G.footDown));   // (gait.js has counted at its own speed already)
    const k = smooth(L.down);
    q.multiply(q1.setFromAxisAngle(X, hit * (1 - k)));
    for (const c of L.sole) if (c.sz < 0) c.load *= max(0.02, k); else c.p.set(c.sx * SIZE.SOLE.half, -SIZE.ANKLE_H, SIZE.SOLE.toe).applyQuaternion(L.foot.q).add(L.ankle);
    return true;
  }
}
