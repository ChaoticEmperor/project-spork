// The phone player's long sprint: stick at the rim, 1.4 s running, 8 s flat out, then let go. A rocking that builds up slowly only shows here.
//   node test/sprint.mjs [runs] [first seed]
import { makeSim, run, fallen, frozen } from './harness.mjs'; import { go } from './scen.mjs';
export function playSprint(seed) {
  const sim = makeSim(), b = sim.brain; run(sim, 0.5 + (seed * 0.037) % 0.85);    // start at another moment of his breathing each time
  const t0 = b.time; let fell = null, speed = 0, n = 0;
  for (let i = 0; i < 12 * 240; i++) {
    const t = b.time - t0; go(b.input, t < 1.4 ? 3.3 : t < 9.4 ? 4.8 : 0, 0); b.tick(); sim.world.step(); b.events.length = 0;
    if (fallen(sim)) { fell = t; break; }
    if (t > 3 && t < 9.4) { speed += b.balance.vel.length(); n++; }
  }
  const froze = frozen(sim); sim.world.free();
  return { fell, froze, speed: n ? speed / n : 0 };
}
if (process.argv[1].endsWith('sprint.mjs')) {
  const [,, runs = 24, from = 0] = process.argv, r = Array.from({ length: +runs }, (_, k) => playSprint(+from + k)), falls = r.filter((x) => x.fell !== null);
  console.log(`long sprint: ${r.length - falls.length}/${runs} without a fall, ${(r.reduce((s, x) => s + x.speed, 0) / r.length).toFixed(2)} m/s`, falls.map((x) => (x.froze ? 'FROZE ' : '') + x.fell.toFixed(1)).join(' '));
}
