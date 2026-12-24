// Automatic tuner (CMA-ES). It plays randomised situations and keeps the numbers that fall least, keep the
// asked-for speed, stay upright and waste little effort.
//   node test/tune.mjs walk|run <generations> <population> [workers] [start.json]     → /tmp/tuned_<mode>.json
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { WALK, RUN } from '../src/config.js';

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
    s.push([G.width, 0, .16, .32], [G.width, 1, .06, .22]);
    return s;
  },
  run: () => {
    const G = RUN, s = [], row = (i, k, lo, hi) => s.push([G.table[i], k, lo, hi]), p = (k, lo, hi) => s.push([G, k, lo, hi]);
    for (const [k, r] of Object.entries({ step: [[.29, .42], [.27, .39], [.21, .33]], duty: [[.30, .47], [.25, .45], [.20, .38]], h: [[.88, .98], [.88, .98], [.87, .98]], lift: [[.1, .32], [.15, .38], [.2, .45]], lean: [[-.05, .2], [-.05, .3], [0, .4]] })) r.forEach(([lo, hi], i) => row(i, k, lo, hi));
    p('legKp', 400, 1700); p('legKd', 35, 85); p('capThigh', 150, 500); p('capKnee', 300, 1000);
    p('trunkKp', 30, 260); p('trunkKd', 6, 40); p('trunkCap', 30, 160); p('heightKp', 20, 200); p('heightKd', 4, 32); p('tilt', .1, 6); p('yaw', .1, 5);
    p('copStart', -.04, .1); p('copEnd', .05, .165); p('copGain', 0, .15); p('land', -.2, 1); p('soonest', .04, .13); p('reach', .5, .8);
    p('footAcc', 20, 100); p('footAccV', 0, 25); p('airAcc', 0, 40); p('heel', .2, 1.1); p('half', .3, .7); p('brake', 0, .2); p('crossShort', -.1, .08); p('crossLong', -.15, .06);
    s.push([G.width, 0, .04, .2], [G.width, 1, .02, .18]);
    return s;
  },
};
const mode = isMainThread ? process.argv[2] : workerData.mode, space = SPACE[mode]();
const get = () => space.map(([o, k, lo, hi]) => (o[k] - lo) / (hi - lo));
const set = (x) => space.forEach(([o, k, lo, hi], i) => { o[k] = lo + (hi - lo) * Math.min(1, Math.max(0, x[i])); });

if (!isMainThread) {
  const { makeSim, run, fallen, Vector3 } = await import('./harness.mjs');
  const mul = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const go = (i, v, h) => { i.heading = h; i.move.set(Math.sin(h) * v, 0, Math.cos(h) * v); };
  const box = (x, y, z, w, h, d) => ({ p: [x, y, z], s: [w, h, d] });
  // a player with a joystick: every second or two a new speed and direction
  const joystick = (R, speeds, turn) => { let next = 0, h = 0, v = speeds[0]; return (t, b) => { if (t >= next) { next = t + 1 + 1.5 * R(); v = speeds[Math.floor(R() * speeds.length)]; h += (R() * 2 - 1) * (R() < 0.25 ? 3.1 : turn); } go(b.input, v, h); }; };
  const shoves = (R, size, every) => { let next = 1.5 + R(); return (t, b) => { if (t >= next) { next = t + every * (0.8 + 0.4 * R()); const a = R() * 6.283, k = size * (0.7 + 0.3 * R()); b.push({ x: Math.sin(a) * k, y: 0, z: Math.cos(a) * k }); } }; };
  const world = {
    stairs: (R) => { const z = 1.3 + R() * 0.5, r = 0.12 + R() * 0.05, d = 0.36 + R() * 0.06, n = 5, B = []; for (let i = 0; i < n; i++) B.push(box(0, r * (i + 1) / 2, z + (i + 0.5) * d, 4, r * (i + 1), d)); const top = r * n, zd = z + n * d; B.push(box(0, top / 2, zd + 0.7, 4, top, 1.4)); const L = 3.4, a = Math.asin(top / L); B.push({ p: [0, top / 2 - Math.cos(a) * 0.1, zd + 1.4 + Math.cos(a) * L / 2 - Math.sin(a) * 0.1], s: [4, 0.2, L], rx: a }); return B; },
    bars: (R) => { const B = []; let z = 1.4 + R() * 0.6; for (let i = 0; i < 6; i++) { const h = 0.08 + R() * 0.16; B.push(box(0, h / 2, z, 5, h, 0.14)); z += 1.0 + R() * 0.5; } return B; },
    tiles: (R) => { const B = []; for (let r = 0; r < 10; r++) for (let c = 0; c < 5; c++) { const h = 0.03 + R() * 0.13; B.push(box((c - 2) * 0.6, h / 2, 1.2 + r * 0.6, 0.6, h, 0.6)); } return B; },
    drop: (R) => [box(0, 0.2, 1.2, 5, 0.4, 6 + R())],
  };
  // [seconds, reference speed (or null), make(R) → { boxes, pos, act(t, brain) }, weight]
  const S = {
    walk: [
      [6, null, (R) => { const p = shoves(R, 46, 1.7), j = joystick(R, [0, 0, 0.9], 1.2); return { act: (t, b) => { j(t, b); p(t, b); } }; }],
      [9, null, (R) => { const w = 0.9 + 0.45 * R(); return { boxes: world.stairs(R), act: (t, b) => go(b.input, w, 0) }; }],
      [9, null, (R) => ({ boxes: world.bars(R), act: (t, b) => go(b.input, 1.35, 0) })],
      [7, null, (R) => { const w = 0.9 + 0.45 * R(); return { boxes: world.tiles(R), act: (t, b) => go(b.input, w, 0) }; }],
      [8, null, (R) => { const j = joystick(R, [1.35, 1.35, 0.9, 0.5, 0], 1.3); return { act: j }; }],
      [8, null, (R) => { const j = joystick(R, [1.35, 1.35, 0], 1.6), p = shoves(R, 34, 2.2); return { act: (t, b) => { j(t, b); p(t, b); } }; }],
      [5, null, (R) => { const s = R() < 0.5 ? 1 : -1; return { act: (t, b) => go(b.input, 0, t < 0.4 ? 0 : t < 2.6 ? 2.9 * s : 0.2) }; }],
      [6, null, (R) => { const a = R() * 6.28; return { act: (t, b) => { b.input.strafe = true; b.input.heading = 0; b.input.move.set(Math.sin(a + (t > 3 ? 2.5 : 0)) * 0.85, 0, Math.cos(a + (t > 3 ? 2.5 : 0)) * 0.85); } }; }],
      [6, null, (R) => { const j = joystick(R, [1.35, 0.9, 0], 1.2); return { act: (t, b) => { j(t, b); b.input.crouch = t > 0.8 && t < 4.6; } }; }],
      [6, 1.35, () => ({ act: (t, b) => go(b.input, 1.35, 0) })], [6, 1.75, () => ({ act: (t, b) => go(b.input, 1.75, 0) })], [5, 0.6, () => ({ act: (t, b) => go(b.input, 0.6, 0) })],
    ],
    run: [
      [8, null, (R) => { const j = joystick(R, [3.3, 3.3, 4.8, 1.35], 1.5); return { act: j }; }],
      [8, null, (R) => { const j = joystick(R, [3.3, 4.8, 0], 1.0); return { act: j }; }],
      [7, null, (R) => { const s = R() < 0.5 ? 1 : -1, v = 2.8 + R() * 2; return { act: (t, b) => go(b.input, v, t < 2.6 ? 0 : 3.05 * s) }; }],
      [7, null, (R) => { const p = shoves(R, 30, 1.5); return { act: (t, b) => { go(b.input, 3.3, 0); if (t > 2) p(t, b); } }; }],
      [7, null, (R) => { const t1 = 2.4 + R() * 0.4, t2 = t1 + 1.8 + R() * 0.4; let n = 0; return { act: (t, b) => { go(b.input, 3.4, 0); if ((n === 0 && t > t1) || (n === 1 && t > t2)) { n++; b.input.jump = true; } } }; }],
      [6, null, (R) => ({ boxes: world.drop(R), pos: [0, 0.402, -1.2], act: (t, b) => go(b.input, 3.3, 0) })],
      [6, null, (R) => { const h = 0.6 + R() * 0.35, z = 5 + R() * 1.2; let done = false; return { boxes: [box(0, h / 2, z, 5, h, 0.34)], act: (t, b) => { go(b.input, 3.3, 0); if (!done && t > 1 && b.pelvis.p.z > z - 2.6) { done = true; b.input.jump = true; } } }; }],
      [6, null, (R) => { const h = 0.6 + R() * 0.35, z = 6 + R() * 1.2; let done = false; return { boxes: [box(0, h / 2, z, 5, h, 0.34)], act: (t, b) => { go(b.input, 4.8, 0); if (!done && t > 1 && b.pelvis.p.z > z - 3.2) { done = true; b.input.jump = true; } } }; }],
      [7, 3.3, () => ({ act: (t, b) => go(b.input, 3.3, 0) })], [8, 4.8, () => ({ act: (t, b) => go(b.input, 4.8, 0) })], [6, 2.5, () => ({ act: (t, b) => go(b.input, 2.5, 0) })],
      [8, null, (R) => { const w = 0.4 + R() * 0.4; return { act: (t, b) => go(b.input, 3.3, t < 2.4 ? 0 : (t - 2.4) * w) }; }],
    ],
  }[mode];
  const up = new Vector3();
  const evalOne = (x, seed, limit) => {
    set(x); let cost = 0; const parts = [];
    for (let si = 0; si < S.length; si++) {
      const [T, vref, make] = S[si], R = mul(seed * 101 + si * 7919), sc = make(R);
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
      if (vref) { const v = vs / vn; c += (mode === 'run' ? 9 : 6) * Math.abs(1 - Math.min(v / vref, 1.02)) + 0.5 * side / vn; }
      if (sc.boxes && mode === 'walk') c += 2 * Math.max(0, 1 - got / 7);
      c = Math.min(c, 6); if (fell !== null) c = 7 + 7 * (1 - fell / T);
      parts.push(c); cost += c;
      if (cost > limit) return { cost: cost + 3 * (S.length - si - 1), parts, cut: true };       // cannot make the top half any more
    }
    return { cost, parts };
  };
  parentPort.on('message', ({ id, x, seeds, limit }) => { let r; try { const rs = seeds.map((s) => evalOne(x, s, limit)); r = { cost: rs.reduce((a, q) => a + q.cost, 0) / rs.length, parts: rs[0].parts.map((_, i) => rs.reduce((a, q) => a + (q.parts[i] ?? 0), 0) / rs.length), falls: rs.reduce((a, q) => a + q.parts.filter((c) => c >= 7).length, 0) / rs.length }; } catch (e) { r = { cost: 999, parts: [], err: String(e.stack) }; } parentPort.postMessage({ id, ...r }); });
  parentPort.postMessage({ ready: true });
} else {
  const gens = +process.argv[3] || 30, lam = +process.argv[4] || 14, W = +process.argv[5] || 2, file = `/tmp/tuned_${mode}.json`, start = process.argv[6], n = space.length, clip = (x) => x.map((v) => Math.min(1, Math.max(0, v)));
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
