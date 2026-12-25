// Bots that play every station of the yard, one at a time: node test/level.mjs [station …]
import { RAPIER, Vector3, PHYSICS, snapshot, saveFilm, frozen } from './harness.mjs';
import { Character } from '../src/character.js';
import { makeLevel, buildLevel, tickLevel } from '../src/level.js';
import { Shooter } from '../src/shooter.js';
const P = Math.PI;
export function makeYard(x, z, heading, y = 0) {
  const world = new RAPIER.World({ x: 0, y: -PHYSICS.gravity, z: 0 });
  world.timestep = PHYSICS.dt; world.numSolverIterations = PHYSICS.solverIterations;
  const level = buildLevel(RAPIER, world, makeLevel()); world.step();
  const b = new Character(RAPIER, world, new Vector3(x, y + 0.002, z), heading);
  return { world, level, brain: b, rig: b.rig, gun: new Shooter(RAPIER, world, b), frames: [], boxes: [] };
}
export function play(s, seconds, script, { film, until } = {}) {
  const { brain: b, world, level } = s; let falls = 0, was = b.mode, i = 0, last = -1; const N = seconds * 240, t0 = b.time;
  s.log ??= []; let hand = 0, force = 0; const mg = b.rig.totalMass * PHYSICS.gravity;
  for (; i < N; i++) {
    const t = b.time - t0;
    if (i % 4 === 0) { b.skills.vault.look(); s.gun.update(4 / 240); script(t, b.input, b, s); }
    b.tick(); tickLevel(level, PHYSICS.dt, b.time); world.step();
    if (b.mode === 'fall' && was !== 'fall') { falls++; s.log.push(`fall@${t.toFixed(2)} x${b.pelvis.p.x.toFixed(1)} z${b.pelvis.p.z.toFixed(1)} ${was}${b.gait.running ? 'R' : ''}`); }
    was = b.mode; b.events.length = 0;
    if (frozen(s)) { falls++; s.froze = true; s.log.push(`FROZE@${t.toFixed(2)}`); break; }
    if (b.support.active && (b.mode !== 'fall' || b.skills.fall.phase === 'rise')) { hand++; force += b.support.force.length() / mg; }   // how much the steady hand did
    if (film && t >= film[0] && t < film[0] + film[1] && t - last >= film[1] / film[2] - 1e-6) { last = t; s.frames.push(snapshot(s)); }
    if (until?.(b, s)) break;
  }
  return { falls, time: i / 240, hand: hand / (i + 1), force: force / (i + 1) };
}
// steer toward a point
export const to = (i, b, x, z, v) => { const dx = x - b.pelvis.p.x, dz = z - b.pelvis.p.z, d = Math.hypot(dx, dz) || 1; i.move.set(dx / d * v, 0, dz / d * v); i.heading = Math.atan2(dx, dz); return d; };
export const jumpNear = (b, i, dist) => { const V = b.skills.vault; if (b.mode !== 'walk' && b.mode !== 'stand') return; const o = b.terrain.obstacleAhead(b, 4); if (o && o.dist < dist && !V.pending && !b.gait.leap) i.jump = true; };
const off = (k) => (k % 2 ? 1 : -1) * 0.12 * ((k + 1) >> 1);
export const S = {
  'step 0.9': [0, 2, 0, 16, (k) => (t, i, b) => to(i, b, off(k), 14, 0.9), (b) => b.pelvis.p.z > 11.2],
  'step 1.35': [0, 2, 0, 14, (k) => (t, i, b) => to(i, b, off(k), 14, 1.35), (b) => b.pelvis.p.z > 11.2],
  'step run': [0, 1, 0, 18, (k) => (t, i, b) => to(i, b, off(k), 14, 3.3), (b) => b.pelvis.p.z > 11.2],
  'vault run': [0, 11, 0, 12, (k) => (t, i, b) => { to(i, b, off(k), 27, 3.3); jumpNear(b, i, 2.4 + 0.25 * k); }, (b) => b.pelvis.p.z > 24.5],
  'vault walk': [0, 13.5, 0, 20, (k) => (t, i, b) => { to(i, b, off(k), 27, 1.35); jumpNear(b, i, 0.6 + 0.1 * k); }, (b) => b.pelvis.p.z > 24],
  'duck': [0, 25, 0, 14, (k) => (t, i, b) => { to(i, b, off(k), 34, 1.35); i.crouch = b.pelvis.p.z > 25.4 + 0.1 * k && b.pelvis.p.z < 30.9; }, (b) => b.pelvis.p.z > 32],
  'climb': [-2.2, 34.6, -P / 2, 18, (k) => (t, i, b) => to(i, b, -18, 34.6 + off(k), 1.35), (b) => b.pelvis.p.x < -14.6],
  'climb slow': [-2.2, 34.6, -P / 2, 24, (k) => (t, i, b) => to(i, b, -18, 34.6 + off(k), 0.8), (b) => b.pelvis.p.x < -14.6],
  'climb run': [-1, 34.6, -P / 2, 14, (k) => (t, i, b) => to(i, b, -18, 34.6 + off(k), 3.3), (b) => b.pelvis.p.x < -14.6],
  'brace': [-15, 30, P, 16, (k) => (t, i, b) => to(i, b, -15 + off(k), 18, t > 0.4 * k ? 1.35 : 0), (b) => b.pelvis.p.z < 20.4],
  'tilt': [-15, 19, P, 14, (k) => (t, i, b) => to(i, b, -15 + off(k), 9, 1.35), (b) => b.pelvis.p.z < 11.3],
  'smash': [-15, 9.2, P, 12, (k) => (t, i, b) => to(i, b, -15 + off(k), 0, 1.35), (b) => b.pelvis.p.z < 4.3],
  'smash run': [-15, 12, P, 10, (k) => (t, i, b) => to(i, b, -15 + off(k), 0, 3.3), (b) => b.pelvis.p.z < 4.3],
  'aim': [9, 4.55, 0, 16, () => { let n = 0, tn = 0; return (t, i, b, s) => { i.move.set(0, 0, 0); const T = s.level.targets[Math.floor(t / 1.6) % 5], p = T.body.translation(); i.aim = t > 0.5 ? new Vector3(p.x, T.h, p.z) : null; if (t % 1.6 > 1.0 && t - tn > 0.6) { tn = t; const r = s.gun.fire(); if (r) { n++; s.fired = n; s.hit = s.gun.hits; } } }; }, null],
};
if (process.argv[1].endsWith('level.mjs')) {
  const only = process.argv.slice(2), reps = +(process.env.N ?? 4);
  for (const [n, [x, z, h, sec, mk, until]] of Object.entries(S)) {
    if (only.length && !only.some((o) => n.startsWith(o))) continue;
    let line = '', hand = 0, force = 0, runs = 0;
    for (let k = 0; k < reps; k++) { const s = makeYard(x, z, h); s.brain.support.amount = +(process.env.SUP ?? 0); if (process.env.ROUGH) s.brain.support.roughHand = +process.env.ROUGH; const r = play(s, sec, mk(k), { until }); hand += r.hand; force += r.force; runs++; line += ` | ${until ? (s.froze ? 'FROZE' : r.time < sec - 0.01 ? r.time.toFixed(1) + 's' : 'STUCK') : ''} f${r.falls} ${s.fired ? 'shots ' + s.fired + ' hits ' + s.hit : ''} ${s.log.join(' ')}`; s.world.free(); if (n === 'aim') break; }
    console.log(n.padEnd(11), `hand on ${(hand / runs * 100).toFixed(0)}% of the time, force ${(force / runs * 100).toFixed(0)}% of his weight`, line);
  }
}
