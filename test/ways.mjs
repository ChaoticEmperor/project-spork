// Walking backwards, sideways and in a crouch: how steady is he?
//   node test/ways.mjs [back,left,right,sneak|all] [runs] [first seed] '{"BACK.strike":0.15}' …      (every setting plays the same seeds)
// Every run stands a while, sets off, and gets a small nudge after 4 s. `start` looks at the first 4 s, the rest from the 5th second on.
import { makeSim, run, fallen, Vector3 } from './harness.mjs';
import * as C from '../src/config.js';
import { random } from './situations.mjs';

const MOVES = { back: [0, -0.9], left: [0.7, 0], right: [-0.7, 0], fast: [0.85, 0], sneak: [0, 0.57, true] };
const [, , names = 'all', runs = '12', first = '1', ...patches] = process.argv, DEG = 180 / Math.PI;
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1), span = (a) => Math.max(...a) - Math.min(...a), spread = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const yaw = (q) => { const f = new Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z) * DEG; };

for (const name of names === 'all' ? Object.keys(MOVES) : names.split(',')) for (const patch of ['{}', ...patches]) {
  const undo = []; for (const [k, v] of Object.entries(JSON.parse(patch))) { const [t, n] = k.split('.'); undo.push([C[t], n, C[t][n]]); C[t][n] = v; }
  const [x, z, crouch] = MOVES[name], n = Math.hypot(x, z), out = {}, put = (k, v) => (out[k] ??= []).push(v); let falls = 0;
  for (let i = 0; i < +runs; i++) {
    const R = random(+first + i), s = makeSim(), b = s.brain, go = 1 + R() * 2, a = R() * 6.28; let from = null, nudged = false, down = false;
    const early = [], on = [], off = [], hips = [], chest = [], high = [], steps = [];
    run(s, go + 13, { onTick: (t) => {
      b.input.strafe = !crouch; b.input.crouch = !!crouch; b.input.heading = 0; if (fallen(s)) down = true;
      if (t > go) {
        b.input.move.set(x, 0, z); const c = b.balance.com; from ??= c.clone();
        const along = ((c.x - from.x) * x + (c.z - from.z) * z) / n, aside = ((c.x - from.x) * z - (c.z - from.z) * x) / n;
        if (t < go + 4) early.push(Math.abs(aside));
        if (t > go + 5) { on.push(along); off.push(aside); hips.push(yaw(b.pelvis.q)); chest.push(yaw(b.chest.q)); high.push(b.pelvis.p.y); for (const e of b.events) if (e.type === 'step') steps.push([on.length, e.p.clone()]); }
      }
      if (!nudged && t > go + 4) { nudged = true; b.push(new Vector3(8 * Math.cos(a), 0, 8 * Math.sin(a)), 'pelvis'); }
      b.events.length = 0;
    } });
    s.world.free(); if (down) { falls++; continue; }
    const wide = steps.slice(1).map(([, p], k) => Math.abs((p.x - steps[k][1].x) * z - (p.z - steps[k][1].z) * x) / n), T = (steps.at(-1)[0] - steps[0][0]) / 240;
    put('m/s', (on.at(-1) - on[0]) / (on.length / 240)); put('steps/min', (steps.length - 1) / T * 60); put('start: aside cm', Math.max(...early) * 100); put('wander cm', span(off) * 100);
    put('step width differs by cm', spread(wide) * 100); put('hips turn deg', span(hips)); put('chest turns deg', span(chest)); put('hips up and down cm', span(high) * 100);
  }
  for (const [o, k, v] of undo) o[k] = v;
  console.log(name.padEnd(6), patch.padEnd(4), `falls ${falls}/${runs} `, Object.entries(out).map(([k, v]) => `${k} ${mean(v).toFixed(k === 'm/s' ? 2 : 1)}`).join(' · '));
}
