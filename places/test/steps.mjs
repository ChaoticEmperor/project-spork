// steps.mjs — on what does he step, and is every landing noticed? node places/test/steps.mjs <id|all> [seconds=25] [seed=1]
// He walks the way through each place without a picture. Compared are the landings that sound (walk.js) with the steps the game itself counts, and the ground the sound believes in is printed.
import RAPIER from '@dimforge/rapier3d-compat';
import { Place } from '../place.js'; import { Walk } from '../walk.js'; import { Bed, PLACES as BEDS } from '../sound.js'; import { PLACES, load } from '../list.js';
await RAPIER.init(); const [, , which = 'all', secs = 25, seed = 1] = process.argv; let bad = 0;
for (const { id } of PLACES) {
  if (which !== 'all' && !which.split(',').includes(id)) continue; if (!BEDS[id]?.make) { console.log('WRONG', id, 'has no sound'); bad++; continue; }
  const world = await load(id), place = new Place(world, { seed: +seed, rich: 0.6, hard: 0.3 }), w = new Walk(RAPIER), ear = { place, recipe: BEDS[id], things: Bed.prototype.things, under: Bed.prototype.under }, seen = {}, late = []; let hits = 0, steps = 0, clock = 0, deep = 0;
  const waiting = [[], []]; w.onland = (h) => { hits++; if (!(h.down >= 0 && h.down < 12) || !Number.isFinite(h.x + h.y + h.z)) bad++; deep = Math.max(deep, h.down); const [n, wet] = h.body ? ['fall', 0] : Bed.prototype.floor.call(ear, h), k = `${n}${wet > 0 && n !== 'water' ? '+wet' : ''}${h.o ? ' (' + h.o.kind + ')' : ''}`; seen[k] = (seen[k] ?? 0) + 1; waiting[h.side].push(clock); };
  w.enter(place); const h = w.hero, old = h.onStep, st = place.start; h.onStep = function (L) { steps++; const l = waiting[L.i].at(-1); late.push(l === undefined ? 9 : clock - l); old.call(this, L); };
  const tick = h.tick; h.tick = function () { clock += 1 / 240; return tick.call(this); };
  const goals = world.route ? world.route(place.p) : [[st.x + Math.sin(st.turn) * 10, st.z + Math.cos(st.turn) * 10]]; let i = 0;
  for (let t = 0; t < +secs && i < goals.length; t += 1 / 60) { const P = h.pelvis.p, dx = goals[i][0] - P.x, dz = goals[i][1] - P.z, d = Math.hypot(dx, dz); if (d < 0.6) { i++; continue; } if (t > 0.5) { h.input.move.set(dx / d * 1.35, 0, dz / d * 1.35); h.input.heading = Math.atan2(dx, dz); } w.tick(1 / 60, t); h.events.length = 0; }
  const ok = late.filter((x) => x <= 0.05).length, good = ok >= late.length * 0.9 && hits < steps * 1.8 + 4; if (!good) bad++; console.log(`${good ? 'ok   ' : 'WRONG'} ${id.padEnd(8)} ${steps} steps, ${hits} landings, ${ok} within 50 ms, hardest ${deep.toFixed(1)} m/s · ${Object.entries(seen).sort((a, b) => b[1] - a[1]).map((e) => e.join(' ')).join(', ')}`); w.world.free();
}
console.log(bad ? bad + ' wrong' : 'all fine'); process.exit(bad ? 1 : 0);
