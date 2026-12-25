// How well does he stop and set off? Starts at random moments, lets go at random moments.
//   node test/stop.mjs [runs] [first seed] ['{"RUN.stopLean":0.03}']
// "last lift" = when a foot leaves the floor for the last time: extra steps after he has stopped show up here. hip = how low he gets
import { makeSim, run, fallen } from './harness.mjs'; import { random } from './situations.mjs'; import { go } from './scen.mjs';
import * as C from '../src/config.js';
const n = +(process.argv[2] ?? 24), from = +(process.argv[3] ?? 0);
for (const [k, x] of Object.entries(JSON.parse(process.argv[4] ?? '{}'))) { const p = k.split('.'); let o = C[p[0]]; for (const q of p.slice(1, -1)) o = o[q]; o[p.at(-1)] = x; }
const show = (a, worst = 0.85) => { a.sort((x, y) => x - y); return a.length ? `${a[a.length >> 1].toFixed(2)} (${a[Math.min(a.length - 1, Math.floor(a.length * worst))].toFixed(2)})` : '-'; };

console.log('middle value (and the one in seven that is worse)');
for (const v of [1.35, 3.3, 4.8]) {
  const S = { t: [], d: [], still: [], last: [], hip: [] }, G = { lift: [], one: [], most: [] }; let falls = 0;
  for (let k = from; k < from + n; k++) {
    const r = random(k * 7919 + 1), sim = makeSim(), b = sim.brain; run(sim, 1 + r() * 3);
    let t0 = b.time, lift = 4, one = 4, most = 4, down = false;
    run(sim, (v > 4 ? 5 : 3.5) + r(), { onTick: (t) => {
      t -= t0; go(b.input, v > 4 && t < 1.2 ? 3.3 : v, 0); const q = b.balance.vel.z;
      if (lift === 4 && b.gait.legs.some((L) => L.state === 'swing')) lift = t;
      if (one === 4 && q > 1) one = t; if (most === 4 && q > 0.8 * v) most = t; down ||= fallen(sim);
    } });
    t0 = b.time; const z = b.balance.com.z, was = b.gait.legs.map((L) => L.state); let end = 3, far = 0, still = 0, last = 0, hip = 9;
    run(sim, 3, { onTick: (t) => {
      t -= t0; go(b.input, 0, 0); const q = Math.hypot(b.balance.vel.x, b.balance.vel.z);
      if (end === 3 && q < 0.2) { end = t; far = b.balance.com.z - z; } if (q > 0.2) still = t; hip = Math.min(hip, b.pelvisY);
      b.gait.legs.forEach((L, i) => { if (was[i] !== 'swing' && L.state === 'swing') last = t; was[i] = L.state; }); down ||= fallen(sim);
    } });
    if (down) falls++; else { S.t.push(end); S.d.push(far); S.still.push(still); S.last.push(last); S.hip.push(hip); G.lift.push(lift); G.one.push(one); G.most.push(most); }
    sim.world.free();
  }
  console.log(`${v} m/s  fell ${falls}/${n} | stops in ${show(S.t)} s ${show(S.d)} m, still after ${show(S.still)} s, last lift ${show(S.last)} s, hip ${show(S.hip, 0.15)} m | sets off: foot up ${show(G.lift)} s, 1 m/s after ${show(G.one)} s, 80% after ${show(G.most)} s`);
}
