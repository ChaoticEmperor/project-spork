// Getting into, out of and around the crouch, which no other test covers. Every line: falls, and the fastest he slides about (m/s, middle and worst run).
//   node test/crouch.mjs [runs] [part of a name] ['{"CROUCH.lean":0.7}']     FROM=200 first seed, CORES=4, ROOT=other copy of the game
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cpus } from 'node:os';
const ROOT = process.env.ROOT ?? fileURLToPath(new URL('..', import.meta.url)), N = +(process.argv[2] ?? 24), F = +(process.env.FROM ?? 200), only = process.argv[3] ?? '', set = JSON.parse(process.argv[4] ?? '{}');
const go = (i, v, h) => { if (v && h !== undefined) i.heading = h; const a = h ?? i.heading; i.move.set(Math.sin(a) * v, 0, Math.cos(a) * v); };
// (t from the order on, input, seed)
const S = {
  'get down': (t, i) => { i.crouch = t > 0; },
  'down and up': (t, i) => { i.crouch = t > -2.5 && t < 0; },
  'tap it quickly': (t, i, k) => { i.crouch = t > -2 && (t + 3) % (.5 + k % 16 * .05) < .3 + k % 16 * .02; },
  'run 3.3, let go, crouch': (t, i) => { go(i, t < 0 ? 3.3 : 0); i.crouch = t > 0; },
  'run 3.3, crouch, let go 0.4 s later': (t, i) => { go(i, t < .4 ? 3.3 : 0); i.crouch = t > 0; },
  'run 3.3, crouch, let go 1 s later': (t, i) => { go(i, t < 1 ? 3.3 : 0); i.crouch = t > 0; },
  'run 3.3, let go, crouch 0.4 s later': (t, i) => { go(i, t < 0 ? 3.3 : 0); i.crouch = t > .4; },
  'walk 1.35, let go, crouch': (t, i) => { go(i, t < 0 ? 1.35 : 0); i.crouch = t > 0; },
  'crouch, then sneak': (t, i) => { i.crouch = t > -2.5; go(i, t > 0 ? .6 : 0); },
  'sneak 0.95, stop': (t, i) => { i.crouch = true; go(i, t > -2.5 && t < 0 ? .95 : 0); },
  'sneak 0.6, stop': (t, i) => { i.crouch = true; go(i, t > -2.5 && t < 0 ? .6 : 0); },
  'sneak zigzag, stop': (t, i, k) => { i.crouch = true; go(i, t > -2 && t < 1.5 ? .6 : 0, t < 0 ? 0 : k % 2 ? 1.2 : -1.2); },
  'crouch, turn 45': (t, i, k) => { i.crouch = t > -2.5; i.heading = t > 0 ? (k % 2 ? .78 : -.78) : 0; },
  'crouch, turn 90': (t, i, k) => { i.crouch = t > -2.5; i.heading = t > 0 ? (k % 2 ? 1.57 : -1.57) : 0; },
  'crouch, turn 170': (t, i, k) => { i.crouch = t > -2.5; i.heading = t > 0 ? (k % 2 ? 3 : -3) : 0; },
  'crouch, up into a run': (t, i, k) => { i.crouch = t > -2.5 && t < 0; go(i, t > 0 ? 3.3 : 0, t > 0 ? k % 3 - 1 : 0); },
  'crouch, jump, run': (t, i, k) => { i.crouch = t > -2 && t < 0; if (t > 0 && !i.jumped) i.jumped = i.jump = true; go(i, t > .8 ? 3.3 : 0, t > .8 ? k % 3 - 1 : 0); },
};
if (process.env.ONE) {
  const { makeSim, run, fallen } = await import(ROOT + '/test/harness.mjs'), CFG = await import(ROOT + '/src/config.js');
  for (const [k, v] of Object.entries(set)) { const [g, m] = k.split('.'); CFG[g][m] = v; }
  const f = S[process.env.ONE], at = [], side = [], rest = []; let fell = 0;
  for (let k = F; k < F + N; k++) {
    const s = makeSim(), b = s.brain; run(s, .5 + (k % 19) * .1); b.push({ x: (k % 5 - 2) * 4, y: 0, z: (k % 7 - 3) * 3 }); run(s, .4);
    const t0 = b.time + 3 + (k % 13) * .05; let down = 0, w = 0, last = 0;
    run(s, 9, { onTick: () => { const t = b.time - t0; f(t, b.input, k); b.events.length = 0; if (t > 0) { const v = Math.abs(b.balance.vel.dot(b.left)); w = Math.max(w, v); if (b.balance.vel.length() > .15) last = t; } if (!down && fallen(s)) down = t || 1; } });
    if (down) { fell++; at.push(k + ':' + down.toFixed(1)); } else { side.push(w); rest.push(last); } s.world.free();
  }
  const mid = (a) => { a.sort((x, y) => x - y); return (a[a.length >> 1] ?? 0).toFixed(2) + ' / ' + (a.at(-1) ?? 0).toFixed(2); };
  console.log(`${process.env.ONE.padEnd(38)} fell ${String(fell).padStart(2)}/${N}  sideways ${mid(side)}  at rest after ${mid(rest)} s  ${at.join(' ')}`);
} else {
  const todo = Object.keys(S).filter((n) => n.includes(only)), out = {};
  await Promise.all(Array.from({ length: +(process.env.CORES ?? cpus().length) }, async () => {
    while (todo.length) { const n = todo.shift(); await new Promise((ok) => { const p = spawn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2)], { env: { ...process.env, ONE: n } }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d)); p.on('close', () => { out[n] = o; ok(); }); }); }
  }));
  for (const n of Object.keys(S)) if (out[n]) process.stdout.write(out[n]);
}
