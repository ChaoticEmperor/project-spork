// Scenario tests: script(t) returns the player's input over time.
import { makeSim, run, fallen, saveFilm, Vector3 } from './harness.mjs';
const OUT = new URL('../out/', import.meta.url).pathname;
export function scenario(name, seconds, script, opts = {}) {
  const sim = makeSim(opts); const b = sim.brain; let fell = null, maxPitch = 0, maxRoll = 0; const up = new Vector3();
  if (opts.setup) opts.setup(sim);
  run(sim, 0.5);
  const t0 = b.time; let last = -1; const v = { s: 0, n: 0 };
  run(sim, seconds, { onTick: (t, s, i) => {
    script(t - t0, b.input, sim, i);
    if (opts.film && t - t0 >= opts.film[0] && t - t0 < opts.film[0] + opts.film[1] && t - last >= opts.film[1] / opts.film[2] - 1e-6) { last = t; sim.frames.push({ ...snap(sim), t: t - t0 }); }
    if (fell === null && fallen(sim)) fell = t - t0;
    if (fell === null) { up.set(0, 1, 0).applyQuaternion(b.chest.q); maxPitch = Math.max(maxPitch, Math.abs(up.dot(b.fwd))); maxRoll = Math.max(maxRoll, Math.abs(up.dot(b.left))); if (t - t0 > 2.5) { v.s += b.balance.vel.length(); v.n++; } }
  } });
  if (opts.film) saveFilm(sim, opts.out ?? OUT + 'f.json');
  const r = { name, fell, maxPitch, maxRoll, sim, pos: b.balance.com.clone(), v: v.s / Math.max(1, v.n) };
  if (!opts.quiet) console.log(`${fell === null ? 'ok  ' : 'FELL'} ${name.padEnd(26)} ${fell === null ? '        ' : 'at ' + fell.toFixed(2)}  pos ${r.pos.x.toFixed(1)},${r.pos.y.toFixed(2)},${r.pos.z.toFixed(1)} heading ${b.heading.toFixed(2)} mode ${b.mode} v̄ ${r.v.toFixed(2)} tilt ${maxPitch.toFixed(2)}/${maxRoll.toFixed(2)}`);
  if (!opts.keep) sim.world.free();
  return r;
}
import { snapshot as snap } from './harness.mjs';
export const go = (i, speed, heading) => { i.heading = heading; i.move.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed); };
