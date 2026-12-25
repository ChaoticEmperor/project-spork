// walk.mjs — does he get through? node places/test/walk.mjs <id|all> [seeds=3] [hard=0,0.5,1] [rich=0.5] [speed=1.35] · FROM=21 = other seeds
// The real character walks the place's own `route(p)` (or straight ahead from the start), without a picture. Never judge by one seed.
import RAPIER from '@dimforge/rapier3d-compat';
import { readdirSync } from 'node:fs';
import { Place } from '../place.js'; import { Walk } from '../walk.js';
await RAPIER.init();
const [, , which = 'all', seeds = 3, hards = '0,0.5,1', rich = 0.5, speed = 1.35] = process.argv;
const ids = which === 'all' ? readdirSync(new URL('../worlds/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)) : which.split(',');
for (const id of ids) {
  const world = (await import(`../worlds/${id}.js`)).default;
  for (const hard of hards.split(',')) {
    let upright = 0, there = 0, low = 0; const notes = [], n = +seeds;
    const first = +(process.env.FROM ?? 1); for (let s = first; s < first + n; s++) {
      const w = new Walk(RAPIER), place = new Place(world, { seed: s, rich: +rich, hard: +hard }), t0 = performance.now(); w.enter(place); const built = performance.now() - t0, h = w.hero, st = place.start;
      const goals = world.route ? world.route(place.p) : [[st.x + Math.sin(st.turn) * 10, st.z + Math.cos(st.turn) * 10]]; let i = 0, fell = false, t = 0, stuck = 0, bx = h.pelvis.p.x, bz = h.pelvis.p.z;
      const c0 = performance.now(); for (; t < 60 && i < goals.length && !fell; t += 1 / 60) {
        const P = h.pelvis.p, dx = goals[i][0] - P.x, dz = goals[i][1] - P.z, d = Math.hypot(dx, dz); if (d < 0.6) { i++; continue; }
        if (t > 0.5) { h.input.move.set(dx / d * speed, 0, dz / d * speed); h.input.heading = Math.atan2(dx, dz); }
        if (w.tick(1 / 60, t) < 0 || h.mode === 'fall') fell = true; if ((stuck += 1 / 60) > 6) { if (Math.hypot(P.x - bx, P.z - bz) < 0.4) break; stuck = 0; bx = P.x; bz = P.z; }
      }
      const P = h.pelvis.p; if (!fell) upright++; if (i >= goals.length) there++; if (fell || i < goals.length) notes.push(`seed ${s}: ${fell ? 'fell' : 'stopped'} at ${P.x.toFixed(1)}, ${P.z.toFixed(1)} after ${t.toFixed(1)} s, goal ${i + 1}/${goals.length}`);
      low = Math.max(low, (performance.now() - c0) / t / 10); if (s === first) notes.unshift(`built in ${built.toFixed(0)} ms, ${w.made.length} fixed, ${w.bodies.length} moving`); w.world.free();
    }
    console.log(`${id} hard ${hard}: upright ${upright}/${n}, arrived ${there}/${n}, up to ${low.toFixed(0)}% of a core\n   ${notes.join('\n   ')}`);
  }
}
