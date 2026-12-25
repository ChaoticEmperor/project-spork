// The gate: is the new version at least as good as the old one? Both play the same tests from the same seeds.
//   node test/gate.mjs [old] [new] [--quick] [--film] [--cost=0.3]
//       old, new = folders or git versions. Default: HEAD against the files on disk
//       --quick  a few minutes instead of a long coffee. It can say no, but never yes: it misses more than half of the medium-sized mistakes
//       --film   also draws film strips, old above new, into out/gate/ (needs Python with cairocffi). Look at them yourself
//       --cost   how much more of a desktop core one character may use (per cent)
//   FROM=20001 first seed (every work package has its own block)    JOBS=4 helpers    SECRET=<file> extra stick patterns, see stick.mjs
//
// It says no if: npm test fails · one pattern, one group (all stick play, say) or everything together is proven worse · everything together falls over
// 3 in 100 more (quick: 5) · too expensive · a run crashes.
// p = how often plain luck would show a difference this big. With over 20 patterns, luck makes one of them look bad (p < 0.05) in every third or
// fourth gate. So whatever looks worse with p < 0.2 is only a suspect and plays again on fresh seeds. What counts as proof:
//   one pattern: p < 0.05 on the fresh seeds alone, or p < 0.005 for both looks together. The first look alone never counts
//   a group or everything together: p < 0.02 at once, or for both looks together. This is what finds many small losses
// gate-odds.mjs works out how often these rules are wrong.
// A frozen body, and never getting there, count as a fall. Exit code 0 = yes, 1 = no, 2 = the gate itself broke, 3 = a quick look saw nothing bad, which is no yes.
import { fork } from 'node:child_process'; import { availableParallelism } from 'node:os'; import { performance } from 'node:perf_hooks';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { copyOf, ROOT } from './copies.mjs';

const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), [oldV = 'HEAD', newV = ROOT] = args.filter((a) => !a.startsWith('--'));
for (const f of flags) if (!/^--(quick|film|cost=[\d.]+)$/.test(f)) { console.error(`unknown option ${f}`); process.exit(2); }
const quick = flags.includes('--quick'), film = flags.includes('--film'), costMost = +(flags.find((f) => f.startsWith('--cost='))?.slice(7) ?? 0.3);
const FROM = +(process.env.FROM ?? 20001), JOBS = +(process.env.JOBS ?? availableParallelism());
const RUNS = quick ? { stick: 36, walk: 2, run: 2, sprint: 4, obstacles: 4, yard: 0 } : { stick: 60, walk: 24, run: 24, sprint: 24, obstacles: 48, yard: 8 };
const MORE = quick ? 36 : 120, MOREYARD = 40;                         // fresh runs for a pattern that looks worse (the yard bots are slow)
const SUSPECT = 0.2, SURE = 0.05, SUREBOTH = 0.005, SUREALL = 0.02;   // p that makes a suspect; that proves one pattern on fresh seeds; that proves it on both looks; that proves a group or everything
const MOST = quick ? 5 : 3;                                           // falls per 100 runs that everything together may cost. Few runs = much noise, so a quick look allows more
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
  await Promise.all(jobs);
}

// ── the rules. They only see numbers, so gate-odds.mjs can try them out on dice ──
// a look = { a, n, b, m }: a of n runs fell before, b of m fall now
const add = (x, y) => ({ a: x.a + y.a, n: x.n + y.n, b: x.b + y.b, m: x.m + y.m }), worseThan = ({ a, n, b, m }) => b / m > a / n, p = ({ a, n, b, m }) => fisher(a, n, b, m);
const total = (looks) => looks.reduce(add), extra = (looks) => looks.reduce((s, x) => s + x.b / x.m - x.a / x.n, 0) / looks.length * 100;   // falls more in 100 runs. Every pattern counts the same
const isProven = (first, fresh) => (worseThan(fresh) && p(fresh) < SURE) || (worseThan(add(first, fresh)) && p(add(first, fresh)) < SUREBOTH);

// After the first look. rows = [{ group, first }]. Marks the suspects and says how many fresh runs each pattern needs (row.need)
export function firstLook(rows) {
  const scopes = [...new Set(rows.map((r) => r.group)), 'all'].map((name) => {
    const own = rows.filter((r) => name === 'all' || r.group === name), first = total(own.map((r) => r.first)), more = extra(own.map((r) => r.first));
    return { name, rows: own, first, more, suspect: worseThan(first) && p(first) < SUSPECT, worse: worseThan(first) && p(first) < SUREALL || name === 'all' && more > MOST };
  }), lost = scopes.some((x) => x.worse);                              // a no already: save the time
  for (const r of rows) {
    r.suspect = worseThan(r.first) && p(r.first) < SUSPECT; r.again = !lost && scopes.some((x) => x.suspect && x.rows.includes(r));
    r.need = lost ? 0 : Math.max(r.suspect ? (r.group === 'yard' ? MOREYARD : MORE) : 0, r.again ? RUNS[r.group] : 0);
  }
  return { scopes, lost };
}
// After the second look. row.fresh = all its fresh runs, row.even = only as many as in the first look: a suspect's extra runs would tilt the sum
export function secondLook(rows, { scopes, lost }) {
  for (const r of rows) r.worse = r.suspect && !lost && isProven(r.first, r.fresh);
  if (!lost) for (const x of scopes) if (x.suspect) {
    x.fresh = total(x.rows.map((r) => r.even)); const both = x.both = add(x.first, x.fresh); x.more = extra(x.rows.map((r) => add(r.first, r.even)));
    x.worse = worseThan(both) && p(both) < SUREALL || x.name === 'all' && x.more > MOST;
  }
  return rows.some((r) => r.worse) || scopes.some((x) => x.worse);
}
export { RUNS };
const look = (row, seedFrom = -Infinity, seedTo = Infinity) => { const of = (l) => l.filter((r) => r.seed >= seedFrom && r.seed < seedTo), o = of(row.old), n = of(row.new); return { a: count(o), n: o.length, b: count(n), m: n.length }; };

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

  // 2. all patterns, then whatever looks worse once more on fresh seeds
  const start = (r) => (r.group === 'yard' ? 0 : FROM);
  await Promise.all(rows.map((r) => playBoth(crew, r, start(r), RUNS[r.group])));
  for (const r of rows) r.first = look(r);
  const judged = firstLook(rows), of = (name) => judged.scopes.find((x) => x.name === name);
  await Promise.all(rows.filter((r) => r.need).map((r) => playBoth(crew, r, start(r) + RUNS[r.group], r.need)));
  for (const r of rows) if (r.need) { const from = start(r) + RUNS[r.group]; r.fresh = look(r, from); r.even = look(r, from, from + RUNS[r.group]); }
  secondLook(rows, judged);
  clearInterval(ticker); crew.stop();

  // 3. the report
  const mean = (list, k) => list.reduce((s, r) => s + (r[k] ?? 0), 0) / list.length, pct = (x) => (x * 100).toFixed(0) + '%';
  const line = (label, x, extra = '') => console.log(`  ${label.padEnd(24)} ${(x.a + ' → ' + x.b).padStart(9)} of ${String(x.n).padEnd(5)} p ${p(x) < 0.01 ? '<.01' : p(x).toFixed(2)} ${extra}`), say = (x) => `${x.a} → ${x.b} falls of ${x.n}, p ${p(x) < 0.001 ? '< 0.001' : p(x).toFixed(3)}`;
  for (const group of Object.keys(RUNS)) {
    const R = rows.filter((r) => r.group === group); if (!R.length) continue;
    const o = R.flatMap((r) => r.old), n = R.flatMap((r) => r.new); console.log(`\n${LABEL[group]}: falls, old → new`);
    let quiet = 0;
    for (const r of R) {
      const doubt = r.suspect;
      if (group !== 'stick' && !doubt && r.first.a + r.first.b < 3) { quiet++; continue; }
      const vo = mean(r.old, 'speed'), vn = mean(r.new, 'speed'), lag = group === 'stick' ? `, hips ${(mean(r.old, 'lag') * 57.3).toFixed(0)}° → ${(mean(r.new, 'lag') * 57.3).toFixed(0)}° off the stick` : '';
      line(/^\d+$/.test(r.name) ? 'situation ' + r.name : r.name, r.first, (vo ? `${vo.toFixed(2)} → ${vn.toFixed(2)} m/s${lag} ` : '') + (doubt ? '← looks worse' : ''));
      if (r.fresh) line('  again, fresh seeds', r.fresh, r.worse ? '← WORSE' : doubt ? '← not proven' : '');
      if (vo && vn < vo * 0.9) notes.push(`${LABEL[group]}, ${r.name}: ${pct(1 - vn / vo)} slower. Slow is safe, so fewer falls there may be no gain`);
      if (r.worse) no.push(`${LABEL[group]}, ${r.name}: ${say(r.first)}; on fresh seeds ${say(r.fresh)}`); else if (doubt) maybe.push(`${r.name} (${say(add(r.first, r.fresh ?? { a: 0, n: 0, b: 0, m: 0 }))})`);
    }
    if (quiet) console.log(`  ${quiet} more with hardly a fall in either`);
    if (R.length > 1) { // many small losses that no single pattern can prove
      const x = of(group); line('together', x.first, x.fresh ? '← looks worse' : x.worse ? '← WORSE' : ''); if (x.fresh) line('  both looks', x.both, x.worse ? '← WORSE' : '← not proven');
      if (x.worse) no.push(`${LABEL[group]} together: ${say(x.both ?? x.first)}`); else if (x.fresh) maybe.push(`${LABEL[group]} together (${say(x.both)})`);
    }
    if (group === 'obstacles' || group === 'yard') console.log(`  steady hand: on ${pct(mean(o, 'hand'))} → ${pct(mean(n, 'hand'))} of the time, force ${pct(mean(o, 'force'))} → ${pct(mean(n, 'force'))} of his weight · never got there: ${o.filter((r) => r.stuck).length} → ${n.filter((r) => r.stuck).length}`);
  }
  const o = rows.flatMap((r) => r.old), n = rows.flatMap((r) => r.new), x = of('all'), more = `${x.more >= 0 ? '+' : ''}${x.more.toFixed(1)} in 100`;
  console.log(`\nAll together: ${say(x.first)}` + (x.fresh ? `; with the fresh seeds ${say(x.both)}` : '') + `, ${more}`);
  if (x.worse) no.push(`all together: ${say(x.both ?? x.first)}, ${more}${x.more > MOST ? ` (${MOST} allowed)` : ''}`); else if (x.fresh) maybe.push(`all together (${say(x.both)})`);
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
  else console.log(quick ? 'VERDICT: NO ANSWER YET. Nothing bad seen, but a quick look misses too much to say yes. Run the full gate before a merge.' : 'VERDICT: YES. Nothing is proven worse.');
  if (maybe.length) console.log(`  Not proven either way: ${maybe.join(', ')}`);
  console.log(`  ${since()}`);
  mkdirSync(join(ROOT, 'out'), { recursive: true }); writeFileSync(join(ROOT, 'out', quick ? 'gate-quick.json' : 'gate.json'), JSON.stringify(rows.map((r) => ({ group: r.group, name: r.name, ...r.first }))));   // for gate-odds.mjs
  process.exitCode = no.length ? 1 : quick ? 3 : 0;
}
if (process.argv[1].endsWith('/gate.mjs')) await main();
