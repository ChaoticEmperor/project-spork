// The gate: is the new version at least as good as the old one? Both play the same tests from the same seeds.
//   node test/gate.mjs [old] [new] [--quick] [--film] [--cost=0.3]
//       old, new = folders or git versions. Default: HEAD against the files on disk
//       --quick  a few minutes instead of a long coffee. It only finds big mistakes: never merge on it alone
//       --film   also draws film strips, old above new, into out/gate/ (needs Python with cairocffi). Look at them yourself
//       --cost   how much more of a desktop core one character may use (per cent)
//   FROM=20001 first seed (every work package has its own block)    JOBS=4 helpers    SECRET=<file> extra stick patterns, see stick.mjs
//
// It says no if: npm test fails · one pattern is worse with p < 0.05 · one group (all stick play, say) or everything together is worse with
// p < 0.02 · everything together falls over 3 in 100 more · too expensive · a run crashes.
// p = how often plain luck would show a difference this big. Between 0.05 and 0.2 the gate plays 60 more runs of that pattern (36 in a quick look) and judges the sum.
// A frozen body, and never getting there, count as a fall. Ends with exit code 0 for yes and 1 for no.
import { fork } from 'node:child_process'; import { availableParallelism } from 'node:os'; import { performance } from 'node:perf_hooks';
import { mkdirSync, rmSync } from 'node:fs'; import { join } from 'node:path';
import { copyOf, ROOT } from './copies.mjs';

const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), [oldV = 'HEAD', newV = ROOT] = args.filter((a) => !a.startsWith('--'));
for (const f of flags) if (!/^--(quick|film|cost=[\d.]+)$/.test(f)) { console.error(`unknown option ${f}`); process.exit(2); }
const quick = flags.includes('--quick'), film = flags.includes('--film'), costMost = +(flags.find((f) => f.startsWith('--cost='))?.slice(7) ?? 0.3);
const FROM = +(process.env.FROM ?? 20001), JOBS = +(process.env.JOBS ?? availableParallelism());
const RUNS = quick ? { stick: 24, walk: 4, run: 4, sprint: 6, obstacles: 4, yard: 0 } : { stick: 60, walk: 24, run: 24, sprint: 24, obstacles: 48, yard: 8 };
const MORE = quick ? 36 : 60, SURE = 0.05, SUREALL = 0.02, UNSURE = 0.2, MOST = 3;            // runs added when unsure, p limits for one pattern, for a whole group or everything, and for playing more; falls per 100 runs that all together may cost
const LABEL = { stick: 'Stick play', walk: 'Walking, random play', run: 'Running, random play', sprint: 'Long sprint', obstacles: 'Obstacles', yard: 'Yard bots' };

// ── statistics ──
const logF = [0]; const lf = (n) => { for (let i = logF.length; i <= n; i++) logF.push(logF[i - 1] + Math.log(i)); return logF[n]; };
// Fisher's exact test, both sides: a of n fell before, b of m now
export function fisher(a, n, b, m) {
  const k = a + b, p = (x) => Math.exp(lf(n) - lf(x) - lf(n - x) + lf(m) - lf(k - x) - lf(m - k + x) - lf(n + m) + lf(k) + lf(n + m - k)), here = p(a); let sum = 0;
  for (let x = Math.max(0, k - m); x <= Math.min(k, n); x++) if (p(x) <= here * (1 + 1e-7)) sum += p(x);
  return Math.min(1, sum);
}

// ── helpers that play the runs, one per core ──
class Crew {
  constructor(n) { this.free = Array.from({ length: n }, () => this.#hire()); this.all = [...this.free]; this.jobs = []; this.waiting = new Map(); this.id = 0; }
  #hire() {
    const w = fork(new URL('./gate-worker.mjs', import.meta.url).pathname, { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    w.on('message', ({ id, out }) => { this.waiting.get(id)(out); this.waiting.delete(id); this.free.push(w); this.#next(); });
    w.on('exit', (code) => { if (!this.done) { console.error(`\nGATE BROKEN: a helper stopped by itself (${code})`); process.exit(2); } });
    return w;
  }
  play(job) { return new Promise((ok) => { this.jobs.push([++this.id, job]); this.waiting.set(this.id, ok); this.#next(); }); }
  #next() { while (this.free.length && this.jobs.length) { const [id, job] = this.jobs.shift(); this.free.pop().send({ id, ...job }); } }
  stop() { this.done = true; for (const w of this.all) w.kill(); }
}
const failed = (r) => r.fell !== null || r.froze || r.stuck;
const count = (list) => list.filter(failed).length;

// play one pattern on both versions, in small portions so that every core stays busy until the end
async function playBoth(crew, row, from, n) {
  const step = 4, jobs = []; planned += 2 * n;
  for (let k = from; k < from + n; k += step) for (const side of ['old', 'new']) {
    const seeds = Array.from({ length: Math.min(step, from + n - k) }, (_, i) => k + i);
    jobs.push(crew.play({ root: roots[side], group: row.group, name: row.name, seeds }).then((r) => { row[side].push(...r); played += r.length; }));
  }
  await Promise.all(jobs); row.p = fisher(count(row.old), row.old.length, count(row.new), row.new.length);
}
const worse = (row) => count(row.new) / row.new.length > count(row.old) / row.old.length;

// ── what one character costs: both versions in this one process, taking turns ──
async function cost() {
  const sims = {}, BLOCK = 48, out = [];
  for (const side of ['old', 'new']) { const { makeSim, run } = await import(roots[side] + '/test/harness.mjs'), { go } = await import(roots[side] + '/test/scen.mjs'); sims[side] = { makeSim, run, go }; }
  for (const v of [0, 1.35, 3.3]) {
    const at = {}, us = { old: [], new: [] };
    for (const side of ['old', 'new']) { const { makeSim, run, go } = sims[side], s = makeSim(); at[side] = () => run(s, BLOCK / 240, { onTick: () => { go(s.brain.input, v, 0); s.brain.events.length = 0; } }); for (let i = 0; i < 25; i++) at[side](); }
    for (let i = 0; i < 160; i++) for (const side of i % 2 ? ['old', 'new'] : ['new', 'old']) { const t = performance.now(); at[side](); us[side].push((performance.now() - t) * 1000 / BLOCK); }
    const quarter = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 4)];                 // the calm quarter: the rest is other programs getting in the way
    out.push({ v, old: quarter(us.old) * 240 / 1e4, new: quarter(us.new) * 240 / 1e4 });       // µs per tick → per cent of a core
  }
  return out;
}

// ── film strips: the same scene, old in the upper row, new below ──
async function films() {
  const { execFileSync } = await import('node:child_process'), dir = join(ROOT, 'out', 'gate'); mkdirSync(dir, { recursive: true });
  const P = Math.PI, SCENES = { walk: [4, 1.2, (t, i, go) => go(i, 1.35, 0)], run: [4, 0.8, (t, i, go) => go(i, 3.3, 0)], stop: [3.9, 1.6, (t, i, go) => go(i, t < 4 ? 3.3 : 0, 0)], turn90: [3.9, 1.6, (t, i, go) => go(i, 1.35, t < 4 ? 0 : P / 2)] };
  for (const [name, [from, dur, act]] of Object.entries(SCENES)) {
    let both = null, tools;
    for (const side of ['old', 'new']) {
      tools = await import(roots[side] + '/test/harness.mjs'); const { go } = await import(roots[side] + '/test/scen.mjs'), s = tools.makeSim(); let last = -1;
      tools.run(s, from + dur + 0.05, { onTick: (t) => { act(t, s.brain.input, go); if (t >= from && s.frames.length < 14 && t - last >= dur / 14 - 1e-6) { last = t; const f = tools.snapshot(s); s.frames.push({ ...f, label: side + ' ' + f.label }); } } });
      if (both) both.frames.push(...s.frames); else both = s;
    }
    for (const view of ['side', 'front']) { const json = join(dir, 'f.json'); tools.saveFilm(both, json); execFileSync('python3', [join(ROOT, 'test', 'film.py'), json, join(dir, `${name}-${view === 'front' ? 'behind' : view}.png`), '14', view]); }
  }
  rmSync(join(dir, 'f.json')); return dir;
}

// ── the whole thing ──
const started = performance.now(), roots = {}; let played = 0, planned = 0;
const since = () => { const s = (performance.now() - started) / 1000; return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`; };
async function main() {
  try { roots.old = copyOf(oldV, 'gate-old'); roots.new = copyOf(newV, 'gate-new'); } catch (e) { console.error(e.message); process.exit(2); }
  const { GROUPS } = await import(roots.new + '/test/runs.mjs'), no = [], maybe = [], notes = [];
  console.log(`old: ${oldV}\nnew: ${newV}\n${quick ? 'quick look' : 'full gate'}, seeds from ${FROM}, ${JOBS} helpers`);
  const crew = new Crew(JOBS), rows = Object.keys(RUNS).filter((g) => RUNS[g]).flatMap((group) => GROUPS[group].names.map((name) => ({ group, name, old: [], new: [] })));
  const ticker = setInterval(() => process.stderr.write(`  … ${played} of ${planned} runs, ${since()}\n`), 30000);

  // 1. npm test, new version only. Badly broken there means no need to go on
  const suite = await Promise.all(['walk', 'run', 'freeze', 'crouch', 'touch'].map((part) => crew.play({ root: roots.new, suite: part })));
  const good = suite.reduce((s, r) => s + r.ok, 0), bad = suite.flatMap((r) => r.bad), crash = suite.find((r) => r.crash)?.crash;
  console.log(`\nnpm test: ${good} of ${good + bad.length}` + (bad.length ? '\n  ' + bad.join('\n  ') : ''));
  if (crash || bad.length > good) { if (crash) console.log(crash); clearInterval(ticker); crew.stop(); console.log(`\nVERDICT: NO. The new version ${crash ? 'does not even run' : 'fails most of npm test'}, so nothing else was played (${since()}).`); process.exitCode = 1; return; }
  if (bad.length || !good) no.push(`npm test: ${bad.length} of ${good + bad.length} fail`);

  // 2. all patterns, then more runs wherever luck and harm cannot be told apart yet
  await Promise.all(rows.map((r) => playBoth(crew, r, r.group === 'yard' ? 0 : FROM, RUNS[r.group])));
  const sum = (group) => { const R = rows.filter((r) => r.group === group), o = R.flatMap((r) => r.old), n = R.flatMap((r) => r.new); return { group, old: o, new: n, p: fisher(count(o), o.length, count(n), n.length) }; };
  const lost = rows.some((r) => worse(r) && r.p < SURE) || Object.keys(RUNS).some((g) => RUNS[g] && worse(sum(g)) && sum(g).p < SUREALL);   // the answer is no already: save the time
  const again = lost ? [] : rows.filter((r) => r.group !== 'yard' && worse(r) && r.p >= SURE && r.p < UNSURE); for (const r of again) r.first = `${count(r.old)} → ${count(r.new)} of ${r.old.length}`;
  await Promise.all(again.map((r) => playBoth(crew, r, FROM + RUNS[r.group], MORE)));
  clearInterval(ticker); crew.stop();

  // 3. the report
  const mean = (list, k) => list.reduce((s, r) => s + (r[k] ?? 0), 0) / list.length, pct = (x) => (x * 100).toFixed(0) + '%';
  const line = (label, o, n, p, extra = '') => console.log(`  ${label.padEnd(24)} ${(count(o) + ' → ' + count(n)).padStart(9)} of ${String(o.length).padEnd(5)} p ${p < 0.01 ? '<.01' : p.toFixed(2)} ${extra}`);
  for (const group of Object.keys(RUNS)) {
    const R = rows.filter((r) => r.group === group); if (!R.length) continue;
    const { old: o, new: n, p } = sum(group); console.log(`\n${LABEL[group]}: falls, old → new`);
    let quiet = 0;
    for (const r of R) {
      const say = worse(r) && r.p < UNSURE ? (r.p < SURE ? '← WORSE' : '← perhaps worse') : '';
      if (group !== 'stick' && !say && count(r.old) + count(r.new) < 3) { quiet++; continue; }
      const vo = mean(r.old, 'speed'), vn = mean(r.new, 'speed'), lag = group === 'stick' ? `, hips ${(mean(r.old, 'lag') * 57.3).toFixed(0)}° → ${(mean(r.new, 'lag') * 57.3).toFixed(0)}° off the stick` : '';
      line(/^\d+$/.test(r.name) ? 'situation ' + r.name : r.name, r.old, r.new, r.p, (vo ? `${vo.toFixed(2)} → ${vn.toFixed(2)} m/s${lag} ` : '') + say + (r.first ? ` (first ${r.first}, so more runs)` : ''));
      if (vo && vn < vo * 0.9) notes.push(`${LABEL[group]}, ${r.name}: ${pct(1 - vn / vo)} slower. Slow is safe, so fewer falls there may be no gain`);
      if (say.includes('WORSE')) no.push(`${LABEL[group]}, ${r.name}: ${count(r.old)} → ${count(r.new)} falls of ${r.old.length}, p ${r.p.toFixed(3)}`); else if (say) maybe.push(`${r.name} ${count(r.old)} → ${count(r.new)} of ${r.old.length} (p ${r.p.toFixed(2)})`);
    }
    if (quiet) console.log(`  ${quiet} more with hardly a fall in either`);
    if (R.length > 1) { // many small losses that no single pattern can prove
      const bad = p < SUREALL && worse({ old: o, new: n }); line('together', o, n, p, bad ? '← WORSE' : '');
      if (bad) no.push(`${LABEL[group]} together: ${count(o)} → ${count(n)} falls of ${o.length}, p ${p.toFixed(3)}`);
    }
    if (group === 'obstacles' || group === 'yard') console.log(`  steady hand: on ${pct(mean(o, 'hand'))} → ${pct(mean(n, 'hand'))} of the time, force ${pct(mean(o, 'force'))} → ${pct(mean(n, 'force'))} of his weight · never got there: ${o.filter((r) => r.stuck).length} → ${n.filter((r) => r.stuck).length}`);
  }
  const o = rows.flatMap((r) => r.old), n = rows.flatMap((r) => r.new), more = rows.reduce((s, r) => s + count(r.new) / r.new.length - count(r.old) / r.old.length, 0) / rows.length * 100;   // every pattern counts the same, also those with extra runs
  const p = fisher(count(o), o.length, count(n), n.length); console.log(`\nAll together: ${count(o)} → ${count(n)} falls of ${o.length} runs, ${more >= 0 ? '+' : ''}${more.toFixed(1)} in 100, p ${p.toFixed(2)}`);
  if (more > MOST) no.push(`all together ${more.toFixed(1)} more falls in 100 runs (${MOST} allowed)`); else if (worse({ old: o, new: n }) && p < SUREALL) no.push(`all together: ${count(o)} → ${count(n)} falls of ${o.length}, p ${p.toFixed(3)}. Many small losses`);
  const froze = n.filter((r) => r.froze).length, frozeOld = o.filter((r) => r.froze).length; if (froze || frozeOld) console.log(`Frozen bodies (counted as falls): ${frozeOld} → ${froze}`);
  const crashed = n.filter((r) => r.crash); if (crashed.length) no.push(`${crashed.length} runs crashed: ${crashed[0].crash}`);
  const same = rows.every((r) => { const key = (l) => [...l].sort((a, b) => a.seed - b.seed).map((x) => [x.fell, x.time, x.speed, x.lag].join()).join('|'); return key(r.old) === key(r.new); }); if (same) console.log('Every single run ended exactly alike: the change does not touch the motion.');

  // 4. cost, with the machine to ourselves
  const c = await cost(); console.log('\nCost of one character, share of a desktop core'); for (const x of c) console.log(`  at ${x.v} m/s   ${x.old.toFixed(2)}% → ${x.new.toFixed(2)}%`);
  const dear = c.reduce((s, x) => s + x.new - x.old, 0) / c.length; console.log(`  on average ${dear >= 0 ? '+' : ''}${dear.toFixed(2)}%, allowed +${costMost}%`); if (dear > costMost) no.push(`costs ${dear.toFixed(2)}% of a core more (${costMost}% allowed)`);

  if (film) try { console.log(`\nFilm strips, old above new: ${await films()}`); } catch (e) { console.log('\nNo film strips: ' + String(e.message).split('\n')[0]); }

  if (notes.length) console.log('\nLook at this too:\n  ' + notes.join('\n  '));
  console.log(`\n${'─'.repeat(70)}`);
  if (no.length) console.log(`VERDICT: NO.\n  ${no.join('\n  ')}`);
  else console.log(`VERDICT: ${quick ? 'NOTHING BAD SEEN. A quick look only: run the full gate before a merge.' : 'YES. No pattern is proven worse.'}`);
  if (maybe.length) console.log(`  Not proven either way: ${maybe.join(', ')}`);
  console.log(`  ${since()}`);
  process.exitCode = no.length ? 1 : 0;
}
if (process.argv[1].endsWith('gate.mjs')) await main();
