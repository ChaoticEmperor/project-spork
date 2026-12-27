import { scenario as play, go } from './scen.mjs'; import { makeSim, run, RAPIER, Vector3, GROUPS } from './harness.mjs'; import { Character } from '../src/character.js'; import { Partner } from '../src/partner.js'; import { playStick } from './stick.mjs'; import { sneak } from './sneak.mjs'; import { ACTIONS } from '../src/config.js';
const which = process.argv[2] ?? 'all'; const P = Math.PI;
const scenario = (...a) => { const r = play(...a); if (r.fell !== null) process.exitCode = 1; return r; }, check = (ok, name, note) => { console.log((ok ? 'ok  ' : 'FAIL') + ` ${name.padEnd(26)} ${note}`); if (!ok) process.exitCode = 1; };
const push = (s, x, z) => s.brain.push({ x, y: 0, z });
if (/all|walk/.test(which)) {
  for (const v of [0.3, 0.6, 1.0, 1.4, 1.8]) scenario('walk ' + v, 12, (t, i) => go(i, v, 0));
  scenario('turn 90 @1.3', 8, (t, i) => go(i, 1.3, t < 3 ? 0 : P / 2)); scenario('turn 180 @1.3', 8, (t, i) => go(i, 1.3, t < 3 ? 0 : P)); scenario('circle @1.4', 10, (t, i) => go(i, 1.4, t < 2 ? 0 : (t - 2) * 0.9));
  scenario('stop&go @1.4', 12, (t, i) => go(i, t % 3 < 1.9 ? 1.4 : 0, 0)); scenario('spin in place', 6, (t, i) => go(i, 0, t < 1 ? 0 : P));
  scenario('strafe', 8, (t, i) => { i.strafe = true; i.heading = 0; i.move.set(t < 4 ? 0.7 : -0.7, 0, 0); }); scenario('backwards', 7, (t, i) => { i.strafe = true; i.heading = 0; i.move.set(0, 0, -0.8); });
  scenario('push standing', 9, (t, i, s, n) => { go(i, 0, 0); if (n === 240) push(s, 35, 0); if (n === 840) push(s, 0, 40); if (n === 1440) push(s, 0, -35); });
  scenario('push walking', 9, (t, i, s, n) => { go(i, 1.2, 0); if (n === 600) push(s, 30, 0); if (n === 1100) push(s, -30, 0); if (n === 1600) push(s, 0, 30); });
}
if (/all|run/.test(which)) {
  for (const v of [2.4, 3.0, 3.6, 4.5, 5.5]) scenario('run ' + v, 12, (t, i) => go(i, v, 0));
  scenario('turn 90 @3', 8, (t, i) => go(i, 3, t < 3 ? 0 : P / 2)); scenario('turn 180 @3', 9, (t, i) => go(i, 3, t < 3 ? 0 : P)); scenario('circle @3.2', 10, (t, i) => go(i, 3.2, t < 2.5 ? 0 : (t - 2.5) * 0.6));
  scenario('walk-run-walk', 14, (t, i) => go(i, t < 3 ? 1.2 : t < 8 ? 3.4 : 1.2, 0)); scenario('stop&go @3.4', 12, (t, i) => go(i, t % 4 < 2.7 ? 3.4 : 0, 0));
  scenario('push running', 9, (t, i, s, n) => { go(i, 3.2, 0); if (n === 720) push(s, 25, 0); if (n === 1200) push(s, -25, 0); if (n === 1700) push(s, 0, -25); });
}
// A run that ends in mid-air (a fall, "Back to start") once left a flight setting switched on, and the first step on the ground divided by zero.
// Leave the run at many moments, stand him up, and see that he still has a working body.
if (/all|freeze/.test(which)) {
  let bad = 0, n = 0;
  for (let k = 0; k < 16; k++) {
    const s = makeSim(); run(s, 2.5 + k * 0.023, { onTick: (t, s) => go(s.brain.input, 3.3, 0) });
    if (k % 2) { s.brain.skills.fall.start(); run(s, 7, { onTick: (t, s) => go(s.brain.input, 0, 0) }); }
    else { const b = s.brain; for (const p of s.rig.parts) { p.body.setTranslation({ x: p.at[0], y: p.at[1] + 0.003, z: p.at[2] }, true); p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); } b.revive(0); run(s, 1, { onTick: (t, s) => go(s.brain.input, 0, 0) }); }
    n++; if (!s.rig.parts.every((p) => p.body.isEnabled() && Number.isFinite(p.torque.x + p.p.y))) bad++;
  }
  check(!bad, 'no freeze after leaving a run', `${n - bad}/${n}`);
}
if (/all|run|stop/.test(which)) { // (the stick is let go at another moment every time: over which foot he stops decides whether he falls)
  for (const name of ['stop at a run', 'stop, stick back']) { const fell = Array.from({ length: 8 }, (_, k) => playStick(name, 101 + k)).filter((r) => r.fell !== null).length; check(!fell, name, `${8 - fell}/8`); }
}
if (/all|crouch/.test(which)) {
  scenario('crouch idle', 5, (t, i) => { go(i, 0, 0); i.crouch = t > 1 && t < 4; }); for (const v of [0.5, 0.9]) scenario('crouch walk ' + v, 9, (t, i) => { go(i, v, 0); i.crouch = t > 2 && t < 7; });
}

if (/all|sneak/.test(which)) {
  // long slow steps and soft feet, not the hasty little ones that are only there to catch him (test/sneak.mjs has the long version)
  for (const [kind, most, least] of [['sneak', 80, 0.4], ['quiet', 90, 0.6]]) { const o = sneak(kind, 'straight', 5), soft = o.down.reduce((a, x) => a + x, 0) / o.down.length; check(!o.fell && o.rate < most && o.length > least && soft < 0.15, kind + ': rhythm', `${o.v.toFixed(2)} m/s, ${o.rate.toFixed(0)} steps a minute of ${(o.length * 100).toFixed(0)} cm, soles land at ${soft.toFixed(2)} m/s`); const s = sneak(kind, 'let go', 6); check(!s.fell && s.rest < 3, kind + ': let go', `at rest after ${s.rest.toFixed(2)} s`); }
}

// Every action begins when he is asked for it out of a quiet stand. (One wrong number in ACT, and six of them never did, without a word)
if (/all|act/.test(which)) {
  const never = []; for (const name of Object.keys(ACTIONS)) { const s = makeSim(); run(s, 2.5); s.brain.input.act = name; run(s, 3, { onTick: () => { s.brain.events.length = 0; } }); if (!s.brain.actions.count) never.push(name); s.world.free(); }
  check(!never.length, 'actions begin', never.length ? 'never: ' + never.join(', ') : Object.keys(ACTIONS).length + ' of them');
}

// Shoving: no push without a touch, he and I get the same push in opposite directions, and from near by it still throws him over
if (/all|touch/.test(which)) {
  const two = (gap) => { const s = makeSim(), o = new Character(RAPIER, s.world, new Vector3(0, 0.002, gap), P, GROUPS.partner), S = s.brain.skills.shove; const go2 = (sec, each) => run(s, sec, { onTick: () => { o.tick(); o.events.length = 0; each?.(); } }); go2(0.5); return { s, o, S, go2 }; };
  { const { s, o, S, go2 } = two(1.0), can = S.canReach(o); S.start(o); go2(1); check(!can && S.pushed === 0 && o.mode === 'stand', 'shove: out of reach', `no button, ${S.pushed.toFixed(0)} N·s, he ${o.mode}s`); s.world.free(); }
  { const { s, o, S, go2 } = two(0.6), can = S.canReach(o); let down = false; S.start(o); go2(1.6, () => { down ||= o.mode === 'fall'; }); check(can && S.pushed > 40 && down, 'shove: near by', `${S.pushed.toFixed(0)} N·s, he ${down ? 'falls' : 'stays up'}`); s.world.free(); }
  { // walk up to him, bump into him, let go of the stick, wait a second, press (never in the last second of the run, or the shove is cut off before it lands). When the button offers it, he must really feel it
    let offered = 0, weak = 0, down = 0;
    for (let k = 0; k < 8; k++) {
      const s = makeSim(), b = s.brain, him = new Partner(RAPIER, s.world, [0.04 * (k % 5 - 2), 0, 3 + 0.05 * (k % 6)], P), S = b.skills.shove; let stop = 0, pressed = false, fell = false;
      run(s, 7, { onTick: (t) => {
        if (!stop && him.body.chest.p.distanceTo(b.chest.p) < 0.9) stop = t;
        go(b.input, !stop && t > 0.4 ? 1.35 : 0, 0);
        if (!pressed && stop && t >= stop + 1 && t < 6 && S.canReach(him.body)) { pressed = true; offered++; S.start(him.body); }
        him.tick(b); him.body.events.length = b.events.length = 0; if (pressed) fell ||= him.body.mode === 'fall';
      } });
      if (pressed && S.pushed < 15) weak++; if (fell) down++;
      s.world.free();
    }
    check(offered >= 4 && !weak && down >= 2, 'shove: walk up, wait', `${offered} shoves, ${weak} of them hardly felt, he falls ${down} times`);
  }
  { // the steady hand lets go when he falls, and the bar on the screen goes with it (the bar shows what the hand does, and for a man who stands well that is little)
    const s = makeSim(); s.brain.support.amount = 0.8; run(s, 1); const before = s.brain.support.level; s.brain.skills.fall.start(); run(s, 0.05); const after = s.brain.support.level; check(before > 0.03 && after === 0, 'steady hand lets go', `bar ${(before * 100).toFixed(0)}% → ${(after * 100).toFixed(0)}% in a fall`); s.world.free(); }
}
