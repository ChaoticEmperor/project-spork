// Scenario tests: script(t) returns the player's input over time.
import { makeSim, run, fallen, saveFilm, Vector3 } from './harness.mjs';
export function scenario(name, seconds, script, opts = {}) {
  const sim = makeSim(opts); const b = sim.brain; let fell = null, maxPitch = 0, maxRoll = 0; const up = new Vector3();
  if (opts.setup) opts.setup(sim);
  run(sim, 0.5);
  const t0 = b.time;
  run(sim, seconds, { record: opts.record, onTick: (t) => {
    script(t - t0, b.input, sim);
    if (!fell && fallen(sim)) fell = t - t0;
    if (!fell) { up.set(0, 1, 0).applyQuaternion(b.chest.q); maxPitch = Math.max(maxPitch, Math.abs(up.dot(b.fwd))); maxRoll = Math.max(maxRoll, Math.abs(up.dot(b.left))); }
  } });
  const r = { name, fell, maxPitch, maxRoll, sim, pos: b.balance.com.clone(), v: b.balance.vel.length() };
  if (!opts.quiet) console.log(`${fell === null ? 'ok  ' : 'FELL'} ${name.padEnd(26)} ${fell === null ? '' : 'at ' + fell.toFixed(2)}  pos ${r.pos.x.toFixed(1)},${r.pos.y.toFixed(2)},${r.pos.z.toFixed(1)} heading ${b.heading.toFixed(2)} v ${r.v.toFixed(2)} tilt ${maxPitch.toFixed(2)}/${maxRoll.toFixed(2)}`);
  return r;
}
export const go = (i, speed, heading) => { i.heading = heading; i.move.set(Math.sin(heading) * speed, 0, Math.cos(heading) * speed); };
