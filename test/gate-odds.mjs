// How often is the gate itself wrong? Rolls dice with the fall rates of the last full gate (out/gate.json) and lets the gate's own rules judge them.
//   node test/gate-odds.mjs [--quick] [file]
// "nothing changed": old and new both fall as often as the two did on average, so every NO is a false alarm.
// "as measured": they really fall as often as the gate saw. That flatters the gate a little, because the rates come from the very run that is being judged.
// "half as bad": the true difference is only half of what the gate saw.
// Dice know nothing of runs that end the same in both versions, so a small change raises fewer false alarms than this.
import { readFileSync } from 'node:fs';
import { RUNS, MORE, MOST, isSuspect, isProven, sumIsWorse, extraFalls } from './gate.mjs';
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../out/gate.json', import.meta.url).pathname, ROUNDS = 3000;
const rows = JSON.parse(readFileSync(file)).filter((r) => RUNS[r.group]).map((r) => ({ group: r.group, old: r.a / r.n, now: r.b / r.m }));
const falls = (n, rate) => { let k = 0; for (let i = 0; i < n; i++) if (Math.random() < rate) k++; return k; };
for (const [label, share] of [['nothing changed', 0], ['half as bad', 0.5], ['as measured', 1]]) {
  let no = 0, bySum = 0;
  for (let t = 0; t < ROUNDS; t++) {
    const roll = (r, n) => { const mid = (r.old + r.now) / 2, half = (r.now - r.old) / 2 * share; return { group: r.group, a: falls(n, mid - half), n, b: falls(n, mid + half), m: n }; };
    const first = rows.map((r) => roll(r, RUNS[r.group])), sums = Object.keys(RUNS).filter((g) => RUNS[g]).some((g) => sumIsWorse(first.filter((x) => x.group === g))) || sumIsWorse(first) || extraFalls(first) > MOST;
    if (sums) bySum++;
    if (sums || first.some((x, i) => isSuspect(x) && isProven(x, roll(rows[i], MORE)))) no++;
  }
  console.log(`${label.padEnd(16)} NO in ${(no / ROUNDS * 100).toFixed(0).padStart(3)}% of gates (${(bySum / ROUNDS * 100).toFixed(0)}% by a sum, the rest by one pattern alone)`);
}
