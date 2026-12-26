// auto.mjs — does Auto come back up safely? Plays hours in a moment with made-up phones. node places/test/auto.mjs
import { Climb, FIRST } from '../climb.js';
const STEPS = ['high', 'phone', 'lean', 'simple']; let bad = 0; const is = (ok, t) => { console.log((ok ? 'ok    ' : 'WRONG ') + t); if (!ok) bad++; };
// a phone needs cost[level] ms per picture and shows never more than 60 per second. play(): seconds, → list of changes
function phone(cost, best = 'phone', box = {}) {
  const drawer = { get: (k) => box[k] ?? null, set: (k, v) => { box[k] = v; } }, C = new Climb(drawer), P = { found: best, log: [], t: 0, C, box }; let slow = 16;
  P.play = (seconds, place, { quiet = true, heat = () => 1 } = {}) => { if (P.place !== place) { P.place = place; while (P.found !== 'simple' && C.never(place, P.found)) P.found = STEPS[STEPS.indexOf(P.found) + 1]; } for (const end = P.t + seconds; P.t < end;) {
    const ms = Math.max(16.7, (typeof cost === 'function' ? cost(place, P.found) : cost[P.found]) * heat(P.t)); P.t += ms / 1000; slow += (ms - slow) * 0.03; const i = STEPS.indexOf(P.found);
    if (slow > 26 && P.found !== 'simple') { C.fell(place, P.found); P.found = STEPS[i + 1]; P.log.push([P.t, 'down', P.found]); slow = 16; } else { const next = i > STEPS.indexOf(best) ? STEPS[i - 1] : null; if (C.tick(ms / 1000, slow, place, next, quiet)) { C.up(); P.found = next; P.log.push([P.t, 'up', next]); slow = 16; } } } return P; }; return P;
}
let p = phone({ phone: 12, lean: 9, simple: 6 }).play(3600, 'forest'); is(p.log.length === 0, 'a phone that keeps up is left alone');
p = phone({ phone: 40, lean: 35, simple: 9 }).play(4 * 3600, 'forest'); const ups = p.log.filter((l) => l[1] === 'up'); is(ups.length === 2 && p.found === 'simple', `one that is too weak tries ${ups.length} times in 4 hours, after ${ups.map((l) => Math.round(l[0])).join(' and ')} s, and then stays at Simple`);
const again = phone({ phone: 40, lean: 35, simple: 9 }, 'phone', p.box); again.found = 'simple'; again.play(3600, 'forest'); is(!again.log.some((l) => l[1] === 'up'), 'and the next day it still knows, in that place'); again.play(200, 'house'); is(again.log.length > 0, 'in another place it may try');
p = phone({ phone: 14, lean: 11, simple: 6 }); p.play(1200, 'forest', { heat: (t) => (t < 60 ? 3.5 : 1) }); is(p.found === 'phone' && p.log.filter((l) => l[1] === 'up').length >= 1, `one that was hot for a minute is back at Phone after ${Math.round(p.log.at(-1)[0])} s, in single steps: ${p.log.map((l) => l[2]).join(' ')}`);
p = phone({ phone: 14, lean: 11, simple: 6 }); p.play(60, 'forest', { heat: () => 3.5 }); const n = p.log.length; p.play(600, 'forest', { quiet: false }); is(p.log.length === n, 'nothing changes while he walks'); p.play(1, 'forest'); is(p.log.length === n + 1, 'but at the first quiet moment');
p = phone((place, level) => (place === 'forest' ? { phone: 40, lean: 34, simple: 8 } : { phone: 14, lean: 12, simple: 6 })[level]); p.play(1800, 'forest'); p.play(600, 'house'); is(p.found === 'phone', 'the light house is drawn finely'); p.play(5, 'forest'); is(p.found === 'simple', 'and the heavy forest at once plainly again, without another try');
console.log(bad ? bad + ' wrong' : 'all fine'); process.exit(bad ? 1 : 0);
