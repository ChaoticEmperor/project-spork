// Automatic tuner (CMA-ES). It plays randomised situations and keeps the numbers that fall least, keep the
// asked-for speed, stay upright, waste little effort and LOOK human (test/look.mjs). Without the last one it drifts into a safe squat.
// LOOK=3 (env) is what one unit of look cost weighs against a fall (7 or more). Judge the result on seeds it never saw.
//   node test/tune.mjs walk|run <generations> <population> [workers] [start.json]     → out/tuned_<mode>.json
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { WALK, RUN } from '../src/config.js';
const OUT = new URL('../out/', import.meta.url).pathname;

const SPACE = {
  walk: () => {
    const G = WALK, s = [], row = (i, k, lo, hi) => s.push([G.table[i], k, lo, hi]), p = (k, lo, hi) => s.push([G, k, lo, hi]);
    row(0, 'step', .34, .52); row(1, 'step', .38, .6); row(2, 'step', .4, .6); row(3, 'step', .36, .55);
    row(0, 'duty', .55, .68); row(1, 'duty', .55, .67); row(2, 'duty', .54, .65); row(3, 'duty', .52, .63);
    row(1, 'h', .95, .99); row(2, 'h', .94, .99); row(3, 'h', .92, .985);
    row(0, 'lift', .04, .14); row(1, 'lift', .05, .14); row(2, 'lift', .05, .15); row(3, 'lift', .06, .17);
    row(1, 'lean', -.03, .1); row(2, 'lean', -.02, .14); row(3, 'lean', -.02, .2);
    p('legKp', 300, 1500); p('legKd', 30, 80); p('capThigh', 60, 260); p('capKnee', 120, 520);
    p('trunkKp', 20, 220); p('trunkKd', 6, 38); p('trunkCap', 10, 100); p('heightKp', 30, 160); p('heightKd', 8, 32); p('tilt', .2, 10); p('yaw', .1, 5);
    p('copBack', -.05, .02); p('copFront', .08, .16); p('copSide', .015, .036); p('copFwd', .0, .09); p('land', 0, 1.2); p('soonest', .05, .14); p('reach', .4, .66);
    p('footAcc', 20, 100); p('peel', .2, 1.1); p('crossShort', .04, .14); p('crossLong', -.14, .06); p('wait', 0, .9); p('hurry', 0, .9); p('swap', 0, .15);
    p('clear', .06, .14); p('riseLead', 0, .16); p('heelUp', .1, .8); p('heelFrom', 0, .2); p('footDown', .05, .16); p('legHurry', 0, 1); p('legTrail', .04, .2);
    s.push([G.width, 0, .16, .32], [G.width, 1, .06, .22]);
    return s;
  },
  run: () => {
    const G = RUN, s = [], row = (i, k, lo, hi) => s.push([G.table[i], k, lo, hi]), p = (k, lo, hi) => s.push([G, k, lo, hi]);
    for (const [k, r] of Object.entries({ step: [[.29, .42], [.27, .39], [.21, .33]], duty: [[.30, .47], [.25, .45], [.20, .38]], h: [[.80, .96], [.80, .96], [.80, .96]], lift: [[.1, .32], [.15, .38], [.2, .45]], lean: [[-.05, .2], [-.05, .3], [0, .4]] })) r.forEach(([lo, hi], i) => row(i, k, lo, hi));
    p('legKp', 400, 1700); p('legKd', 35, 85); p('capThigh', 150, 500); p('capKnee', 300, 1000);
    p('trunkKp', 30, 260); p('trunkKd', 6, 40); p('trunkCap', 30, 160); p('heightKp', 20, 200); p('heightKd', 4, 32); p('tilt', .1, 6); p('yaw', .1, 5);
    p('copStart', -.04, .1); p('copEnd', .05, .165); p('copGain', 0, .15); p('land', -.2, 1); p('soonest', .04, .13); p('reach', .5, .8);
    p('footAcc', 20, 100); p('footAccV', 0, 25); p('airAcc', 0, 45); p('airLegs', 0, 1); p('ffTurn', 0, .12); p('heel', .2, 1.1); p('half', .3, .7); p('brake', 0, .2); p('crossShort', -.1, .08); p('crossLong', -.15, .06);
    p('sink', .08, .24); p('reachLeg', .82, .9); p('sideFar', 2, 10); p('sinkRate', .4, 2); p('riseRate', .02, .2); p('trail', 0, .7); p('spinHold', .3, .9); p('landDown', .3, 1.3); p('legMax', .83, .855); p('heelFrom', .35, .7); p('heelTime', .1, .35);
    s.push([G.width, 0, .04, .2], [G.width, 1, .02, .18]);
    return s;
  },
};
const mode = isMainThread ? process.argv[2] : workerData.mode, space = SPACE[mode]();
for (const S of space) { const [o, k, lo, hi] = S, room = (hi - lo) * 0.15; S[2] = Math.min(lo, o[k] - (lo > 0 ? Math.min(room, o[k] * 0.2) : room)); S[3] = Math.max(hi, o[k] + room); } // today's value always has room on both sides
const get = () => space.map(([o, k, lo, hi]) => (o[k] - lo) / (hi - lo));
const set = (x) => space.forEach(([o, k, lo, hi], i) => { o[k] = lo + (hi - lo) * Math.min(1, Math.max(0, x[i])); });

if (!isMainThread) {
  const { makeSim, run, fallen, Vector3 } = await import('./harness.mjs');
  const { SITUATIONS, rng } = await import('./situations.mjs'), S = SITUATIONS[mode];
  const { look } = await import('./look.mjs'), LOOK = +(process.env.LOOK ?? 3);
  const VIEWS = { walk: ['walk0.6', 'walk1.35', 'walk1.75', 'walk90', 'walk180', 'stand>walk'], run: ['run2.5', 'run3.3', 'run4.8', 'run90', 'run180', 'walk>run', 'run>walk', 'run>stop'] }[mode];
  const up = new Vector3();
  const evalOne = (x, seed, limit) => {
    set(x); let cost = 0; const parts = [];
    for (let si = 0; si < S.length; si++) {
      const [T, vref, make] = S[si], sc = make(rng(seed, si));
      const sim = makeSim({ boxes: sc.boxes ?? [], pos: sc.pos ?? [0, 0.002, 0] }); run(sim, 0.35); const b = sim.brain, t0 = b.time; let fell = null, tilt = 0, vs = 0, vn = 0, tq = 0, side = 0, k = 0; b.events.length = 0;
      for (let n = 0, N = Math.round(T * 240); n < N; n++) {
        const t = b.time - t0; sc.act(t, b); b.tick(); sim.world.step(); b.events.length = 0;
        if (n % 8 === 0) {
          if (fallen(sim)) { fell = t; break; }
          up.set(0, 1, 0).applyQuaternion(b.chest.q); const p = up.dot(b.fwd) - Math.sin(b.posture.lean), r = up.dot(b.left); tilt += p * p + 1.5 * r * r; k++;
          for (const q of sim.rig.parts) tq += q.torque.lengthSq();
          if (vref && t > 2.2) { vs += b.balance.vel.dot(b.fwd); side += b.balance.vel.dot(b.left) ** 2; vn++; }
        }
      }
      const got = b.pelvis.p.z; sim.world.free();
      let c = 45 * tilt / k + (mode === 'run' ? 0.7e-6 : 2.5e-6) * tq / k;
      if (vref) { const v = vs / vn; c += (mode === 'run' ? 18 : 6) * Math.abs(1 - Math.min(v / vref, 1.02)) + 0.5 * side / vn; }
      if (sc.boxes && mode === 'walk') c += 2 * Math.max(0, 1 - got / 7);
      c = Math.min(c, vref ? 14 : 6); if (fell !== null) c = (vref ? 12 : 7) + 7 * (1 - fell / T);
      parts.push(c); cost += c;
      if (cost > limit) return { cost: cost + 3 * (S.length - si - 1), parts, cut: true };       // cannot make the top half any more
    }
    for (const name of LOOK ? VIEWS : []) {
      const c = LOOK * look({ seeds: [seed], scenes: [name] }).scenes[0].cost; parts.push(c); cost += c;
      if (cost > limit) return { cost: cost + 3, parts, cut: true };
    }
    return { cost, parts };
  };
  parentPort.on('message', ({ id, x, seeds, limit }) => { let r; try { const rs = seeds.map((s) => evalOne(x, s, limit)); r = { cost: rs.reduce((a, q) => a + q.cost, 0) / rs.length, parts: rs[0].parts.map((_, i) => rs.reduce((a, q) => a + (q.parts[i] ?? 0), 0) / rs.length), falls: rs.reduce((a, q) => a + q.parts.filter((c) => c >= 7).length, 0) / rs.length }; } catch (e) { r = { cost: 999, parts: [], err: String(e.stack) }; } parentPort.postMessage({ id, ...r }); });
  parentPort.postMessage({ ready: true });
} else {
  const gens = +process.argv[3] || 30, lam = +process.argv[4] || 14, W = +process.argv[5] || 2, file = OUT + `tuned_${mode}.json`, start = process.argv[6], n = space.length, clip = (x) => x.map((v) => Math.min(1, Math.max(0, v)));
  let mean = clip(start ? JSON.parse(readFileSync(start)).x : get());
  const workers = [], pending = new Map(); let ids = 0;
  for (let i = 0; i < W; i++) { const w = new Worker(new URL(import.meta.url), { workerData: { mode } }); await new Promise((r) => w.once('message', r)); w.on('message', (m) => { pending.get(m.id)(m); pending.delete(m.id); }); workers.push(w); }
  const call = (w, x, seeds, limit) => new Promise((r) => { const id = ids++; pending.set(id, r); w.postMessage({ id, x, seeds, limit }); });
  const evalAll = async (xs, seeds, race) => { const out = new Array(xs.length), done = []; let next = 0; await Promise.all(workers.map(async (w) => { while (next < xs.length) { const i = next++, limit = race && done.length >= race ? [...done].sort((a, b) => a - b)[race - 1] : Infinity; out[i] = await call(w, xs[i], seeds, limit); done.push(out[i].cost); if (out[i].err) console.log(out[i].err); } })); return out; };
  const check = [901, 902, 903, 904], show = (r) => `${r.cost.toFixed(2)} falls ${r.falls.toFixed(1)}/${r.parts.length} | ${r.parts.map((v) => v.toFixed(1)).join(' ')}`;
  const base = (await evalAll([mean], check))[0]; console.log('start', show(base)); let best = { cost: base.cost, x: mean, parts: base.parts, falls: base.falls };
  const save = (b) => { set(b.x); writeFileSync(file, JSON.stringify({ cost: b.cost, falls: b.falls, parts: b.parts, x: b.x, WALK, RUN }, null, 1)); }; save(best);
  const mu = lam >> 1; let wts = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)); const sw = wts.reduce((a, b) => a + b); wts = wts.map((w) => w / sw);
  const mueff = 1 / wts.reduce((a, w) => a + w * w, 0), cs = (mueff + 2) / (n + mueff + 5), damps = 1 + 2 * Math.max(0, Math.sqrt((mueff - 1) / (n + 1)) - 1) + cs, chiN = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
  const c1 = 2 / ((n + 1.3) ** 2 + mueff) * (n + 2) / 3, cmu = Math.min(1 - c1, 2 * (mueff - 2 + 1 / mueff) / ((n + 2) ** 2 + mueff) * (n + 2) / 3), cc = 4 / (n + 4); // separable CMA-ES: learns one spread per number
  let sigma = +(process.env.SIGMA ?? 0.1), pc = Array(n).fill(0), ps = Array(n).fill(0), C = Array(n).fill(1); const randn = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()), T0 = Date.now();
  for (let g = 0; g < gens; g++) {
    const seeds = [g * 2 + 1], ys = [], xs = []; for (let k = 0; k < lam; k++) { const y = C.map((c) => Math.sqrt(c) * randn()); ys.push(y); xs.push(mean.map((m, i) => m + sigma * y[i])); }
    const rs = await evalAll(xs.map(clip), seeds, mu); rs.forEach((r, k) => { r.k = k; r.fit = r.cost + 20 * xs[k].reduce((a, v) => a + Math.max(0, v - 1) ** 2 + Math.max(0, -v) ** 2, 0); }); const ord = [...rs].sort((a, b) => a.fit - b.fit);
    const yw = mean.map((_, i) => wts.reduce((a, w, j) => a + w * ys[ord[j].k][i], 0)); mean = mean.map((m, i) => m + sigma * yw[i]);
    ps = ps.map((p, i) => (1 - cs) * p + Math.sqrt(cs * (2 - cs) * mueff) * yw[i] / Math.sqrt(C[i])); const pn = Math.hypot(...ps), hs = +(pn / Math.sqrt(1 - (1 - cs) ** (2 * (g + 1))) / chiN < 1.4 + 2 / (n + 1));
    pc = pc.map((p, i) => (1 - cc) * p + hs * Math.sqrt(cc * (2 - cc) * mueff) * yw[i]); C = C.map((c, i) => (1 - c1 - cmu) * c + c1 * pc[i] ** 2 + cmu * wts.reduce((a, w, j) => a + w * ys[ord[j].k][i] ** 2, 0)); sigma *= Math.exp((cs / damps) * (pn / chiN - 1));
    if (g % 5 === 4 || g === gens - 1) { const x = clip(mean), r = (await evalAll([x], check))[0]; if (r.cost < best.cost) { best = { cost: r.cost, x, parts: r.parts, falls: r.falls }; save(best); } console.log('gen', g + 1, 'mean', show(r), '| best', best.cost.toFixed(2), 'top', ord[0].cost.toFixed(1), 'mid', ord[mu - 1].cost.toFixed(1), 'sigma', sigma.toFixed(3), ((Date.now() - T0) / 1000).toFixed(0) + 's'); }
  }
  for (const w of workers) w.terminate();
}
