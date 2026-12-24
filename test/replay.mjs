// Replay one of the tuner's situations: node test/replay.mjs walk|run <index> <seed,seed,…> [film: from dur n cols view]
import { execSync } from 'node:child_process'; import { makeSim, run, fallen, snapshot, saveFilm } from './harness.mjs'; import { SITUATIONS, rng } from './situations.mjs';
const OUT = new URL('../out/', import.meta.url).pathname;
const [,, mode, idx, seeds, from, dur, n, cols = 10, view = 'both'] = process.argv; const list = idx === 'all' ? SITUATIONS[mode].map((_, i) => i) : [+idx];
for (const si of list) { let line = ''; for (const seed of seeds.split(',').map(Number)) {
  const [T, , make] = SITUATIONS[mode][si], sc = make(rng(seed, si)), sim = makeSim({ boxes: sc.boxes ?? [], pos: sc.pos ?? [0, 0.002, 0] }); run(sim, 0.35); const b = sim.brain, t0 = b.time; let fell = null, last = -1, was = '';
  for (let k = 0; k < T * 240; k++) { const t = b.time - t0; sc.act(t, b); was = b.mode + (b.gait.running ? 'R' : ''); b.tick(); sim.world.step(); b.events.length = 0; if (from && t >= +from && t < +from + +dur && t - last >= dur / n - 1e-6) { last = t; sim.frames.push({ ...snapshot(sim), t }); } if (fell === null && fallen(sim)) { fell = t; line += ` ${seed}:${t.toFixed(2)}(${was} v${b.balance.vel.length().toFixed(1)} spd${b.speed.toFixed(1)})`; if (!from) break; } }
  if (fell === null) line += ` ${seed}:ok`; if (from) { saveFilm(sim, OUT + 'f.json'); execSync(`python3 ${new URL('./film.py', import.meta.url).pathname} ${OUT}f.json ${OUT}film.png ${cols} ${view}`); } sim.world.free(); }
  console.log(mode, si, line); }
