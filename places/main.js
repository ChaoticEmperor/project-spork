// ─────────────────────────────────────────────────────────────────────────────
// main.js — the page: menu, one place at a time, sliders, "Watch it grow", and the Walk switch.
// The address after # says what is open: #forest/7/60/30/evening = place, seed, simple-to-rich %, flat-to-difficult %, time of day (left out: as the place was designed)
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { View } from '../src/view.js';
import { GROUPS, PLACES, load } from './list.js';
import { Place } from './place.js';
import { Scene } from './scene.js';
import { Look } from './look.js';
import { LEVEL_NAMES, LEVELS } from './real.js';
import { clamp } from './kit.js';
import { HOURS, HOUR_NAMES, hasHours } from './hours.js';
import { Editor } from './editor.js';
import { Sound } from './sound.js';
import { Climb } from './climb.js';

const { min } = Math, $ = (id) => document.getElementById(id), body = document.body, canvas = $('view');
const view = new View(canvas, Math.min(innerWidth, innerHeight) < 560), scene = new Scene(view), look = new Look(canvas, view.camera);
export const app = { view, scene, look, place: null, walk: null, walking: false, open, menu, startWalk, stopWalk, say, fit: () => fit(), onopen: [], onframe: [] };      // what an editor can hook into

// keys typed into a box are text, not steering (runs before the game's own key handling)
for (const t of ['keydown', 'keyup']) addEventListener(t, (e) => { if (e.target.matches?.('input:not([type=range]),textarea')) e.stopImmediatePropagation(); }, true);

// the middle of the picture is the middle of what the panel at the bottom leaves free
const fit = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, under = app.walking || !app.place ? 0 : app.editor?.on ? app.editor.high : $('bar').offsetHeight; view.camera.setViewOffset(w, h, 0, Math.round(under * 0.42), w, h); if (view.w !== w || view.h !== h) view.resize(w, h); };      // (a resize wipes the canvas)
new ResizeObserver(fit).observe(canvas); fit();

// ── menu ──
for (const [g, name] of GROUPS.entries()) {
  const h = document.createElement('h2'), ul = document.createElement('ul'); h.textContent = name;
  for (const p of PLACES.filter((q) => q.group === g)) {
    const li = document.createElement('li'), a = document.createElement('a'), pic = document.createElement('img'); a.href = '#' + p.id; a.style.setProperty('--sky', p.colours[0]); a.style.setProperty('--land', p.colours[1]); a.style.setProperty('--mark', p.colours[2]);
    pic.alt = ''; pic.loading = 'lazy'; pic.width = 320; pic.height = 200; pic.onerror = () => pic.remove(); pic.src = new URL(`./shots/${p.id}.jpg`, import.meta.url);
    const b = document.createElement('b'), s = document.createElement('span'); b.textContent = p.name; s.textContent = p.line; const t = document.createElement('div'); t.className = 'pic'; t.append(pic); a.append(t, b, s); li.append(a); ul.append(li);
  }
  $('places').append(h, ul);
}

// ── how finely the picture is drawn: the button says it, or the page finds out by itself ──
// By itself: a phone begins at Phone, a computer at High. If the pictures come too slowly it first draws fewer dots, then goes one level down (High, Phone, a lighter Phone, Simple) and remembers that for a day.
// After a long good time it carefully tries the way back up, one step at a time (climb.js), and the next day it begins one level higher:
// a phone that was hot, or busy with something else, is not stuck with the plain look for ever
const ORDER = ['high', 'phone', 'simple'], STEPS = ['high', 'phone', 'lean', 'simple'], small = Math.min(innerWidth, innerHeight) < 560 || matchMedia('(pointer: coarse)').matches, best = small ? 'phone' : 'high', drawer = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* then only until the page closes */ } } };
const forced = new URLSearchParams(location.search).get('look'); let wish = ORDER.includes(forced) ? forced : drawer.get('places/look') ?? 'auto', found = drawer.get('places/look-found') ?? best; if (![...ORDER, 'auto'].includes(wish)) wish = 'auto'; if (!STEPS.includes(found)) found = best;
const keepFound = () => { drawer.set('places/look-found', found); drawer.set('places/look-when', String(Date.now())); }; if (found !== best && Date.now() - +(drawer.get('places/look-when') ?? 0) > 864e5) { found = STEPS[Math.max(STEPS.indexOf(best), STEPS.indexOf(found) - 1)]; keepFound(); }
const climb = new Climb(drawer);
const sharp = view.renderer.getPixelRatio();      // a new level begins with all its dots again
function useLook() { const l = wish === 'auto' ? found : wish; $('look').textContent = wish === 'auto' ? 'Auto' : LEVEL_NAMES[wish]; $('look').title = `Drawn at: ${LEVEL_NAMES[l]}`; if (scene.level !== l) { if (scene.level) { view.renderer.setPixelRatio(min(sharp, LEVELS[l]?.dots ?? 1.25)); if (view.w) view.resize(view.w, view.h); } scene.setLevel(l); eased = performance.now() + 2500; slow = 16; } }
$('look').onclick = () => { const all = ['auto', ...ORDER]; wish = all[(all.indexOf(wish) + 1) % all.length]; if (wish === 'auto') { found = best; climb.forget(); } drawer.set('places/look', wish); keepFound(); useLook(); say(wish === 'auto' ? `Auto, now ${LEVEL_NAMES[found]}` : wish === 'simple' ? 'Simple: plain colours, for weak phones' : `${LEVEL_NAMES[wish]}${app.place && !app.place.world.real ? ', but this place has only the simple look so far' : ''}`, 1800); };
function tooSlow(now) { // twice in a row, with a pause: one hiccup means nothing
  if (scene.real && wish === 'auto' && view.renderer.getPixelRatio() <= (found === 'lean' ? 0.9 : 1.05)) { climb.fell(app.place.world.id, found); found = STEPS[STEPS.indexOf(found) + 1]; keepFound(); useLook(); } else view.easeOff();
}
function maybeUp(dt) { // nobody may be in the middle of something: a new level means that the place is drawn anew from the start
  if (wish !== 'auto' || !app.place?.world.real) return; const i = STEPS.indexOf(found), next = i > STEPS.indexOf(best) ? STEPS[i - 1] : null;
  if (climb.tick(dt, slow, app.place.world.id, next, !app.walking && !scene.growing && !look.f.size && !app.editor?.on && !document.hidden)) { climb.up(); found = next; keepFound(); useLook(); }
}

// ── opening and closing ──
// without this question after every shader the phone may translate several at the same time. The tests ask (?look=…), so mistakes in a shader still show there
view.renderer.debug.checkShaderErrors = !!forced;
let sayTimer = 0; function say(text, ms = 2600) { const e = $('say'); e.textContent = text; e.hidden = !text; clearTimeout(sayTimer); if (text && ms) sayTimer = setTimeout(() => { e.hidden = true; }, ms); }
let asked = 0;
async function open(id, recipe = {}, hour = '') {
  const info = PLACES.find((p) => p.id === id) ?? { id, name: id.slice(0, 20) }, mine = ++asked; if (!/^[a-z]+$/.test(id)) return menu(); stopWalk(); say('Building ' + info.name, 0); body.classList.remove('home');
  let world; try { world = await load(id); } catch (e) { console.warn(e); if (mine === asked) { menu(); say(/fetch|import|load/i.test(e.message) ? `${info.name} is not built yet` : `${info.name} has a mistake in it: ${e.message}`, 5000); } return; }
  if (mine !== asked) return;
  if (wish === 'auto') while (found !== 'simple' && climb.never(id, found)) found = STEPS[STEPS.indexOf(found) + 1];      // this step failed twice here
  useLook(); const from = performance.now(); app.place = new Place(world, recipe); app.place.given = Object.keys(recipe).length > 0; setHour(hour); scene.show(app.place); app.buildTime = performance.now() - from; app.openedAt = performance.now(); say(''); slow = 16; eased = performance.now() + 2000;      // (opening is one very long picture: it says nothing about how fast the place is drawn, and must not make Auto go down)
 
  const drawn = app.place.onchange; app.place.onchange = (c) => { drawn(c); if (c.all) show(); };       // undo can move the sliders too
  look.reset(world.camera); $('name').textContent = info.name; fit(); document.title = info.name + ' · Places'; show(); app.onopen.forEach((f) => f(app.place));
}
function menu() { asked++; stopWalk(); scene.close(); app.place = null; body.classList.add('home'); document.title = 'Places'; say(''); app.onopen.forEach((f) => f(null)); }
const address = () => { const { seed, rich, hard } = app.place.recipe; return `#${app.place.world.id}/${seed}/${Math.round(rich * 100)}/${Math.round(hard * 100)}${scene.hour ? '/' + scene.hour : ''}`; };
function show() { const { seed, rich, hard } = app.place.recipe; $('seed').value = seed; $('rich').value = rich; $('hard').value = hard; const a = address(); if (location.hash !== a) try { history.replaceState(null, '', a); } catch { /* some frames forbid it */ } }
function route() {
  const [id, seed, rich, hard, hour] = decodeURIComponent(location.hash.slice(1)).split('/'); if (!id) return menu(); if (app.place && location.hash === address()) return;
  const num = (v, k) => (v !== undefined && v !== '' && Number.isFinite(+v) ? k(+v) : undefined), o = { seed: num(seed, (v) => Math.abs(Math.trunc(v)) % 1e6), rich: num(rich, (v) => clamp(v / 100)), hard: num(hard, (v) => clamp(v / 100)) };
  open(id, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)), HOURS.includes(hour) ? hour : '');
}
// the time of day (hours.js), only where there is a sky. A place opens as it was designed unless its address says something else
function setHour(hour) { const p = app.place, on = hasHours(p?.world); hour = on ? hour : ''; if (p && scene.place === p) scene.setHour(hour); else scene.hour = hour; $('hour').hidden = !on; $('hour').textContent = HOUR_NAMES[hour]; }
$('hour').onclick = () => { setHour(HOURS[(HOURS.indexOf(scene.hour) + 1) % HOURS.length]); show(); eased = performance.now() + 1500; };
addEventListener('hashchange', route);
$('back').onclick = () => { try { history.pushState(null, '', location.pathname + location.search); } catch { /* fine */ } menu(); };

// ── the recipe ──
let wanted = null, dragging = false, cost = 0, ready = 0;
const ask = (r) => { wanted = { ...wanted, ...r }; };
function cook(now) { if (!wanted || now < ready) return; const r = wanted; wanted = null; scene.stopGrowing(); const a = performance.now(); app.place.set(r, !dragging); cost = performance.now() - a; ready = performance.now() + cost; }
for (const id of ['rich', 'hard']) { $(id).addEventListener('input', (e) => { ask({ [id]: +e.target.value }); requestAnimationFrame(() => { if (!wanted) dragging = true; }); }); $(id).addEventListener('change', () => { dragging = false; }); }
$('new').onclick = () => { ask({ seed: 1 + Math.floor(Math.random() * 9999) }); };
$('seed').addEventListener('change', (e) => { const s = Math.abs(Math.trunc(+e.target.value)); if (Number.isFinite(s) && e.target.value !== '') ask({ seed: s % 1e6 }); else show(); }); $('seed').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
$('grow').onclick = () => { if (scene.growing) { scene.stopGrowing(); say(''); } else scene.startGrowing(); };

// ── walking ──
let input = null, hand = null, person = null; const fwd = new THREE.Vector3(), right = new THREE.Vector3();
async function startWalk(at) { // at: { x, y, z, turn } = drop him in there, else at the start
  if (!app.place || app.walking) return; scene.stopGrowing(); const place = app.place;
  if (!app.walk) {
    say('Fetching the physics engine (a few MB)', 0); $('walk').disabled = true;
    try {
      const [{ default: RAPIER }, { Walk }, { Input, SteadyHand }] = await Promise.all([import('@dimforge/rapier3d-compat'), import('./walk.js'), import('../src/input.js')]); await RAPIER.init();
      app.walk = new Walk(RAPIER); const no = () => document.createElement('button'); input ??= new Input(canvas, { stick: $('stick'), knob: $('knob'), jump: $('jump'), crouch: $('crouch'), aim: no(), fire: no(), shove: no() }); hand = new SteadyHand();
      app.walk.onland = (hit) => app.sound.step(hit); person = view.addCharacter(app.walk.hero);
    } catch (e) { console.error(e); say('Walking did not start: ' + e.message, 6000); $('walk').disabled = false; return; }
    $('walk').disabled = false; say(''); if (app.place !== place) { see(false); return; }
  }
  app.walk.enter(place, (kind) => scene.shape(kind), (o, K, t, out) => scene.moved(o, K, t, out));
  if (Number.isFinite(at?.x) && !app.walk.drop(at.x, at.y, at.z, at.turn)) say('He does not fit in there, so he begins at the start');
  app.walking = true; look.on = false; body.classList.add('walking'); fit(); see(true); scene.wide(false); arm = 99; view.camera.near = 0.1; view.camera.updateProjectionMatrix(); const h = app.walk.hero; view.yaw = h.heading + Math.PI + 0.25; view.pitch = 0.34; view.focus.copy(h.pelvis.p); input.crouch = input.jump = false; input.look.x = input.look.y = 0;
}
const see = (on) => { view.puffs.visible = on; if (!person) return; for (const g of person.limbs.values()) g.visible = on; for (const o of person.smooth) o.visible = on; };
function stopWalk() { if (!app.walking) return; app.walking = false; look.on = true; app.walk.leave(); body.classList.remove('walking'); fit(); see(false); scene.wide(true); if (scene.place) scene.update({ things: true }); }
function forget() { for (const g of [...person.limbs.values(), ...person.smooth]) g.removeFromParent(); view.people.length = 0; person = null; app.walk.world.free(); app.walk = null; }
$('walk').onclick = () => startWalk(); $('stop').onclick = stopWalk; $('start').onclick = () => app.walk.home();
function steer(dt) { // the same thumb rules as in the game (src/main.js)
  view.yaw -= input.look.x * 0.0052; view.pitch = clamp(view.pitch + input.look.y * 0.004, -0.05, 1.3); input.look.x = input.look.y = 0; view.dist = clamp(view.dist * Math.exp(input.wheel * 0.001), 2.6, 12); input.wheel = 0;
  const m = input.read(dt), I = app.walk.hero.input; fwd.set(-Math.sin(view.yaw), 0, -Math.cos(view.yaw)); right.set(-fwd.z, 0, fwd.x); I.move.set(0, 0, 0).addScaledVector(fwd, -m.y * m.speed).addScaledVector(right, m.x * m.speed);
  if (m.speed > 0.05) { const h = hand.follow(Math.atan2(I.move.x, I.move.z), m.speed, dt); I.heading = h.heading; I.move.set(Math.sin(h.heading), 0, Math.cos(h.heading)).multiplyScalar(h.speed); if (input.touch && Math.abs(m.x) > 0.15) view.yaw -= m.x * Math.max(0, -m.y) * dt * 1.6; } else hand.speed = 0;
  I.crouch = input.crouch; $('crouch').setAttribute('aria-pressed', input.crouch); if (input.jump) I.jump = true; input.jump = false;
}
// A wall between the eye and him: the eye comes closer, as in most games, instead of a hole in the wall. It never comes nearer than CLOSEST; if the wall is nearer still, the picture begins behind it
const CLOSEST = 2.5; let arm = 99;
function inside(c) {
  const from = view.focus, far = c.position.distanceTo(from), wall = app.walk.wallBehind(from, c.position), want = wall === null ? far : clamp(wall - 0.3, CLOSEST, far), now = performance.now(), dt = min(0.1, (now - (inside.at ?? now)) / 1000); inside.at = now;
  arm = want < arm ? Math.max(want, arm - 14 * dt - (arm - want) * 0.35) : min(want, arm + 2.5 * dt + (want - arm) * (1 - Math.exp(-3 * dt))); arm = min(arm, far); c.position.sub(from).multiplyScalar(arm / far).add(from);
  const near = wall === null ? 0.1 : Math.max(0.1, arm - wall + 0.24); if (Math.abs(c.near - near) > 0.002) { c.near = near; c.updateProjectionMatrix(); }
}
// view.frame() sets the camera and draws in one go: keep the eye above the ground, and tell the scene where to cut walls
const draw = view.renderer.render; view.renderer.render = (s, c) => {
  if (app.walking) { inside(c);  const p = app.place, g = p.world.ground ? p.height(c.position.x, c.position.z) + 0.35 : -99; if (c.position.y < g) { c.position.y = g; c.lookAt(view.focus); } scene.attend(view.focus.x, app.walk.hero.groundY, view.focus.z, c); }
  draw(s, c);
};

// ── the loop ──
let last = performance.now(), slow = 16, eased = last + 3000, seen = 0, long = 0, stage = ''; const times = [];
function frame(now) {
  requestAnimationFrame(frame); const real = clamp((now - last) / 1000, 0, 0.1), took = now - last; last = now; if (!app.place) return;
  cook(performance.now()); const place = app.place, name = scene.tick(real) ?? ''; if (name !== stage) { stage = name; $('grow').textContent = stage ? 'Skip' : 'Watch it grow'; say(stage, 0); }
  app.onframe.forEach((f) => f(real));
  long = took < 250 ? 0 : long + 1; if (long === 0 || long > 2) slow += (min(took, 120) - slow) * 0.03;      // one long picture is a hiccup (something is being loaded), three in a row are a slow phone
  if (slow > 26 && now - eased > 2500 && !document.hidden) { eased = now; slow = 20; tooSlow(now); } else if (now - eased > 2500) maybeUp(real);      // before drawing: a new size wipes the canvas, and after drawing that would show as one blank picture
  if (app.walking) {
    steer(real); const W = app.walk, n = W.tick(real, scene.t); if (n === -2) { stopWalk(); forget(); return say('His physics broke down. Press Walk for a new one', 5000); } if (n < 0) say('Back to the start'); const h = W.hero;
    for (const e of h.events) if (e.type === 'land' || e.type === 'step' && e.v > 2.4) view.kick(e.type === 'land' ? h.pelvis.p.clone().setY(h.groundY) : e.p.setY(e.p.y - 0.09), e.type === 'land' ? 7 : 2, 0.05, 0.8); h.events.length = 0; scene.tread(h, real);
    for (const b of W.bodies) if (b.K.loose && !b.body.isSleeping()) scene.follow(b.o, b.body.translation(), b.body.rotation());
    h.skills.vault.look(); view.frame(real, W.bank * 240, h);
  } else { look.frame(real, place); scene.attend(look.at.x, look.at.y, look.at.z); view.renderer.render(view.scene, view.camera); }
  // readout twice a second. Pictures per second, not work: a phone that keeps up shows its screen's own rhythm
  times.push(took); if (now - seen > 500) { const r = view.renderer.info.render, ms = times.reduce((a, b) => a + b, 0) / times.length; $('read').innerHTML = `<span>${ms.toFixed(1)} ms</span> <span>${r.calls} calls</span> <span>${(r.triangles / 1000).toFixed(0)}k tris</span> <span>${now - app.openedAt < 12000 ? `open ${(app.buildTime / 1000).toFixed(1)} s` : `${{ high: 'High', phone: 'Phone', lean: 'Lighter', simple: 'Simple' }[app.place.world.real ? scene.level : 'simple']} ${view.renderer.getPixelRatio().toFixed(1)}x`}</span>`; seen = now; times.length = 0; }
}
app.editor = new Editor(app); try { app.sound = new Sound(app, $('sound')); } catch (e) { console.error(e); app.sound = { step() {} }; }      // (without sound the page goes on)
see(false); requestAnimationFrame(frame); route(); body.classList.add('ready');
