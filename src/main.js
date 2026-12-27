// ─────────────────────────────────────────────────────────────────────────────
// main.js — set-up and the loop.
//   1. load Rapier (WebAssembly)   2. build the world   3. drop in the character
//   4. every frame: as many fixed physics steps as real time asks for, then draw once
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS, WALK, RUN, ANKLE, SPINE, ACTIONS } from './config.js';
import { Character } from './character.js';
import { Partner } from './partner.js';
import { makeLevel, buildLevel, tickLevel } from './level.js';
import { Shooter } from './shooter.js';
import { View } from './view.js';
import { Input, SteadyHand, press } from './input.js';
import { Sound } from './sound.js';

const $ = (id) => document.getElementById(id);
const say = (t) => { const e = $('loadtext'); if (e) e.textContent = t; };

export async function boot(saved = {}) {
  say('Starting the physics engine');
  await RAPIER.init();
  say('Painting the court');
  await Promise.race([document.fonts?.load('800 40px "Barlow Condensed"') ?? 0, new Promise((r) => setTimeout(r, 1500))]).catch(() => 0);

  // ── world ──
  const world = new RAPIER.World({ x: 0, y: -PHYSICS.gravity, z: 0 });
  world.timestep = PHYSICS.dt;
  world.numSolverIterations = PHYSICS.solverIterations;
  const level = buildLevel(RAPIER, world, makeLevel());
  world.step();                                   // builds the query structures the foothold rays need

  const small = Math.min(innerWidth, innerHeight) < 560;
  const canvas = $('game'), view = new View(canvas, small);
  view.addLevel(level);
  let hero = new Character(RAPIER, world, new THREE.Vector3(...level.start).setY(0.002), 0);
  view.addCharacter(hero);
  const partner = new Partner(RAPIER, world, level.partner, Math.PI), him = partner.body;
  view.addCharacter(him, { left: '#c9533c', right: '#c9533c', body: '#f0c98f', badge: '#1f6f78', number: '12' });
  const shooter = new Shooter(RAPIER, world, hero);
  const input = new Input(canvas, { stick: $('stick'), knob: $('knob'), jump: $('b-jump'), crouch: $('b-crouch'), aim: $('b-aim'), fire: $('b-fire'), shove: $('b-shove') });
  const sound = new Sound();
  const DEFAULTS = { time: 1, support: 0, hand: true, strength: 1, stiff: 1, damp: 1 };
  const set = { ...DEFAULTS, xray: false, smooth: true, ...saved.set };
  for (const n of saved.done ?? []) { const s = level.stations[n]; if (s) s.done = true; }

  const fit = () => view.resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
  new ResizeObserver(fit).observe(canvas); fit();

  // ── the tuning sheet ──
  const base = { walk: [WALK.legKp, WALK.legKd], run: [RUN.legKp, RUN.legKd], ankle: ANKLE.stiffness, spine: SPINE.stiffness };
  const apply = () => {
    hero.support.amount = set.support; hero.support.roughHand = set.hand ? 0.75 : 0; hero.muscles.strength = set.strength; $('r-hand').checked = set.hand; $('r-smooth').checked = set.smooth; if (view.smooth !== set.smooth) view.setSmooth(set.smooth);
    const k = set.stiff, d = Math.sqrt(k) * set.damp;      // damping follows √stiffness so the springs stay critically damped
    WALK.legKp = base.walk[0] * k; WALK.legKd = base.walk[1] * d; RUN.legKp = base.run[0] * k; RUN.legKd = base.run[1] * d;
    ANKLE.stiffness = base.ankle * k; SPINE.stiffness = base.spine * k;
    if (view.x.visible !== set.xray) view.setXray(set.xray); document.body.classList.toggle('xray', set.xray);
    for (const id of ['time', 'support', 'strength', 'stiff', 'damp']) { $('r-' + id).value = set[id]; $('v-' + id).textContent = id === 'stiff' || id === 'damp' ? '×' + (+set[id]).toFixed(2) : Math.round(set[id] * 100) + '%'; }
    $('t-xray').setAttribute('aria-pressed', set.xray); $('t-slow').setAttribute('aria-pressed', set.time < 0.5);
  };
  for (const id of ['time', 'support', 'strength', 'stiff', 'damp']) $('r-' + id).addEventListener('input', (e) => { set[id] = +e.target.value; apply(); });
  $('r-hand').addEventListener('change', (e) => { set.hand = e.target.checked; apply(); });
  $('r-smooth').addEventListener('change', (e) => { set.smooth = e.target.checked; apply(); });
  $('t-xray').onclick = () => { set.xray = !set.xray; apply(); };
  $('t-slow').onclick = () => { set.time = set.time < 0.5 ? 1 : 0.2; apply(); };
  const sheet = $('sheet'), openSheet = (o) => { sheet.hidden = !o; $('t-tune').setAttribute('aria-expanded', o); };
  $('t-tune').onclick = () => openSheet(sheet.hidden); $('x-tune').onclick = () => openSheet(false);
  $('d-tune').onclick = () => { Object.assign(set, DEFAULTS); apply(); };
  $('d-limp').onclick = () => { hero.skills.fall.start(); openSheet(false); };
  $('d-home').onclick = () => { respawn(level.start); openSheet(false); };
  $('t-mute').onclick = () => { sound.mute(!sound.muted); $('t-mute').setAttribute('aria-pressed', sound.muted); };
  input.onKey = (c) => { if (c === 'KeyX') $('t-xray').click(); if (c === 'KeyT') $('t-slow').click(); if (c === 'KeyR') respawn(level.start); };
  // ── the list of actions: one small button opens it, number keys do the same ──
  const DOES = { wave: ['Wave', 'Waving'], clap: ['Clap', 'Clapping'], cheer: ['Cheer', 'Cheering'], jab: ['Jab', 'Punching'], cross: ['Cross', 'Punching'], throw: ['Throw', 'Throwing'], pickup: ['Pick up', 'Reaching'], kneel: ['Kneel', 'Kneeling'], kick: ['Kick', 'Kicking'] }, ORDER = Object.keys(ACTIONS);
  const list = $('actlist'), openList = (o) => { list.hidden = !o; $('b-act').setAttribute('aria-expanded', o); };
  list.innerHTML = ORDER.map((k, i) => `<button data-act="${i}"><small>${i + 1}</small>${DOES[k][0]}</button>`).join('');
  press($('b-act'), () => openList(list.hidden)); for (const b of list.children) press(b, () => { input.act = +b.dataset.act; openList(false); });
  canvas.addEventListener('pointerdown', () => openList(false));
  addEventListener('pointerdown', () => sound.wake(), { once: false }); addEventListener('keydown', () => sound.wake());

  function respawn([x, , z], heading = 0) {
    // the one time bodies are placed by hand: moving the whole rig back to a standing pose
    for (const p of hero.rig.parts) {
      const at = new THREE.Vector3(...p.at).applyAxisAngle(new THREE.Vector3(0, 1, 0), heading), rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
      p.body.setTranslation({ x: x + at.x, y: at.y + 0.003, z: z + at.z }, true); p.body.setRotation(rot, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    hero.revive(heading);
  }

  // ── what the player sees about the state ──
  const LABEL = { stand: 'Standing', jump: 'Jumping', vault: 'Vaulting', fall: 'Falling' };
  let shown = '', shownV = '', shownD = -1, shownH = -1, helpShown = 0;
  const readout = () => {
    const v = hero.balance.vel.length(); let s = LABEL[hero.mode];
    if (hero.mode === 'fall') s = { brace: 'Falling', roll: 'Rolling', limp: 'Down', rise: 'Getting up' }[hero.skills.fall.phase] ?? s;
    else if (hero.skills.shove.other) s = 'Shoving';
    else if (hero.mode === 'stand' && hero.crouch > 0.5) s = 'Crouching';
    else if (hero.mode === 'walk') s = hero.quiet ? 'Quiet walk' : hero.crouch > 0.5 ? 'Sneaking' : hero.speed < 0.08 ? 'Catching a step' : hero.gait.running ? (v > 3.9 ? 'Sprinting' : 'Running') : hero.aim ? 'Aiming' : hero.gait.climb.active && hero.gait.climb.dir ? 'Climbing' : 'Walking';
    if (hero.aim && hero.mode === 'stand') s = 'Aiming';
    if (hero.actions.on && !hero.actions.leaving && (hero.mode === 'stand' || hero.mode === 'walk')) s = DOES[hero.actions.name][1];
    if (s !== shown) { $('state').textContent = shown = s; }
    const t = (v < 0.12 ? 0 : v).toFixed(1) + ' m/s'; if (t !== shownV) $('speed').textContent = shownV = t;
    helpShown += (hero.support.level - helpShown) * 0.2; const help = Math.round(helpShown * 100);
    if (help !== shownH) { shownH = help; $('help').textContent = help + '%'; $('helpbar').style.transform = `scaleX(${help / 100})`; }
    const d = level.stations.filter((s) => s.done).length; if (d !== shownD) { shownD = d; $('done').textContent = `${d} of ${level.stations.length} stations`; }
    $('b-jump').textContent = hero.skills.vault.near ? 'Vault' : 'Jump'; $('b-shove').textContent = hero.skills.shove.canReach(him) ? 'Shove him' : 'Shove me';
    $('b-crouch').setAttribute('aria-pressed', input.crouch); $('b-aim').setAttribute('aria-pressed', input.aim); document.body.classList.toggle('aiming', input.aim);
  };

  let toastTimer = 0;
  const toast = (text, ms = 1900) => { const e = $('toast'); e.textContent = text; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), ms); };

  // ── how long does a picture take on THIS device? Add ?perf=1 to the address. Tap the box to copy the text ──
  const perf = new URLSearchParams(location.search).get('perf') === '1' ? perfBox(view) : null;

  // ── loop ──
  const ray = new THREE.Raycaster(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), eye = new THREE.Vector3();
  let last = performance.now(), bank = 0, tick = 0, prev = last, slow = 16, eased = last + 3000;
  apply(); document.body.classList.add('ready'); $('loading').remove();

  const hand = new SteadyHand(); let drift = 0;   // drift: how fast the camera is swinging round behind him (rad/s)
  function control(dt) {
    view.yaw -= input.look.x * 0.0052 * (input.aim ? 0.6 : 1); view.pitch = THREE.MathUtils.clamp(view.pitch + input.look.y * 0.0040 * (input.aim ? 0.6 : 1), input.aim ? -0.35 : -0.12, 1.2);
    input.look.x = input.look.y = 0;
    view.dist = THREE.MathUtils.clamp(view.dist * Math.exp(input.wheel * 0.001), 2.6, 12); input.wheel = 0;
    const m = input.read(dt), I = hero.input; let swing = 0;
    fwd.set(-Math.sin(view.yaw), 0, -Math.cos(view.yaw)); right.set(-fwd.z, 0, fwd.x);
    I.move.set(0, 0, 0).addScaledVector(fwd, -m.y * m.speed).addScaledVector(right, m.x * m.speed);
    if (m.speed > 0.05 && !input.aim) {
      const h = hand.follow(Math.atan2(I.move.x, I.move.z), m.speed, dt); I.heading = h.heading; I.move.set(Math.sin(h.heading), 0, Math.cos(h.heading)).multiplyScalar(h.speed);
      // touch: let the camera drift behind a moving character
      // Only as far as the stick also points ahead. Straight sideways the camera stays, or he runs in circles
      // and gently: the way he should go turns along with the camera. Faster than this and a sprinter with the stick held at a slant never gets out of the bend
      if (input.touch && Math.abs(m.x) > 0.15) swing = m.x * Math.max(0, -m.y);
    } else hand.speed = 0;
    drift += (swing * 1.0 - drift) * (1 - Math.exp(-dt * 6)); view.yaw -= drift * dt;
    if (input.act !== null) { const k = ORDER[input.act]; input.act = null; if (k) { I.act = k; if (!ACTIONS[k].walking && (m.speed > 0.05 || input.crouch || input.aim)) toast(input.crouch ? 'Stand up first' : input.aim ? 'Put the gun away first' : 'Stand still for that'); } }
    I.crouch = input.crouch; if (input.jump) I.jump = true; input.jump = false;
    if (input.aim) {
      view.camera.getWorldDirection(eye); const o = view.camera.position, skip = view.dist * 0.4;
      const from = eye.clone().multiplyScalar(skip).add(o), hit = shooter.cast(from, eye, 60);
      I.aim = (I.aimPoint ??= new THREE.Vector3()).copy(from).addScaledVector(eye, hit ? Math.max(2, hit.timeOfImpact) : 40);
      if (input.touch) assist(I.aim, from, eye);
    } else I.aim = null;
    if (input.shove && hero.skills.shove.canReach(him)) { input.shove = false; hero.skills.shove.start(him); }
    if (input.shove) { input.shove = false; const a = Math.random() * 6.283, k = 46; hero.push({ x: Math.sin(a) * k, y: 0, z: Math.cos(a) * k }); view.kick(hero.chest.p, 5, 0.05, 1); sound.thud(0.5); }
  }
  // thumbs are clumsy: pull the aim onto a target that is nearly under the crosshair
  function assist(aim, from, dir) {
    let best = 0.992, T = null; const d = new THREE.Vector3();
    for (const t of level.targets) if (t.down <= 0) { const p = t.body.translation(); d.set(p.x, p.y, p.z).sub(from).normalize(); const c = d.dot(dir); if (c > best) { best = c; T = p; } }
    if (T) aim.set(T.x, T.y, T.z);
  }

  // what moves around here? Standing about, he looks at it (rest.js). The liveliest thing first: fast and near
  const loose = [...level.props, ...level.swings, ...level.sweepers, ...level.targets].filter((o) => o.body).map((o) => ({ body: o.body, p: new THREE.Vector3(), k: 0 }));
  loose.push({ body: him.pelvis.body, p: him.rig.byName.head.p, k: 0, live: true });
  function watch() {
    const P = hero.pelvis.p;
    for (const o of loose) { const v = o.body.linvel(), t = o.body.translation(), far = Math.hypot(t.x - P.x, t.z - P.z), fast = Math.hypot(v.x, v.y, v.z); if (!o.live) o.p.set(t.x, t.y, t.z); o.k = far < 9 && fast > 0.35 ? fast / (1 + far) : 0; }
    hero.sights = loose.filter((o) => o.k).sort((a, b) => b.k - a.k).map((o) => o.p);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.min(0.1, Math.max(0, now - last) / 1000); last = now;
    control(real);
    bank += real * set.time;
    let n = 0;
    while (bank >= PHYSICS.dt && n < PHYSICS.maxStepsPerFrame) {
      const a = perf && performance.now();
      hero.tick(); partner.tick(hero); tickLevel(level, PHYSICS.dt, hero.time);
      const b = perf && performance.now();
      world.step();
      if (perf) { perf.brain += b - a; perf.physics += performance.now() - b; perf.steps++; }
      bank -= PHYSICS.dt; n++; tick++;
    }
    if (n === PHYSICS.maxStepsPerFrame) bank = 0;            // too slow for real time: run in slow motion, never spiral
    if (n) {
      shooter.update(n * PHYSICS.dt);
      if (input.fire) { const s = shooter.fire(); if (s) { view.shot(s.from, s.to); if (s.solid) view.kick(s.to, 3, 0.035, 0.7); sound.shot(); if (s.target) sound.ding(); } }
    }
    for (const e of hero.events) {
      if (e.type === 'step') { sound.step(e.v, e.soft ? 0.25 : 1); if (e.v > 2.4) view.kick(e.p.setY(e.p.y - 0.09), 2, 0.035, 0.35); }
      if (e.type === 'land') { sound.thud(Math.min(1, e.v / 4)); view.kick(hero.pelvis.p.clone().setY(hero.groundY), 7, 0.07, 1.1); }
      if (e.type === 'clap') sound.clap(); if (e.type === 'throw') sound.whoosh();
      if (e.type === 'fall' || e.type === 'roll') sound.thud(0.8);
      if (e.type === 'shove') { sound.thud(0.55); view.kick(him.chest.p, 5, 0.05, 0.9); }
    }
    for (const e of him.events) { if (e.type === 'fall') sound.thud(0.6); if (e.type === 'step') sound.step(e.v * 0.4); }
    hero.events.length = him.events.length = 0;
    const P = hero.pelvis.p, h = him.rig.byName.head.p;
    hero.gaze = P.distanceTo(h) < 4.5 ? h : null;                                   // look at each other when close
    level.stations.forEach((s, i) => { if (!s.done && Math.abs(P.x - s.x) < s.w / 2 && Math.abs(P.z - s.z) < s.d / 2 + 0.2 && hero.mode !== 'fall') { s.done = true; sound.ding(); const n = level.stations.filter((q) => q.done).length; const all = level.stations.length; toast(n === all ? `Yard cleared, all ${all} done` : s.name + ' done', n === all ? 5000 : 1900); } const m = view.gates[i].material; m.color.set(s.done ? '#f3b229' : '#fff3df'); });
    view.dot.visible = input.aim && hero.mode !== 'fall' && shooter.ready; view.dot.position.copy(shooter.hit);
    if (tick % 6 < n) hero.skills.vault.look();
    if (tick % 48 < n) watch();
    if (Math.abs(P.x) > 80 || Math.abs(P.z - 15) > 90 || P.y < -3) respawn(level.start);
    readout();
    const drawFrom = perf && performance.now();
    view.frame(real, bank / PHYSICS.dt, hero);
    if (perf) { const end = performance.now(); perf.draw += end - drawFrom; perf.picture(now - prev, end); }
    // slow phone? draw fewer pixels rather than fewer frames
    slow += ((now - prev) - slow) * 0.03; prev = now;
    if (slow > 26 && now - eased > 2500 && !document.hidden) { eased = now; view.easeOff(); }
  }
  requestAnimationFrame(frame);
  const game = { hero, partner, view, input, level, world, shooter, set, apply, respawn, snapshot: () => ({ set, done: level.stations.flatMap((s, i) => (s.done ? [i] : [])) }) };
  return game;
}

// The clock of a phone browser may only tick once per millisecond, so everything is added up over 120 pictures and then divided.
// "work" is what the processor does for one picture. The graphics chip works beside it: if "picture" is long and "work" is short, the chip is the slow one.
function perfBox(view) {
  const e = document.createElement('pre'), N = 120, gl = view.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const chip = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  e.style.cssText = 'position:fixed;left:8px;top:134px;z-index:50;margin:0;padding:8px 10px;max-width:min(330px,calc(100vw - 112px));white-space:pre-wrap;font:11px/1.4 ui-monospace,Menlo,monospace;color:#fff3df;background:#26232be0;border-radius:8px;user-select:text;-webkit-user-select:text;touch-action:auto';
  e.textContent = 'measuring…'; document.body.append(e);
  let note = '';
  e.onclick = async () => {
    const text = e.textContent.replace(/\n\(.*\)$/, '');
    try { await navigator.clipboard.writeText(text); note = 'copied'; } catch { const r = document.createRange(); r.selectNodeContents(e); getSelection().removeAllRanges(); getSelection().addRange(r); note = 'marked, now press copy'; p.hold = performance.now() + 8000; }
    e.textContent = text + `\n(${note})`;
  };
  const p = { brain: 0, physics: 0, steps: 0, draw: 0, hold: 0, all: [],
    picture(ms, end) {
      this.all.push(ms); if (this.all.length < N) return;
      const t = this.all.sort((a, b) => a - b), mean = t.reduce((a, x) => a + x, 0) / N, f = (x) => (x / N).toFixed(2).padStart(6), size = view.renderer.domElement;
      const text = `picture ${mean.toFixed(2).padStart(6)} ms  ${(1000 / mean).toFixed(0)} fps, slow ${t[Math.floor(N * 0.95)].toFixed(1)}\nwork    ${f(this.brain + this.physics + this.draw)} ms, of it\n brain  ${f(this.brain)}   physics ${f(this.physics)}\n draw   ${f(this.draw)}   (bones ${f(view.bonesTime)})\n${(this.steps / N).toFixed(1)} physics steps per picture\n${size.width}×${size.height} px (×${view.renderer.getPixelRatio().toFixed(2)}), ${view.smooth ? 'smooth body' : 'blocks'}\n${chip}`;
      if (end > this.hold) e.textContent = text + '\n(tap to copy)';
      this.brain = this.physics = this.steps = this.draw = 0; view.bonesTime = 0; this.all = [];
    } };
  view.bonesTime = 0; return p;
}
