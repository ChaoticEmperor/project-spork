// ─────────────────────────────────────────────────────────────────────────────
// sound.js — what a place sounds like. No files: noise through filters, and single sounds that are worked out as numbers (tones.js).
//
//   Sound   the page's side: one audio engine, started by the first touch, silent when nobody looks, the button, the steps
//   Bed     one place: opened with it, and every bit of it given back when the place closes. Works with an engine that only writes numbers, too (test/sound.cjs)
//   PLACES  the recipe of each place, at the end of this file. That is where to change something
//
// Sounds with a spot in the world (waterfall, torch, train) get quieter with distance and move from ear to ear. This is worked out here, 12 times a second:
// cheaper than the engine's own 3D sound, and it behaves the same in every browser. While he walks the ear is the camera, in the overview it hangs somewhere above the middle.
// Loudness: the beds lie between -46 dB (moon) and -28 dB (volcano) on average, most near -36, a step peaks at about -14 dB. All of it is measured, nobody has tuned it by ear yet.
// ─────────────────────────────────────────────────────────────────────────────
import { HALF, clamp } from './kit.js';
import { NAMES } from './stuff.js';
import { madeOf } from './shape.js';
import { wind, gust } from './wind.js';
import { RATE, luck, make, noise, echo, soundOf, soundOfKind } from './tones.js';

const { sin, cos, abs, min, max, hypot, PI, floor } = Math, BEAT = 1 / 12, STEP_MIN = 0.09;
const still = () => ({ x: 0, y: 0, z: 0, turn: 0, tip: 0, roll: 0, size: 1 });

/** the loudest a dot of sound can ever be, 1 = all the loudspeaker has. Up to 0.6 nothing is changed, above that it bends over softly */
export const LIMIT = 0.7;
const bend = () => { const n = 2049, d = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = abs(x), k = 0.6; d[i] = Math.sign(x) * (a < k ? a : k + (LIMIT - k) * Math.tanh((a - k) / (LIMIT - k))); } return d; };
/** the end of the line: volume → compressor → limit → loudspeaker. The compressor needs 3 ms to notice something loud, so the limit behind it is there for whatever is quicker, or for a mistake */
export function desk(ctx) {
  const vol = ctx.createGain(), press = ctx.createDynamicsCompressor(); press.threshold.value = -16; press.knee.value = 12; press.ratio.value = 8; press.attack.value = 0.003; press.release.value = 0.2;
  const stop = ctx.createWaveShaper(); stop.curve = bend(); vol.gain.value = LOUD; vol.connect(press).connect(stop).connect(ctx.destination); return { vol, press, stop };
}
export const LOUD = 0.5;

export class Bed {
  /** store: noises that outlive the place · r: random numbers · ear: see hear() */
  constructor(ctx, out, place, store, r = luck()) {
    Object.assign(this, { ctx, place, store, r, t: 0, dt: BEAT, nodes: new Set(), live: 0, most: 0, tones: new Map(), beats: [], timers: [], last: new WeakMap(), walking: false, speed: 0 }); const R = this.recipe = PLACES[place.world.id] ?? {};
    this.dry = this.node(ctx.createGain()); this.dry.connect(out); this.dry.gain.value = 0; this.wet = this.node(ctx.createGain()); this.wet.gain.value = 0;
    if (R.echo) { const c = this.node(ctx.createConvolver()), [a, b] = echo({ gap: 0.012, dull: 0.5, ...R.echo }, ctx.sampleRate, r), buf = ctx.createBuffer(2, a.length, ctx.sampleRate); c.normalize = false; buf.getChannelData(0).set(a); buf.getChannelData(1).set(b); c.buffer = buf; this.wet.connect(c).connect(out); }
    this.dry.gain.setTargetAtTime(1, ctx.currentTime, 0.5); this.wet.gain.setTargetAtTime(R.echo?.wet ?? 0, ctx.currentTime, 0.2);
    this.ear = { x: 0, y: 2, z: -10, rx: -1, rz: 0 }; R.make?.(this);
  }
  /** how hard it blows at a spot, 0.2 calm to 1.1 a gust: the wind the leaves bend in (wind.js), so a gust is heard when it is seen. How LOUD the wind of a place is stands in its recipe below, so here `strong` is taken out again */
  gust(x = this.ear.x, z = this.ear.z) { const s = wind(this.place).strong; return s > 0 ? min(1.1, gust(this.t, this.place, x, z) / s) : 0; }
  node(n) { this.nodes.add(n); return n; }
  set(p, v, soft = 0.09) { if (!Number.isFinite(v)) return; const old = p.wanted; if (old !== undefined && abs(v - old) <= abs(old) * 0.004) return; p.wanted = v; p.setTargetAtTime(v, this.ctx.currentTime, soft); }
  static buffer(ctx, d) { const b = ctx.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); return b; }

  // ── sounds that go on ──────────────────────────────────────────────────────
  /** endless noise through one filter → { f: pitch, g: strength, out }. type: low, band, high */
  noise(colour, type, f, q, g, to = this.dry) {
    const { ctx, store } = this; if (!store.has(colour)) store.set(colour, Bed.buffer(ctx, noise(colour, colour === 'white' ? 2 : 4, this.r)));
    const s = this.node(ctx.createBufferSource()), F = this.node(ctx.createBiquadFilter()), G = this.node(ctx.createGain()); s.buffer = store.get(colour); s.loop = true; s.playbackRate.value = this.r.range(0.93, 1.07); F.type = type + 'pass'; F.frequency.value = f; F.Q.value = q; G.gain.value = g; s.connect(F).connect(G).connect(to); s.start(0, this.r() * 1.9); return { f: F.frequency, g: G.gain, out: G, base: g, pitch: f };
  }
  /** an endless tone: motor, mains hum */
  hum(shape, f, low, g, to = this.dry) { const { ctx } = this, o = this.node(ctx.createOscillator()), F = this.node(ctx.createBiquadFilter()), G = this.node(ctx.createGain()); o.type = shape; o.frequency.value = f; F.type = 'lowpass'; F.frequency.value = low; G.gain.value = g; o.connect(F).connect(G).connect(to); o.start(); return { f: o.frequency, g: G.gain, low: F.frequency, base: g }; }
  /** wind, once from the left and once from the right: a gust runs through the place. o: g, f, q, calm: share that is always there, rise: how much higher a gust sounds, sides: [0] = one in the middle, for half the nodes */
  wind({ g = 0.1, f = 420, q = 0.5, calm = 0.25, rise = 0.5, colour = 'pink', type = 'band', sides = [-1, 1] } = {}) {
    for (const side of sides) { let p = this.dry; if (side) { p = this.node(this.ctx.createStereoPanner()); p.pan.value = side * 0.6; p.connect(this.dry); } const L = this.noise(colour, type, f * (1 + side * 0.06), q, 0, p); this.beats.push(() => { const e = this.ear, w = this.gust(e.x + side * 7 * e.rx, e.z + side * 7 * e.rz); this.set(L.g, g * (calm + (1 - calm) * w * w), 0.2); this.set(L.f, f * (1 + side * 0.06) * (1 + rise * (w - 0.6)), 0.2); }); }
  }
  /** noise that changes as `how` says: how(t) → strength 0..1, or [strength, pitch factor] */
  air(colour, type, f, q, g, how, to) { const L = this.noise(colour, type, f, q, how ? 0 : g, to); if (how) this.beats.push(() => { const h = how(this.t), [k, p] = Array.isArray(h) ? h : [h, 1]; this.set(L.g, g * k); this.set(L.f, f * p); }); return L; }

  // ── sounds with a spot ─────────────────────────────────────────────────────
  things(...kinds) { const L = this.place.things; if (this.seen !== L || this.count !== L.length) { this.seen = L; this.count = L.length; this.found = new Map(); } const key = kinds.join(); if (!this.found.has(key)) this.found.set(key, L.filter((o) => kinds.includes(o.kind))); return this.found.get(key); }
  /** where a thing that moves by itself is now → { x, y, z, pace: metres per second, m: the bare movement } */
  now(o) { const K = this.place.kinds[o.kind], m = still(); K.move?.(this.t, o, m, gust(this.t, this.place, o.x, o.z)); const p = { x: o.x + m.x, y: o.top + m.y, z: o.z + m.z, m, o }, b = this.last.get(o); if (b && b.t === this.t) return b.p; p.pace = b ? hypot(p.x - b.p.x, p.y - b.p.y, p.z - b.p.z) / max(0.02, this.t - b.t) : 0; p.swing = b ? abs(m.turn - b.p.m.turn) / max(0.02, this.t - b.t) : 0; p.before = b?.p; if (b) b.p.before = null; this.last.set(o, { t: this.t, p }); return p; }
  /** how loud and from which side: ref = metres at which it has its own strength */
  heard(p, ref, fade = 1) { const e = this.ear, dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, d = hypot(dx, dy, dz); return { d, g: ref / (ref + fade * max(0, d - ref)), pan: clamp((dx * e.rx + dz * e.rz) / (d + 1.2) * 0.85, -0.85, 0.85) }; }
  /** up to `many` of these things sound at the same time, always the nearest. build(to) makes the sound of one, and may return each(p, near) → strength, called 12 times a second */
  spots(kinds, { many = 1, ref = 2.5, fade = 1, lift = 0, move = false }, build) {
    const list = () => this.things(...[kinds].flat()), slots = []; for (let i = 0; i < many; i++) { const g = this.node(this.ctx.createGain()), p = this.node(this.ctx.createStereoPanner()); g.gain.value = 0; g.connect(p).connect(this.dry); g.connect(this.wet); slots.push({ g, p, o: null, wait: 0, each: build(g) }); }
    const at = (o) => { if (move) return this.now(o); return { x: o.x, y: o.top + lift, z: o.z, o }; };
    this.beats.push(() => {
      const all = list(), e = this.ear, far = new Map(); let best = all; if (all.length > many) { for (const o of all) far.set(o, (o.x - e.x) ** 2 + (o.top - e.y) ** 2 + (o.z - e.z) ** 2); best = [...all].sort((a, b) => far.get(a) - far.get(b)); } const near = best.slice(0, many), edge = near.length === many && far.size ? far.get(near[many - 1]) * 1.3 + 0.5 : Infinity;
      for (const s of slots) if (s.o && !(all.includes(s.o) && (near.includes(s.o) || far.get(s.o) < edge))) { s.o = null; s.wait = 0.25; this.set(s.g.gain, 0, 0.05); }
      for (const s of slots) { if ((s.wait -= this.dt) > 0) continue; if (!s.o) { s.o = near.find((o) => slots.every((q) => q.o !== o)) ?? null; if (!s.o) continue; }
        const p = at(s.o), h = this.heard(p, ref, fade), k = s.each?.(p, h) ?? 1; this.set(s.g.gain, h.g * k); this.set(s.p.pan, h.pan); }
    });
  }
  /** something wide (a stream, the edge of the sea, lava): heard from its nearest part. where(x, z) → true, asked every 1.5 m, again every 2 s because the ground can be changed */
  shore(where, y, { ref = 2.5, fade = 1 }, build) {
    const g = this.node(this.ctx.createGain()), p = this.node(this.ctx.createStereoPanner()); g.gain.value = 0; g.connect(p).connect(this.dry); g.connect(this.wet); const each = build(g); let dots = [], next = -1;
    this.beats.push(() => {
      if (this.t > next || this.t < next - 3) { next = this.t + 2; dots = []; for (let x = -HALF + 0.5; x < HALF; x += 1.5) for (let z = -HALF + 0.5; z < HALF; z += 1.5) if (where(x, z)) dots.push([x, z]); }
      if (!dots.length) return this.set(g.gain, 0); const e = this.ear; let sum = 0, pan = 0, best = 1e9; const P = { x: 0, y, z: 0 }; for (const [x, z] of dots) { P.x = x; P.z = z; const h = this.heard(P, ref, fade), w = 1 / (1 + h.d * h.d) ** 2; sum += w; pan += w * h.pan; if (h.d < best) { best = h.d; this.spot = { x, y, z }; } }
      this.set(g.gain, ref / (ref + fade * max(0, best - ref)) * (each?.() ?? 1)); this.set(p.pan, pan / sum);
    });
  }
  /** the ground lies under the water here */
  under() { const W = this.place.water, [ax, az, w, d] = W?.area ?? [0, 0, 60, 60]; return (x, z) => !!W && abs(x - ax) < w / 2 && abs(z - az) < d / 2 && this.place.height(x, z) < W.y - 0.015; }

  // ── sounds that happen ─────────────────────────────────────────────────────
  /** play a sound from tones.js once (never more than 40 nodes: a bird has to wait, `must` = a step gets the last room). o: g, pan, rate, low: cut above this pitch, wet: how much of it echoes */
  play(name, { g = 1, pan = 0, rate = 1, low = 0, wet = 1, must = false } = {}) {
    const { ctx } = this; if (g < 0.002 || this.closed || this.nodes.size > (must ? 35 : 31)) return; const k = this.tones.get(name) ?? []; this.tones.set(name, k); let b; if (k.length < 3) k.push(b = Bed.buffer(ctx, make(name, this.r))); else b = k[floor(this.r() * 3)];      // three of each are enough, with another pitch every time
    const s = ctx.createBufferSource(), G = ctx.createGain(), P = ctx.createStereoPanner(), used = [s, G, P]; s.buffer = b; s.playbackRate.value = rate; G.gain.value = g; P.pan.value = clamp(pan, -1, 1); let end = s; if (low) { const F = ctx.createBiquadFilter(); F.type = 'lowpass'; F.frequency.value = low; end = s.connect(F); used.push(F); }
    end.connect(G).connect(P).connect(this.dry); if (wet && this.recipe.echo) { if (wet === 1) G.connect(this.wet); else { const w = ctx.createGain(); w.gain.value = wet; G.connect(w).connect(this.wet); used.push(w); } }
    this.live++; for (const n of used) this.nodes.add(n); this.most = max(this.most, this.nodes.size); s.onended = () => { this.live--; for (const n of used) { n.disconnect(); this.nodes.delete(n); } }; s.start();
  }
  /** play it at a spot */
  at(name, p, ref = 2.5, o = {}) { const h = this.heard(p, ref, o.fade ?? 1); this.play(name, { ...o, g: (o.g ?? 1) * h.g, pan: h.pan }); }
  /** again and again, with a pause of a to b seconds in between */
  now_and_then(a, b, f) { this.timers.push({ a, b, f, at: this.r.range(0.3, b * 0.6) }); }
  /** the same, somewhere around: a bird, a gull, a clang in the distance */
  around(names, a, b, o = {}) { names = [names].flat(); this.now_and_then(a, b, () => this.play(names[floor(this.r() * names.length)], { ...o, g: (o.g ?? 0.2) * this.r.range(0.4, 1), pan: this.r.range(-0.8, 0.8), rate: this.r.range(0.88, 1.12) })); }

  // ── a foot lands ───────────────────────────────────────────────────────────
  /** what he stands on: { x, y, z, o: the thing or null for the ground } → [name of a step, how wet 0..1] */
  floor({ x, y, z, o = null }) {
    const P = this.place, W = P.water, look = typeof P.world.real === 'function' ? P.world.real(P.p) : P.world.real ?? {};
    for (const m of this.things('mat')) { const c = cos(m.turn), s = sin(m.turn), dx = x - m.x, dz = z - m.z; if (abs(m.top + (m.s?.[1] ?? 0.03) * m.size - y) < 0.08 && abs(dx * c - dz * s) < (m.s?.[0] ?? 1) / 2 * m.size && abs(dx * s + dz * c) < (m.s?.[2] ?? 1) / 2 * m.size) { const k = NAMES[madeOf(m, P.kinds.mat, look)]; if (k !== 'plain' && k !== 'painted') return [soundOf(k) ?? 'stone', 0]; } }
    if (o) { const k = NAMES[madeOf(o, P.kinds[o.kind], look)]; return [k === 'plain' || k === 'painted' && soundOfKind(o.kind) ? soundOfKind(o.kind) ?? (k === 'plain' ? 'stone' : 'wood') : soundOf(k) ?? 'stone', this.recipe.wet ?? 0]; }
    if (W && !this.recipe.hot && P.height(x, z) < W.y - 0.02 && this.under()(x, z)) return ['water', 1]; const k = P.paintAt(x, z); if (!k) return ['stone', 0]; if (/(^|\s)water$/.test(k.name)) return ['water', 1];
    const wet = k.real?.wet ?? 0; if (/^puddle/.test(k.name)) return ['water', 0.6]; if (/^mud$|cracked mud/.test(k.name)) return [k.name === 'mud' ? 'mud' : 'soil', wet * 0.5];
    const own = k.real?.stuff ?? GROUND.find(([re]) => re.test(k.name))?.[1]; return [soundOf(own) ?? 'stone', wet >= 0.35 ? wet * 0.6 : 0];
  }
  /** hit: { x, y, z, o, down: how fast the foot came down, m/s, speed: his own } → name of the step */
  step(hit) {
    const [name, wet] = this.floor(hit), { r, recipe: R } = this, hard = clamp(0.32 + 0.3 * hit.down + 0.05 * (hit.speed ?? 0), 0.2, 1.25), h = this.heard(hit, 4, 0.5), rate = r.range(0.92, 1.08) * (1.04 - 0.05 * hard);
    const low = R.steps ?? (1500 + 6500 * min(1, hard)); this.play(R.steps ? 'dust' : name, { g: hard * h.g * r.range(0.85, 1.1), pan: h.pan * 0.6, rate, low, must: true }); if (wet && name !== 'water' && !R.steps) this.play('water', { g: 0.35 * wet * hard * h.g, pan: h.pan * 0.6, rate: rate * 1.15 }); return name;
  }

  // ── the beat ───────────────────────────────────────────────────────────────
  /** ear: { x, y, z, rx, rz } where it is and which way right is · t: the clock of the picture, the same one the shaders have */
  beat(t, dt, ear, walking = false, speed = 0) { this.t = t; this.dt = dt; Object.assign(this.ear, ear); this.walking = walking; this.speed = speed; for (const f of this.beats) f(); for (const T of this.timers) if ((T.at -= dt) <= 0) { T.at = this.r.range(T.a, T.b); T.f(); } this.most = max(this.most, this.nodes.size); }
  close(after = 0.5) { if (this.closed) return; this.closed = true; const { ctx } = this; for (const g of [this.dry.gain, this.wet.gain]) { g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(0, ctx.currentTime, after / 5); } const free = () => { for (const n of this.nodes) { if (n.stop) { n.onended = null; try { n.stop(); } catch { /* it had never begun */ } } n.disconnect(); if (n.buffer) try { n.buffer = null; } catch { /* some browsers keep it */ } } this.nodes.clear(); this.tones.clear(); this.beats.length = this.timers.length = 0; this.place = this.found = this.seen = null; this.gone?.(); }; if (after) setTimeout(free, after * 1000); else free(); }
}
// a paint without a material says by its name what it is (the same idea as GUESS in real.js)
const GROUND = [[/grass|meadow/, 'grass'], [/moss/, 'moss'], [/leaves|litter/, 'litter'], [/snow/, 'snow'], [/ice/, 'ice'], [/lava/, 'lava'], [/sand|beach|dune|bed/, 'sand'], [/pebble|gravel|stones/, 'gravel'], [/rock|stone/, 'rock'], [/soil|earth|path|bank|mud|field/, 'soil']];

// ─────────────────────────────────────────────────────────────────────────────
// The page's side
// ─────────────────────────────────────────────────────────────────────────────
const ICON = (on) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>${on ? '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>' : '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'}</svg>`;
export class Sound {
  constructor(app, button) {
    this.app = app; this.button = button; this.ctx = null; this.bed = null; this.store = new Map(); this.closing = 0; this.wait = 0; this.feet = [0, 0]; this.log = null; try { this.off = localStorage.getItem('places/sound') === 'off'; } catch { this.off = false; }
    this.#show(); button.onclick = () => { this.off = !this.off; this.touched = true; try { localStorage.setItem('places/sound', this.off ? 'off' : 'on'); } catch { /* then only until the page closes */ } this.#show(); this.#wake(); };
    // browsers allow sound only after a touch. (Not taken away afterwards: a phone call may stop the engine, and the next touch brings it back)
    for (const k of ['pointerup', 'keydown', 'click']) addEventListener(k, (e) => { if (e.target instanceof Node && button.contains(e.target)) return; this.touched = true; this.#wake(); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.#wake()); addEventListener('pagehide', () => this.ctx?.suspend().catch(() => 0));
    app.onopen.push((p) => this.open(p)); app.onframe.push((dt) => this.frame(dt));
  }
  // whatever goes wrong in here ends the sound and nothing else: every way in from the page (a touch, a place, a picture, a step, the button) goes through `safe`
  #safe(f) { try { return f(); } catch (e) { this.#broken(e); } }
  #show() { this.button.innerHTML = ICON(!this.off); this.button.setAttribute('aria-label', this.off ? 'Sound is off' : 'Sound is on'); this.button.setAttribute('aria-pressed', String(!this.off)); }
  get wanted() { return !this.off && !document.hidden && !!this.app.place; }
  /** the engine runs only while there is something to hear: switched off, hidden or in the menu it costs nothing */
  #wake() { this.#safe(() => this.#awake()); }
  #awake() {
    clearTimeout(this.sleep); if (this.wanted && !this.ctx && this.touched) this.#start(); const C = this.ctx; if (!C) return;
    if (this.wanted) { if (C.state !== 'running') C.resume().catch(() => 0); this.vol.gain.cancelScheduledValues(C.currentTime); this.vol.gain.setTargetAtTime(LOUD, C.currentTime, 0.12); if (!this.bed) this.open(this.app.place); return; }
    if (C.state !== 'running') return; if (document.hidden) { C.suspend().catch(() => 0); return; }
    this.vol.gain.cancelScheduledValues(C.currentTime); this.vol.gain.setTargetAtTime(0, C.currentTime, 0.06); this.sleep = setTimeout(() => { if (!this.wanted) C.suspend().catch(() => 0); }, 700);
  }
  #start() { try { const A = window.AudioContext ?? window.webkitAudioContext; this.ctx = new A({ latencyHint: 'interactive' }); Object.assign(this, desk(this.ctx)); } catch (e) { console.warn('No sound here: ' + e.message); this.ctx = null; this.touched = false; } }
  /** a place opens (or null: the menu) */
  open(place) { this.#safe(() => this.#open(place)); }
  #open(place) {
    if (this.bed) { this.closing++; const b = this.bed; b.gone = () => this.closing--; b.close(); this.bed = null; } if (!place || this.off) return this.#wake();
    if (!this.ctx) return this.#wake(); try { this.bed = new Bed(this.ctx, this.vol, place, this.store, luck(1 + floor(Math.random() * 1e9))); } catch (e) { console.warn('This place stays silent: ' + e.message); this.off = true; this.#show(); return; } this.wait = 0; this.#wake();
  }
  /** steps come from here: walk.js calls it in the very tick in which a foot touches something */
  step(hit) { this.#safe(() => this.#step(hit)); }
  #broken(e) { console.error('The sound broke: ' + e.stack); const b = this.bed; this.bed = null; this.off = true; try { this.#show(); this.vol?.gain.setValueAtTime(0, this.ctx.currentTime); b?.close(0); } catch { /* then it stays silent as it is */ } try { this.ctx?.suspend()?.catch?.(() => 0); } catch { /* it had never begun */ } }      // the picture and his steps go on without it
  #step(hit) { const B = this.bed, C = this.ctx; if (!B || C.state !== 'running' || this.off) return; if (C.currentTime - this.feet[hit.side] < STEP_MIN) return; this.feet[hit.side] = C.currentTime; const name = hit.body ? (B.at('thud', hit, 4, { g: clamp(hit.down * 0.3, 0.15, 0.9), must: true, low: B.recipe.steps ?? 0 }), 'thud') : B.step(hit); this.log?.push({ name, at: C.currentTime, now: performance.now(), down: hit.down }); }
  frame(dt) { this.#safe(() => this.#frame(dt)); }
  #frame(dt) {
    const B = this.bed; if (!B || this.ctx.state !== 'running') return; this.wait += dt; if (this.wait < BEAT) return; const long = min(this.wait, 0.3); this.wait = 0; const { app } = this, c = app.view.camera, e = c.matrixWorld.elements, n = hypot(e[0], e[2]) || 1, ear = { x: c.position.x, y: c.position.y, z: c.position.z, rx: e[0] / n, rz: e[2] / n }, on = app.walking;
    if (!on) { const a = app.look.at; for (const k of ['x', 'y', 'z']) ear[k] = a[k] + (ear[k] - a[k]) * 0.3; } B.beat(app.scene.t, long, ear, on, on ? app.walk.hero.balance.vel.length() : 0);
  }
  /** for tests: how much is going on */
  get stats() { return { state: this.ctx?.state ?? 'none', nodes: this.bed?.nodes.size ?? 0, most: this.bed?.most ?? 0, live: this.bed?.live ?? 0, closing: this.closing, off: this.off }; }
}

// ─────────────────────────────────────────────────────────────────────────────
// The places. echo: { long s, wet: strength, dull 0..1, gap s, taps } · steps: everything he steps on sounds muffled, up to this pitch
// ─────────────────────────────────────────────────────────────────────────────
const wave = (t, x = 0) => sin(t * 0.8 + x * 0.25);                                                      // the foam of the beach moves by this line (worlds/beach.js)
const brook = (B, k = 1) => (to) => { const a = B.noise('white', 'band', 850, 1.1, 0.16 * k, to), b = B.noise('pink', 'band', 1500, 5, 0.3 * k, to); B.noise('brown', 'low', 260, 0.5, 0.1 * k, to); return () => { B.set(b.f, B.r.range(650, 1900), 0.05); B.set(b.g, 0.3 * k * B.r.range(0.3, 1), 0.05); B.set(a.g, 0.16 * k * B.r.range(0.8, 1.05)); return 1; }; };
const torch = (B, k = 1) => (to) => { B.noise('grit', 'high', 1300, 0.6, 0.38 * k, to); const f = B.noise('brown', 'low', 330, 0.6, 0.42 * k, to); return (p) => { const d = (p.o.dice ?? 0.3) * 40, w = 0.6 + 0.25 * sin(B.t * 11 + d) + 0.15 * sin(B.t * 7.3 + 2 * d); B.set(f.g, 0.42 * k * w, 0.03); return 1; }; };      // it flickers as fast as the flame
const motor = (B, f, full, k = 1, what = 'pace') => (to) => { const m = B.hum('sawtooth', f, 420, 0.12 * k, to), n = B.noise('pink', 'band', f * 9, 3, 0.25 * k, to); return (p) => { const v = clamp(p[what] / full); B.set(m.f, f * (0.7 + 0.5 * v), 0.2); B.set(n.f, f * 9 * (0.7 + 0.5 * v), 0.2); return v < 0.02 ? 0 : 0.35 + 0.65 * v; }; };
// something in the movement of a thing passes a mark → play a sound there
const when = (B, kinds, mark, name, ref, o) => B.beats.push(() => { for (const x of B.things(...[kinds].flat())) { const p = B.now(x), b = p.before; if (b && mark(p.m, b.m)) B.at(name, p, ref, { ...o, rate: B.r.range(0.94, 1.06) }); } });

export const PLACES = {
  forest: { echo: { long: 0.7, wet: 0.16, dull: 0.8, gap: 0.03 }, make(B) {
    B.wind({ g: 0.16, f: 430, q: 0.5 }); B.air('white', 'high', 3200, 0.5, 0.05, () => B.gust() ** 2);
    B.shore(B.under(), -0.1, { ref: 2.5 }, brook(B)); B.around(['bird', 'bird', 'trill', 'coo'], 2.5, 9, { g: 0.24 });
  } },
  canyon: { echo: { long: 1.1, wet: 0.2, dull: 0.55, gap: 0.11, taps: [0.17, 0.5, 0.31, 0.3] }, make(B) {
    B.wind({ g: 0.15, f: 300, q: 0.7, calm: 0.2 }); B.wind({ g: 0.17, f: 540, q: 7, calm: 0.05, rise: 0.8, sides: [0] }); B.air('white', 'high', 4200, 0.5, 0.035, () => B.gust() ** 3); B.around('hawk', 14, 34, { g: 0.2 });
  } },
  lake: { echo: { long: 0.9, wet: 0.14, dull: 0.7, gap: 0.05 }, make(B) {
    B.wind({ g: 0.13, f: 620, q: 1, calm: 0.3 }); B.wind({ g: 0.13, f: 1050, q: 9, calm: 0.05, rise: 0.6, sides: [0] }); B.air('white', 'high', 5200, 0.4, 0.02); B.around('sing', 9, 26, { g: 0.22 });
  } },
  beach: { make(B) {
    B.wind({ g: 0.09, f: 500, q: 0.4, calm: 0.4 });
    B.shore(B.under(), 0, { ref: 5, fade: 0.7 }, (to) => { const a = B.noise('brown', 'low', 320, 0.5, 0.3, to), b = B.noise('white', 'low', 1800, 0.4, 0.2, to); return () => { const x = B.ear.x, k = max(0, wave(B.t, x)), run = max(0, cos(B.t * 0.8 + x * 0.25)); B.set(a.g, 0.12 + 0.3 * run * run); B.set(b.g, 0.05 + 0.24 * k * k + 0.1 * run); B.set(b.f, 900 + 3400 * k); return 1; }; });      // it rumbles while the wave runs up, and hisses while it lies on the sand
    B.around('gull', 7, 20, { g: 0.2 });
  } },
  jungle: { echo: { long: 0.6, wet: 0.13, dull: 0.85, gap: 0.02 }, make(B) {
    B.wind({ g: 0.07, f: 420, q: 0.5 }); for (const [f, g, w, k] of [[4900, 0.3, 0.21, 0], [3650, 0.2, 0.13, 2], [6600, 0.2, 0.34, 4]]) B.air('white', 'band', f, 16, g, (t) => (0.45 + 0.55 * sin(t * w + k)) * (0.7 + 0.3 * sin(t * 31 + k)));      // insects: narrow, high, each swelling in its own time
    B.around(['whoop', 'bird', 'trill', 'frog'], 3, 10, { g: 0.26 }); B.now_and_then(2, 7, () => B.play('drip', { g: 0.1 * B.r(), pan: B.r.range(-0.7, 0.7) }));
  } },
  rice: { make(B) {
    B.wind({ g: 0.13, f: 520, q: 0.4, calm: 0.3 }); B.air('white', 'band', 3600, 0.5, 0.05, () => B.gust() ** 2);
    B.spots('water_wheel', { ref: 3 }, (to) => { const a = B.noise('white', 'band', 700, 0.8, 0.2, to); B.noise('brown', 'low', 240, 0.5, 0.15, to); return () => { B.set(a.g, 0.13 + 0.09 * sin(B.t * 0.7 * 8)); return 1; }; });      // eight paddles
    when(B, 'spout', (m, b) => b.tip > 0 && m.tip <= 0, 'knock', 3, { g: 0.6 }); B.around(['frog', 'bird', 'frog'], 4, 12, { g: 0.16 });
  } },
  farm: { make(B) {
    B.wind({ g: 0.13, f: 440, q: 0.45, calm: 0.3 }); B.air('white', 'band', 4200, 0.4, 0.05, () => B.gust() ** 2);      // the wheat
    B.spots('sails', { ref: 5, move: true }, (to) => { const a = B.noise('pink', 'band', 340, 0.8, 0, to); return (p) => { B.set(a.g, 0.12 + 0.42 * max(0, cos(p.m.roll * 4)) ** 3); return 1; }; });      // four sails, four times a turn one of them sweeps past the tower
    when(B, 'sails', (m, b) => floor(m.roll / PI) !== floor(b.roll / PI), 'creak', 5, { g: 0.5 }); B.now_and_then(3, 10, () => { const L = B.things('hen'); if (L.length) B.at('hen', B.now(L[floor(B.r() * L.length)]), 3, { g: 0.5, rate: B.r.range(0.9, 1.15) }); }); B.around(['bird', 'trill'], 6, 18, { g: 0.16 });
  } },
  market: { wet: 0.4, echo: { long: 0.7, wet: 0.16, dull: 0.6, gap: 0.02 }, make(B) {
    B.air('white', 'high', 2600, 0.4, 0.075, (t) => 0.85 + 0.15 * sin(t * 0.3)); B.air('grit', 'band', 2100, 0.7, 0.3); B.air('brown', 'low', 300, 0.5, 0.06);      // rain: hiss, drops, and the roofs
    for (const [f, k] of [[430, 1.7], [680, 2.9], [1050, 4.3]]) { let v = 0.5; B.air('pink', 'band', f, 4, 0.17, () => { v = clamp(v + B.r.range(-0.4, 0.4), 0.05, 1); return [v * (0.6 + 0.4 * sin(B.t * 0.4 * k)), B.r.range(0.88, 1.14)]; }); }      // people somewhere: no words, only the rise and fall of voices
    B.around('drip', 0.7, 2.6, { g: 0.2 });
  } },
  roofs: { echo: { long: 0.35, wet: 0.1, dull: 0.6, gap: 0.06 }, make(B) {
    B.wind({ g: 0.15, f: 380, q: 0.5 }); B.wind({ g: 0.12, f: 980, q: 11, calm: 0, rise: 0.7, sides: [0] }); B.air('brown', 'low', 260, 0.5, 0.07);      // at the bottom of it the city
    B.now_and_then(0.5, 1.7, () => { const e = B.ear, L = B.things('washing').map((o) => ({ x: o.x, y: o.top, z: o.z })).sort((a, b) => hypot(a.x - e.x, a.z - e.z) - hypot(b.x - e.x, b.z - e.z)); if (L.length) { const p = L[floor(B.r() * min(3, L.length))]; B.at('flap', p, 3, { g: 0.55 * clamp(B.gust(p.x, p.z), 0.1, 1), rate: B.r.range(0.8, 1.2) }); } });
  } },
  site: { echo: { long: 0.5, wet: 0.12, dull: 0.5, gap: 0.05, taps: [0.12, 0.3] }, make(B) {
    B.wind({ g: 0.09, f: 460, q: 0.4 }); B.air('brown', 'low', 240, 0.6, 0.1, (t) => 0.75 + 0.25 * sin(t * 0.23)); B.spots('crane_arm', { ref: 7, fade: 0.7, move: true }, motor(B, 74, 0.1, 1, 'swing'));      // the motor runs while the arm turns
    B.around(['clang', 'clang', 'knock'], 2.5, 9, { g: 0.17, low: 2600 });
  } },
  harbour: { wet: 0.2, echo: { long: 1.3, wet: 0.2, dull: 0.65, gap: 0.09, taps: [0.24, 0.25] }, make(B) {
    B.wind({ g: 0.09, f: 380, q: 0.4 }); B.air('brown', 'low', 220, 0.5, 0.06); B.spots('crane_box', { ref: 6, fade: 0.8, move: true }, motor(B, 62, 1.4));
    B.shore((x, z) => B.under()(x, z), -0.9, { ref: 4 }, (to) => { const a = B.noise('white', 'band', 620, 0.9, 0.1, to), b = B.noise('brown', 'low', 280, 0.6, 0.2, to); return () => { const k = max(0, sin(B.t * 1.2)) ** 2, l = max(0, sin(B.t * 0.83 + 1)) ** 2; B.set(a.g, 0.02 + 0.13 * k); B.set(b.g, 0.06 + 0.2 * l); return 1; }; });
    B.around('horn', 24, 55, { g: 0.32, low: 420 }); B.around('gull', 9, 24, { g: 0.14 }); B.around('groan', 11, 30, { g: 0.2 });
  } },
  house: { echo: { long: 0.35, wet: 0.16, dull: 0.7, gap: 0.008 }, make(B) {
    B.air('brown', 'low', 190, 0.5, 0.055); B.air('pink', 'low', 420, 0.5, 0.045, () => B.gust());      // the wind stays outside
    B.spots('fridge', { ref: 1.4 }, (to) => { B.hum('triangle', 100, 300, 0.03, to); B.hum('triangle', 50, 300, 0.03, to); }); when(B, 'pendulum', (m, b) => m.roll * b.roll < 0, 'tick', 1.6, { g: 0.22 });
  } },
  cave: { echo: { long: 2.8, wet: 0.26, dull: 0.55, gap: 0.035 }, make(B) {
    B.air('brown', 'low', 95, 0.8, 0.13, (t) => 0.8 + 0.2 * sin(t * 0.17)); B.air('pink', 'band', 230, 5, 0.06, (t) => 0.5 + 0.5 * sin(t * 0.11)); B.around('drip', 0.6, 3.2, { g: 0.32 });
    B.spots('cart', { ref: 3, move: true }, (to) => { const a = B.noise('grit', 'band', 1100, 0.8, 0.7, to); B.noise('brown', 'low', 210, 0.6, 0.35, to); return (p) => { const v = clamp(p.pace / 0.85); B.set(a.f, 700 + 700 * v); return v < 0.03 ? 0 : v; }; });      // the mine cart rattles as fast as it rolls
  } },
  metro: { echo: { long: 1.5, wet: 0.26, dull: 0.5, gap: 0.018 }, make(B) {
    B.hum('triangle', 100, 500, 0.02); B.hum('sine', 200, 900, 0.006); B.air('pink', 'low', 380, 0.4, 0.075); let v0 = 0, was = 0, bell = 0;
    B.spots('train', { ref: 4, fade: 0.8, move: true }, (to) => {      // 16 m long: heard from its nearest part, and out of the tunnel when it is gone
      const low = B.noise('brown', 'low', 120, 0.7, 0, to), roll = B.noise('pink', 'band', 480, 0.7, 0, to), squeal = B.noise('white', 'band', 2900, 18, 0, to), drive = B.hum('sawtooth', 60, 480, 0, to);
      return (p, h) => {
        const deep = p.y - p.o.top < -5, jump = p.pace > 30, v = deep || jump ? 0 : p.pace, brake = v < v0 - 0.02 && v > 0.3 && v < 4.5, away = deep || abs(p.z) > 22, k = clamp(v / 7); B.set(low.g, 0.42 * k ** 0.7); B.set(low.f, 80 + 22 * min(v, 9)); B.set(roll.g, 0.34 * k); B.set(roll.f, 320 + 90 * min(v, 9)); B.set(squeal.g, brake ? 0.55 * sin(PI * v / 4.5) : 0, 0.06); B.set(drive.g, v > 0.05 && !brake ? 0.05 : 0.004); B.set(drive.f, 48 + 13 * min(v, 9), 0.15);
        const near = { x: p.x, y: 1, z: clamp(B.ear.z, p.z - 8, p.z + 8) }, n = B.heard(near, 4, 0.8); if (!deep && !jump) { if (v0 > 0.12 && v <= 0.12) { B.at('brakes', near, 4, { g: 0.5 }); bell = B.t + 1; } if (v0 <= 0.05 && v > 0.05) B.at('brakes', near, 4, { g: 0.25, rate: 1.2 }); const j = floor(p.z / 3.1); if (j !== was && v > 1) B.at('joint', near, 4, { g: 0.3 + 0.35 * k }); was = j; }
        v0 = v; return h.g ? n.g / h.g * (away ? 0.5 : 1) : 0;
      };
    });
    B.beats.push(() => { if (bell && B.t > bell) { bell = 0; B.play('chime', { g: 0.22, pan: 0.2 }); } });
  } },
  dungeon: { echo: { long: 1.9, wet: 0.2, dull: 0.7, gap: 0.02 }, make(B) {
    B.air('brown', 'low', 110, 0.7, 0.09); B.air('pink', 'band', 160, 7, 0.16, (t) => [0.35 + 0.35 * sin(t * 0.21) + 0.3 * sin(t * 0.083), 1 + 0.12 * sin(t * 0.13)]); B.spots(['torch', 'brazier'], { many: 2, ref: 1.8, lift: 1 }, torch(B, 0.5)); B.around(['chain', 'drip', 'drip', 'creak'], 4, 14, { g: 0.2 });
  } },
  volcano: { hot: true, echo: { long: 0.9, wet: 0.1, dull: 0.8, gap: 0.07 }, make(B) {
    B.air('brown', 'low', 90, 0.8, 0.17, (t) => 0.65 + 0.2 * sin(t * 0.31) + 0.15 * sin(t * 0.83)); B.wind({ g: 0.07, f: 300, q: 0.5 }); const lava = B.under();
    B.shore(lava, -0.14, { ref: 3 }, (to) => { const a = B.noise('brown', 'low', 300, 0.8, 0.15, to); B.noise('grit', 'band', 1600, 0.6, 0.18, to); return () => { B.set(a.g, 0.15 * B.r.range(0.7, 1)); return 1; }; }); B.now_and_then(0.5, 2, () => { if (B.spot) B.at('bubble', { x: B.spot.x + B.r.range(-4, 4), y: 0, z: B.spot.z + B.r.range(-4, 4) }, 3, { g: 0.4, rate: B.r.range(0.7, 1.2) }); });
    B.spots('vent', { many: 1, ref: 2 }, (to) => { const a = B.noise('white', 'band', 2300, 0.6, 0.12, to); return () => { B.set(a.g, 0.1 * B.r.range(0.6, 1)); return 1; }; }); B.around('boom', 13, 34, { g: 0.4 });
  } },
  islands: { make(B) {
    B.wind({ g: 0.15, f: 640, q: 0.45, calm: 0.45, rise: 0.4 }); B.wind({ g: 0.06, f: 1250, q: 8, calm: 0.1, sides: [0] }); B.spots('waterfall', { many: 2, ref: 3, lift: -0.5 }, (to) => { const a = B.noise('white', 'low', 2600, 0.4, 0.15, to); B.noise('brown', 'low', 420, 0.5, 0.2, to); return () => { B.set(a.g, 0.15 * B.r.range(0.85, 1)); return 1; }; });
    B.around('bell', 3, 11, { g: 0.13 }); B.around(['bird', 'trill'], 8, 22, { g: 0.13 });
  } },
  // Nothing carries sound out there. What is left is what reaches his ears through the suit: his breath, and each step through his bones
  moon: { steps: 420, make(B) {
    let k = 0, calm = 1; const a = B.noise('pink', 'band', 620, 1.3, 0); B.noise('brown', 'low', 120, 0.6, 0.018);
    B.beats.push(() => { const effort = B.walking ? clamp(B.speed / 3.5) : 0; calm += (effort - calm) * min(1, B.dt * 0.25); k = (k + B.dt * (0.23 + 0.3 * calm)) % 1; const into = k < 0.42, s = into ? sin(PI * k / 0.42) : k > 0.5 ? sin(PI * (k - 0.5) / 0.5) ** 1.5 : 0; B.set(a.g, (B.walking ? 1 : 0.6) * (0.13 + 0.12 * calm) * max(0, s) * (into ? 0.75 : 1), 0.07); B.set(a.f, into ? 900 : 520, 0.05); });
  } },
};
