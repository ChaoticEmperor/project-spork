// Records our actions (src/actions.js) for actions.py: every body part, 120 times a second.
//   node compare/tools/actions.mjs out.json [runs] [first seed]
import { writeFileSync } from 'node:fs';
const { makeSim, run } = await import('../../test/harness.mjs'), { ACTIONS } = await import('../../src/config.js');
const [,, file, N = 6, first = 1] = process.argv, out = {};
for (const name of Object.keys(ACTIONS)) for (let k = +first; k < +first + +N; k++) {
  const s = makeSim(), b = s.brain; run(s, 0.6); b.push({ x: (k % 5 - 2) * 4, y: 0, z: (k % 7 - 3) * 3 }); run(s, 3 + (k % 5) * 0.3); b.input.act = name;
  const R = { front: 0, gave: false, h: b.heading, t: [], f: [], ball: null }; let i = 0;
  run(s, 6.5, { onTick: () => { const A = b.actions; if (A.on) { R.front = A.front; if (A.leaving) R.gave = true; if (i++ % 2 === 0) { R.t.push(A.clock); R.f.push(b.rig.parts.map((p) => [p.p.x, p.p.y, p.p.z, p.q.x, p.q.y, p.q.z, p.q.w].map((x) => +x.toFixed(5)))); } } if (A.ball?.left) R.ball ??= A.ball.left; } });
  (out[name] ??= []).push(R); s.world.free();
}
writeFileSync(file, JSON.stringify(out)); console.log(Object.entries(out).map(([k, r]) => `${k} ${r.length} runs, gave way ${r.filter((x) => x.gave).length}`).join('\n'));
