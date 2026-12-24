// CMA-ES tuner. usage: node opt.mjs run|walk <generations> <popsize> [startfile]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { WALK, RUN } from '../src/config.js';
const SPACE = {
  run: () => {
    const G = RUN, s = [];
    const row = (i, k, lo, hi) => s.push([G.table[i], k, lo, hi]);
    row(0,'step',.29,.42);row(1,'step',.27,.39);row(2,'step',.22,.34);
    row(0,'duty',.30,.47);row(1,'duty',.26,.45);row(2,'duty',.22,.40);
    row(0,'h',.88,.97);row(1,'h',.88,.97);row(2,'h',.87,.97);
    row(0,'lift',.1,.32);row(1,'lift',.15,.38);row(2,'lift',.2,.45);
    row(0,'lean',-.05,.2);row(1,'lean',-.05,.3);row(2,'lean',0,.4);
    const p = (k, lo, hi) => s.push([G, k, lo, hi]);
    p('legKp',400,1600);p('legKd',35,80);p('capThigh',150,500);p('capKnee',300,1000);
    p('trunkKp',30,260);p('trunkKd',8,40);p('trunkCap',30,150);
    p('heightKp',20,200);p('heightKd',4,30);p('tilt',.2,10);p('yaw',.2,6);
    p('copStart',-.04,.1);p('copEnd',.05,.165);p('copGain',0,.15);p('land',0,1.2);p('soonest',.05,.14);p('reach',.45,.75);
    p('footAcc',20,90);p('footAccV',0,25);p('airAcc',0,40);p('heel',.2,1.1);p('half',.3,.7);p('brake',.0,.2);p('crossShort',-.1,.08);p('crossLong',-.15,.06);
    s.push([G.width,0,.04,.2]);s.push([G.width,1,.02,.18]);
    return s;
  },
  walk: () => {
    const G = WALK, s = [];
    const row = (i, k, lo, hi) => s.push([G.table[i], k, lo, hi]);
    row(0,'step',.34,.52);row(1,'step',.38,.6);row(2,'step',.4,.6);row(3,'step',.36,.52);
    row(0,'duty',.55,.68);row(1,'duty',.55,.67);row(2,'duty',.54,.64);row(3,'duty',.52,.62);
    row(1,'h',.96,.992);row(2,'h',.955,.992);row(3,'h',.93,.99);
    row(1,'lift',.05,.12);row(2,'lift',.05,.13);row(3,'lift',.06,.16);
    row(1,'lean',-.03,.1);row(2,'lean',-.03,.14);row(3,'lean',-.02,.2);
    const p = (k, lo, hi) => s.push([G, k, lo, hi]);
    p('legKp',300,1500);p('legKd',30,80);p('capThigh',60,250);p('capKnee',120,500);
    p('trunkKp',20,200);p('trunkKd',6,35);p('trunkCap',10,80);
    p('heightKp',30,160);p('heightKd',8,30);p('tilt',.2,10);p('yaw',.2,6);
    p('copBack',-.05,.02);p('copFront',.08,.16);p('copSide',.015,.036);p('copFwd',.0,.09);p('land',0,1.2);p('soonest',.05,.14);p('reach',.38,.6);
    p('footAcc',20,80);p('peel',.2,1.1);p('crossShort',.05,.13);p('crossLong',-.12,.06);
    s.push([G.width,0,.16,.32]);s.push([G.width,1,.06,.2]);
    return s;
  },
};
const mode = isMainThread ? process.argv[2] : workerData.mode;
const space = SPACE[mode]();
const get = () => space.map(([o, k, lo, hi]) => (o[k] - lo) / (hi - lo));
const set = (x) => space.forEach(([o, k, lo, hi], i) => { o[k] = lo + (hi - lo) * Math.min(1, Math.max(0, x[i])); });

if (!isMainThread) {
  const { makeSim, run, fallen, Vector3 } = await import('./harness.mjs');
  const go = (i, v, h) => { i.heading = h; i.move.set(Math.sin(h) * v, 0, Math.cos(h) * v); };
  const push = (sim, x, z) => sim.brain.push({ x, y: 0, z });
  const S = {
    run: [
      [7, 2.5, (t, i) => go(i, 2.5, 0)], [7, 3.4, (t, i) => go(i, 3.4, 0)], [7, 4.4, (t, i) => go(i, 4.4, 0)], [7, 5.4, (t, i) => go(i, 5.4, 0)],
      [6.5, 3.0, (t, i) => go(i, 3.0, t < 2.6 ? 0 : 1.57)], [6.5, 3.2, (t, i) => go(i, 3.2, t < 2.6 ? 0 : -3.1)], [7, 3.4, (t, i) => go(i, 3.4, t < 2.5 ? 0 : (t - 2.5) * -0.6)],
      [9, null, (t, i) => go(i, t < 2 ? 1.2 : t < 5.5 ? 3.4 : 1.2, 0)], [8, null, (t, i) => go(i, t % 4 < 2.7 ? 3.6 : 0, 0)],
      [7, 3.2, (t, i, s, n) => { go(i, 3.2, 0); if (n === 720) push(s, 26, 0); if (n === 1070) push(s, -26, 0); if (n === 1400) push(s, 0, -24); }],
      [7, 3.4, (t, i, s, n) => { go(i, 3.4, 0); if (n === 640 || n === 1130) i.jump = true; }],
    ],
    walk: [
      [6, 0.5, (t, i) => go(i, 0.5, 0)], [7, 1.0, (t, i) => go(i, 1.0, 0)], [7, 1.4, (t, i) => go(i, 1.4, 0)], [7, 1.8, (t, i) => go(i, 1.8, 0)],
      [6.5, null, (t, i) => go(i, 1.4, t < 2.2 ? 0 : -3.1)], [7, 1.4, (t, i) => go(i, 1.4, t < 2 ? 0 : (t - 2) * 1.0)], [6, null, (t, i) => go(i, 0, t < 0.5 ? 0 : t < 3.2 ? 3 : 0.3)],
      [8, null, (t, i) => go(i, t % 3 < 1.9 ? 1.5 : 0, 0)], [7, null, (t, i) => { i.strafe = true; i.heading = 0; i.move.set(t < 3.5 ? 0.8 : -0.8, 0, 0); }],
      [7, 1.2, (t, i, s, n) => { go(i, 1.2, 0); if (n === 600) push(s, 32, 0); if (n === 1000) push(s, -32, 0); if (n === 1350) push(s, 0, 32); }],
      [7, null, (t, i, s, n) => { go(i, 0, 0); if (n === 300) push(s, 45, 0); if (n === 800) push(s, 0, 48); if (n === 1200) push(s, -30, -36); }],
    ],
  }[mode];
  const up = new Vector3();
  const evalOne = (x) => {
    set(x); let cost = 0; const parts = [];
    for (const [T, vref, f] of S) {
      const sim = makeSim(); run(sim, 0.4); const b = sim.brain, t0 = b.time; let n = 0, fell = null, tilt = 0, ve = 0, vn = 0, tq = 0, vz = 0, k = 0;
      const N = Math.round(T * 240);
      for (; n < N; n++) {
        const t = b.time - t0; f(t, b.input, sim, n); b.tick(); sim.world.step();
        if (n % 8 === 0) {
          if (fallen(sim)) { fell = t; break; }
          up.set(0, 1, 0).applyQuaternion(b.chest.q); const p = up.dot(b.fwd) - b.gait.now.lean, r = up.dot(b.left); tilt += p * p + 1.5 * r * r;
          for (const q of sim.rig.parts) tq += q.torque.lengthSq(); vz += (b.pelvis.v.y) ** 2; k++;
          if (vref && t > 2.2) { ve += Math.min(0, b.balance.vel.dot(b.fwd) - vref) ** 2 + 0.4 * Math.max(0, b.balance.vel.dot(b.fwd) - vref) ** 2 + 0.5 * b.balance.vel.dot(b.left) ** 2; vn++; }
        }
      }
      sim.world.free();
      let c = 12 * (tilt / k) * 4 + 1.5e-6 * tq / k * (mode === 'run' ? 0.5 : 2) + (vn ? (mode === 'run' ? 16 : 5) * ve / vn / (vref * vref) : 0);
      c = Math.min(c, 5);
      if (fell !== null) c = 6.5 + 8 * (1 - fell / T);
      parts.push(c); cost += c;
    }
    return { cost, parts };
  };
  parentPort.on('message', ({ id, x }) => { let r; try { r = evalOne(x); } catch (e) { r = { cost: 999, parts: [String(e)] }; } parentPort.postMessage({ id, ...r }); });
  parentPort.postMessage({ ready: true });
} else {
  const gens = +process.argv[3] || 30, lam = +process.argv[4] || 14, file = `/tmp/best_${mode}.json`, start = process.argv[5];
  const n = space.length; let mean = get().map((v) => Math.min(1, Math.max(0, v))); if (start && existsSync(start)) mean = JSON.parse(readFileSync(start)).x;
  const W = 2, workers = []; const pending = new Map(); let idc = 0;
  for (let i = 0; i < W; i++) { const w = new Worker(new URL(import.meta.url), { workerData: { mode } }); await new Promise((r) => w.once('message', r)); w.on('message', (m) => { pending.get(m.id)(m); pending.delete(m.id); }); workers.push(w); }
  const call = (w, x) => new Promise((r) => { const id = idc++; pending.set(id, r); w.postMessage({ id, x }); });
  const evalAll = async (xs) => { const out = new Array(xs.length); let next = 0; await Promise.all(workers.map(async (w) => { while (next < xs.length) { const i = next++; out[i] = await call(w, xs[i]); } })); return out; };
  // standard CMA-ES
  const mu = lam >> 1; let wts = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)); const sw = wts.reduce((a, b) => a + b); wts = wts.map((w) => w / sw);
  const mueff = 1 / wts.reduce((a, w) => a + w * w, 0), cc = (4 + mueff / n) / (n + 4 + 2 * mueff / n), cs = (mueff + 2) / (n + mueff + 5), c1 = 2 / ((n + 1.3) ** 2 + mueff), cmu = Math.min(1 - c1, 2 * (mueff - 2 + 1 / mueff) / ((n + 2) ** 2 + mueff)), damps = 1 + 2 * Math.max(0, Math.sqrt((mueff - 1) / (n + 1)) - 1) + cs;
  let sigma = 0.12, pc = Array(n).fill(0), ps = Array(n).fill(0), C = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => +(i === j))), B = C.map((r) => [...r]), D = Array(n).fill(1);
  const chiN = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n)); const randn = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const jacobi = (A) => { const a = A.map((r) => [...r]), V = A.map((_, i) => A.map((_, j) => +(i === j))); for (let sweep = 0; sweep < 30; sweep++) { let off = 0; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p][q] ** 2; if (off < 1e-18) break; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) { if (Math.abs(a[p][q]) < 1e-15) continue; const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c; for (let k = 0; k < n; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; } for (let k = 0; k < n; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; } for (let k = 0; k < n; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; } } } return { d: a.map((r, i) => r[i]), V }; };
  let best = { cost: Infinity }; const base = (await evalAll([mean]))[0]; console.log('start', base.cost.toFixed(2), base.parts.map((v) => v.toFixed?.(2) ?? v).join(' ')); best = { cost: base.cost, x: [...mean], parts: base.parts };
  const save = () => { set(best.x); writeFileSync(file, JSON.stringify({ cost: best.cost, parts: best.parts, x: best.x, WALK, RUN }, null, 1)); };
  const tStart = Date.now();
  for (let g = 0; g < gens; g++) {
    const zs = [], xs = [];
    for (let k = 0; k < lam; k++) { const z = Array.from({ length: n }, randn), y = B.map((r) => r.reduce((a, b, j) => a + b * D[j] * z[j], 0)); zs.push(y); xs.push(mean.map((m, i) => m + sigma * y[i])); }
    const rs = await evalAll(xs); rs.forEach((r, k) => { r.k = k; r.fit = r.cost + 20 * xs[k].reduce((a, v) => a + Math.max(0, v - 1) ** 2 + Math.max(0, -v) ** 2, 0); }); const ord = [...rs].sort((a, b) => a.fit - b.fit);
    if (ord[0].cost < best.cost) { best = { cost: ord[0].cost, x: xs[ord[0].k].map((v) => Math.min(1, Math.max(0, v))), parts: ord[0].parts }; save(); }
    const yw = mean.map((_, i) => wts.reduce((a, w, j) => a + w * zs[ord[j].k][i], 0)); mean = mean.map((m, i) => m + sigma * yw[i]);
    const Bt = mean.map((_, j) => B.reduce((a, r, i) => a + r[j] * yw[i], 0)).map((v, j) => v / D[j]); const Cy = B.map((r) => r.reduce((a, b, j) => a + b * Bt[j], 0));
    ps = ps.map((p, i) => (1 - cs) * p + Math.sqrt(cs * (2 - cs) * mueff) * Cy[i]); const pn = Math.hypot(...ps); const hs = +(pn / Math.sqrt(1 - (1 - cs) ** (2 * (g + 1))) / chiN < 1.4 + 2 / (n + 1));
    pc = pc.map((p, i) => (1 - cc) * p + hs * Math.sqrt(cc * (2 - cc) * mueff) * yw[i]);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let s = 0; for (let k = 0; k < mu; k++) s += wts[k] * zs[ord[k].k][i] * zs[ord[k].k][j]; C[i][j] = (1 - c1 - cmu) * C[i][j] + c1 * (pc[i] * pc[j] + (1 - hs) * cc * (2 - cc) * C[i][j]) + cmu * s; }
    sigma *= Math.exp((cs / damps) * (pn / chiN - 1)); const e = jacobi(C); D = e.d.map((v) => Math.sqrt(Math.max(v, 1e-12))); B = e.V;
    if (g % 3 === 0 || g === gens - 1) console.log('gen', g, 'best', best.cost.toFixed(2), 'med', ord[lam >> 1].cost.toFixed(1), 'sigma', sigma.toFixed(3), ((Date.now() - tStart) / 1000).toFixed(0) + 's', best.parts.map((v) => v.toFixed?.(1) ?? v).join(' '));
  }
  save(); for (const w of workers) w.terminate();
}
