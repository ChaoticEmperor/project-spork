// ─────────────────────────────────────────────────────────────────────────────
// level.js — the yard: a list of boxes, plus the few lines that turn the list into Rapier bodies.
// No Three.js in here; view.js draws whatever this file describes, so what you see is what you hit.
//
// Colours: a = coral court, b = sand, c = teal, d = cream, e = mustard, k = ink
// ─────────────────────────────────────────────────────────────────────────────
import { Quaternion, Vector3 } from 'three';
import { GROUPS } from './config.js';

const deg = Math.PI / 180;
const box = (x, y, z, w, h, d, color, extra = {}) => ({ p: [x, y, z], s: [w, h, d], color, ...extra });
const on = (x, z, w, h, d, color, extra) => box(x, h / 2, z, w, h, d, color, extra); // standing on the floor

export function makeLevel() {
  const solids = [], props = [], swings = [], targets = [], signs = [], stations = [];
  const station = (name, x, z, w = 4, d = 1.2) => stations.push({ name, x, z, w, d, done: false });
  const sign = (text, x, z, size = 1, turn = 0, color = 'd') => signs.push({ text, x, z, size, turn, color });

  // 1 ─ stepping bars
  sign('STEP', 0, 3.3);
  [0.10, 0.14, 0.18, 0.22, 0.26].forEach((h, i) => solids.push(on(0, 5.2 + i * 1.15, 3.2, h, 0.14, i % 2 ? 'd' : 'c')));
  station('Stepping bars', 0, 10.8);

  // 2 ─ vault walls
  sign('VAULT', 0, 12.6);
  solids.push(on(0, 16, 3.4, 0.72, 0.34, 'c'), on(0, 22, 3.4, 0.90, 0.34, 'd'));
  station('Vault walls', 0, 23.4);

  // 3 ─ duck under the beams
  sign('DUCK', 0, 25.2);
  for (let i = 0; i < 3; i++) {
    const z = 27.4 + i * 1.3;
    solids.push(box(0, 1.56, z, 3.6, 0.16, 0.16, 'e'), on(-1.72, z, 0.12, 1.48, 0.12, 'k'), on(1.72, z, 0.12, 1.48, 0.12, 'k'));
  }
  station('Beams', 0, 31.2);

  // 4 ─ stairs, deck and ramp, turning the corner
  sign('CLIMB', -2.6, 34.6, 1, -90);
  const n = 6, rise = 0.15, run = 0.40, x0 = -4.4;
  for (let i = 0; i < n; i++) solids.push(on(x0 - (i + 0.5) * run, 34.6, run, rise * (i + 1), 2.8, i % 2 ? 'd' : 'c'));
  const top = rise * n, deckX = x0 - n * run - 1.3;
  solids.push(on(deckX, 34.6, 2.6, top, 2.8, 'd'));
  const len = 4.4, ang = Math.asin(top / len), rx = deckX - 1.3 - Math.cos(ang) * len / 2;
  solids.push({ p: [rx + Math.sin(ang) * 0.1, top / 2 - Math.cos(ang) * 0.1, 34.6], s: [len, 0.2, 2.8], color: 'c', q: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), ang).toArray() });
  station('Stairs and ramp', deckX - 6.6, 34.6, 1.2, 3.4);

  // 5 ─ swinging bags on the way back
  const bx = -15;
  sign('BRACE', bx, 30.6, 1, 180);
  for (let i = 0; i < 3; i++) swings.push({ p: [bx, 3.6, 27.6 - i * 2.7], len: 2.25, r: 0.30, h: 0.9, m: 11, phase: i * 1.7, amp: 0.8 });
  for (let i = 0; i < 3; i++) { const z = 27.6 - i * 2.7; solids.push(on(bx - 2.6, z, 0.14, 3.7, 0.14, 'k'), on(bx + 2.6, z, 0.14, 3.7, 0.14, 'k'), box(bx, 3.72, z, 5.34, 0.14, 0.14, 'k')); }
  station('Swinging bags', bx, 20.6);

  // 6 ─ uneven tiles
  sign('TILT', bx, 19.0, 1, 180);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 9; r++) for (let c = 0; c < 6; c++) {
    const edge = r === 0 || r === 8, h = edge ? 0.05 : 0.05 + rnd() * 0.13;
    solids.push(on(bx - 1.5 + c * 0.6, 17.2 - r * 0.6, 0.6, h, 0.6, ['b', 'd', 'c'][Math.floor(rnd() * 3)]));
  }
  station('Uneven tiles', bx, 11.4);

  // 7 ─ plough through a crate wall
  sign('SMASH', bx, 9.6, 1, 180);
  for (let y = 0; y < 4; y++) for (let c = 0; c < 5 - (y > 2 ? 1 : 0); c++) props.push({ p: [bx - 1.05 + c * 0.52 + (y > 2 ? 0.26 : 0), 0.25 + y * 0.5, 6.4], s: [0.48, 0.48, 0.48], m: 1.6, color: ['e', 'd', 'b'][(y + c) % 3] });
  station('Crate wall', bx, 4.4);

  // 8 ─ shooting range
  sign('AIM', 9, 3.4);
  solids.push(on(9, 5.2, 4.2, 0.92, 0.3, 'd'));
  for (let i = 0; i < 5; i++) targets.push({ p: [6.4 + i * 1.3, 0, 13 + (i % 2) * 2.4], h: 1.25 + (i % 3) * 0.2 });
  for (let i = 0; i < 6; i++) props.push({ p: [7.6 + i * 0.55, 1.03 + 0.14, 10.2], s: [0.18, 0.28, 0.18], m: 0.6, color: i % 2 ? 'c' : 'e' });
  solids.push(on(9, 10.2, 3.6, 1.03, 0.4, 'b'));

  // 9 ─ a padded bar that never stops turning: jump it, or get swept off your feet
  const sweepers = [{ p: [-7.4, 0, 11], len: 2.4, h: 0.34, thick: 0.13, speed: 1.0 }];
  sign('SWEEP', -3.9, 11, 0.9, -90);
  station('Sweeper', -10.9, 11, 1.0, 4.4);

  // odds and ends around the start: things to bump into
  props.push({ p: [4.2, 0.3, -2.5], s: [0.6, 0.6, 0.6], m: 9, color: 'e' }, { p: [4.9, 0.3, -2.1], s: [0.6, 0.6, 0.6], m: 9, color: 'c' }, { p: [4.5, 0.85, -2.3], s: [0.5, 0.5, 0.5], m: 5, color: 'd' });
  props.push({ p: [-4.4, 0.45, -2.6], r: 0.45, m: 6, color: 'd' });

  // low kerb around the yard
  const X0 = -21, X1 = 15, Z0 = -8, Z1 = 40;
  solids.push(on((X0 + X1) / 2, Z0, X1 - X0 + 0.4, 0.3, 0.4, 'd', { kerb: 1 }), on((X0 + X1) / 2, Z1, X1 - X0 + 0.4, 0.3, 0.4, 'd', { kerb: 1 }), on(X0, (Z0 + Z1) / 2, 0.4, 0.3, Z1 - Z0, 'd', { kerb: 1 }), on(X1, (Z0 + Z1) / 2, 0.4, 0.3, Z1 - Z0, 'd', { kerb: 1 }));

  return { solids, props, swings, sweepers, targets, signs, stations, bounds: { X0, X1, Z0, Z1 }, start: [0, 0, 0], partner: [-1.6, 0, 2.6] };
}

// The ground is an endless plane, not a big flat box. Against a box this wide Rapier now and then works out a contact point 10 m deep under a
// rounded foot that stands quite still, and kicks the whole body up at 1 to 2 m/s. That happened in every fifth run of 8 s.
export function addFloor(R, world) {
  return world.createCollider(new R.ColliderDesc(new R.HalfSpace({ x: 0, y: 1, z: 0 })).setFriction(1).setCollisionGroups(GROUPS.world));
}

// ── physics for all of the above ─────────────────────────────────────────────
export function buildLevel(RAPIER, world, level) {
  const R = RAPIER, q = (a) => (a ? { x: a[0], y: a[1], z: a[2], w: a[3] } : { x: 0, y: 0, z: 0, w: 1 });
  addFloor(R, world);
  for (const s of level.solids) {
    s.collider = world.createCollider(R.ColliderDesc.cuboid(s.s[0] / 2, s.s[1] / 2, s.s[2] / 2).setTranslation(...s.p).setRotation(q(s.q)).setFriction(1).setCollisionGroups(GROUPS.world));
  }
  for (const s of level.props) {
    s.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...s.p).setLinearDamping(0.1).setAngularDamping(0.4));
    const shape = s.r ? R.ColliderDesc.ball(s.r) : R.ColliderDesc.cuboid(s.s[0] / 2, s.s[1] / 2, s.s[2] / 2);
    s.collider = world.createCollider(shape.setMass(s.m).setFriction(0.7).setRestitution(s.r ? 0.5 : 0.05).setCollisionGroups(GROUPS.prop), s.body);
  }
  for (const s of level.swings) {
    const a = Math.sin(s.phase) * s.amp, [x, y, z] = s.p;
    s.anchor = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z));
    s.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x + Math.sin(a) * s.len, y - Math.cos(a) * s.len, z).setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), a)).setCanSleep(false));
    s.collider = world.createCollider(R.ColliderDesc.capsule(s.h / 2 - s.r + 0.15, s.r).setMass(s.m).setFriction(0.4).setCollisionGroups(GROUPS.bag), s.body);
    world.createImpulseJoint(R.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: s.len, z: 0 }, { x: 0, y: 0, z: 1 }), s.anchor, s.body, true);
    s.w0 = Math.sqrt(9.81 / s.len);
  }
  for (const s of level.sweepers) { // moved by the engine, not by forces: it always wins
    s.body = world.createRigidBody(R.RigidBodyDesc.kinematicVelocityBased().setTranslation(...s.p));
    s.body.setAngvel({ x: 0, y: s.speed, z: 0 }, true);
    world.createCollider(R.ColliderDesc.cuboid(s.len, s.thick / 2, s.thick / 2).setTranslation(0, s.h, 0).setFriction(0.3).setCollisionGroups(GROUPS.bag), s.body);
    world.createCollider(R.ColliderDesc.cylinder(0.45, 0.16).setTranslation(0, 0.45, 0).setFriction(0.3).setCollisionGroups(GROUPS.bag), s.body);
  }
  for (const t of level.targets) { // a hinged plate: a hit knocks it over, a weak spring brings it back
    const [x, , z] = t.p;
    t.base = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, t.h - 0.42, z));
    t.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, t.h, z).setAngularDamping(1.5));
    t.collider = world.createCollider(R.ColliderDesc.cuboid(0.26, 0.34, 0.03).setMass(2.5).setCollisionGroups(GROUPS.prop), t.body);
    t.joint = world.createImpulseJoint(R.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: -0.42, z: 0 }, { x: 1, y: 0, z: 0 }), t.base, t.body, true);
    t.joint.setLimits(0, 1.45); t.joint.configureMotorModel(R.MotorModel.ForceBased);
    t.joint.configureMotorPosition(0, 60, 6); t.down = 0; t.hits = 0;
    t.body.userData = { target: t }; t.collider.target = t;
  }
  return level;
}

// Keep the bags swinging (a tiny push at the pivot) and let knocked-over targets rise again
export function tickLevel(level, dt, time) {
  for (const s of level.swings) {
    const w = s.body.angvel().z, q = s.body.rotation(), a = 2 * Math.atan2(q.z, q.w), E = 0.5 * w * w + s.w0 * s.w0 * (1 - Math.cos(a)), E0 = s.w0 * s.w0 * (1 - Math.cos(s.amp));
    const m = s.m * s.len * s.len;
    s.body.resetTorques(false); s.body.addTorque({ x: 0, y: 0, z: Math.max(-60, Math.min(60, m * 0.9 * (E0 - E) * Math.sign(w || 1))) }, true);
  }
  for (const t of level.targets) if (t.down > 0) { t.down -= dt; if (t.down <= 0) t.joint.configureMotorPosition(0, 60, 6); }
}

export function hitTarget(t) { t.down = 3; t.hits++; t.joint.configureMotorPosition(1.45, 25, 3); }
