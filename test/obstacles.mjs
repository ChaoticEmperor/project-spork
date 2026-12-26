// The yard's obstacles, each from many slightly different starts and speeds.
//   node test/obstacles.mjs [station,station | all] [runs] [first seed]        V=1 lists every fall
// ROUGH / SLOPE = strength of the steady hand on broken ground / on ramps (default: what the game uses)
import { makeYard, play, to, jumpNear } from './level.mjs';
const P = Math.PI;
const off = (k) => (k % 2 ? 1 : -1) * 0.07 * ((k % 16 + 1) >> 1);     // a little left or right of the middle (m)
const mix = (k) => (k * 0.618034) % 1;                                  // spreads evenly over 0..1
const pick = (k, list) => list[k % list.length];
// [x, z, heading, seconds, k → script, done when, k → shift of the start [x, z, height]]
export const STATIONS = {
  bagwalk: [-15, 30, P, 14, (k) => (t, i, b) => to(i, b, -15 + off(k), 16, t > 2.8 * mix(k) ? 1.4 : 0), (b) => b.pelvis.p.z < 20.4],
  bagrun: [-15, 33, P, 12, (k) => (t, i, b) => to(i, b, -15 + off(k), 16, t > 2.8 * mix(k) ? 4.8 : 0), (b) => b.pelvis.p.z < 19.6],
  kerb: [8, 0, P, 9, (k) => (t, i, b) => to(i, b, 8 + 20 * off(k), -14, 4.8), (b) => b.pelvis.p.z < -9.6, (k) => [0, mix(k) * 1.5]],
  kerbwalk: [8, -5, P, 10, (k) => (t, i, b) => to(i, b, 8 + 10 * off(k), -14, 1.4), (b) => b.pelvis.p.z < -9.6, (k) => [0, mix(k) * 0.8]],
  stairs: [-1, 34.6, -P / 2, 18, (k) => (t, i, b) => to(i, b, -19, 34.6 + off(k), 4.8), (b) => b.pelvis.p.x < -15, (k) => [mix(k) * 1.5, 0]],
  stairswalk: [-1.5, 34.6, -P / 2, 18, (k) => (t, i, b) => to(i, b, -19, 34.6 + off(k), 1.4), (b) => b.pelvis.p.x < -15, (k) => [mix(k) * 0.8, 0]],
  up: [-2.6, 34.6, -P / 2, 13, (k) => (t, i, b) => to(i, b, -20, 34.6 + off(k), pick(k, [1.4, 1, 1.4, 4.8])), (b) => b.pelvis.p.x < -7.6, (k) => [mix(k) * 1.2, 0]],
  down: [-8.3, 34.6, P / 2, 14, (k) => (t, i, b) => to(i, b, 2, 34.6 + off(k), pick(k, [1.4, 1, 1.4, 3.3])), (b) => b.pelvis.p.x > -3.2, (k) => [-mix(k) * 0.9, 0, 0.9]],
  rampup: [-18.5, 34.6, P / 2, 18, (k) => (t, i, b) => to(i, b, 2, 34.6 + off(k), 4.8), (b) => b.pelvis.p.x > -3.4, (k) => [-mix(k) * 1.5, 0]],
  rampwalk: [-17, 34.6, P / 2, 18, (k) => (t, i, b) => to(i, b, 2, 34.6 + off(k), 1.4), (b) => b.pelvis.p.x > -3.4, (k) => [-mix(k) * 0.8, 0]],
  rampdown: [-7.6, 34.6, -P / 2, 10, (k) => (t, i, b) => to(i, b, -20, 34.6 + off(k), pick(k, [1.4, 4.8])), (b) => b.pelvis.p.x < -15, (k) => [-mix(k) * 0.9, 0, 0.9]],
  rampfoot: [-17, 34.6, P / 2, 11, (k) => (t, i, b) => to(i, b, 2, 34.6 + off(k), pick(k, [1.4, 4.8])), (b) => b.pelvis.p.x > -9, (k) => [-mix(k) * 1.5, 0]],
  vault: [0, 11, 0, 12, (k) => (t, i, b) => { to(i, b, off(k), 27, k % 2 ? 4.8 : 3.3); jumpNear(b, i, 2.0 + 1.6 * mix(k)); }, (b) => b.pelvis.p.z > 24.5, (k) => [0, mix(k * 3)]],
  bars: [0, 1, 0, 14, (k) => (t, i, b) => to(i, b, off(k), 16, 4.8), (b) => b.pelvis.p.z > 11.2, (k) => [0, mix(k)]],
  tiles: [-15, 20.5, P, 9, (k) => (t, i, b) => to(i, b, -15 + off(k), 6, 4.8), (b) => b.pelvis.p.z < 11.3, (k) => [0, mix(k)]],
};
// one run → fell (when, first time), falls (he gets up and goes on), stuck (did not get there in time), hand (share of the time) and force (share of his weight) of the steady hand
export function playStation([x, z, heading, seconds, script, until, shift], k) {
  const [dx, dz, y] = shift?.(k) ?? [0, 0], s = makeYard(x + dx, z + dz, heading, y);
  if (process.env.ROUGH) s.brain.support.roughHand = +process.env.ROUGH; if (process.env.SLOPE) s.brain.support.slopeHand = +process.env.SLOPE;
  const r = play(s, seconds, script(k), { until }); s.world.free();
  return { fell: r.falls ? +s.log[0].match(/@([\d.]+)/)[1] : null, falls: r.falls, froze: !!s.froze, stuck: !!until && !s.froze && r.time > seconds - 0.01, time: r.time, hand: r.hand, force: r.force, log: s.log.join(' ') };
}
if (process.argv[1].endsWith('obstacles.mjs')) {
  const [,, which = 'all', runs = 12, from = 0] = process.argv;
  for (const name of which === 'all' ? Object.keys(STATIONS) : which.split(',')) {
    const r = Array.from({ length: +runs }, (_, k) => playStation(STATIONS[name], +from + k)), n = (f) => r.filter(f).length, mean = (k) => r.reduce((s, x) => s + x[k], 0) / r.length;
    console.log(name.padEnd(11), `fell in ${n((x) => x.fell !== null)}/${runs}`.padEnd(14), `froze ${n((x) => x.froze)}  stuck ${n((x) => x.stuck)}  time ${mean('time').toFixed(1)} s  steady hand on ${(mean('hand') * 100).toFixed(0)}% of the time, force ${(mean('force') * 100).toFixed(0)}% of his weight`);
    if (process.env.V) r.forEach((x, k) => x.log && console.log('   ', +from + k, x.log));
  }
}
