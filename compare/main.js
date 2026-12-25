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

// speed = how fast the floor goes by under the standing foot of the clip (m/s), left = when its left foot lands (s). Both read off the clip by measure() in clip.js
const CLIPS = {
  stand: { file: 'idle-a' }, stand2: { file: 'idle-subtle' },
  walk: { file: 'walk-relaxed', speed: 0.90, left: 0.09 }, run: { file: 'run-female', speed: 3.30, left: 0.47 }, sprint: { file: 'jog', speed: 4.75, left: 0.05 },
  turn: { file: 'turn-left-90', once: true }, jump: { file: 'jump-start', once: true }, land: { file: 'jump-land', once: true }, crouch: { file: 'crouch-idle' },
};
// ask = what we tell ours to do (m/s), so that he really goes as fast as the clip. warm = seconds he runs before you see him. every = start again after this long
const ACTS = {
  stand:  { name: 'Stand', note: 'Both just stand.' },
  walk:   { name: 'Walk', gait: 'walk', ask: 0.87, warm: 4, note: 'Same speed. Clip: Walk_Relaxed.' },
  run:    { name: 'Run', gait: 'run', ask: 3.3, warm: 6, note: 'Same speed. The clip (Run_Female) has feet that slide by themselves.' },
  sprint: { name: 'Sprint', gait: 'sprint', ask: 4.72, warm: 7, note: 'Same speed. The clip is called Jog. Its Sprint sister goes 7.1 m/s, too fast for ours.' },
  start:  { name: 'Start', gait: 'run', ask: 3.3, every: 4.6, note: 'There is no start clip, so the baked one fades into the run in 0.3 s, as many games do. Ours needs about 1.8 s.' },
  stop:   { name: 'Stop', gait: 'run', ask: 3.3, warm: 4, every: 4.2, note: 'There is no stop clip, so the baked one fades in 0.3 s and its feet slide. Ours really has to brake.' },
  turn:   { name: 'Turn', every: 4.2, note: 'A quarter turn to the left on the spot.' },
  jump:   { name: 'Jump', every: 4.4, note: 'The jump clips hold only the pose. The page lifts the baked one as high as ours jumps (30 cm).' },
  crouch: { name: 'Crouch', every: 5.6, note: 'There is no clip for going down, so the baked one fades in 0.35 s.' },
};
const GO = 0.8;               // one-off moves begin this long after the start
const FADE = 0.3;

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
  const paths = [footPath(ourJoints(person)), footPath(bakedJoints(baked))], ghost = dots(PATH * 2, '#ffffff', 0.009); paths.forEach((p) => S.add(p.mesh)); S.add(ghost.mesh);

  // ── what is going on ──
  const see = { yaw: -Math.PI / 2, pitch: 0.06, zoom: 1, slow: false, paused: false, bones: false, trace: false };
  let act = 'stand', time = 0, ticks = 0, bank = 0, warm = 0, last = performance.now(), ourSteps = [], leftLanded = -1, peak = 0, falls = 0;
  const bake = { t: 0, x: LANE, z: 0, heading: 0, rate: 1 }, pace = { v: 0, z: 0 };
  const eyes = [{ p: new THREE.Vector3(), v: new THREE.Vector3() }, { p: new THREE.Vector3(), v: new THREE.Vector3() }];

  function begin(name) {
    act = name; const A = ACTS[name]; paths.forEach((p) => p.clear());
    // a new man each time. Putting the old one back on his feet leaves a little of his last run in his head, and now and then he fell over it
    hero.remove(); hero = fresh(); person.ch = hero; person.solver.rig = hero.rig; person.limbs = new Map(hero.rig.parts.map((p, i) => [p, person.frames[i]]));
    time = ticks = bank = 0; warm = A.warm ?? 0; ourSteps = []; leftLanded = -1; peak = 0; pace.v = A.warm ? A.ask : 0;
    Object.assign(bake, { t: 0, z: 0, heading: 0, rate: 1 }); if (A.gait && !A.warm) bake.t = -1;
    if (warm) say('Getting him up to speed'); else { settle(3); lookAt(true); }
    for (const b of $('acts').children) b.setAttribute('aria-pressed', b.dataset.act === act);
    $('note').textContent = A.note;
  }
  // let him find his balance and take his easy step before the curtain goes up. Asked in the middle of that step, every move began with a step too many
  function settle(sec) { for (let i = 0; i < sec / DT; i++) { hero.tick(); world.step(); } hero.events.length = 0; }

  // the player's side: what the stick says at this moment
  function order(t) {
    const A = ACTS[act], I = hero.input; let v = 0, turn = 0; I.crouch = false;
    if (A.gait) v = act === 'start' ? (t > GO ? A.ask : 0) : act === 'stop' ? (t < GO ? A.ask : 0) : warm && A.warm - warm < 1.4 ? Math.min(3.3, A.ask) : A.ask;
    if (act === 'turn' && t > GO) turn = Math.PI / 2;
    if (act === 'crouch') I.crouch = t > GO && t < 3.4;
    I.move.set(0, 0, v); I.heading = turn;
  }
  function tick() {
    order(time); if (act === 'jump' && !warm && time <= GO && time + DT > GO) hero.input.jump = true;
    hero.tick(); world.step(); ticks++;
    for (const e of hero.events) { if (e.type === 'step') { ourSteps.push(hero.time); if (e.side === 1) leftLanded = hero.time; } if (e.type === 'fall') falls++; }
    hero.events.length = 0; pace.v += (hero.balance.vel.z - pace.v) * DT / 0.8; peak = Math.max(peak, hero.balance.com.y);
    if (warm) { warm = Math.max(0, warm - DT); if (!warm) curtain(); return; }
    time += DT;
    // the clip: forward by the speed of its own standing foot, at our speed as far as 10% of its rate allows
    const A = ACTS[act], C = CLIPS[A.gait], k = moving(time);
    if (C) { bake.rate = A.warm && act !== 'stop' ? clamp(pace.v / C.speed, 0.9, 1.1) : 1; bake.t += DT * bake.rate; bake.z += C.speed * bake.rate * k * DT; }
  }
  // both start the show with the left foot landing at the same moment
  function curtain() { const C = CLIPS[ACTS[act].gait]; bake.t = C.left + (hero.time - Math.max(0, leftLanded)) * clamp(ACTS[act].ask / C.speed, 0.9, 1.1); bake.z = hero.pelvis.p.z; lookAt(true); say(''); }
  const moving = (t) => act === 'start' ? smooth((t - GO) / FADE) : act === 'stop' ? 1 - smooth((t - GO) / FADE) : 1;

  // the clip's side: which pose at this moment?
  const layer = (k, t, more) => ({ clip: CLIPS[k].clip, t, x: bake.x, z: bake.z, heading: 0, ...more });
  const JUMP = { crouch: 0.22, off: 0.085, up: 0.30 };            // s to fade into the first pose of the jump clip, s from there until the feet leave, height (m)
  function poseBaked(t) {
    const g = t - GO, still = layer('stand', t);
    if (ACTS[act].gait) { const k = moving(t); if (k <= 0) baked.pose(still); else baked.pose(still, layer(ACTS[act].gait, act === 'start' ? CLIPS.run.left - 0.12 + g : bake.t), k); }
    else if (act === 'turn') {
      const T = CLIPS.turn.clip.length, a = layer('stand2', t);
      if (g < T) baked.pose(a, layer('turn', g), smooth(g / 0.2));
      else baked.pose(layer('turn', T), { ...a, heading: Math.PI / 2, x: bake.x + TURNED.x, z: bake.z + TURNED.z }, smooth((g - T) / 0.25));
    } else if (act === 'jump') {
      const v = Math.sqrt(2 * 9.81 * JUMP.up), air = 2 * v / 9.81, off = JUMP.crouch + JUMP.off, down = off + air, s = g - off, lift = s > 0 && s < air ? v * s - 4.905 * s * s : 0;
      if (g < 0) baked.pose(still);
      else if (g < JUMP.crouch) baked.pose(still, layer('jump', 0), smooth(g / JUMP.crouch));
      else if (g < down) baked.pose(layer('jump', g - JUMP.crouch, { lift }), layer('land', 0, { lift }), smooth((g - down + 0.14) / 0.14)).above();
      else baked.pose(layer('land', g - down), still, smooth((g - down - 1.2) / 0.35));
    } else if (act === 'crouch') baked.pose(still, layer('crouch', t), smooth(g / 0.35) - smooth((t - 3.4) / 0.35));
    else baked.pose(still);
  }
  // where the turn clip leaves him: put the standing pose there
  const middle = (p) => baked.pose(p).feet().flat().reduce((a, f) => a.add(f.now), new THREE.Vector3()).multiplyScalar(1 / 24);
  const TURNED = middle({ clip: CLIPS.turn.clip, t: 9, x: 0, z: 0, heading: 0 }).sub(middle({ clip: CLIPS.stand2.clip, t: 0, x: 0, z: 0, heading: Math.PI / 2 }));

  // ── camera: one angle and distance for both, each follows the hips of its own figure ──
  const target = (i) => (i ? sticks[1].hips() : person.limbs.get(hero.pelvis).position);
  function lookAt(now, dt = 0) {
    if (now) { view.frame(0, 1, hero); poseBaked(time); }
    eyes.forEach((e, i) => { const p = target(i); if (now) { e.p.copy(p); e.v.set(0, 0, i ? (CLIPS[ACTS[act].gait]?.speed ?? 0) * moving(time) : ACTS[act].warm ? pace.v : 0); return; } if (!dt) return; const w = 7, d = p.clone().sub(e.p.addScaledVector(e.v, dt)); e.p.addScaledVector(d, 1 - Math.exp(-2 * w * dt)); e.v.addScaledVector(d, w * w * dt); });
  }
  const cam = view.camera, dir = new THREE.Vector3();
  function draw() {
    const W = canvas.clientWidth, H = canvas.clientHeight, half = W / 2, wide = ACTS[act].gait ? 0.88 : 0.66, aspect = half / H, tan = Math.tan(cam.fov * Math.PI / 360);
    const high = act === 'jump' ? 1.42 : 1.22, D = Math.max(high / tan, wide / (tan * aspect)) * see.zoom, cp = Math.cos(see.pitch);
    cam.aspect = aspect; cam.updateProjectionMatrix(); dir.set(Math.sin(see.yaw) * cp, Math.sin(see.pitch), Math.cos(see.yaw) * cp);
    eyes.forEach((e, i) => {
      const at = new THREE.Vector3(e.p.x, high - 0.2, e.p.z);
      cam.position.copy(at).addScaledVector(dir, D); cam.position.y = Math.max(0.08, cam.position.y); cam.lookAt(at);
      for (const m of person.smooth) m.visible = !i; for (const m of twin) m.visible = !!i; sticks.forEach((s, j) => { s.mesh.visible = see.bones && i === j; }); paths.forEach((p, j) => { p.mesh.visible = see.trace && i === j; }); ghost.mesh.visible = see.trace && !i && !!ACTS[act].gait;
      view.sun.position.copy(at).add(dir.clone().set(-6, 17, 8)); view.sun.target.position.copy(at); view.sun.target.updateMatrixWorld(); view.sky.position.set(at.x, 0, at.z); floor.position.set(Math.round(at.x), 0, Math.round(at.z));
      R.setViewport(i * half, 0, half, H); R.setScissor(i * half, 0, half, H); R.render(S, cam);
    });
  }
  function refresh(dt) {
    const a = bank / DT; view.frame(dt, a, hero); if (hero.mode !== 'fall') person.gun.visible = false; poseBaked(Math.max(0, time - DT + bank)); lookAt(false, dt); if (see.bones) sticks.forEach((s) => s.update()); if (see.trace) trace(dt); draw();
  }

  // ── the path of both ankles, seen from the hips. White on our side = the baked one's path, for comparison ──
  function trace(dt) {
    paths.forEach((p) => { if (dt) p.add(time); p.show(p.hips()); });
    const a = paths[0].hips(), b = paths[1]; b.points.forEach((q, i) => ghost.put(i, a.x + q.x, q.y, a.z + q.z, q.down ? 1.5 : 1)); ghost.count(b.points.length);
    const steady = ACTS[act].gait && ACTS[act].warm && act !== 'stop'; $('path').hidden = !steady;
    if (steady && time - told > 0.4) { told = time; paths.forEach((p, i) => { const r = p.reach(); $('path').children[i].textContent = r ? `reaches ${r.most} cm ahead of the hip, lands at ${r.land} cm${i ? '' : '. White dots: baked'}` : 'tracing…'; }); }
    if (time < told) told = 0;
  }
  let told = 0;

  // ── numbers under the names ──
  let shown = 0;
  function numbers(now) {
    if (now - shown < 250) return; shown = now; const A = ACTS[act], C = CLIPS[A.gait], steady = C && A.warm && act !== 'stop', [o, b] = [$('ours').lastChild, $('clip').lastChild];
    if (!steady) { const v = Math.hypot(hero.balance.vel.x, hero.balance.vel.z); o.textContent = hero.mode === 'fall' ? 'fell' : A.gait ? `${v.toFixed(1)} m/s` : ''; b.textContent = A.gait ? `${(C.speed * moving(time)).toFixed(1)} m/s` : ''; return; }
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
  $('acts').innerHTML = Object.entries(ACTS).map(([k, a]) => `<button data-act="${k}" aria-pressed="false">${a.name}</button>`).join('');
  $('acts').onclick = (e) => { const b = e.target.closest('button'); if (b) { see.paused = false; press(); begin(b.dataset.act); } };
  const YAW = { side: -Math.PI / 2, front: 0, back: Math.PI };
  const press = () => { for (const k of ['slow', 'bones', 'trace']) $(k).setAttribute('aria-pressed', see[k]); $('pause').setAttribute('aria-pressed', see.paused); $('pause').textContent = see.paused ? 'Play' : 'Pause'; for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', see.view === b.dataset.view); };
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => { see.view = b.dataset.view; see.yaw = YAW[see.view]; see.pitch = 0.06; see.zoom = 1; press(); };
  $('slow').onclick = () => { see.slow = !see.slow; press(); }; $('pause').onclick = () => { see.paused = !see.paused; press(); };
  $('bones').onclick = () => { see.bones = !see.bones; if (see.bones && see.trace) $('trace').onclick(); $('key').hidden = !see.bones; for (const k in person.skin) if (k.startsWith('smooth') || k === 'front' || k === 'back') { const m = person.skin[k]; m.transparent = see.bones; m.opacity = see.bones ? 0.22 : 1; m.depthWrite = !see.bones; m.needsUpdate = true; } press(); };
  $('trace').onclick = () => { see.trace = !see.trace; paths.forEach((p) => p.clear()); told = 0; $('path').hidden = true; if (see.trace && see.bones) $('bones').onclick(); press(); };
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
  window.pair = { get hero() { return hero; }, person, baked, see, bake, eyes, begin, tick, refresh, layer, CLIPS, ACTS, get time() { return time; }, get warm() { return warm; }, get falls() { return falls; }, get peak() { return peak; }, get steps() { return ourSteps; }, get left() { return leftLanded; }, get pace() { return pace.v; } };
}

// 1 m squares, so that sliding feet show
function makeFloor() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#d9573f'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#c94d37'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128); g.fillStyle = '#fff3df'; for (const a of [0, 128]) { g.fillRect(a, 0, 2, 256); g.fillRect(0, a, 256, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; const o = new THREE.Group(); o.add(m); return o;
}

// ── the path of the feet: one dot per picture on each ankle, for the last seconds, carried along with the hips. Big dots = the foot is down ──
const PATH = 150, LAST = 1.25;                  // most dots per foot, and how many seconds stay
function dots(n, color, size) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, fog: false }), n), m = new THREE.Matrix4(); mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.count = 0;
  return { mesh, put(i, x, y, z, s) { mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y, z)); }, count(k) { mesh.count = Math.min(k, n); mesh.instanceMatrix.needsUpdate = true; } };
}
function footPath(joints) {
  const d = dots(PATH * 2, '#ffffff', 0.011), paint = ['#f3b229', '#0f6f72'].map((c) => new THREE.Color(c)), points = [], P = joints.make(), low = [9, 9, 9, 9]; let was = [true, true], landed = [];
  return { mesh: d.mesh, points, clear() { points.length = 0; landed = []; low.fill(9); was = [true, true]; d.count(0); }, hips: () => joints.hips(P[0]),
    add(t) {
      const h = joints.hips(P[0]);
      for (const s of [0, 1]) {
        joints.at(s ? 'foot_r' : 'foot_l', P[1]); joints.at(s ? 'ball_r' : 'ball_l', P[2]); [P[1].y, P[2].y].forEach((y, j) => { low[s * 2 + j] = Math.min(low[s * 2 + j] + 0.0002, y); });
        const down = P[1].y < low[s * 2] + 0.02 || P[2].y < low[s * 2 + 1] + 0.02, z = P[1].z - h.z; if (down && !was[s]) landed.push([t, z]); was[s] = down; points.push({ t, s, x: P[1].x - h.x, y: P[1].y, z, down });
      }
      while (points.length && (points[0].t < t - LAST || points.length > PATH * 2)) points.shift(); while (landed.length > 6) landed.shift();
    },
    show(h) { points.forEach((q, i) => { d.put(i, h.x + q.x, q.y, h.z + q.z, q.down ? 1.7 : 1); d.mesh.setColorAt(i, paint[q.s]); }); d.count(points.length); if (d.mesh.instanceColor) d.mesh.instanceColor.needsUpdate = true; },
    reach() { if (landed.length < 3) return null; return { most: Math.round(100 * Math.max(...points.map((q) => q.z))), land: Math.round(100 * landed.reduce((a, l) => a + l[1], 0) / landed.length) }; } };
}
const three = () => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
function bakedJoints(baked) { const at = (n, o) => o.setFromMatrixPosition(baked.world[baked.names.indexOf(n)]); return { make: three, at, hips: (o) => at('thigh_l', o).lerp(at('thigh_r', new THREE.Vector3()), 0.5) }; }
function ourJoints(person) { const B = person.solver.bone, at = (n, o) => { const b = B[n] ?? B[n + '_0']; return o.copy(b.at).applyQuaternion(b.q).add(b.p); }; return { make: three, at, hips: (o) => at('thigh_l', o).lerp(at('thigh_r', new THREE.Vector3()), 0.5) }; }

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
