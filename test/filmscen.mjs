// node filmscen.mjs <scenarioName> <from> <dur> <n> [out]
import { makeSim, run, fallen, saveFilm, snapshot } from './harness.mjs';
import { go } from './scen.mjs';
const S = {
  wrw: (t, i) => go(i, t < 3 ? 1.2 : t < 8 ? 3.4 : 1.2, 0),
  turn13: (t, i) => go(i, 1.3, t < 3 ? 0 : Math.PI), t90: (t, i) => go(i, 1.3, t < 3 ? 0 : Math.PI / 2),
  circle13: (t, i) => go(i, 1.3, t < 2 ? 0 : (t - 2) * 0.8),
  turn26: (t, i) => go(i, 2.6, t < 3 ? 0 : Math.PI / 2),
  stop34: (t, i) => go(i, (t % 4) < 2.2 ? 3.4 : 0, 0),
  run45: (t, i) => go(i, 4.5, 0), run34: (t, i) => go(i, 3.4, 0), run55: (t, i) => go(i, 5.5, 0), run26: (t, i) => go(i, 2.6, 0), walk18: (t, i) => go(i, 1.8, 0), walk15: (t, i) => go(i, 1.5, 0),
};
const [,, name, from, dur, n, out = '/tmp/f.json'] = process.argv;
const sim = makeSim(); run(sim, 0.5); const t0 = sim.brain.time; const every = Math.round(+dur / +n * 240); let k = 0;
run(sim, +from + +dur, { onTick: (t) => { S[name](t - t0, sim.brain.input, sim); if (t - t0 >= +from && k++ % every === 0) { const s = snapshot(sim); s.t = t - t0; s.label += ' ' + sim.brain.balance.vel.length().toFixed(1) + (sim.brain.running ? 'R' : 'W'); sim.frames.push(s); } } });
saveFilm(sim, out); console.log('fallen', fallen(sim));
