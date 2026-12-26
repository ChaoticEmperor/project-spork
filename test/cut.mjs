// A stop out of a run, cut short at a random moment by something else. Falls per kind.
//   node test/cut.mjs [runs] [first seed] [on,walk,side,back,crouch,jump,shove,kerb]
import { makeSim, run, fallen, Vector3 } from './harness.mjs'; import { random } from './situations.mjs'; import { go } from './scen.mjs';
const n = +(process.argv[2] ?? 24), from = +(process.argv[3] ?? 1), all = ['on', 'walk', 'side', 'back', 'crouch', 'jump', 'shove', 'kerb'], only = process.argv[4]?.split(',') ?? all;
for (const kind of only) {
  const bad = []; let planted = 0;
  for (let k = from; k < from + n; k++) {
    const r = random(k * 7919 + all.indexOf(kind) * 31), v = r() < 0.7 ? 3.3 : 4.8, kerb = kind === 'kerb', far = v > 4 ? 12 : 9;
    const sim = makeSim(kerb ? { boxes: [{ p: [0, 0.06, far + 2], s: [6, 0.12, 4] }] } : {}), b = sim.brain; run(sim, 0.5 + r());
    const t0 = b.time, edge = far - 1 - r() * 1.6, wait = 0.15 + r() * 0.9, dir = r() < 0.5 ? 1 : -1, hit = 70 + r() * 60; let stop = (v > 4 ? 4 : 3) + r(), done = false, fell = false;
    if (kerb) stop = 99;
    run(sim, (kerb ? 6 : stop) + wait + 2.6, { onTick: (t) => {
      t -= t0; if (stop === 99 && b.balance.com.z > edge) stop = t;
      if (t < stop) go(b.input, v > 4 && t < 1.2 ? 3.3 : v, 0);
      else if (t < stop + wait || kerb) go(b.input, 0, 0);
      else {
        if (!done) { done = true; planted += b.halt.on; if (kind === 'shove') b.push(new Vector3((r() - 0.5) * 2 * hit, 0, dir * hit)); if (kind === 'jump') b.input.jump = true; }
        go(b.input, { on: 3.3, side: 3.3, back: 3.3, walk: 1.35 }[kind] ?? 0, kind === 'side' ? dir * Math.PI / 2 : kind === 'back' ? dir * Math.PI * 0.99 : 0); if (kind === 'crouch') b.input.crouch = true;
      }
      fell ||= fallen(sim);
    } });
    if (fell) bad.push(k); sim.world.free();
  }
  console.log(`${kind.padEnd(7)} fell ${bad.length}/${n}  (${planted} times while both feet were stopping him)  ${bad.join(' ')}`);
}
