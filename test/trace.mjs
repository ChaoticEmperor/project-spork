// Numbers behind one situation, every few ticks: node test/trace.mjs run|walk <situation> <seed> <from> <to> [every=6]
import { makeSim, run, Vector3, Quaternion } from './harness.mjs'; import { SITUATIONS, rng } from './situations.mjs';
const [,, mode, si, seed, t0, t1, every = 6] = process.argv, [T, , make] = SITUATIONS[mode][+si], sc = make(rng(+seed, +si)), sim = makeSim({ boxes: sc.boxes ?? [], pos: sc.pos ?? [0, 0.002, 0] }); run(sim, 0.35);
const b = sim.brain, s0 = b.time, a = new Vector3(), c = new Vector3(), q = new Quaternion(), up = new Vector3(); let pv = new Vector3();
// spin about the left axis (+ = nose down) of trunk+arms and of the legs
const spin = () => { let t = 0, l = 0; for (const p of b.rig.parts) { const L = a.copy(p.p).sub(b.balance.com).cross(c.copy(p.v).sub(b.balance.vel)).multiplyScalar(p.mass); L.add(c.copy(p.w).applyQuaternion(q.copy(p.q).conjugate()).multiply(p.inertia).applyQuaternion(p.q)); if (/thigh|shin|foot/.test(p.name)) l += L.dot(b.left); else t += L.dot(b.left); } return `${t.toFixed(1)}/${l.toFixed(1)}`; };
const rel = (p) => { c.copy(p).sub(b.balance.com); return `${c.dot(b.fwd).toFixed(2)},${c.dot(b.left).toFixed(2)}`; };
for (let k = 0; k < T * 240; k++) {
  const t = b.time - s0; if (t > +t1) break; sc.act(t, b); b.tick();
  if (t > +t0 && k % +every === 0) { const M = b.muscles, G = b.gait; up.set(0, 1, 0).applyQuaternion(b.chest.q); const real = c.copy(b.balance.vel).sub(pv).multiplyScalar(240).dot(b.fwd);
    console.log(t.toFixed(3), (b.mode + (G.running ? 'R' : '')).padEnd(6), G.legs.map((L) => `${L.state[1]}${L.touch ? 'T' : '-'} s${L.s.toFixed(2)} foot ${rel(L.ankle)} y${(L.ankle.y - 0.09).toFixed(2)} aim ${rel(L.target)}`).join(' | '), G.leap ? (G.leap.armed ? 'armed' : 'PUSH') : '', '| v', b.balance.vel.dot(b.fwd).toFixed(2), 'side', b.balance.vel.dot(b.left).toFixed(2), 'want', b.speed.toFixed(2), 'gain', G.gain.toFixed(2), '| hips', b.pelvisY.toFixed(2), 'vy', b.pelvis.v.y.toFixed(2), '| chest', Math.asin(up.dot(b.fwd)).toFixed(2), 'roll', Math.asin(up.dot(b.left)).toFixed(2), 'spin trunk/legs', spin(), '| push fwd want', M.wantAcc.dot(b.fwd).toFixed(1), 'got', (M.got.F.dot(b.fwd) / b.rig.totalMass).toFixed(1), 'real', real.toFixed(1), '| up want', M.wantAcc.y.toFixed(1), 'got', (M.got.F.y / b.rig.totalMass - 9.81).toFixed(1), '| tilt torque need', M.need.M.dot(b.left).toFixed(0), 'got', M.got.M.dot(b.left).toFixed(0)); }
  pv.copy(b.balance.vel); sim.world.step(); b.events.length = 0;
}
