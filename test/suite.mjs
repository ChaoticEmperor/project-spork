import { scenario, go } from './scen.mjs'; import { makeSim, run } from './harness.mjs';
const which = process.argv[2] ?? 'all'; const P = Math.PI;
const push = (s, x, z) => s.brain.push({ x, y: 0, z });
if (/all|walk/.test(which)) {
  for (const v of [0.3, 0.6, 1.0, 1.4, 1.8]) scenario('walk ' + v, 12, (t, i) => go(i, v, 0));
  scenario('turn 90 @1.3', 8, (t, i) => go(i, 1.3, t < 3 ? 0 : P / 2)); scenario('turn 180 @1.3', 8, (t, i) => go(i, 1.3, t < 3 ? 0 : P)); scenario('circle @1.4', 10, (t, i) => go(i, 1.4, t < 2 ? 0 : (t - 2) * 0.9));
  scenario('stop&go @1.4', 12, (t, i) => go(i, t % 3 < 1.9 ? 1.4 : 0, 0)); scenario('spin in place', 6, (t, i) => go(i, 0, t < 1 ? 0 : P));
  scenario('strafe', 8, (t, i) => { i.strafe = true; i.heading = 0; i.move.set(t < 4 ? 0.7 : -0.7, 0, 0); }); scenario('backwards', 7, (t, i) => { i.strafe = true; i.heading = 0; i.move.set(0, 0, -0.8); });
  scenario('push standing', 9, (t, i, s, n) => { go(i, 0, 0); if (n === 240) push(s, 35, 0); if (n === 840) push(s, 0, 40); if (n === 1440) push(s, 0, -35); });
  scenario('push walking', 9, (t, i, s, n) => { go(i, 1.2, 0); if (n === 600) push(s, 30, 0); if (n === 1100) push(s, -30, 0); if (n === 1600) push(s, 0, 30); });
}
if (/all|run/.test(which)) {
  for (const v of [2.4, 3.0, 3.6, 4.5, 5.5]) scenario('run ' + v, 12, (t, i) => go(i, v, 0));
  scenario('turn 90 @3', 8, (t, i) => go(i, 3, t < 3 ? 0 : P / 2)); scenario('turn 180 @3', 9, (t, i) => go(i, 3, t < 3 ? 0 : P)); scenario('circle @3.2', 10, (t, i) => go(i, 3.2, t < 2.5 ? 0 : (t - 2.5) * 0.6));
  scenario('walk-run-walk', 14, (t, i) => go(i, t < 3 ? 1.2 : t < 8 ? 3.4 : 1.2, 0)); scenario('stop&go @3.4', 12, (t, i) => go(i, t % 4 < 2.7 ? 3.4 : 0, 0));
  scenario('push running', 9, (t, i, s, n) => { go(i, 3.2, 0); if (n === 720) push(s, 25, 0); if (n === 1200) push(s, -25, 0); if (n === 1700) push(s, 0, -25); });
}
// A run that ends in mid-air (a fall, "Back to start") once left a flight setting switched on, and the first step on the ground divided by zero.
// Leave the run at many moments, stand him up, and see that he still has a working body.
if (/all|freeze/.test(which)) {
  let bad = 0, n = 0;
  for (let k = 0; k < 16; k++) {
    const s = makeSim(); run(s, 2.5 + k * 0.023, { onTick: (t, s) => go(s.brain.input, 3.3, 0) });
    if (k % 2) { s.brain.skills.fall.start(); run(s, 7, { onTick: (t, s) => go(s.brain.input, 0, 0) }); }
    else { const b = s.brain; for (const p of s.rig.parts) { p.body.setTranslation({ x: p.at[0], y: p.at[1] + 0.003, z: p.at[2] }, true); p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); } b.revive(0); run(s, 1, { onTick: (t, s) => go(s.brain.input, 0, 0) }); }
    n++; if (!s.rig.parts.every((p) => p.body.isEnabled() && Number.isFinite(p.torque.x + p.p.y))) bad++;
  }
  console.log((bad ? 'FAIL' : 'ok  ') + ' no freeze after leaving a run'.padEnd(24) + ` ${n - bad}/${n}`); if (bad) process.exitCode = 1;
}
if (/all|crouch/.test(which)) {
  scenario('crouch idle', 5, (t, i) => { go(i, 0, 0); i.crouch = t > 1 && t < 4; }); for (const v of [0.5, 0.9]) scenario('crouch walk ' + v, 9, (t, i) => { go(i, v, 0); i.crouch = t > 2 && t < 7; });
}
