// Compare settings over many random situations.
//   node test/compare.mjs run|walk <situations e.g. 0,1,4> <seeds> '<json>' '<json>' …      json: {"RUN.airLegs":0.3,"LEAP.tilt":8,"LEAP.dive":0.3}
// Prints, per setting: runs without a fall / runs, and for steady-speed situations the speed reached and mean chest tilt error.
import { makeSim, run, fallen, frozen, Vector3 } from './harness.mjs'; import { SITUATIONS, rng } from './situations.mjs'; import * as C from '../src/config.js';
// one run of one situation → when he fell (s, or null) and, for steady-speed situations, speed and tilt. `settle` = seconds he stands first
export function playSituation(mode, si, seed, skills = {}, settle = 0.35) {
  const [T, vref, make] = SITUATIONS[mode][si], sc = make(rng(seed, si)), sim = makeSim({ boxes: sc.boxes ?? [], pos: sc.pos ?? [0, 0.002, 0] }), up = new Vector3();
  run(sim, settle); const b = sim.brain, t0 = b.time; let fell = null, v = 0, tilt = 0, n = 0, far = 0, all = 0; for (const k in skills) Object.assign(b.skills[k], skills[k]);
  for (let k = 0; k < T * 240; k++) {
    const t = b.time - t0; sc.act(t, b); b.tick(); sim.world.step(); b.events.length = 0; far += b.balance.vel.length(); all++;
    if (vref && t > 3) { v += b.balance.vel.dot(b.fwd); up.set(0, 1, 0).applyQuaternion(b.chest.q); tilt += Math.abs(up.dot(b.fwd) - Math.sin(b.posture.lean)); n++; }
    if (fallen(sim)) { fell = t; break; }
  }
  const froze = frozen(sim); sim.world.free();
  return { fell, froze, speed: far / all, v, tilt, n };
}
if (process.argv[1].endsWith('compare.mjs')) {
  const S0 = +(process.env.FROM ?? 901);  // first seed
  const [,, mode, idx, seeds, ...sets] = process.argv, list = idx === 'all' ? SITUATIONS[mode].map((_, i) => i) : idx.split(',').map(Number);
  const flat = JSON.stringify({ WALK: C.WALK, STROLL: C.STROLL, RUN: C.RUN, LEAP: C.LEAP, SPINE: C.SPINE, ANKLE: C.ANKLE, STRAND: C.STRAND }), restore = () => { const d = JSON.parse(flat); for (const k in d) Object.assign(C[k], d[k]); };
  for (const s of sets.length ? sets : ['{}']) {
    restore(); const o = JSON.parse(s), skills = {}; for (const k in o) { const path = k.split('.'); if (C[path[0]]) { let t = C[path[0]]; for (const q of path.slice(1, -1)) t = t[q]; t[path.at(-1)] = o[k]; } else (skills[path[0]] ??= {})[path[1]] = o[k]; }
    let line = '', all = 0, runs = 0;
    for (const si of list) {
      const vref = SITUATIONS[mode][si][1], n = vref ? Math.min(2, +seeds) : +seeds; let ok = 0, v = 0, tilt = 0, k2 = 0;
      for (let seed = S0; seed < S0 + n; seed++) { const r = playSituation(mode, si, seed, skills); ok += r.fell === null; v += r.v; tilt += r.tilt; k2 += r.n; }
      all += ok; runs += n; line += ` #${si}:${ok}/${n}` + (vref ? `(v ${(v / k2).toFixed(2)} of ${vref}, tilt ${(tilt / k2).toFixed(2)})` : '');
    }
    console.log(`${all}/${runs}`.padEnd(8), s, line);
  }
}
