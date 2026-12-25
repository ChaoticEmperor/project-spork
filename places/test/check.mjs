// check.mjs — is a place well made? node places/test/check.mjs <id|all>
// Speed, triangles, sliders that only add, hand edits that survive, undo, saving. Prints one line per place and every fault.
import { readdirSync } from 'node:fs';
import { Place } from '../place.js'; import { makeKind } from '../model.js'; import { HALF, SIZE } from '../kit.js';
const which = process.argv[2] ?? 'all', ids = which === 'all' ? readdirSync(new URL('../worlds/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)) : which.split(','); let faults = 0;
for (const id of ids) {
  const bad = [], fail = (ok, text) => { if (!ok) bad.push(text); }, world = (await import(`../worlds/${id}.js`)).default; fail(world.id === id, `id is "${world.id}", the file is ${id}.js`);
  const make = (seed, rich, hard) => new Place(world, { seed, rich, hard }), sum = (P) => P.H.reduce((a, b) => a + b, 0) + P.things.length;
  make(1, 1, 1); let worst = 0, tris = 0, calls = 0, count = 0;
  for (const seed of [1, 2, 3]) for (const rich of [0, 0.5, 1]) for (const hard of [0, 1]) {
    const P = make(seed, rich, hard); worst = Math.max(worst, P.buildTime); fail(P.H.every(Number.isFinite), `seed ${seed}: the ground has a hole (NaN)`); fail(new Set(P.things.map((o) => o.id)).size === P.things.length, `seed ${seed} rich ${rich}: two things share an id: ${P.things.map((o) => o.id).find((x, i, a) => a.indexOf(x) !== i)}`);
    for (const o of P.things) if (![o.x, o.z, o.top, o.turn, o.size].every(Number.isFinite)) { fail(false, `${o.id} stands nowhere (NaN)`); break; }
    if (rich === 1 && hard === 1) { const use = new Map(), shapes = new Map(); let t = world.ground ? P.n * P.n * 2 + P.n * 64 : 0, c = world.ground ? 1 : 0; for (const o of P.things) { if (!shapes.has(o.kind)) shapes.set(o.kind, makeKind(P.kinds[o.kind])); const K = P.kinds[o.kind], n = shapes.get(o.kind)[o.v].geometry.attributes.position.count / 3, cast = K.shadow ?? K.stage === 'big'; t += n * (cast ? 2 : 1); use.set(K.sign ? o.id : o.kind + o.v, cast ? 2 : 1); } for (const v of use.values()) c += v; c += 4; tris = Math.max(tris, t); calls = Math.max(calls, c); count = Math.max(count, P.things.length); }
  }
  // the same question gives the same answer, and a slider only adds
  fail(sum(make(1, 0.5, 0.5)) === sum(make(1, 0.5, 0.5)), 'the same seed gives two different places (Math.random somewhere?)');
  const A = make(1, 0.5, 0.5), B = make(1, 0.6, 0.5); let lost = 0, shifted = 0; for (const o of A.things) { const q = B.byId.get(o.id); if (!q) lost++; else if (Math.hypot(q.x - o.x, q.z - o.z) > 1e-6) shifted++; } fail(lost <= A.things.length * 0.06, `richer: ${lost} of ${A.things.length} things vanished`); fail(shifted <= 2, `richer: ${shifted} things jumped`);
  // hand edits: ground, paint, move, add, remove. They must survive sliders, undo, saving
  const P = make(1, 0.5, 0.5), before = P.save(), gen = P.things.filter((o) => Math.abs(o.x) < HALF && Math.abs(o.z) < HALF), one = gen[0], two = gen[gen.length >> 1], kind = one?.kind; if (gen.length < 3) { console.log(`FAULTS ${id}: hardly anything in it`); faults++; continue; }
  if (world.ground) { P.begin(); for (let i = 0; i < 20; i++) P.dab('raise', 3, 3, 2, 0.05); P.end(); if (P.paints.length > 1) { P.begin(); P.dab('paint', -4, 2, 1.5, 0.05, 1, P.paints[1].name); P.end(); } }
  const m = P.change(one.id, { x: 1, z: 1 }), a = P.add({ kind, x: -2, z: -2 }); P.remove(two.id); fail([P.start.x, P.start.z, P.start.turn].every(Number.isFinite), 'after an edit the start is incomplete: he would vanish'); const text = P.save(), h = P.height(3, 3) - P.G[Math.round((3 + HALF) / P.cell) * P.M + Math.round((3 + HALF) / P.cell)];
  for (const r of [{ rich: 0.9 }, { hard: 0.9 }, { rich: 0.5, hard: 0.5 }]) { P.set(r); fail(P.byId.get(m.id) && P.byId.get(a.id), 'a hand-placed thing was lost'); fail(!P.byId.get(two.id), 'a removed thing came back'); fail(!P.byId.get(one.id), 'a moved thing stands there twice'); }
  if (world.ground) fail(Math.abs(P.height(3, 3) - P.G[Math.round((3 + HALF) / P.cell) * P.M + Math.round((3 + HALF) / P.cell)] - h) < 0.02, 'the hill made by hand changed'); fail(P.save() === text, 'the text changed although nothing did');
  const Q = make(9, 0.1, 0.9), left = Q.load(text); fail(!left.length, 'left out on loading: ' + left); fail(Q.save() === text, 'load and save give another text'); while (P.back()); fail(P.save().replace(/"count":\d+/, '') === before.replace(/"count":\d+/, ''), 'undo does not lead back to the start');
  P.set({ seed: 77 }); fail(P.things.length > 0, 'nothing there with another seed');
  fail(worst < 400, `slow: ${worst.toFixed(0)} ms to work out`); fail(tris < 95000, `${tris} triangles with shadows, the limit is 95000 (the walker needs 25000 of the 120000)`); fail(calls < 150, `${calls} draw calls with shadows, the limit is 150`);
  console.log(`${bad.length ? 'FAULTS' : 'fine  '} ${id.padEnd(9)} up to ${count} things, ~${calls} calls, ~${(tris / 1000).toFixed(0)}k triangles, data in ${worst.toFixed(0)} ms, edits ${text.length} bytes`); for (const b of bad) console.log('   - ' + b); faults += bad.length;
}
process.exit(faults ? 1 : 0);
