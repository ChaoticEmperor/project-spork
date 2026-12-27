// ─────────────────────────────────────────────────────────────────────────────
// main.js: our live physics character next to a baked clip.
//
// Left  = the game's own Character from ../src, moved by joint torques only. This file only tells him what to do, as the stick would.
// Right = a clip played on the clip maker's own skeleton (clip.js). Same skin, paint, light, floor and camera.
// Both walk on one floor, 40 m apart, and each half of the picture follows its own figure from the same angle and distance.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS } from '../src/config.js';
import { addFloor } from '../src/level.js';
import { Character } from '../src/character.js';
import { View } from '../src/view.js';
import { Clip, Baked, ready } from './clip.js';

const $ = (id) => document.getElementById(id), DT = PHYSICS.dt, LANE = -40, { clamp, lerp } = THREE.MathUtils;
const say = (t) => { $('wait').hidden = !t; if (t) $('wait').textContent = t; };
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ── A new move = one line in CLIPS and one in ACTS. Buttons, trace and compare/tools/all.cjs find it there by themselves. ──
// speed = how fast the floor goes by under the standing foot of the clip (m/s), left = when its left foot lands (s). Both read off the clip by measure() in clip.js. once = does not loop
const CLIPS = {
  stand: { file: 'idle-a' }, stand2: { file: 'idle-subtle' },
  walk: { file: 'walk-relaxed', speed: 0.90, left: 0.09 }, run: { file: 'run-female', speed: 3.30, left: 0.47 }, sprint: { file: 'jog', speed: 4.75, left: 0.05 },
  turn: { file: 'turn-left-90', once: true }, jump: { file: 'jump-start', once: true }, land: { file: 'jump-land', once: true }, crouch: { file: 'crouch-idle' },
  back: { file: 'walk-backwards', speed: 0.94, left: 0.43 }, sideL: { file: 'strafe-right', speed: 0.70, left: 0.39 }, sideR: { file: 'strafe-left', speed: 0.70, left: 0.95 },      // (the clips are called left and right as seen by somebody who faces him)
  sneak: { file: 'crouch-walk', speed: 0.57, left: 2.43 }, quiet: { file: 'walk-stealth', speed: 1.00, left: 0.13 }, about: { file: 'turn-left-180', once: true }, turnR: { file: 'turn-right-90', once: true }, brisk: { file: 'walk-happy', speed: 1.30, left: 0.1 },
  wave: { file: 'greeting', once: true }, clap: { file: 'clapping' }, cheer: { file: 'cheer-two-arms' }, jab: { file: 'punch-jab', once: true }, cross: { file: 'punch-cross', once: true }, throw: { file: 'throw-ball', once: true },
  pickup: { file: 'pick-up', once: true }, kneel: { file: 'kneel', once: true }, kick: { file: 'kick-front', once: true },
};
// The rows of buttons. A group without a move stays hidden
const GROUPS = { basic: 'Basic', moves: 'Moves', actions: 'Actions' };
// group: which row of buttons · gait: the clip while he travels · ask: what we tell ours to do (m/s), so that he really goes as fast as the clip · go: which way, [left, forward]
// strafe: keep facing ahead · crouch: stay down · quiet: half-way down only, with long soft steps · turn: how far (rad, + = left), with the clip of the same name · warm: seconds he runs before you see him
// does: an action of ours, src/actions.js. [when ours gets there, when the clip gets there, when a clip that goes round and round fades out again] (s): both hit at the same moment
// begins / ends: starts from / comes to a stand · every: start again after this long (s) · look: how long the tools watch (s) · view: seen from here at first · wide: so much must fit into the picture, from the middle to its edge (m)
const ACTS = {
  stand:  { group: 'basic', name: 'Stand', look: 4, note: 'Both just stand.' },
  walk:   { group: 'basic', name: 'Walk', look: 4, gait: 'walk', ask: 0.87, warm: 4, note: 'Same speed. Clip: Walk_Relaxed.' },
  run:    { group: 'basic', name: 'Run', look: 3, gait: 'run', ask: 3.3, warm: 6, note: 'Same speed. The clip (Run_Female) has feet that slide by themselves.' },
  sprint: { group: 'basic', name: 'Sprint', look: 3, gait: 'sprint', ask: 4.72, warm: 7, note: 'Same speed. The clip is called Jog. Its Sprint sister goes 7.1 m/s, too fast for ours.' },
  start:  { group: 'basic', name: 'Start', look: 2.6, begins: true, gait: 'run', ask: 3.3, every: 4.6, note: 'There is no start clip, so the baked one fades into the run in 0.3 s, as many games do. Ours needs about 1.2 s.' },
  stop:   { group: 'basic', name: 'Stop', look: 2.6, ends: true, gait: 'run', ask: 3.3, warm: 4, every: 4.2, note: 'There is no stop clip, so the baked one fades in 0.3 s and its feet slide. Ours really has to brake.' },
  turn:   { group: 'basic', name: 'Turn', look: 2.6, turn: Math.PI / 2, every: 4.2, note: 'A quarter turn to the left on the spot.' },
  jump:   { group: 'basic', name: 'Jump', look: 2.4, every: 4.4, note: 'The jump clips hold only the pose. The page lifts the baked one as high as ours jumps (30 cm).' },
  crouch: { group: 'basic', name: 'Crouch', look: 2.8, every: 5.6, note: 'There is no clip for going down, so the baked one fades in 0.35 s.' },
  back:   { group: 'moves', name: 'Back', look: 4, gait: 'back', ask: 0.9, go: [0, -1], strafe: true, warm: 5, note: 'Backwards, still facing ahead. Clip: Walk_Backwards.' },
  sideL:  { group: 'moves', name: 'Side left', look: 4, gait: 'sideL', ask: 0.7, go: [1, 0], strafe: true, warm: 5, view: 'front', note: 'To his left. The clip crosses its legs at every step, and its feet slide.' },
  sideR:  { group: 'moves', name: 'Side right', look: 4, gait: 'sideR', ask: 0.7, go: [-1, 0], strafe: true, warm: 5, view: 'front', note: 'To his right. The clip crosses its legs at every step, and its feet slide.' },
  sneak:  { group: 'moves', name: 'Sneak', look: 5, gait: 'sneak', ask: 0.57, crouch: true, warm: 6, note: 'Walking in a crouch. Clip: Crouch_Walk. Its weight never comes over the foot that stands, so nobody could copy it exactly: ours sways from foot to foot.' },
  quiet:  { group: 'moves', name: 'Quiet', look: 4, gait: 'quiet', ask: 0.98, crouch: true, quiet: true, warm: 5, note: 'Long soft steps on bent knees. Clip: Walk_Stealth. It goes half sideways, with its weight up to 20 cm beside the foot that stands. Ours walks straight ahead.' },
  about:  { group: 'moves', name: 'Turn back', look: 3.4, turn: Math.PI - 0.01, every: 5, note: 'Half a turn to the left on the spot.' },
  turnR:  { group: 'moves', name: 'Turn right', look: 2.6, turn: -Math.PI / 2, every: 4.2, note: 'A quarter turn to the right on the spot.' },
  slow:   { group: 'moves', name: 'Go slow', look: 3.4, gait: 'walk', ask: 0.6, begins: true, every: 5.4, note: 'From a stand to 0.6 m/s. There is no start clip: the baked one fades into Walk_Relaxed in 0.3 s, played at two thirds of its pace.' },
  brisk:  { group: 'moves', name: 'Go brisk', look: 3.4, gait: 'brisk', ask: 1.35, begins: true, every: 5.4, note: 'From a stand to 1.35 m/s. There is no start clip: the baked one fades into Walk_Happy in 0.3 s.' },
  wave:   { group: 'actions', name: 'Wave', look: 4.4, does: [0.75, 0.80], every: 6, view: 'front', note: 'Same wave, 0.68 s each. Clip: Greeting.' },
  clap:   { group: 'actions', name: 'Clap', look: 3.6, does: [0.67, 0.71, 3.32], every: 5.6, view: 'front', note: 'A clap every 0.37 s. Clip: Clapping.' },
  cheer:  { group: 'actions', name: 'Cheer', look: 3.2, does: [0.83, 0.75, 2.79], every: 5.2, view: 'front', note: 'The clip stretches faster, and its balance point leaves the soles.' },
  jab:    { group: 'actions', name: 'Jab', look: 1.8, does: [0.59, 0.24], every: 4, note: 'The clip hits in 0.1 s. That needs more grip than soles have and 1.5 times the strength of his waist.' },
  cross:  { group: 'actions', name: 'Cross', look: 2.0, does: [0.66, 0.30], every: 4.2, note: 'Hips first, then chest, shoulder, elbow. In the clip all of them move in the same instant.' },
  throw:  { group: 'actions', name: 'Throw', look: 2.4, wide: 0.85, does: [1.03, 0.66], every: 4.6, note: 'A real ball: it leaves his hand by physics alone. He throws overarm from his ordinary stand. The clip has no ball, stands wide, and ends in a stand nobody could hold.' },
  pickup: { group: 'actions', name: 'Pick up', look: 2.8, does: [0.95, 0.80], every: 5, note: 'Hands to the floor and up. The clip stops 20 cm above it.' },
  kneel:  { group: 'actions', name: 'Kneel', look: 5, does: [2.2, 1.9], every: 7.4, note: 'The clip drags its loaded foot 57 cm over the floor. Ours lifts it, and he also gets up again.' },
  kick:   { group: 'actions', name: 'Kick', look: 2.8, wide: 1.0, does: [1.07, 0.43], every: 5, note: 'Ours brings his weight over one foot first, and kicks with the rear leg, here the right one. In the clip the floor would have to pull him down.' },
};
const GO = 0.8;               // one-off moves begin this long after the start
const FADE = 0.3;
const way = (A) => A.go ?? [0, 1], steady = (A) => !!(A.gait && A.warm && !A.ends);      // which way he goes; is it one and the same walk all the time?

async function boot() {
  const data = fetch(new URL('./mannequin.json', import.meta.url)).then((r) => r.json());
  const files = Promise.all(Object.entries(CLIPS).map(async ([k, c]) => [k, await (await fetch(new URL(`./clips/${c.file}.glb`, import.meta.url))).arrayBuffer()]));
  await Promise.all([RAPIER.init(), ready]); say('Unpacking the clips');
  const baked = new Baked(await data);
  for (const [k, b] of await files) { const c = CLIPS[k].clip = new Clip(CLIPS[k].file, b, baked.names); c.loop = !CLIPS[k].once; }

  // ── floor and physics ──
  const world = new RAPIER.World({ x: 0, y: -PHYSICS.gravity, z: 0 }); world.timestep = DT; world.numSolverIterations = PHYSICS.solverIterations;
  addFloor(RAPIER, world);
  world.step();
  const fresh = () => new Character(RAPIER, world, new THREE.Vector3(0, 0.002, 0), 0); let hero = fresh();

  // ── picture ──
  const canvas = $('view'), view = new View(canvas, Math.min(innerWidth, innerHeight) < 560), R = view.renderer, S = view.scene; view.movers = [];
  const person = view.addCharacter(hero); view.renderer = { render() {} };          // view.frame() still puts every limb in its place, but the drawing is done below, twice
  R.setScissorTest(true); S.fog.near = 60; Object.assign(view.sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6 }); view.sun.shadow.camera.updateProjectionMatrix();
  const floor = makeFloor(); S.add(floor);

  // the baked one wears the same skin: same points, same paint, but on the skeleton and in the proportions it was drawn with
  const names = person.solver.list.map((b) => b.name), own = names.map((n) => baked.names.indexOf(baked.names.includes(n) ? n : n.replace(/_\d$/, '')));
  const skeleton = new THREE.Skeleton(own.map((i) => { const b = new THREE.Bone(); b.matrixWorld = baked.world[i]; return b; }), own.map((i) => baked.inverse[i]));
  const twin = person.smooth.map((m) => { const t = new THREE.SkinnedMesh(m.geometry, m.material); t.bindMode = THREE.DetachedBindMode; t.bind(skeleton, new THREE.Matrix4()); t.castShadow = m.castShadow; t.receiveShadow = true; t.frustumCulled = false; S.add(t); return t; });
  const sticks = [ourSticks(person, baked), bakedSticks(baked)]; sticks.forEach((s) => S.add(s.mesh));
  const paths = [bodyPath(ourJoints(person)), bodyPath(bakedJoints(baked))], ghost = dots(MOST, '#ffffff', 0.008); paths.forEach((p) => S.add(p.mesh)); S.add(ghost.mesh);

  // ── what is going on ──
  const see = { yaw: -Math.PI / 2, pitch: 0.06, zoom: 1, slow: false, paused: false, bones: false, trace: false };
  let act = 'stand', time = 0, ticks = 0, bank = 0, warm = 0, run = 0, last = performance.now(), ourSteps = [], leftLanded = -1, peak = 0, falls = 0;
  const bake = { t: 0, x: LANE, z: 0, heading: 0, rate: 1 }, pace = { v: 0 };
  const eyes = [{ p: new THREE.Vector3(), v: new THREE.Vector3() }, { p: new THREE.Vector3(), v: new THREE.Vector3() }];

  // more = let him stand or walk this much longer before it begins (s). The tools use it to see the same move from another moment
  function begin(name, more = 0) {
    act = name; const A = ACTS[name]; paths.forEach((p) => { p.clear(); p.way = way(A); });
    // a new man each time. Putting the old one back on his feet leaves a little of his last run in his head, and now and then he fell over it
    hero.remove(); hero = fresh(); person.ch = hero; person.solver.rig = hero.rig; person.limbs = new Map(hero.rig.parts.map((p, i) => [p, person.frames[i]]));
    time = ticks = bank = 0; warm = A.warm ? A.warm + more : 0; run = 0; ourSteps = []; leftLanded = -1; peak = 0; pace.v = A.warm ? A.ask : 0;
    Object.assign(bake, { t: 0, x: LANE, z: 0, heading: 0, rate: A.begins ? A.ask / CLIPS[A.gait].speed : 1 });
    if (warm) say('Getting him up to speed'); else { settle(3 + more); lookAt(true); }
    showGroup(A.group);
    $('note').textContent = A.note;
  }
  // let him find his balance and take his easy step before the curtain goes up. Asked in the middle of that step, every move began with a step too many
  function settle(sec) { for (let i = 0; i < sec / DT; i++) { hero.tick(); world.step(); } hero.events.length = 0; }

  // the player's side: what the stick says at this moment
  function order(t) {
    const A = ACTS[act], I = hero.input, [x, z] = way(A); let v = 0;
    if (A.gait) v = A.begins ? (t > GO ? A.ask : 0) : A.ends ? (t < GO ? A.ask : 0) : warm && run < 1.4 ? Math.min(3.3, A.ask) : A.ask;
    I.crouch = act === 'crouch' ? t > GO && t < 3.4 : !!A.crouch; I.quiet = !!A.quiet; I.strafe = !!A.strafe;
    I.move.set(x * v, 0, z * v); I.heading = A.turn && t > GO ? A.turn : 0;
  }
  function tick() {
    order(time); if (!warm && time <= GO && time + DT > GO) { if (act === 'jump') hero.input.jump = true; if (ACTS[act].does) hero.input.act = act; }
    hero.tick(); world.step(); ticks++;
    for (const e of hero.events) { if (e.type === 'step') { ourSteps.push(hero.time); if (e.side === 1) leftLanded = hero.time; } if (e.type === 'fall') falls++; }
    hero.events.length = 0; const A = ACTS[act], [x, z] = way(A); pace.v += (hero.balance.vel.x * x + hero.balance.vel.z * z - pace.v) * DT / 0.8; peak = Math.max(peak, hero.balance.com.y);
    if (warm) { run += DT; warm = Math.max(0, warm - DT); if (!warm) curtain(); return; }
    time += DT;
    // the clip: forward by the speed of its own standing foot, at our speed as far as 10% of its rate allows
    const C = CLIPS[A.gait], k = moving(time);
    if (C) { if (steady(A)) bake.rate = clamp(pace.v / C.speed, 0.9, 1.1); const s = C.speed * bake.rate * k * DT; bake.t += DT * bake.rate; bake.x += s * x; bake.z += s * z; }
  }
  // both start the show with the left foot landing at the same moment
  function curtain() { const C = CLIPS[ACTS[act].gait]; bake.t = C.left + (hero.time - Math.max(0, leftLanded)) * clamp(ACTS[act].ask / C.speed, 0.9, 1.1); bake.x = LANE + hero.pelvis.p.x; bake.z = hero.pelvis.p.z; lookAt(true); say(''); }
  const moving = (t) => ACTS[act].begins ? smooth((t - GO) / FADE) : ACTS[act].ends ? 1 - smooth((t - GO) / FADE) : 1;

  // the clip's side: which pose at this moment?
  const layer = (k, t, more) => ({ clip: CLIPS[k].clip, t, x: bake.x, z: bake.z, heading: 0, ...more });
  const JUMP = { crouch: 0.22, off: 0.085, up: 0.30 };            // s to fade into the first pose of the jump clip, s from there until the feet leave, height (m)
  function poseBaked(t) {
    const g = t - GO, still = layer('stand', t), A = ACTS[act];
    if (A.gait) { const k = moving(t); if (k <= 0) baked.pose(still); else baked.pose(still, layer(A.gait, A.begins ? CLIPS[A.gait].left - 0.12 + g * bake.rate : bake.t), k); }
    else if (A.turn) {
      const C = CLIPS[act], T = C.clip.length, a = layer('stand2', t), to = C.turned ??= turned(C.clip, A.turn);
      if (g < T) baked.pose(a, layer(act, g), smooth(g / 0.2));
      else baked.pose(layer(act, T), { ...a, heading: A.turn, x: bake.x + to.x, z: bake.z + to.z }, smooth((g - T) / 0.25));
    } else if (act === 'jump') {
      const v = Math.sqrt(2 * 9.81 * JUMP.up), air = 2 * v / 9.81, off = JUMP.crouch + JUMP.off, down = off + air, s = g - off, lift = s > 0 && s < air ? v * s - 4.905 * s * s : 0;
      if (g < 0) baked.pose(still);
      else if (g < JUMP.crouch) baked.pose(still, layer('jump', 0), smooth(g / JUMP.crouch));
      else if (g < down) baked.pose(layer('jump', g - JUMP.crouch, { lift }), layer('land', 0, { lift }), smooth((g - down + 0.14) / 0.14)).above();
      else baked.pose(layer('land', g - down), still, smooth((g - down - 1.2) / 0.35));
    } else if (A.does) {
      const C = CLIPS[act], [ours, his, till] = A.does, s = g - ours + his, end = till ? smooth((g - till) / 0.35) : smooth((s - C.clip.length) / 0.35), k = Math.min(smooth((s + 0.25) / 0.25), 1 - end);      // it fades in, so that it is there when the clip begins
      if (k <= 0) baked.pose(still); else baked.pose(still, layer(act, s < 0 && !till ? 0 : s), k);
    } else if (act === 'crouch') baked.pose(still, layer('crouch', t), smooth(g / 0.35) - smooth((t - 3.4) / 0.35));
    else baked.pose(still);
  }
  // where a turn clip leaves him: put the standing pose there
  const middle = (p) => baked.pose(p).feet().flat().reduce((a, f) => a.add(f.now), new THREE.Vector3()).multiplyScalar(1 / 24);
  const turned = (clip, by) => middle({ clip, t: 9, x: 0, z: 0, heading: 0 }).sub(middle({ clip: CLIPS.stand2.clip, t: 0, x: 0, z: 0, heading: by }));

  // ── camera: one angle and distance for both, each follows the hips of its own figure ──
  const target = (i) => (i ? sticks[1].hips() : person.limbs.get(hero.pelvis).position);
  function lookAt(now, dt = 0) {
    if (now) { view.frame(0, 1, hero); poseBaked(time); } const A = ACTS[act], [x, z] = way(A);
    eyes.forEach((e, i) => { const p = target(i); if (now) { e.p.copy(p); const v = i ? (CLIPS[A.gait]?.speed ?? 0) * moving(time) : A.warm ? pace.v : 0; e.v.set(x * v, 0, z * v); return; } if (!dt) return; const w = 7, d = p.clone().sub(e.p.addScaledVector(e.v, dt)); e.p.addScaledVector(d, 1 - Math.exp(-2 * w * dt)); e.v.addScaledVector(d, w * w * dt); });
  }
  const cam = view.camera, dir = new THREE.Vector3();
  function draw() {
    const W = canvas.clientWidth, H = canvas.clientHeight, half = W / 2, wide = ACTS[act].wide ?? (ACTS[act].gait ? 0.88 : 0.66), aspect = half / H, tan = Math.tan(cam.fov * Math.PI / 360);
    const high = act === 'jump' ? 1.42 : 1.22, D = Math.max(high / tan, wide / (tan * aspect)) * see.zoom, cp = Math.cos(see.pitch);
    cam.aspect = aspect; cam.updateProjectionMatrix(); dir.set(Math.sin(see.yaw) * cp, Math.sin(see.pitch), Math.cos(see.yaw) * cp);
    eyes.forEach((e, i) => {
      const at = new THREE.Vector3(e.p.x, high - 0.2, e.p.z);
      cam.position.copy(at).addScaledVector(dir, D); cam.position.y = Math.max(0.08, cam.position.y); cam.lookAt(at);
      for (const m of person.smooth) m.visible = !i; for (const m of twin) m.visible = !!i; sticks.forEach((s, j) => { s.mesh.visible = see.bones && i === j; }); paths.forEach((p, j) => { p.mesh.visible = see.trace && i === j; }); ghost.mesh.visible = see.trace && !i;
      view.sun.position.copy(at).add(dir.clone().set(-6, 17, 8)); view.sun.target.position.copy(at); view.sun.target.updateMatrixWorld(); view.sky.position.set(at.x, 0, at.z); floor.position.set(Math.round(at.x), 0, Math.round(at.z));
      R.setViewport(i * half, 0, half, H); R.setScissor(i * half, 0, half, H); R.render(S, cam);
    });
  }
  function refresh(dt) {
    const a = bank / DT; view.frame(dt, a, hero); if (hero.mode !== 'fall') person.gun.visible = false; poseBaked(Math.max(0, time - DT + bank)); lookAt(false, dt); if (see.bones) sticks.forEach((s) => s.update()); if (see.trace) trace(dt); draw();
  }

  // ── the path of the joints. White on our side = the baked one's path, for comparison ──
  const parts = new Set(['feet']); let first = 'feet', told = 0;      // what is traced, and whose numbers are shown
  function trace(dt) {
    paths.forEach((p) => { if (dt) p.add(time); p.show(parts, !!ACTS[act].gait); });
    const a = paths[0].home, b = paths[1].home; let n = 0; for (const q of paths[1].shown) ghost.put(n++, a.x + q[0] - b.x, q[1], a.z + q[2] - b.z, q[3]); ghost.count(n);
    if (time < told) told = 0;
    if (time - told > 0.4 || !told) { told = time || 0.001; paths.forEach((p, i) => { $('path').children[i].textContent = (p.tell(first) || 'tracing…'); }); }
  }
  $('parts').innerHTML = Object.entries({ ...PARTS, facing: { name: 'Normals' }, legs: { name: 'Leg norm.' } }).map(([k, p]) => `<button data-part="${k}" aria-pressed="${parts.has(k)}">${p.name}</button>`).join('');
  $('parts').onclick = (e) => {
    const b = e.target.closest('button'), k = b?.dataset.part; if (!k) return;
    if (parts.has(k)) parts.delete(k); else parts.add(k); if (!parts.size) parts.add(k); first = parts.has(k) ? k : [...parts].at(-1); told = 0;
    for (const c of $('parts').children) c.setAttribute('aria-pressed', parts.has(c.dataset.part));
  };

  // ── numbers under the names ──
  let shown = 0;
  function numbers(now) {
    if (now - shown < 250) return; shown = now; const A = ACTS[act], C = CLIPS[A.gait], [o, b] = [$('ours').lastChild, $('clip').lastChild];
    if (!steady(A)) { const v = Math.hypot(hero.balance.vel.x, hero.balance.vel.z); o.textContent = hero.mode === 'fall' ? 'fell' : A.gait ? `${v.toFixed(1)} m/s` : ''; b.textContent = A.gait ? `${(C.speed * bake.rate * moving(time)).toFixed(1)} m/s` : ''; return; }
    const S_ = ourSteps.slice(-13), per = S_.length > 3 ? (S_.length - 1) / (S_.at(-1) - S_[0]) * 60 : 0;
    o.textContent = hero.mode === 'fall' ? 'fell' : `${pace.v.toFixed(1)} m/s, ${per.toFixed(0)} steps/min`; b.textContent = `${(C.speed * bake.rate).toFixed(1)} m/s, ${(120 / C.clip.length * bake.rate).toFixed(0)} steps/min`;
    $('note').textContent = `${A.note} Clip at ${Math.round(bake.rate * 100)}% of its own pace.`;
  }

  let slowness = 16, eased = performance.now() + 3000;
  function frame(now) {
    slowness += (Math.min(100, now - last) - slowness) * 0.03; if (warm) slowness = 16;
    if (slowness > 26 && now - eased > 2500 && sharp > 1) { sharp *= 0.8; eased = now; fit(); }      // slow phone? fewer pixels rather than fewer pictures
    requestAnimationFrame(frame); const real = clamp((now - last) / 1000, 0, 0.1); last = now;
    if (warm) { const until = performance.now() + 28; while (warm && performance.now() < until) tick(); return; }      // hidden run-up, faster than real time
    if (!see.paused) {
      const dt = real * (see.slow ? 0.2 : 1); bank += dt; let n = 0;
      while (bank >= DT && n < PHYSICS.maxStepsPerFrame) { tick(); bank -= DT; n++; }
      if (n === PHYSICS.maxStepsPerFrame) bank = 0;
      refresh(n === PHYSICS.maxStepsPerFrame ? n * DT : dt);
      if (time > (ACTS[act].every ?? 90)) { begin(act); return; }      // a fresh start also keeps him near the middle of the floor
    } else refresh(0);
    numbers(now);
  }

  // ── buttons and touch ──
  // too many moves for one row on a phone: three groups, one is open. Opening one changes only the buttons
  const has = (g) => Object.values(ACTS).some((a) => a.group === g);
  $('groups').innerHTML = Object.entries(GROUPS).filter(([g]) => has(g)).map(([g, name]) => `<button data-group="${g}" aria-pressed="false">${name}</button>`).join('');
  $('groups').onclick = (e) => { const b = e.target.closest('button'); if (b) showGroup(b.dataset.group); };
  $('acts').innerHTML = Object.entries(ACTS).map(([k, a]) => `<button data-act="${k}" data-in="${a.group}" aria-pressed="false">${a.name}</button>`).join('');
  $('acts').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const was = ACTS[act].view ?? 'side', now = ACTS[b.dataset.act].view ?? 'side'; see.paused = false; if (was !== now) look(now); press(); begin(b.dataset.act); };
  function showGroup(g) {
    for (const b of $('groups').children) b.setAttribute('aria-pressed', b.dataset.group === g);
    for (const b of $('acts').children) { b.hidden = b.dataset.in !== g; b.setAttribute('aria-pressed', b.dataset.act === act); }
  }
  const YAW = { side: -Math.PI / 2, front: 0, back: Math.PI };
  const look = (from) => { see.view = from; see.yaw = YAW[from]; see.pitch = 0.06; see.zoom = 1; };
  const press = () => { for (const k of ['slow', 'bones', 'trace']) $(k).setAttribute('aria-pressed', see[k]); $('pause').setAttribute('aria-pressed', see.paused); $('pause').textContent = see.paused ? 'Play' : 'Pause'; for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', see.view === b.dataset.view); };
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => { look(b.dataset.view); press(); };
  $('slow').onclick = () => { see.slow = !see.slow; press(); }; $('pause').onclick = () => { see.paused = !see.paused; press(); };
  $('bones').onclick = () => { see.bones = !see.bones; if (see.bones && see.trace) $('trace').onclick(); $('key').hidden = !see.bones; for (const k in person.skin) if (k.startsWith('smooth') || k === 'front' || k === 'back') { const m = person.skin[k]; m.transparent = see.bones; m.opacity = see.bones ? 0.22 : 1; m.depthWrite = !see.bones; m.needsUpdate = true; } press(); };
  $('trace').onclick = () => { see.trace = !see.trace; paths.forEach((p) => p.clear()); told = 0; $('path').hidden = $('parts').hidden = !see.trace; $('note').hidden = $('from').hidden = see.trace; if (see.trace && see.bones) $('bones').onclick(); press(); };
  const touch = new Map();
  canvas.onpointerdown = (e) => { touch.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } };
  canvas.onpointermove = (e) => {
    const p = touch.get(e.pointerId); if (!p) return; const apart = () => { const [a, b] = [...touch.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, before = touch.size === 2 && apart(), dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
    if (before) { see.zoom = clamp(see.zoom * before / Math.max(20, apart()), 0.45, 2); return; }
    see.yaw -= dx * 0.009; see.pitch = clamp(see.pitch + dy * 0.006, -0.02, 1.35); if (see.view) { see.view = null; press(); }
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => touch.delete(e.pointerId);
  canvas.addEventListener('wheel', (e) => { see.zoom = clamp(see.zoom * Math.exp(e.deltaY * 0.001), 0.45, 2); e.preventDefault(); }, { passive: false });
  canvas.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d) { see.yaw += d[0] * 0.12; see.pitch = clamp(see.pitch + d[1] * 0.08, -0.02, 1.35); see.view = null; press(); e.preventDefault(); } };
  let sharp = 2; const fit = () => { const w = $('stage').clientWidth, h = $('stage').clientHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, sharp)); R.setSize(w, h, false); cam.fov = 24; };
  new ResizeObserver(fit).observe($('stage')); fit();

  see.view = 'side'; press(); say(''); begin('stand'); requestAnimationFrame(frame);
  window.pair = { paths, get hero() { return hero; }, person, baked, see, bake, eyes, begin, tick, refresh, layer, CLIPS, ACTS, get time() { return time; }, get warm() { return warm; }, get falls() { return falls; }, get peak() { return peak; }, get steps() { return ourSteps; }, get left() { return leftLanded; }, get pace() { return pace.v; } };
}

// 1 m squares, so that sliding feet show
function makeFloor() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#d9573f'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#c94d37'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128); g.fillStyle = '#fff3df'; for (const a of [0, 128]) { g.fillRect(a, 0, 2, 256); g.fillRect(0, a, 256, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; const o = new THREE.Group(); o.add(m); return o;
}

// ── the path of the joints: one dot per picture, for the last seconds, carried along with the hips. Big dots = the foot is down ──
// Limbs are seen from the hips. Hips, chest and head are seen from a point that glides along evenly, or their own sway would not show.
const PARTS = {
  toes: { name: 'Toes', bones: ['ball_l', 'ball_r'] }, feet: { name: 'Feet', bones: ['foot_l', 'foot_r'] }, shins: { name: 'Shins', bones: ['shin_l', 'shin_r'] }, knees: { name: 'Knees', bones: ['calf_l', 'calf_r'] }, thighs: { name: 'Thighs', bones: ['mid_l', 'mid_r'] },
  hips: { name: 'Hips', bones: ['pelvis'], glide: true }, chest: { name: 'Chest', bones: ['spine_03'], glide: true }, head: { name: 'Head', bones: ['head'], glide: true },
  shoulders: { name: 'Shoulders', bones: ['upperarm_l', 'upperarm_r'] }, elbows: { name: 'Elbows', bones: ['lowerarm_l', 'lowerarm_r'] }, hands: { name: 'Hands', bones: ['hand_l', 'hand_r'] },
};
const MIDDLE = { shin_: ['calf_', 'foot_'], mid_: ['thigh_', 'calf_'] };       // points half-way along a bone
// normals: which way does the front of a part point?
const FACING = { facing: [['head', 'Head', 'm'], ['spine_03', 'Chest', 'l'], ['pelvis', 'Hips', 'r']], legs: [['calf_l', 'Left knee', 'l'], ['calf_r', 'Right knee', 'r'], ['foot_l', 'Left foot', 'l'], ['foot_r', 'Right foot', 'r']] }, ARROW = 0.34, LAST = 1.25, MOST = 4200;     // arrow length (m), how many seconds stay, most dots at once
function dots(n, color, size) {
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(size, 1), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, fog: false }), n), m = new THREE.Matrix4(); mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.count = 0;
  return { mesh, put(i, x, y, z, s) { if (i < n) mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y, z)); }, count(k) { mesh.count = Math.min(k, n); mesh.instanceMatrix.needsUpdate = true; } };
}
function bodyPath(joints) {
  const d = dots(MOST, '#ffffff', 0.0105), paint = { l: '#f3b229', r: '#0f6f72', m: '#26232b' }, v = new THREE.Vector3(), w = new THREE.Vector3(), home = new THREE.Vector3(), rows = [], shown = [];
  for (const k in paint) paint[k] = new THREE.Color(paint[k]);
  const all = [...new Set([...Object.values(PARTS).flatMap((p) => p.bones).filter((n) => !/^(shin|mid)_/.test(n)), 'thigh_l', 'thigh_r'])], arrows = Object.values(FACING).flat(), low = {}; let was = {}, landed = [];
  const side = (n) => (/_[lr]$/.test(n) ? n.at(-1) : 'm'), deg = (x) => Math.round(x * 180 / Math.PI), cm = (x) => Math.round(x * 100), span = (a) => Math.max(...a) - Math.min(...a), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  return { mesh: d.mesh, home, shown, way: [0, 1],      // way = [left, forward], where he travels to: "along" and "ahead" mean that
    clear() { rows.length = shown.length = 0; landed = []; was = {}; for (const k in low) delete low[k]; d.count(0); },
    add(t) {
      const r = { t, at: {}, to: {}, down: {} }; for (const n of all) { joints.at(n, v); r.at[n] = [v.x, v.y, v.z]; } for (const [n] of arrows) { joints.ahead(n, v); r.to[n] = [v.x, v.y, v.z]; }
      r.hips = [0, 1, 2].map((i) => (r.at.thigh_l[i] + r.at.thigh_r[i]) / 2);
      for (const s of ['l', 'r']) {
        for (const m in MIDDLE) r.at[m + s] = r.at[MIDDLE[m][0] + s].map((x, i) => (x + r.at[MIDDLE[m][1] + s][i]) / 2);
        let down = false; for (const n of ['foot_', 'ball_']) { const y = r.at[n + s][1]; low[n + s] = Math.min((low[n + s] ?? 9) + 0.0002, y); if (y < low[n + s] + 0.02) down = true; }
        r.down[s] = down; if (down && was[s] === false) landed.push(this.along(r.at['foot_' + s]) - this.along(r.hips)); was[s] = down;
      }
      rows.push(r); while (rows[0].t < t - LAST) rows.shift(); while (landed.length > 6) landed.shift();
    },
    along(p) { return p[0] * this.way[0] + p[2] * this.way[1]; },
    // where an evenly gliding point would be: a straight line through the hips of the last seconds
    glide(moving) {
      const N = rows.length, tm = mean(rows.map((r) => r.t)), D = rows.reduce((a, r) => a + (r.t - tm) ** 2, 0) || 1;
      const [x, z] = [0, 2].map((i) => { const m = mean(rows.map((r) => r.hips[i])), k = N > 9 && moving ? rows.reduce((a, r) => a + (r.t - tm) * (r.hips[i] - m), 0) / D : 0; return (t) => m + k * (t - tm); }); return { x, z };
    },
    show(parts, moving) {
      shown.length = 0; if (!rows.length) return d.count(0); const last = rows.at(-1), G = this.glide(moving), here = moving ? [G.x(last.t), G.z(last.t)] : null; home.set(last.hips[0], 0, last.hips[2]); let n = 0;
      const dot = (p, s, c) => { d.put(n, p[0], p[1], p[2], s); if (n < MOST) d.mesh.setColorAt(n, paint[c]); n++; shown.push([p[0], p[1], p[2], s]); };
      const seen = (r, p, glide) => (glide ? (moving ? [here[0] + p[0] - G.x(r.t), p[1], here[1] + p[2] - G.z(r.t)] : p) : [home.x + p[0] - r.hips[0], p[1], home.z + p[2] - r.hips[2]]);
      for (const k of parts) if (PARTS[k]) for (const b of PARTS[k].bones) { for (const r of rows) dot(seen(r, r.at[b], PARTS[k].glide), (k === 'feet' || k === 'toes') && r.down[side(b)] ? 1.7 : 1, side(b)); dot(seen(last, last.at[b], PARTS[k].glide), 3, side(b)); }      // (the last one, big: the point itself)
      for (const k in FACING) if (parts.has(k)) for (const [b,, c] of FACING[k]) {
        const tip = (r, q = 1) => r.at[b].map((x, i) => x + r.to[b][i] * ARROW * q), glide = k === 'facing'; for (const r of rows) dot(seen(r, tip(r), glide), 1, c);
        for (let q = 0; q <= 1.001; q += 0.1) dot(seen(last, tip(last, q), glide), q > 0.95 ? 2.6 : 1.5, c);
      }
      d.count(n); if (d.mesh.instanceColor) d.mesh.instanceColor.needsUpdate = true;
    },
    tell(k) {
      if (rows.length < 40) return '';
      if (k === 'legs') { const out = (b) => { const a = deg(mean(rows.map((r) => Math.atan2(r.to[b][0], Math.hypot(r.to[b][1], r.to[b][2]))))) * (b.endsWith('l') ? 1 : -1); return `${Math.abs(a)}° ${a < 0 ? 'in' : 'out'}`; };
        return `Knees point ${out('calf_l')}, ${out('calf_r')}\nFeet point ${out('foot_l')}, ${out('foot_r')}`; }
      if (k === 'facing') return FACING.facing.map(([b, name]) => { const down = rows.map((r) => Math.asin(clamp(-r.to[b][1], -1, 1))), turn = rows.map((r) => Math.atan2(r.to[b][0], r.to[b][2])); return `${name} ${deg(mean(down))}° down, nod ${deg(span(down))}°, turn ${deg(span(turn))}°`; }).join('\n');
      const P = PARTS[k], b = P.bones[0], G = this.glide(true), along = rows.map((r) => this.along(r.at[b]) - this.along(P.glide ? [G.x(r.t), 0, G.z(r.t)] : r.hips)), up = rows.map((r) => r.at[b][1]);
      if (k === 'feet' && landed.length > 2) return `Feet reach ${cm(Math.max(...along))} cm ${this.way[0] ? 'beside' : this.way[1] < 0 ? 'behind' : 'ahead of'} the hip,\nland at ${cm(mean(landed))} cm, rise ${cm(span(up))} cm`;
      return `${P.name} ↔ ${cm(span(along))} cm  ↕ ${cm(span(up))} cm`;
    } };
}
const Q = new THREE.Quaternion(), M4 = new THREE.Matrix4();
// at = where the joint is, ahead = which way the front of that body part points
function bakedJoints(baked) { const I = (n) => baked.names.indexOf(n); return { at: (n, o) => o.setFromMatrixPosition(baked.world[I(n)]), ahead: (n, o) => o.set(0, 0, 1).transformDirection(M4.multiplyMatrices(baked.world[I(n)], baked.inverse[I(n)])) }; }
function ourJoints(person) { const B = person.solver.bone, b = (n) => B[n] ?? B[n + '_0']; return { at: (n, o) => o.copy(b(n).at).applyQuaternion(b(n).q).add(b(n).p), ahead: (n, o) => o.set(0, 0, 1).applyQuaternion(Q.copy(b(n).q)) }; }

// ── bones as sticks. Dark = moves by its own command, white = only follows the others ──
function makeSticks(links) {
  const geo = new THREE.OctahedronGeometry(1, 0); geo.scale(1, 0.5, 1); geo.translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, fog: false }), links.length); mesh.frustumCulled = false; mesh.renderOrder = 9;
  links.forEach((l, i) => mesh.setColorAt(i, new THREE.Color(l.own ? '#26232b' : '#ffffff')));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return { mesh, update() { links.forEach((l, i) => { l.from(a); l.to(b); const len = b.sub(a).length(), r = clamp(len * 0.11, 0.005, 0.026); mesh.setMatrixAt(i, m.compose(a, q.setFromUnitVectors(up, b.divideScalar(len || 1)), s.set(r, len, r))); }); mesh.instanceMatrix.needsUpdate = true; } };
}
function links(baked) { return baked.names.map((n, i) => [n, baked.names[baked.parent[i]]]).filter(([n, p]) => p && p !== 'root'); }
function bakedSticks(baked) {
  const at = (n) => { const M = baked.world[baked.names.indexOf(n)]; return (o) => o.setFromMatrixPosition(M); }, hips = new THREE.Vector3(), M = baked.world[baked.pelvis];
  return { ...makeSticks(links(baked).map(([n, p]) => ({ from: at(p), to: at(n), own: true }))), hips: () => hips.setFromMatrixPosition(M) };
}
function ourSticks(person, baked) {
  const B = person.solver.bone, has = (n) => (B[n] ? n : B[n + '_0'] ? n + '_0' : null), at = (n) => { const b = B[has(n)]; return (o) => o.copy(b.at).applyQuaternion(b.q).add(b.p); };
  const OWN = /^(pelvis|spine_01|spine_03|head|upperarm|lowerarm|thigh|calf|foot)/;      // the bones that sit on one of the 14 physics parts. Between two parts, in hands and toes they are worked out
  return makeSticks(links(baked).filter(([n, p]) => has(n) && has(p)).map(([n, p]) => ({ from: at(p), to: at(n), own: OWN.test(p) && !/clavicle|index|middle|ring|pinky|thumb/.test(n) })));
}

boot().catch((e) => { console.error(e); say('This did not start: ' + e.message); });
