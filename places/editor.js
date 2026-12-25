// ─────────────────────────────────────────────────────────────────────────────
// editor.js — change a place where it stands, by thumb. One finger works, two fingers always move the camera.
//
//   Look     turn the camera with one finger
//   Ground   raise, lower, smooth, flatten, lock            Paint   what the ground is made of
//   Grow     brush things on, rub them out                   Things  place, move, turn, scale, copy, delete one piece
//
// It owns no data: every change goes through place.js, which keeps hand work apart from what code made. This file is fingers, buttons and saving.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { HALF, C, PI, TAU, clamp, hypot, round, sin, cos, max, min, abs } from './kit.js';
import { BASIC, rayOn } from './model.js';

const CSS = `
body:not(.editing) .edit,.walking .edit,.home .edit{display:none!important}.editing:not(.walking) :is(#bar,#top){display:none!important}
.edit{position:fixed;z-index:4}.edit button{white-space:nowrap;padding:0 11px;background:#fff3df1f;color:var(--cream)}.edit button[aria-pressed=true]{background:var(--mustard);color:var(--ink)}.edit button:disabled{opacity:.35}
#eframe{inset:0;border:4px solid var(--mustard);pointer-events:none;z-index:2}
#etop{left:var(--l);right:var(--r);top:var(--t);display:flex;gap:6px;pointer-events:none}#etop button{pointer-events:auto;background:var(--ink)}#etop i{flex:1}#etop svg{display:block;width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
#ebar{left:var(--l);right:var(--r);bottom:var(--b);max-width:620px;margin:auto;background:var(--ink);color:var(--cream);border-radius:16px;padding:8px;display:grid;gap:8px}
#etools{display:flex;gap:6px}#etools button{flex:1 1 auto;padding:0 6px}
#eopts{display:flex;gap:6px;min-height:44px}#eopts>*{flex:none}#estrip{flex:1 1 0!important;display:flex;gap:6px;overflow-x:auto;touch-action:pan-x;scrollbar-width:none;border-radius:10px}#estrip.more{mask-image:linear-gradient(90deg,#000 calc(100% - 30px),#0003)}#estrip::-webkit-scrollbar{display:none}#estrip>*{flex:none;touch-action:pan-x}
#eopts .hue{display:flex;align-items:center;gap:7px;padding:0 11px 0 6px}.hue i{width:32px;height:32px;border-radius:7px;flex:none}
#epop{left:var(--l);right:var(--r);max-width:620px;margin:auto;background:var(--ink);color:var(--cream);border-radius:16px;padding:6px 14px;touch-action:none}
#epop label{display:grid;grid-template-columns:72px 1fr 58px;align-items:center;gap:8px;font-size:15px;font-weight:600}#epop output{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}#epop input{width:100%;height:44px;margin:0;accent-color:var(--mustard);touch-action:none}
#epop .hues{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px;padding:6px 0}#epop .hues button{padding:0;height:44px;box-shadow:inset 0 0 0 1px #fff3df44}
#esheet{inset:0;z-index:7;background:var(--cream);color:var(--ink);overflow-y:auto;padding:var(--t) var(--r) max(24px,var(--b)) var(--l)}#esheet>div{max-width:560px;margin:auto}#esheet button{background:#26232b14;color:var(--ink)}#esheet button.main{background:var(--mustard)}
#esheet h2{margin:20px 0 8px;font:800 24px/1 "Barlow Condensed","Arial Narrow",sans-serif}#esheet header{display:flex;justify-content:space-between;align-items:center;gap:8px}#esheet header h2{margin:0;font-size:32px}#esheet p{margin:8px 0;font-size:15px}
#esheet .row{display:flex;gap:8px;margin:0 0 8px;flex-wrap:wrap}#esheet .row>:is(b,input){flex:1 1 120px;align-self:center;overflow:hidden;text-overflow:ellipsis;font-weight:600}
#esheet :is(input,textarea){font:600 16px/1.3 Barlow,system-ui,sans-serif;color:var(--ink);background:#fff;border:1.5px solid #26232b66;border-radius:10px;min-height:44px;padding:8px 12px;width:100%;user-select:text;-webkit-user-select:text}#esheet textarea{height:92px;resize:none;font:500 13px/1.3 ui-monospace,monospace;display:block;margin-bottom:8px}
#enote{position:fixed;z-index:5;left:50%;transform:translateX(-50%);top:calc(var(--t) + 58px);display:flex;align-items:center;gap:8px;background:var(--ink);color:var(--cream);border-radius:12px;padding:5px 5px 5px 14px;width:max-content;max-width:92vw;font-weight:600}#enote button{white-space:nowrap}.home #enote,.walking #enote{display:none!important}
#edit.done::after{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--mustard);margin-left:7px;vertical-align:middle}
@media (orientation:portrait){#seedbox #edit{flex:.8}}
@media (orientation:landscape) and (max-height:520px){#ebar{max-width:none;grid-template-columns:minmax(300px,5fr) 6fr;padding:6px}#epop{max-width:none;display:grid;grid-template-columns:1fr 1fr;gap:0 24px}#epop:has(label:nth-child(3)){grid-template-columns:repeat(3,1fr);gap:0 14px}#epop:has(label:nth-child(3)) label{grid-template-columns:40px 1fr 54px;gap:6px}#epop .hues{grid-column:1/-1;display:flex;overflow-x:auto;touch-action:pan-x;scrollbar-width:none}#epop .hues button{flex:0 0 44px}#enote,.editing #say{top:calc(var(--t) + 52px)!important}#seedbox button,#tools button{flex:none}#seedbox #new{padding:0 8px}#seedbox #seed{width:60px}#tools #grow{width:82px}#tools #walk{padding:0 14px}}`;

const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
const press = (text, onclick, on) => { const b = el('button', { onclick }); b.append(text); if (on !== undefined) b.setAttribute('aria-pressed', !!on); return b; };
const icon = (d, label, onclick) => { const b = el('button', { onclick, innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` }); b.setAttribute('aria-label', label); return b; };
const cap = (s) => s[0].toUpperCase() + s.slice(1), show = (e, on) => { e.hidden = !on; };

// ── keeping things in the browser. A page inside a frame, or a private window, may refuse: then they last until the page closes ──
const drawer = (() => {
  const mem = new Map(); let L = null; try { L = localStorage; L.setItem('places/try', '1'); L.removeItem('places/try'); } catch { L = null; }
  return {
    lasts: !!L, get(k) { if (L) try { return L.getItem(k); } catch { /* gone */ } return mem.get(k) ?? null; },
    set(k, v) { if (L) try { L.setItem(k, v); return true; } catch { return false; } mem.set(k, v); return true; },
    drop(k) { if (L) try { L.removeItem(k); } catch { /* gone */ } mem.delete(k); },
    names(start) { let all = [...mem.keys()]; if (L) try { all = Object.keys(L); } catch { /* gone */ } return all.filter((k) => k.startsWith(start)).map((k) => k.slice(start.length)).sort((a, b) => a.localeCompare(b)); },
  };
})();

const TOOLS = ['look', 'ground', 'paint', 'grow', 'things'];
const EARTH = [['raise', 'Raise'], ['lower', 'Lower'], ['smooth', 'Smooth'], ['flat', 'Flatten'], ['lock', 'Lock'], ['unlock', 'Unlock'], ['wipe', 'Original']];
const HINT = {
  look: 'One finger turns the camera', raise: 'One finger raises. Two move the camera', lower: 'One finger digs. Two move the camera', smooth: 'One finger smooths. Two move the camera', flat: 'Flattens to the height where you start, and locks it',
  lock: 'Locked ground keeps its height with every seed', unlock: 'One finger takes the lock off', wipe: 'One finger brings the generated ground back', paint: 'One finger paints. Two move the camera',
  more: 'One finger lets them grow. Hold for more', less: 'One finger rubs them out. Two move the camera', back: 'Brings back what was made by code', things: 'Tap a thing to choose it, or pick one below', put: 'Tap where it should stand', try: 'Tap where he should stand',
};
const HUES = [C.cream, C.sand, C.mustard, C.clay, C.coral, C.plum, C.wood, C.bark, C.leaf, C.moss, C.pine, C.teal, C.aqua, C.ice, C.stone, C.slate, C.ink, C.white];

export class Editor {
  constructor(app) {
    this.app = app; this.on = false; this.tool = 'look'; this.earth = 'raise'; this.dye = null; this.sow = 'more'; this.crop = null; this.held = null; this.id = null; this.r = 2; this.power = 0.5; this.high = 0; this.ray = new THREE.Raycaster();
    document.head.append(el('style', { textContent: CSS }));
    this.button = press('Edit', () => this.enter()); this.button.id = 'edit'; document.getElementById('seedbox').append(this.button);
    const part = (id, ...kids) => { const e = el('div', { id, className: 'edit' }, ...kids); document.body.append(e); return e; };
    this.frameLine = part('eframe');
    this.back = icon('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', 'Undo', () => this.step('back')); this.again = icon('m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', 'Redo', () => this.step('again'));
    this.top = part('etop', press('Done', () => this.leave()), this.back, this.again, el('i'), press('Save', () => this.sheet()), this.tryIt = press('Drop in', () => this.choose(this.tool === 'try' ? this.before : 'try'), false));
    this.tools = el('div', { id: 'etools' }, ...TOOLS.map((t) => press(cap(t), () => this.choose(t), false))); this.opts = el('div', { id: 'eopts' }); this.bar = part('ebar', this.tools, this.opts); this.pop = part('epop'); show(this.pop, false);
    this.page = part('esheet'); show(this.page, false); this.note = el('div', { id: 'enote', hidden: true }); document.body.append(this.note);
    this.#marks();
    app.onopen.push((p) => this.#open(p)); app.onframe.push((dt) => this.frame(dt));
    app.look.act = { begin: (x, y) => this.#begin(x, y), work: (x, y) => this.#work(x, y), end: (keep) => this.#end(keep), tap: (x, y) => this.#tap(x, y), grab: (x, y) => this.#grab(x, y) };
    addEventListener('visibilitychange', () => { if (document.hidden) this.keep(); }); addEventListener('pagehide', () => this.keep());
    addEventListener('keydown', (e) => { if (this.on && !app.walking && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.matches('input,textarea')) { e.preventDefault(); this.step(e.shiftKey ? 'again' : 'back'); } });
    new ResizeObserver(() => { this.high = this.bar.offsetHeight; if (this.high) { this.pop.style.bottom = `calc(var(--b) + ${this.high + 8}px)`; app.fit(); } }).observe(this.bar);
  }
  get place() { return this.app.place; }
  get thing() { return this.id && this.place?.byId.get(this.id) || null; }
  kind(o) { return this.place.kinds[o.kind ?? o]; }
  label(k) { return cap(this.kind(k).label ?? k.replace(/[_-]+/g, ' ')); }

  // ── opening a place: yesterday's edits come back by themselves ─────────────
  #open(place) {
    this.keep(); this.leave(); this.mine = place; this.tell(); this.id = this.held = this.dye = this.crop = null; if (!place) return;
    const text = drawer.get(this.draft), drawn = place.onchange; let seed = place.recipe.seed;
    place.onchange = (c) => { drawn(c); this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.keep(), 700); if (c.all || c.things) this.fresh(); if (c.all && place.recipe.seed !== seed) { seed = place.recipe.seed; if (!this.quiet && !this.on && place.edits.any) this.tell('Your edits are kept', 'Clear them', () => { place.clear(); this.tell(); }); } };
    if (text) try {
      const o = JSON.parse(text); if (place.given) o.recipe = { ...place.recipe }; this.#quietly(() => place.load(JSON.stringify(o))); place.undo.length = place.redo.length = 0; seed = place.recipe.seed;
      this.tell('Your edits are back', 'Clear them', () => { place.clear(); this.tell(); });
    } catch (e) { console.warn(e); this.app.say('Your last edits here could not be read'); }
    this.dirty = false; this.fresh();
  }
  get draft() { return `places/${this.mine.world.id}/draft`; }
  #quietly(f) { this.quiet = true; try { return f(); } finally { this.quiet = false; } }
  /** write the running edits to the browser (half a second after the last one, and when the page goes away) */
  keep() { clearTimeout(this.timer); const p = this.mine; if (!p || !this.dirty || p.stroke || this.drag) return; this.dirty = false; if (p.edits.any) { if (!drawer.set(this.draft, p.save())) this.app.say('The browser has no room left. Copy the text under Save instead', 5000); } else drawer.drop(this.draft); }
  tell(text, act, f) { clearTimeout(this.noteTimer); show(this.note, !!text); if (!text) return; this.note.replaceChildren(text, press(act, f)); this.note.lastChild.style.cssText = 'background:var(--mustard);color:var(--ink)'; this.noteTimer = setTimeout(() => this.tell(), 7000); }

  // ── the switch ─────────────────────────────────────────────────────────────
  enter() { if (this.on || !this.place || this.app.walking) return; this.app.scene.stopGrowing(); this.tell(); this.on = true; document.body.classList.add('editing'); this.choose('look'); this.app.fit(); }
  leave() { if (!this.on) return; this.#stop(); this.on = false; this.id = this.held = null; show(this.page, false); document.body.classList.remove('editing'); this.app.look.mode = 'look'; this.app.scene.showLocks(false); this.app.fit(); this.keep(); this.app.say(''); this.#draw(); }
  choose(tool) {
    this.#stop(); if (this.tool !== 'try') this.before = this.tool; this.tool = tool; if (tool !== 'things') this.id = this.held = null; this.app.look.mode = tool === 'look' ? 'look' : tool === 'things' || tool === 'try' ? 'thing' : 'brush';
    show(this.pop, false); this.popped = null; this.render(true); this.hint();
  }
  hint() { const t = this.tool; this.app.say(HINT[t === 'ground' ? this.earth : t === 'grow' ? this.sow : t === 'things' && this.held ? 'put' : t], 2600); }
  #stop() { if (this.S || this.drag) this.#end(true); }
  step(way) { if (this.S || this.drag) return; const p = this.place; show(this.pop, false); this.popped = null; if (!this.#quietly(() => p[way]())) this.app.say(way === 'back' ? 'Nothing to undo' : 'Nothing to redo', 1200); this.fresh(); this.hintless = true; }
  // the picture has new things: buttons and the chosen one may be out of date
  fresh() { if (!this.place) return; this.button.classList.toggle('done', this.place.edits.any); if (this.id && !this.thing) this.id = null; if (this.on && !this.S && !this.sliding) this.render(); }

  // ── buttons ────────────────────────────────────────────────────────────────
  render(jump = false) {
    if (!this.on) return; const p = this.place, bare = !p.world.ground, strip = el('div', { id: 'estrip' }), left = [], right = [], was = this.opts.querySelector('#estrip')?.scrollLeft ?? 0, add = (...e) => strip.append(...e);
    this.back.disabled = !p.undo.length; this.again.disabled = !p.redo.length; this.tryIt.setAttribute('aria-pressed', this.tool === 'try'); show(this.frameLine, this.tool !== 'look'); this.app.scene.showLocks(this.tool === 'ground' && /lock|flat/.test(this.earth));
    [...this.tools.children].forEach((b, i) => { b.setAttribute('aria-pressed', this.tool === TOOLS[i]); b.disabled = bare && (i === 1 || i === 2); });
    const pick = (key, value) => () => { this[key] = value; this.render(); this.hint(); }, brush = () => right.push(this.#opener('brush', `${this.r.toFixed(1)} m`));
    if (this.tool === 'look') { const L = this.app.look; add(press('From above', () => { L.pitch = 1.5; L.dist = max(L.dist, 30); }), press('Whole place', () => L.reset(p.world.camera)), press('Closer', () => { L.dist = max(5, L.dist * 0.6); })); }
    if (this.tool === 'ground') { for (const [k, t] of EARTH) add(press(t, pick('earth', k), this.earth === k)); brush(); }
    if (this.tool === 'paint') { this.dye ??= p.paints[min(1, p.paints.length - 1)].name; for (const q of p.paints) { const b = press(el('i'), pick('dye', q.name), this.dye === q.name); b.className = 'hue'; b.firstChild.style.background = q.colour; b.append(cap(q.name)); add(b); } add(press('Original', pick('dye', ''), this.dye === '')); brush(); }
    if (this.tool === 'grow') {
      const list = this.#crops(); if (!list.includes(this.crop) && this.crop !== '*') this.crop = list[0] ?? null; left.push(press('Add', pick('sow', 'more'), this.sow === 'more'), press('Rub', pick('sow', 'less'), this.sow === 'less'));
      if (this.sow === 'back') this.crop = '*'; add(press('All', () => { this.crop = '*'; if (this.sow === 'back') this.sow = 'less'; this.render(); }, this.sow !== 'back' && this.crop === '*')); for (const k of list) add(press(this.label(k), () => { this.crop = k; if (this.sow === 'back') this.sow = 'more'; this.render(); }, this.sow !== 'back' && this.crop === k)); add(press('Original', pick('sow', 'back'), this.sow === 'back')); brush();
    }
    const o = this.thing;
    if (this.tool === 'things' && !o) for (const k of this.#palette()) add(press(this.label(k), () => { this.held = this.held === k ? null : k; this.render(); this.hint(); }, this.held === k));
    if (this.tool === 'things' && o) {
      if (o.lock) add(press('Unlock', () => this.#alter({ lock: false })));
      else { const K = this.kind(o); add(this.#opener('turn', 'Turn'), this.#opener('size', 'Size'), press('Copy', () => this.copy()), press('Delete', () => this.remove()), this.#opener('high', 'Height'), press('Drop', () => this.land()), ...(K.unit || K.tints ? [this.#opener('colour', 'Colour')] : []), press('Lock', () => this.#alter({ lock: true })), ...(o.from ? [press('Original', () => { this.place.restore(this.id); this.id = null; this.fresh(); })] : [])); }
    }
    if (this.tool === 'try') add(press('At the start', () => this.walk(null)));
    this.opts.replaceChildren(...left, strip, ...right); strip.scrollLeft = jump ? 0 : was; strip.onscroll = () => strip.classList.toggle('more', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4); strip.onscroll();
    if (this.popped) this.#fill(); if (jump) strip.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  #opener(what, text) { return press(text, () => { this.popped = this.popped === what ? null : what; this.app.say(''); this.render(); show(this.pop, !!this.popped); }, this.popped === what); }
  // what the brush can grow: first what this place scatters itself, then its other things, then what every place has
  #crops() { const p = this.place, own = new Set(Object.keys(p.world.kinds ?? {})), first = new Set((p.world.scatter ?? []).map((L) => L.kind)), all = [...new Set(p.layers.map((L) => L.kind))].filter((k) => p.kinds[k].hand !== false); return [...all.filter((k) => first.has(k)), ...all.filter((k) => !first.has(k) && own.has(k)), ...all.filter((k) => !first.has(k) && !own.has(k))]; }
  #palette() { const p = this.place, own = Object.keys(p.world.kinds ?? {}), all = [...own.filter((k) => p.kinds[k].hand !== false && !p.kinds[k].sign), ...Object.keys(BASIC).filter((k) => !own.includes(k) && BASIC[k].hand !== false)]; return all; }

  // the panel over the bar: sliders for the brush or the chosen thing, or colours
  #fill() {
    const o = this.thing, P = this.pop, row = (name, lo, hi, step, value, say, set) => {
      const i = el('input', { type: 'range', min: lo, max: hi, step }), out = el('output'); i.value = value; out.textContent = say(+i.value); i.setAttribute('aria-label', name);
      i.oninput = () => { this.sliding = true; out.textContent = say(+i.value); set(+i.value); }; i.onchange = () => { this.sliding = false; this.#settle(); this.render(); }; P.append(el('label', {}, name, i, out));
    };
    if (this.sliding) return; P.replaceChildren(); const m = (v) => v.toFixed(v < 1 ? 2 : 1) + ' m';
    if (this.popped === 'brush') { row('Size', 0.5, 8, 0.1, this.r, m, (v) => { this.r = v; }); row('Strength', 0.05, 1, 0.05, this.power, (v) => round(v * 100) + '%', (v) => { this.power = v; }); return; }
    if (!o || o.lock) { show(P, false); this.popped = null; return; }
    if (this.popped === 'turn') { const a = Math.atan2(sin(o.turn), cos(o.turn)) * 180 / PI; row('Turn', -180, 180, this.kind(o).unit ? 15 : 5, a, (v) => v + '°', (v) => this.#nudge({ turn: v * PI / 180 })); }
    if (this.popped === 'high') row('Height', -2, 6, 0.05, o.y, m, (v) => this.#nudge({ y: v }));
    if (this.popped === 'size') { const s = o.s; if (this.kind(o).unit && s) ['Wide', 'High', 'Long'].forEach((n, i) => row(n, 0.05, 10, 0.05, s[i] * o.size, m, (v) => { const t = [...this.thing.s].map((x) => x * this.thing.size); t[i] = v; this.#nudge({ s: t, size: 1 }); })); else row('Size', 0.3, 3, 0.05, o.size, (v) => '× ' + v.toFixed(2), (v) => this.#nudge({ size: v })); }
    if (this.popped === 'colour') { const own = this.kind(o).tints ?? []; P.append(el('div', { className: 'hues' }, ...[...new Set([...own, ...HUES])].slice(0, 21).map((c) => { const b = press('', () => this.#alter({ colour: c })); b.style.background = c; b.setAttribute('aria-label', 'Colour ' + c); if (o.colour === c) b.style.boxShadow = 'inset 0 0 0 3px var(--ink), 0 0 0 3px var(--mustard)'; return b; }))); }
  }

  // ── the chosen thing ───────────────────────────────────────────────────────
  // the first move of a drag is a real change (one step of undo, and a generated thing becomes a hand-placed one); the rest are nudges
  #nudge(o) { if (!this.thing) return; if (!this.moving) { this.moving = true; this.id = this.place.change(this.id, o).id; } else this.place.nudge(this.id, o); }
  #settle() { if (this.moving) { this.moving = false; this.place.settle(); } }
  #alter(o) { const t = this.place.change(this.id, o); this.id = t?.id ?? null; this.render(); }
  select(o) { this.id = o?.id ?? null; this.held = null; show(this.pop, false); this.popped = null; this.render(true); if (o) this.app.say(`${this.label(o.kind)}. ${o.lock ? 'Locked' : 'Drag it to move it'}`, 2200); }
  remove() { this.place.remove(this.id); this.id = null; show(this.pop, false); this.popped = null; this.fresh(); }
  copy() {
    const o = this.thing, { id, top, dice, rank, scattered, hand, from, lock, on, need, ...rest } = o, w = o.s ? o.s[0] * o.size + 0.1 : max(0.6, this.kind(o).r * 2.2 * o.size), side = [0, PI, PI / 2, -PI / 2].map((a) => [o.x + cos(o.turn + a) * w, o.z - sin(o.turn + a) * w]).find(([x, z]) => abs(x) < HALF - 0.3 && abs(z) < HALF - 0.3 && !this.place.things.some((q) => q.id !== id && this.kind(q).r > 0 && this.kind(q).block !== false && hypot(q.x - x, q.z - z) < 0.3)) ?? [o.x, o.z + 0.5];
    this.select(this.place.add({ ...rest, x: side[0], z: side[1], y: this.#rest(o, side[0], side[1], top + 0.3) ?? o.y }));
  }
  /** down onto whatever is under it */
  land() { const o = this.thing, y = this.place.floor(o.x, o.z, o.top + 0.3, o.id); if (y === null) return this.app.say('There is nothing under it'); this.#alter({ y: y - this.place.height(o.x, o.z) }); }
  // the height that keeps a thing as far above its support at (x, z) as it is now (rocks stay a little sunk, a clock stays up on its wall)
  #rest(o, x, z, from) { const p = this.place, now = p.floor(o.x, o.z, o.top + 0.3, o.id), next = p.floor(x, z, from, o.id); return next === null ? null : next - p.height(x, z) + (now === null ? 0 : o.top - now); }
  #put(px, py) {
    const at = this.aim(px, py), p = this.place, k = this.held, K = this.kind(k); if (!at) return this.app.say('Nothing to stand on there');
    const y = p.floor(at.x, at.z, at.y + 0.3); if (y === null) return this.app.say('Nothing to stand on there'); const L = p.layers.find((q) => q.kind === k), old = p.things.find((q) => q.kind === k && q.s), grid = K.unit ? 0.25 : 0, x = grid ? round(at.x / grid) * grid : at.x, z = grid ? round(at.z / grid) * grid : at.z;
    const s = K.unit ? [...K.fresh ?? old?.s ?? [1, 1, 1]] : undefined; this.select(p.add({ kind: k, x, z, y: y - p.height(x, z) - (L?.sink ?? 0), turn: K.unit ? round(this.app.look.yaw / (PI / 2)) * PI / 2 : K.r && !L?.byHand ? (p.count * 2.4) % TAU : round(this.app.look.yaw / (PI / 12)) * PI / 12, ...(s ? { s } : {}) }));
  }

  // ── what is under the finger ───────────────────────────────────────────────
  // the nearest thing that a ray hits: the picture of it (any), or only what is solid, so that a finger reaches the ground through leaves. Walls that are cut open for the camera do not count above the cut
  #hit(px, py, except = null, any = false) {
    const { look, scene, view } = this.app, w = look.canvas.clientWidth, h = look.canvas.clientHeight, f = scene.u.uFocus.value, l = scene.u.uLook.value; this.ray.setFromCamera({ x: px / w * 2 - 1, y: 1 - py / h * 2 }, view.camera); let best = null;
    const see = (q, o) => { if (o.id === except || best && best.d <= q.distance || max(abs(o.x), abs(o.z)) > HALF + 0.5) return; best = { d: q.distance, x: q.point.x, y: q.point.y, z: q.point.z, o }; };
    const R = this.ray.ray, A = R.origin.toArray(), B = R.direction.toArray();
    for (const b of scene.batches.values()) {
      if (!b.list.length) continue; const cut = b.mesh.material === scene.cutaway, open = (q) => cut && q.y - f.y > 0.9 && (q.x - f.x) * l.x + (q.z - f.z) * l.y > -0.4;
      if (any) { for (const q of this.ray.intersectObject(b.mesh, false)) if (!open(q.point)) see(q, b.list[q.instanceId]); continue; }
      const { solids } = scene.shape(b.list[0].kind)[b.list[0].v]; if (solids.length) for (const o of b.list) { if (o.id === except) continue; const t = rayOn(o, solids, o.top, A, B); if (t === null || best && t >= best.d) continue; const point = R.at(t, new THREE.Vector3()); if (!open(point)) see({ distance: t, point }, o); }
    }
    if (any) for (const s of scene.signs) for (const q of this.ray.intersectObject(s, false)) see(q, this.place.byId.get(s.userData.id)); return best;
  }
  /** the spot under a finger, on the ground or on top of something */
  aim(px, py, except = null) {
    const { look, view } = this.app, g = this.place.world.ground ? look.ground(px, py, this.place) : null, t = this.#hit(px, py, except), c = view.camera.position; if (g && (!t || Math.hypot(g.x - c.x, g.y - c.y, g.z - c.z) <= t.d + 0.02)) return g;
    return t && max(abs(t.x), abs(t.z)) <= HALF ? { x: t.x, y: t.y, z: t.z } : null;
  }
  #pick(px, py) {
    const { look } = this.app, p = this.place, t = this.#hit(px, py, null, true), g = p.world.ground ? look.ground(px, py, p) : null, c = this.app.view.camera.position, front = t && !(g && Math.hypot(g.x - c.x, g.y - c.y, g.z - c.z) < t.d - 0.05) ? t.o : null, plain = (o) => o.s && this.kind(o).unit && o.s[1] * o.size < 0.25, tuft = (o) => !this.kind(o).r && !o.s;
    if (front && !plain(front) && !tuft(front)) return front;                        // thin and small things: the nearest one to the thumb. Floors come last
    return look.thing(px, py, p, 28, (o) => !plain(o) && !tuft(o)) ?? (front && tuft(front) ? front : look.thing(px, py, p, 14, tuft)) ?? front;
  }

  // ── fingers (look.js decides when a touch is work and when it is the camera) ──
  #tap(px, py) {
    if (!this.on) return; if (this.popped === 'brush') { show(this.pop, false); this.popped = null; this.render(); }
    if (this.tool === 'things') { if (this.held) this.#put(px, py); else this.select(this.#pick(px, py)); } else if (this.tool === 'try') { const at = this.aim(px, py); if (!at) return this.app.say('Nothing to stand on there'); const y = this.place.floor(at.x, at.z, at.y + 0.3); this.walk({ x: at.x, y: y ?? at.y, z: at.z, turn: this.app.look.yaw + PI }); }
    else if (this.app.look.mode === 'brush') { this.#begin(px, py); this.#work(px, py); this.frame(this.tool === 'grow' ? 0.4 : 0.15); this.#end(true); }
  }
  walk(at) { this.choose(this.before === 'try' ? 'look' : this.before ?? 'look'); this.app.say(''); this.keep(); return this.app.startWalk(at); }
  #grab(px, py) {
    const o = this.tool === 'things' && this.on && this.thing; if (!o || o.lock) return false; const c = this.app.look.canvas, v = new THREE.Vector3(o.x, o.top + 0.3 * (o.s?.[1] ?? 1) * o.size, o.z).project(this.app.view.camera);
    return hypot((v.x + 1) / 2 * c.clientWidth - px, (1 - v.y) / 2 * c.clientHeight - py) < 40 || this.#hit(px, py, null, true)?.o === o;
  }
  #begin(px, py) {
    if (!this.on) return; if (this.popped) { show(this.pop, false); this.popped = null; }
    if (this.tool === 'things') { const o = this.thing, at = this.aim(px, py, o.id); this.drag = { px, py, dx: at ? o.x - at.x : 0, dz: at ? o.z - at.z : 0, now: this.place.floor(o.x, o.z, o.top + 0.3, o.id), top: o.top, id: o.id }; this.app.say(''); return; }
    this.app.say(''); this.place.begin(); this.S = { path: [], at: null, bank: 0, spots: [] };
  }
  #work(px, py) { if (this.drag) { this.drag.px = px; this.drag.py = py; this.drag.moved = true; } else this.S?.path.push([px, py]); }
  #end(keep) {
    if (this.drag) { this.#carry(); const D = this.drag, did = this.moving; this.drag = null; this.#settle(); if (!keep && did) { this.#quietly(() => this.place.back()); this.place.redo.pop(); this.id = D.id; } this.fresh(); return; }
    if (!this.S) return; if (keep) this.frame(0.016, true); this.S = null; this.place.end(keep); this.at = null; this.fresh();
  }
  #carry() {
    const D = this.drag, o = this.thing; if (!D.moved || !o) return; D.moved = false; const at = this.aim(D.px, D.py, o.id); if (!at) return; const g = this.kind(o).unit ? 0.25 : 0; let x = at.x + D.dx, z = at.z + D.dz; if (g) { x = round(x / g) * g; z = round(z / g) * g; } x = clamp(x, -HALF + 0.1, HALF - 0.1); z = clamp(z, -HALF + 0.1, HALF - 0.1); if (abs(x - o.x) + abs(z - o.z) < 0.005) return;
    const y = this.place.floor(x, z, at.y + 0.3, o.id); if (y !== null) this.#nudge({ x, z, y: y - this.place.height(x, z) + (D.now === null ? 0 : D.top - D.now) });
  }

  // once per picture: the brush works by the clock, so it is equally strong on a slow and a fast phone
  frame(dt, last = false) {
    if (!this.on || this.app.walking || !this.place) return; if (this.drag) this.#carry(); const S = this.S, p = this.place;
    if (S) {
      const grow = this.tool === 'grow', bare = !p.world.ground, spots = []; for (const [x, y] of S.path.splice(0)) { const g = bare ? this.aim(x, y) : this.app.look.ground(x, y, p); if (!g) continue; const from = S.at ?? g, n = clamp(Math.ceil(hypot(g.x - from.x, g.z - from.z) / max(0.12, this.r * (grow ? 0.6 : 0.25))), 1, 24); for (let i = 1; i <= n; i++) spots.push([from.x + (g.x - from.x) * i / n, from.z + (g.z - from.z) * i / n]); S.at = this.at = g; }
      if (!spots.length && S.at && this.tool !== 'paint') spots.push([S.at.x, S.at.z]);
      if (grow) { // every dab works out all things again: a few times a second is enough
        S.spots.push(...spots); S.bank += dt; if (S.spots.length && (last ? S.fresh : S.bank > max(0.07, 2.5 * (S.cost ?? 0))) || !S.fresh && S.spots.length) { const n = S.spots.length, few = S.spots.filter((_, i) => i % Math.ceil(n / 4) === 0 || i === n - 1), a = performance.now(), what = this.crop === '*' ? this.sow === 'less' ? Object.keys(p.kinds) : [...new Set((p.world.scatter?.length ? p.world.scatter : p.layers).map((L) => L.kind))] : [this.crop]; for (const [x, z] of few) p.dab(this.sow === 'back' ? 'wipe' : this.sow, x, z, this.r, max(S.bank, 0.03) / few.length, this.power, this.sow === 'back' ? 'plants' : what); S.cost = (performance.now() - a) / 1000; S.bank = 0; S.spots.length = 0; S.fresh = true; }
      } else for (const [x, z] of spots) this.tool === 'paint' ? p.dab(this.dye ? 'paint' : 'wipe', x, z, this.r, dt, this.dye ? this.power * 2 : 1, this.dye || 'paint') : p.dab(this.earth, x, z, this.r, dt / spots.length, this.power, this.earth === 'wipe' ? 'ground' : null);
    }
    this.#draw();
  }

  // ── marks in the picture: the brush, and what is chosen ────────────────────
  #marks() {
    const flat = (o) => new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, fog: false, side: THREE.DoubleSide, ...o }), ring = (color) => { const n = 65, g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setIndex(idx); const m = new THREE.Mesh(g, flat({ color })); m.frustumCulled = false; m.renderOrder = 20; m.visible = false; this.app.view.scene.add(m); return m; };
    this.ring = ring('#fff3df'); this.under = ring('#f3b229'); this.box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#f3b229', depthTest: false, transparent: true, fog: false })); this.box.matrixAutoUpdate = false; this.box.frustumCulled = false; this.box.renderOrder = 21; this.box.visible = false; this.app.view.scene.add(this.box);
  }
  // a ribbon laid over the ground. `front`: where it gets a nose, so that one sees which way a thing looks
  #lay(ring, x, z, r, y = null, front = null) {
    const A = ring.geometry.attributes.position, w = clamp(this.app.look.dist * 0.007, 0.05, 0.3), p = this.place, up = (a, b) => (y ?? p.height(a, b)) + 0.05;
    for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU, s = sin(a), c = cos(a), far = front === null ? 0 : max(0, cos(a - front) - 0.94) * 16 * w * 3, u = r + w + far; A.setXYZ(i * 2, x + s * r, up(x + s * r, z + c * r), z + c * r); A.setXYZ(i * 2 + 1, x + s * u, up(x + s * u, z + c * u), z + c * u); } A.needsUpdate = true; ring.visible = true;
  }
  #draw() {
    this.ring.visible = this.under.visible = this.box.visible = false; if (!this.on || this.app.walking) return; const L = this.app.look, bare = !this.place.world.ground;
    const at = this.S ? this.at : this.popped === 'brush' ? { x: L.x, z: L.z, y: L.at?.y ?? 0 } : null; if (at) this.#lay(this.ring, at.x, at.z, this.r, bare ? at.y : null);
    const o = this.thing; if (!o) return; const P = this.app.scene, B = P.shape(o.kind)[o.v].geometry; if (!B.boundingBox) B.computeBoundingBox(); const b = B.boundingBox, k = o.size, s = o.s ?? [1, 1, 1], w = [(b.max.x - b.min.x) * s[0], (b.max.z - b.min.z) * (s[2] ?? 1)];
    if (P.place.kinds[o.kind].sign) this.box.matrix.makeRotationY(o.turn).scale(new THREE.Vector3(s[0] * k, s[1] * k, 0.05)).setPosition(o.x, o.top + s[1] * k / 2, o.z); else { P.matrix(o, this.box.matrix); this.box.matrix.multiply(new THREE.Matrix4().compose(b.getCenter(new THREE.Vector3()), new THREE.Quaternion(), b.getSize(new THREE.Vector3()))); } this.box.visible = true; this.box.matrixWorldNeedsUpdate = true;
    this.#lay(this.under, o.x, o.z, clamp(hypot(...w) / 2 * k + 0.1, 0.35, 6), bare || o.top - this.place.height(o.x, o.z) > 0.25 ? o.top : null, o.turn);
  }

  // ── saving ─────────────────────────────────────────────────────────────────
  sheet() {
    this.#stop(); this.app.say(''); const p = this.place, base = `places/${p.world.id}/save/`, E = p.edits, box = el('div'), name = el('input', { maxLength: 40, placeholder: 'A name for this version', autocomplete: 'off' }), text = el('textarea', { spellcheck: false, placeholder: 'Paste a saved place here' }), msg = el('p'); name.setAttribute('aria-label', 'Name'); text.setAttribute('aria-label', 'The place as text'); msg.setAttribute('role', 'status');
    const say = (t) => { msg.textContent = t; }, again = (t) => { this.sheet(); if (t) this.page.querySelector('[role=status]').textContent = t; }, close = () => { show(this.page, false); this.page.replaceChildren(); this.fresh(); };
    const save = () => { const n = name.value.trim(); if (!n) { name.focus(); return say('Give it a name first'); } if (!drawer.set(base + n, p.save())) return say('The browser has no room left. Copy the text instead'); again(drawer.lasts ? `Saved as ${n}` : `Kept as ${n} until this page closes`); };
    const load = (t, what) => { try { const left = this.#quietly(() => p.load(t)); close(); this.app.say(left.length ? `${what}, without: ${[...new Set(left)].slice(0, 4).join(', ')}` : what, 3500); } catch (e) { say(/saved|belongs|damaged/.test(e.message) ? e.message : 'This text is damaged. Nothing has changed'); } };
    const rows = drawer.names(base).map((n) => { const gone = press('Delete', () => { if (gone.textContent === 'Delete') { gone.textContent = 'Sure?'; setTimeout(() => { gone.textContent = 'Delete'; }, 3000); } else { drawer.drop(base + n); again(); } }); return el('div', { className: 'row' }, el('b', { textContent: n }), press('Open', () => load(drawer.get(base + n), `${n} is open`)), gone); });
    const copy = async () => { text.value = p.save(); let ok = false; try { await navigator.clipboard.writeText(text.value); ok = true; } catch { text.focus(); text.select(); try { ok = document.execCommand('copy'); } catch { /* by hand then */ } } say(ok ? `Copied, ${(text.value.length / 1000).toFixed(1)} kB` : 'Hold the text below to copy it'); };
    const clear = (layer, label, on) => { const b = press(label, () => { this.#quietly(() => p.clear(layer)); this.id = null; again('Back to generated. Undo brings your work back'); }); b.disabled = !on; return b; }, any = (g) => g.some((v) => v);
    name.onkeydown = (e) => { if (e.key === 'Enter') save(); };
    box.append(el('header', {}, el('h2', { textContent: 'Save' }), press('Close', close)), msg, el('div', { className: 'row' }, name, press('Save', save)), ...rows, el('p', { textContent: drawer.lasts ? 'Your running edits are kept by themselves, also when you close the page.' : 'This browser does not let the page keep anything. Copy the text before you leave.' }),
      el('h2', { textContent: 'As text' }), text, el('div', { className: 'row' }, press('Copy out', copy), press('Bring in', () => (text.value.trim() ? load(text.value.trim(), 'Brought in') : say('Paste a text into the box first')))),
      el('h2', { textContent: 'Back to generated' }), el('div', { className: 'row' }, clear('ground', 'Heights', any(p.D) || any(p.W)), clear('paint', 'Paint', any(p.paint)), clear('plants', 'Grown', E.plants), clear('things', 'Things', E.cut || E.put), clear('all', 'Everything', E.any)));
    box.querySelector('.row button').className = 'main'; this.page.replaceChildren(box); show(this.page, true); this.page.scrollTop = 0;
  }
}
