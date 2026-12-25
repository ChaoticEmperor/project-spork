// How often is the gate itself wrong? Rolls dice with the fall rates of the last full gate (out/gate.json) and lets the gate's own rules judge them.
//   node test/gate-odds.mjs [--quick] [file]
// "nothing changed": old and new both fall as often as the two did on average, so every NO is a false alarm.
// "as measured": they really fall as often as the gate saw. That flatters the gate a little, because the rates come from the very run that is being judged.
// "half as bad": the true difference is only half of what the gate saw.
// Dice know nothing of runs that end the same in both versions, so a small change raises fewer false alarms than this.
import { readFileSync } from 'node:fs';
import { RUNS, firstLook, secondLook } from './gate.mjs';
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../out/gate.json', import.meta.url).pathname, ROUNDS = 3000;
const rows = JSON.parse(readFileSync(file)).filter((r) => RUNS[r.group]).map((r) => ({ group: r.group, old: r.a / r.n, now: r.b / r.m }));
const falls = (n, rate) => { let k = 0; for (let i = 0; i < n; i++) if (Math.random() < rate) k++; return k; };
for (const [label, share] of [['nothing changed', 0], ['half as bad', 0.5], ['as measured', 1]]) {
  let no = 0, single = 0, twice = 0;
  for (let t = 0; t < ROUNDS; t++) {
    const roll = (r, n) => { const mid = (r.old + r.now) / 2, half = (r.now - r.old) / 2 * share; return { a: falls(n, mid - half), n, b: falls(n, mid + half), m: n }; };
    const now = rows.map((r) => ({ ...r, first: roll(r, RUNS[r.group]) })), judged = firstLook(now);
    for (const r of now) if (r.need) { const n = RUNS[r.group]; r.even = roll(r, Math.min(n, r.need)); const rest = roll(r, r.need - r.even.n); r.fresh = { a: r.even.a + rest.a, n: r.need, b: r.even.b + rest.b, m: r.need }; }
    if (now.some((r) => r.again)) twice++;
    if (secondLook(now, judged)) { no++; if (!judged.scopes.some((x) => x.worse)) single++; }
  }
  const pct = (k) => (k / ROUNDS * 100).toFixed(0) + '%';
  console.log(`${label.padEnd(16)} NO in ${pct(no).padStart(4)} of gates (${pct(single)} because of one pattern alone). A whole group plays twice in ${pct(twice)}`);
}
