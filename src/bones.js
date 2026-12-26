// ─────────────────────────────────────────────────────────────────────────────
// bones.js — the 62 bones that carry the smooth body, worked out from the physics parts once per picture.
//
// The physics body has a few stiff parts. A person bends in many more places, so the bones in between are
// COMPUTED here: half a bend in the neck, a third of a palm turn in the forearm, a collarbone that lifts with the arm,
// fingers that close. There is no animation in here and no recorded pose, and the physics never reads any of it.
//
// How a bone is stored: as its CHANGE since he stood still. "q, p" means: a point x of the standing body is now at q·x + p.
//
// To feed it (all optional, see `Bones.update`):
//   close  one number per hand, 0 = flat open hand, 1 = fist, or five numbers [index, middle, ring, pinky, thumb]
//   gaze   a point in the world he looks at
//   wrist  nothing to do: as soon as the rig has parts called handL and handR (or clavicleL, clavicleR), they are used
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3, Quaternion, Matrix4 } from 'three';
import { BONES as B } from './config.js';
import { clamp, lerp, smooth, max, min, sin, cos, acos, asin, atan2, exp, X } from './util.js';

const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), twist = new Quaternion(), m1 = new Matrix4();
const change = () => ({ q: new Quaternion(), p: new Vector3() });
const Z = new Vector3(0, 0, 1);
const follow = (dt, speed) => 1 - exp(-dt * speed);      // share of the way to go in this picture, the same at any frame rate

// out = first turn by `turn` around the point `at` of the standing body, then do what `base` does
function about(out, base, at, turn) {
  v3.copy(at).applyQuaternion(turn).negate().add(at).applyQuaternion(base.q);
  out.p.copy(base.p).add(v3); out.q.copy(base.q).multiply(turn); return out;
}
// half the angle that a rotation spins around the length of a hanging arm (y)
const wrapHalf = (h) => h - Math.PI * Math.round(h / Math.PI), halfSpin = (q) => wrapHalf(atan2(q.y, q.w));
const spun = (half, share) => twist.set(0, sin(half * share), 0, cos(half * share));

export class Bones {
  /** list = SKIN.bones (name, resting place, hinge of each bone), rig = the physics body */
  constructor(list, rig) {
    this.list = list; this.rig = rig; this.matrices = list.map(() => new Matrix4()); this.index = {}; this.bone = {};
    list.forEach((b, i) => { this.index[b.name] = i; this.bone[b.name] = { ...change(), at: new Vector3(...b.at), hinge: b.hinge && new Vector3(...b.hinge), splay: b.splay ?? 0 }; });
    this.part = rig.parts.map(change);                  // the physics parts, as changes too
    this.wind = 0; this.phase = 0; this.look = new Vector3();
    this.sides = ['L', 'R'].map((S, i) => {
      const s = S === 'L' ? '_l' : '_r', b = (n) => this.bone[n + s], n = rig.byName;
      return {
        S, k: i ? -1 : 1, collar: n['clavicle' + S], arm: n['upperArm' + S], fore: n['forearm' + S], hand: n['hand' + S],
        clavicle: b('clavicle'), upper: [0, 1, 2].map((j) => this.bone[`upperarm${s}_${j}`]), lower: [0, 1, 2, 3].map((j) => this.bone[`lowerarm${s}_${j}`]), palm: b('hand'),
        upperIndex: [0, 1, 2].map((j) => this.index[`upperarm${s}_${j}`]),
        fingers: FINGERS.map((f) => ['01', '02', '03'].map((j) => this.bone[`${f}_${j}${s}`])), close: FINGERS.map(() => B.hand.rest),
        thigh: n['thigh' + S], shin: n['shin' + S], foot: n['foot' + S], drawnThigh: b('thigh'), drawnShin: b('calf'), drawnFoot: b('foot'), toes: b('ball'), weight: 0, half: 0,
      };
    });
    this.joint = Object.fromEntries(rig.parts.filter((p) => p.joint).map((p) => [p.name, new Vector3(...p.joint)]));
    this.length = this.sides.map((A) => new Vector3().copy(A.lower[0].at).sub(A.upper[0].at));     // shoulder → elbow, standing
  }

  /**
   * at  = where each physics part is drawn now: [{ position, quaternion }], in the order of rig.parts
   * now = { effort: 0..1, close: { L, R }, gaze: Vector3 or null, feet: { L: { down, floor }, R } }
   *       down = the sole touches, floor = how the floor under it is tilted (nose down is +)
   */
  update(dt, at, now) {
    const { part, bone, rig } = this, n = rig.byName, P = (p) => part[p.i];
    rig.parts.forEach((p, i) => { const c = part[i]; c.q.copy(at[i].quaternion); c.p.copy(p.at0).applyQuaternion(c.q).negate().add(at[i].position); });
    const put = (b, c) => { b.q.copy(c.q); b.p.copy(c.p); };
    // a bone half-way between two parts that share a joint
    const between = (b, a, c, joint) => {
      b.q.copy(a.q).slerp(c.q, 0.5);
      b.p.copy(joint).applyQuaternion(a.q).add(a.p).add(v1.copy(joint).applyQuaternion(c.q).add(c.p)).multiplyScalar(0.5).sub(v1.copy(joint).applyQuaternion(b.q));
    };

    // ── spine, neck, head ──
    const pelvis = P(n.pelvis), belly = P(n.abdomen), chest = P(n.chest), head = P(n.head), J = this.joint;
    put(bone.pelvis, pelvis); between(bone.spine_01, pelvis, belly, J.abdomen); between(bone.spine_02, belly, chest, J.chest); put(bone.spine_03, chest);
    this.#gaze(dt, head, now.gaze); between(bone.neck_01, chest, bone.head, J.head);

    // ── breathing: slow and flat at rest, deep and fast after a run ──
    const effort = now.effort ?? 0, W = B.breath;
    this.wind += (effort - this.wind) * follow(dt, 1 / (effort > this.wind ? W.tire : W.rest));
    this.phase = (this.phase + dt * lerp(W.slow, W.fast, this.wind)) % (2 * Math.PI);
    const air = 0.5 - 0.5 * cos(this.phase), grow = air * lerp(W.small, W.big, this.wind), lift = air * W.lift * lerp(0.4, 1, this.wind);

    for (const A of this.sides) { this.#arm(dt, A, chest, lift, now.wrist?.[A.S]); this.#fingers(dt, A, now.close?.[A.S]); this.#leg(dt, A, now.feet?.[A.S]); }

    this.list.forEach((b, i) => { const c = bone[b.name]; this.matrices[i].makeRotationFromQuaternion(c.q).setPosition(c.p); });
    this.sides.forEach((A, i) => { for (let j = 0; j < 3; j++) this.#stretch(this.matrices[A.upperIndex[j]], A.upper[j], this.length[i], A.long); });
    this.#swell('spine_03', grow); this.#swell('spine_02', grow * 0.5);
  }

  // The physical head needs a moment to turn. The drawn one is a little ahead of it and waits there, as eyes would.
  #gaze(dt, head, goal) {
    const joint = this.joint.head, G = B.gaze, turn = v2.set(0, 0, 0);
    if (goal) {
      const ahead = v1.copy(Z).applyQuaternion(head.q), to = v3.copy(goal).sub(turn.copy(this.rig.byName.head.at0).applyQuaternion(head.q).add(head.p)); turn.set(0, 0, 0);
      if (to.lengthSq() > 0.16) { to.normalize(); const a = acos(clamp(ahead.dot(to), -1, 1)); if (a > 1e-3 && a < 1.7) turn.copy(ahead).cross(to).setLength(min(a, G.max)); }
    }
    const a = this.look.lerp(turn, follow(dt, G.speed)).length();
    // `look` is a turn in the world. Seen from the head it is the same turn around another axis
    q1.identity(); if (a > 1e-4) q1.setFromAxisAngle(v1.copy(this.look).divideScalar(a).applyQuaternion(q2.copy(head.q).conjugate()), a);
    about(this.bone.head, head, joint, q1);
  }

  // turned: how far the drawn hand is bent outwards at the wrist (rad), when an action asks for it
  #arm(dt, A, chest, breath, turned = 0) {
    const { part } = this, arm = part[A.arm.i], fore = part[A.fore.i], S = B.shoulder;
    // collarbone: a real one if the rig has it, otherwise it lifts a little once the arm is up
    const base = A.collar ? part[A.collar.i] : chest;
    const rel = q2.copy(base.q).conjugate().multiply(arm.q), high = acos(clamp(1 - 2 * (rel.x * rel.x + rel.z * rel.z), -1, 1));
    let half = halfSpin(rel);
    // How much is the arm twisted? For a hanging arm: compared with one that swung up from the side of the leg. For a raised arm: compared with
    // the arm stretched out sideways, the pose the shoulder was drawn in. That keeps its shape, and "straight up" is no special case.
    const up = smooth((high - S.turn[0]) / (S.turn[1] - S.turn[0]));
    if (up > 0) {
      const way = v1.set(0, -1, 0).applyQuaternion(rel), side = v2.set(A.k, 0, 0);
      q1.setFromUnitVectors(side, way).multiply(twist.setFromAxisAngle(Z, A.k * Math.PI / 2)).conjugate().multiply(rel);
      half += wrapHalf(halfSpin(q1) - half) * up;
    }
    half = A.half = wrapHalf(A.half + wrapHalf(half - A.half) * follow(dt, S.speed));      // (an arm across the face could be read either way: change over softly)
    about(A.clavicle, base, A.clavicle.at, q1.setFromAxisAngle(Z, A.k * ((A.collar ? 0 : clamp((high - S.from) * S.share, 0, S.max)) + breath)));

    // Upper arm: from the drawn shoulder to the PHYSICAL elbow, so hands stay exactly where the physics has them.
    // The shoulder end only swings; the twist comes in along the arm. Half a turn could be meant to the left or
    // to the right, so close to that the whole arm takes it, and nothing can flip.
    const from = A.clavicle.p, shoulder = v2.copy(A.upper[0].at).applyQuaternion(A.clavicle.q).add(from), elbow = v1.copy(A.lower[0].at).applyQuaternion(arm.q).add(arm.p);
    const line = elbow.sub(shoulder), long = line.length(), rest = this.length[A.k > 0 ? 0 : 1]; line.divideScalar(long); A.long = long / rest.length();
    const loose = smooth((Math.PI / 2 - Math.abs(half)) / 0.5);
    A.upper.forEach((b, i) => {
      b.q.copy(arm.q).multiply(spun(half, (i / 2 - 1) * loose));
      const now = v3.copy(rest).normalize().applyQuaternion(b.q); b.q.premultiply(q1.setFromUnitVectors(now, line));
      b.p.copy(shoulder).sub(v3.copy(b.at).applyQuaternion(b.q));
    });

    // forearm: a turned palm twists it bit by bit from elbow to wrist
    if (!A.hand) { for (const b of A.lower) { b.q.copy(fore.q); b.p.copy(fore.p); } A.wrist = (A.wrist ?? 0) + (turned - (A.wrist ?? 0)) * follow(dt, B.hand.speed); about(A.palm, fore, A.palm.at, q1.setFromAxisAngle(Z, A.k * A.wrist)); return; }
    const hand = part[A.hand.i], palm = halfSpin(q2.copy(fore.q).conjugate().multiply(hand.q)), wrist = this.joint['hand' + A.S];
    A.lower.forEach((b, i) => about(b, fore, wrist, spun(palm, i / 3)));
    A.palm.q.copy(hand.q); A.palm.p.copy(hand.p);
  }

  #fingers(dt, A, close = B.hand.rest) {
    const k = follow(dt, B.hand.speed);
    A.fingers.forEach((joints, f) => {
      const F = B.fingers[FINGERS[f]], want = Array.isArray(close) ? close[f] : close;
      A.close[f] += (want - A.close[f]) * k;
      const c0 = A.close[f], c = clamp(c0 + (F.loose + A.k * B.uneven / 2) * 4 * c0 * (1 - c0), 0, 1);   // uneven when loose, all the same when flat open or a fist
      let base = A.palm;
      joints.forEach((b, j) => {
        q1.setFromAxisAngle(b.hinge, F.bend[j] * c);
        if (!j && b.splay) q1.multiply(q2.setFromAxisAngle(X, b.splay * c));   // spread fingers come together as they close
        about(b, base, b.at, q1); base = b;
      });
    });
  }

  // The physics foot is one stiff board that tips over its front edge. A person rolls over the ball and leaves the toes on the floor.
  #leg(dt, A, state) {
    const { part } = this, T = B.toes, foot = part[A.foot.i], copy = (b, c) => { b.q.copy(c.q); b.p.copy(c.p); };
    copy(A.drawnThigh, part[A.thigh.i]); copy(A.drawnShin, part[A.shin.i]);
    A.weight += ((state?.down ? 1 : 0) - A.weight) * follow(dt, T.speed);
    const heel = clamp(-asin(clamp(v1.copy(Z).applyQuaternion(foot.q).y, -1, 1)) - (state?.floor ?? 0), 0, 1) * A.weight;
    const ball = (T.edge - T.ball) * sin(heel), tip = min(T.tip, ball / T.ball);        // height of the ball above the floor, and how much further the foot has to tip to bring it down
    about(A.drawnFoot, foot, this.joint['foot' + A.S], q1.setFromAxisAngle(X, tip));
    const flat = asin(clamp((ball - T.ball * tip) / T.long, 0, 1));                     // what is left of that height: the toes point down by this much to reach the floor
    about(A.toes, A.drawnFoot, A.toes.at, q1.setFromAxisAngle(X, -max(0, heel + tip - flat)));
  }

  // make a limb longer or shorter along its own line, starting at its joint
  #stretch(m, b, rest, long) {
    const e = m.elements, u = v1.copy(rest).normalize(), k = long - 1, d = v2.copy(u).applyQuaternion(b.q);
    const shift = k * u.dot(b.at);
    for (let c = 0; c < 3; c++) { const s = k * u.getComponent(c); e[c * 4] += s * d.x; e[c * 4 + 1] += s * d.y; e[c * 4 + 2] += s * d.z; }
    e[12] -= shift * d.x; e[13] -= shift * d.y; e[14] -= shift * d.z;
  }

  // the chest gets deeper, and half as much wider, around its own middle
  #swell(name, g) {
    const m = this.matrices[this.index[name]], c = this.rig.byName.chest.at0;
    m.multiply(m1.makeScale(1 + g / 2, 1, 1 + g).setPosition(-c.x * g / 2, 0, -c.z * g));
  }
}
