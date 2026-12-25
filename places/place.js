// ─────────────────────────────────────────────────────────────────────────────
// place.js — a place as DATA: recipe → generated → hand edits on top. Nothing is drawn here and there is no physics.
//
//   recipe   { seed, rich, hard }                         three numbers, 0..1 for the two sliders
//   ground   H = (1-W)·(G+D) + W·T                        G generated, D added by hand, W how firmly locked, T the height it is locked at
//   paint    what the ground is made of at each corner    generated, unless a hand painted it
//   things   everything that stands on it                 scattered + placed by code, minus `cut`, plus `put`
//
// The generated part is never saved and never changed. That is why hand work survives a slider or a new seed.
// Ideas for layering and for keeping hand edits: see README.md in this folder.
// ─────────────────────────────────────────────────────────────────────────────
import { SIZE, HALF, clamp, dice, noise, hills, cells, hash, word, hypot, floor, round, abs, sin, cos, max, min } from './kit.js';
import { BASIC, EARTHS, makeKind, dropOn } from './model.js';

const TILES = 31, UNDO = 60;                                  // the plant-density grid is coarse: one number per metre
const LIMIT = { low: -4, high: 8 };                           // a hand cannot dig or pile further than this
const bump = (d) => (1 - d * d) ** 2;                         // soft brush: 1 in the middle, 0 at the rim

export class Place {
  constructor(world, recipe = {}) {
    this.world = world; this.recipe = { seed: 1, rich: 0.5, hard: 0.3, ...recipe };
    this.kinds = { ...BASIC, ...world.kinds };
    for (const k in this.kinds) { const K = this.kinds[k]; K.name ??= k; K.r ??= 0.5; K.stage ??= K.r >= 0.5 ? 'big' : 'small'; }
    const g = world.ground; this.paints = g ? [...g.paints ?? [{ name: 'ground', colour: '#edc9a0' }]] : [];
    if (g) for (const e of EARTHS) if (!this.paints.some((q) => q.name === e.name)) this.paints.push(e);            // colours every place has, for the hand only
    // a kind that code never scatters can still be painted on by hand: it gets a layer that is empty until then
    const sown = new Set((world.scatter ?? []).map((L) => L.kind)); this.layers = [...world.scatter ?? []]; this.shapes = new Map();
    for (const k in this.kinds) { const K = this.kinds[k]; if (!sown.has(k) && !K.unit && !K.sign && !K.move && K.hand !== false) this.layers.push({ kind: k, name: 'hand:' + k, step: K.r ? max(0.7, 2.3 * K.r) : 0.6, min: 0, most: 0, byHand: true }); }
    this.cell = g?.cell ?? 0.5; const n = this.n = round(SIZE / this.cell), M = this.M = n + 1, all = M * M;
    this.G = new Float32Array(all); this.H = new Float32Array(all); this.P = new Uint8Array(all);                             // generated height, final height, final paint
    this.D = new Int16Array(all); this.T = new Int16Array(all); this.W = new Uint8Array(all); this.paint = new Uint8Array(all); // by hand: mm, mm, 0..255, 0 = as generated or number + 1
    this.dens = {};                                                                                                         // by hand: kind → grid of -100..100
    this.cut = []; this.put = []; this.undo = []; this.redo = []; this.count = 0;
    this.onchange = () => {};                                 // the picture listens here: { ground: box, moved: things that sank or rose with it, things: list may be new, all: new recipe }
    this.build();
  }

  // ── making it ──────────────────────────────────────────────────────────────
  build() {
    const { world, recipe: { seed, rich, hard }, M, cell, G } = this, t0 = performance.now();
    const p = this.p = {
      seed, rich, hard, plan: null,
      dice: (name, id) => dice(seed, name, id), noise: (name) => noise(seed, name), hills: (name) => hills(seed, name), cells: (name) => cells(seed, name),
      H: (x, z) => this.height(x, z), slope: (x, z) => this.slope(x, z), on: (x, z) => this.paintAt(x, z)?.name,
    };
    p.plan = world.plan?.(p) ?? null;
    if (world.ground) for (let i = 0; i < M; i++) for (let k = 0; k < M; k++) G[i * M + k] = world.ground.height(i * cell - HALF, k * cell - HALF, p);
    this.compose([0, 0, this.n, this.n]); this.#things();
    this.light = typeof world.light === 'function' ? world.light(p) : world.light ?? {};
    this.water = world.ground && typeof world.water === 'function' ? world.water(p) : world.water ?? null;
    this.weather = typeof world.weather === 'function' ? world.weather(p) : world.weather ?? null;
    const s = typeof world.start === 'function' ? world.start(p) : world.start ?? [0, 0, 0]; this.start = { x: s[0], z: s[1], turn: s[2] ?? 0, y: s[3] };
    this.buildTime = performance.now() - t0;
  }
  // final height and paint inside a box of corners
  compose([i0, k0, i1, k1]) {
    const { M, G, D, T, W, H, P, paint, cell, p, world } = this, pick = world.ground?.paint;
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const j = i * M + k, w = W[j] / 255; H[j] = (1 - w) * (G[j] + D[j] / 1000) + w * T[j] / 1000; }
    if (!world.ground) return;
    for (let i = max(0, i0 - 1); i <= min(this.n, i1 + 1); i++) for (let k = max(0, k0 - 1); k <= min(this.n, k1 + 1); k++) {
      const j = i * M + k; if (paint[j]) { P[j] = paint[j] - 1; continue; }
      const a = H[i > 0 ? j - M : j], b = H[i < this.n ? j + M : j], c = H[k > 0 ? j - 1 : j], d = H[k < this.n ? j + 1 : j];
      P[j] = pick ? this.number(pick(i * cell - HALF, k * cell - HALF, H[j], hypot(b - a, d - c) / (2 * cell), p)) : 0;
    }
  }
  number(name) { if (typeof name === 'number') return name; const i = this.paints.findIndex((q) => q.name === name); return i < 0 ? 0 : i; }

  /** Height of the ground, exactly as the feet and the picture have it (two triangles per square, the fold runs from (x+1, z) to (x, z+1)) */
  height(x, z) {
    if (!this.world.ground) return 0;
    if (abs(x) > HALF || abs(z) > HALF) return this.outside(x, z);
    const { n, M, H } = this, u = clamp((x / SIZE + 0.5) * n, 0, n - 1e-6), v = clamp((z / SIZE + 0.5) * n, 0, n - 1e-6), i = floor(u), k = floor(v), a = u - i, b = v - k, j = i * M + k;
    return a + b <= 1 ? H[j] + a * (H[j + M] - H[j]) + b * (H[j + 1] - H[j]) : H[j + M + 1] + (1 - a) * (H[j + 1] - H[j + M + 1]) + (1 - b) * (H[j + M] - H[j + M + 1]);
  }
  outside(x, z) { return this.world.ground.height(x, z, this.p); }
  slope(x, z) { const e = 0.4; return hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e); }
  paintAt(x, z) { if (!this.world.ground || abs(x) > HALF || abs(z) > HALF) return null; return this.paints[this.P[round((x + HALF) / this.cell) * this.M + round((z + HALF) / this.cell)]]; }
  get flat() { const { H } = this, a = H[0]; for (let i = 1; i < H.length; i++) if (abs(H[i] - a) > 1e-4) return false; return true; }

  // ── the things on it ───────────────────────────────────────────────────────
  #things() {
    const { world, p, kinds, recipe: { seed, rich } } = this, pieces = [], out = [], bins = new Map(), big = [];
    const put = (id, kind, o = {}) => { if ((o.need ?? 0) > rich + 1e-9) return; if (!kinds[kind]) throw new Error(`${world.id}: no kind called "${kind}"`); pieces.push(this.#finish({ ...o, id: 'p:' + id, kind })); };
    world.pieces?.(p, put);
    // who already stands here? round things go into 2 m bins, long boxes into a list
    const block = (o, r = kinds[o.kind].r) => {
      if (kinds[o.kind].block === false || o.y > 1.5) return;
      if (o.s && kinds[o.kind].unit) { big.push([o.x, o.z, cos(o.turn), sin(o.turn), o.s[0] / 2, o.s[2] / 2, 0, o.y + this.height(...o.on ?? [o.x, o.z]) + o.s[1] * o.size]); return; }
      r *= o.size; const key = floor(o.x / 2) * 97 + floor(o.z / 2); if (r > 1.2) big.push([o.x, o.z, 1, 0, 0, 0, r]); else { if (!bins.has(key)) bins.set(key, []); bins.get(key).push([o.x, o.z, r]); }
    };
    const free = (x, z, r, on = null) => {                     // on: the floor it would stand on, which is no obstacle
      if (hypot(x - this.start.x, z - this.start.z) < r + 1.3) return false;
      for (const [bx, bz, c, s, w, d, rr = 0, high = Infinity] of big) { if (on !== null && high < on + 0.05) continue; const dx = x - bx, dz = z - bz, u = max(0, abs(dx * c - dz * s) - w), v = max(0, abs(dx * s + dz * c) - d); if (hypot(u, v) < r + rr) return false; }
      const i = floor(x / 2), k = floor(z / 2);
      for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const q of bins.get(a * 97 + b) ?? []) if (hypot(q[0] - x, q[1] - z) < q[2] + r) return false;
      return true;
    };
    const s = typeof world.start === 'function' ? world.start(p) : world.start ?? [0, 0]; this.start = { x: s[0], z: s[1] };
    for (const o of pieces) block(o); for (const o of this.put) block(o);
    // (a landmark that was moved by hand does not come back a second time with a new seed)
    const moved = new Set(this.put.map((o) => o.from).filter(Boolean));
    const gone = (o) => (!o.scattered && !kinds[o.kind].unit && moved.has(o.id)) || this.cut.some((c) => (c.seed === seed ? c.id === o.id : o.scattered ? hypot(c.x - o.x, c.z - o.z) < c.r : c.kind === o.kind && hypot(c.x - o.x, c.z - o.z) < 0.3));
    const stay = pieces.filter((o) => !gone(o)), hand = this.put.map((o) => this.#finish({ ...o, hand: true })), floors = [...stay, ...hand];
    for (const L of this.layers) {
      if (L.byHand && !this.dens[L.kind]) continue;
      const K = kinds[L.kind]; if (!K) throw new Error(`${world.id}: no kind called "${L.kind}"`);
      const name = L.name ?? L.kind, tag = word(name), half = L.reach ?? HALF, n = Math.ceil(half * 2 / L.step), list = [], dens = this.dens[L.kind], share = (L.min ?? 0) + ((L.most ?? 0.5) - (L.min ?? 0)) * rich;
      for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
        const c = i * 1009 + k, rank = hash(seed, tag, c, 0); let odds = share; const x = (i + 0.1 + 0.8 * hash(seed, tag, c, 1)) * L.step - half, z = (k + 0.1 + 0.8 * hash(seed, tag, c, 2)) * L.step - half;
        const extra = dens && abs(x) < HALF && abs(z) < HALF ? dens[round(x + HALF) * TILES + round(z + HALF)] / 100 : 0;
        if (rank >= share + max(0, extra)) continue;
        if (L.where) odds *= clamp(L.where(x, z, p)); odds += extra;
        if (rank < odds) list.push([rank, i, k, c, x, z]);
      }
      list.sort((a, b) => a[0] - b[0]);
      for (const [rank, i, k, c, x, z] of list) {
        const d = (m) => hash(seed, tag, c, m), size = L.size ? L.size[0] + (L.size[1] - L.size[0]) * d(3) : 1;
        const on = L.byHand || !world.ground ? this.floor(x, z, world.ground ? this.height(x, z) + 1.2 : Infinity, null, floors) : undefined; if (on === null) continue;      // on a floor, a deck, an island
        if (!(L.loose_fit ?? K.r === 0) && !free(x, z, K.r * size, on)) continue;
        const o = this.#finish({ id: `${name}:${i},${k}`, kind: L.kind, x, z, size, turn: (L.turn ?? 1) * d(4) * 6.2832, lean: L.lean ? [(d(5) - 0.5) * L.lean, (d(6) - 0.5) * L.lean] : undefined, y: L.sink ? -L.sink * size : 0, rank, scattered: true }, d);
        if (on !== undefined) o.y += on - this.height(x, z);
        if (K.r) block(o); out.push(o);
      }
    }
    // hand edits come LAST, or a neighbour would jump into the gap that a cut leaves
    this.things = [...stay, ...out.filter((o) => !gone(o)), ...hand];
    this.byId = new Map(this.things.map((o) => [o.id, o]));
    this.seat();
  }
  // fill in what the author left out: which shape, which tint
  #finish(o, d = null) {
    const K = this.kinds[o.kind]; d ??= dice(this.recipe.seed, o.from ?? o.id);
    o.y ??= 0; o.turn ??= 0; o.size ??= 1; o.v ??= floor(d(7) * (K.variants ?? 1)); o.dice = d(9);
    if (!o.colour && K.tints) o.colour = K.tints[floor(d(8) * K.tints.length)];
    return o;
  }
  /** What would something dropped at (x, z) land on? Ground or the top of a solid thing, not higher than `from` → height in the world, or null over nothing */
  floor(x, z, from = Infinity, except = null, list = this.things) {
    let best = this.world.ground ? this.height(x, z) : null; if (best !== null && best > from) from = best;
    for (const o of list) {
      if (o.id === except || this.kinds[o.kind].sign) continue;
      if (!this.shapes.has(o.kind)) this.shapes.set(o.kind, makeKind(this.kinds[o.kind]).map((k) => { k.geometry.dispose(); return k.solids; }));
      const y = dropOn(o, this.shapes.get(o.kind)[o.v], o.y + this.height(...o.on ?? [o.x, o.z]), x, z, from); if (y !== null && (best === null || y > best)) best = y;
    }
    return best;
  }
  // put everything (or what stands inside a box of corners) back on the ground → the things that moved
  seat(box = null) {
    const moved = [];
    for (const o of this.things) {
      const [x, z] = o.on ?? [o.x, o.z];
      if (box) { const i = (x + HALF) / this.cell, k = (z + HALF) / this.cell; if (i < box[0] - 1 || i > box[2] + 1 || k < box[1] - 1 || k > box[3] + 1) continue; }
      o.top = o.y + this.height(x, z); moved.push(o);         // `top`: height in the world. `y`: height above the ground
    }
    return moved;
  }

  // ── changing the recipe ────────────────────────────────────────────────────
  /** set({ seed, rich, hard }). `keep` false while a slider is being dragged, so that undo takes the whole drag back */
  set(recipe, keep = true) { if (keep) this.#note({ recipe: { ...this.recipe } }); Object.assign(this.recipe, recipe); this.build(); this.onchange({ all: true }); }

  // ── brushes. begin → dab … dab → end ───────────────────────────────────────
  /** Start a stroke. `goal`: height for the flat brush (default: where it starts) */
  begin(goal) { this.stroke = { old: [this.D, this.T, this.W, this.paint].map((a) => a.slice()), dens: null, box: [this.M, this.M, -1, -1], goal }; }
  /** One touch of the brush. tool: raise lower flat smooth lock unlock paint more less wipe. `what`: name of a paint (paint), list of kinds (more, less), layer to give back to the recipe: 'ground' | 'paint' | 'plants', none = ground and paint (wipe). r in m, dt in s, power 0..1 */
  dab(tool, x, z, r, dt = 0.05, power = 1, what = null) {
    if (!this.stroke) this.begin(); const sow = tool === 'more' || tool === 'less' || tool === 'wipe' && what === 'plants'; if (!this.world.ground && !sow) return;
    const S = this.stroke, { n, M, H, G, D, T, W, paint } = this, k = 1 - Math.exp(-8 * power * dt);
    if (sow) {
      S.dens ??= Object.fromEntries(Object.entries(this.dens).map(([a, b]) => [a, b.slice()]));
      for (const kind of tool === 'wipe' ? Object.keys(this.dens) : what) {
        const g = this.dens[kind] ??= new Int8Array(TILES * TILES); for (let i = 0; i < TILES; i++) for (let j = 0; j < TILES; j++) { const q = i * TILES + j, d = hypot(i - HALF - x, j - HALF - z) / max(r, 0.8); if (d < 1) g[q] = tool === 'wipe' ? 0 : clamp(round(g[q] + (tool === 'more' ? 1 : -1) * 420 * power * dt * bump(d)), -100, 100); }
      }
      const near = (o) => hypot(o.x - x, o.z - z) < r * 0.8;
      if (tool === 'less') { // rubbing also takes what was placed: by hand (unless locked) or by code (but not walls and floors)
        const hit = this.things.filter((o) => !o.scattered && !o.lock && !this.kinds[o.kind].unit && what.includes(o.kind) && near(o));
        if (hit.length) { S.lists ??= this.#lists(); const ids = new Set(hit.map((o) => o.id)); this.put = this.put.filter((o) => !ids.has(o.id)); for (const o of hit) if (!o.hand) this.cut.push(this.#cutting(o)); }
      }
      if (tool === 'wipe') { // …and what was taken away comes back
        const kept = new Set(this.put.map((o) => o.from)), rest = this.cut.filter((c) => !near(c) || kept.has(c.id)); if (rest.length < this.cut.length) { S.lists ??= this.#lists(); this.cut = rest; }
      }
      this.#things(); this.onchange({ things: true }); return;
    }
    S.goal ??= this.height(x, z);
    const u = (x / SIZE + 0.5) * n, v = (z / SIZE + 0.5) * n, rc = max(r / this.cell, 0.75), i0 = clamp(Math.ceil(u - rc), 0, n), i1 = clamp(floor(u + rc), 0, n), k0 = clamp(Math.ceil(v - rc), 0, n), k1 = clamp(floor(v + rc), 0, n), colour = tool === 'paint' ? this.number(what) + 1 : 0;
    const wide = max(1, round(rc * 0.2)), from = tool === 'smooth' ? H.slice() : H;           // smooth reads a copy, or the result leans to one side
    for (let i = i0; i <= i1; i++) for (let j = k0; j <= k1; j++) {
      const d = hypot(i - u, j - v) / rc; if (d >= 1) continue;
      const f = bump(d), q = i * M + j; let h = H[q];
      if (tool === 'paint') { if (d < 0.92 && hash(i, j, 7, 3) < power * 1.02) paint[q] = colour; continue; }              // a weak brush leaves speckles
      if (tool === 'wipe') { // back to what the recipe makes, softly, or the rim would be a cliff
        if (what !== 'ground') { if (d < 0.92) paint[q] = 0; } if (what === 'paint') continue;
        const a = 1 - min(1, 2 * f * k); D[q] = Math.trunc(D[q] * a); W[q] = floor(W[q] * a); if (abs(D[q]) < 12 && W[q] < 10) D[q] = W[q] = 0; continue;
      }
      if (tool === 'raise') h += 1.2 * power * f * dt; if (tool === 'lower') h -= 1.2 * power * f * dt;
      if (tool === 'flat') h += (S.goal - h) * f * k;
      if (tool === 'smooth') { let s = 0, m = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const y = i + a * wide, z = j + b * wide; if (y >= 0 && y <= n && z >= 0 && z <= n) { const w = (2 - abs(a)) * (2 - abs(b)); s += w * from[y * M + z]; m += w; } } h += (s / m - h) * f * min(1, 2 * k); }
      h = clamp(h, LIMIT.low, LIMIT.high);
      D[q] = round((h - G[q]) * 1000); T[q] = round(h * 1000);                          // both now say what is on screen, so locking never makes the ground jump
      if (tool === 'lock' || tool === 'flat') W[q] = max(W[q], round(255 * min(1, 1.6 * f)));
      if (tool === 'unlock') W[q] = min(W[q], round(255 * (1 - f)));
    }
    const b = S.box; b[0] = min(b[0], i0); b[1] = min(b[1], k0); b[2] = max(b[2], i1); b[3] = max(b[3], k1);
    this.compose([i0, k0, i1, k1]); this.onchange({ ground: [i0, k0, i1, k1], moved: this.seat([i0, k0, i1, k1]) });
  }
  /** Finish the stroke. end(false) takes it back, as if the finger had never touched */
  end(keep = true) {
    const S = this.stroke; this.stroke = null; if (!S) return;
    const note = {}; if (S.dens) note.dens = S.dens; if (S.box[2] >= 0) { note.box = S.box; note.grids = this.#crop(S.old, S.box); }
    if (S.lists) Object.assign(note, S.lists); if (!note.dens && !note.box) return;
    if (keep) { this.#note(note); if (note.box) { this.#things(); this.onchange({ things: true }); } } else this.#swap(note);
  }

  // ── things by hand ─────────────────────────────────────────────────────────
  /** Place something: add({ kind, x, z, turn?, size?, s?, colour?, y? }) → the thing. y is the height above the ground */
  add(o) { this.#note(this.#lists()); const id = 'h' + ++this.count; const v = o.v ?? this.count % (this.kinds[o.kind].variants ?? 1); this.put.push({ size: 1, turn: 0, y: 0, ...o, v, id }); return this.#again(id); }
  /** Move, turn, resize or recolour. A generated thing becomes a hand-placed one, so the result has a NEW id: use what is returned. `keep` false while dragging */
  change(id, o, keep = true) {
    const old = this.byId.get(id); if (!old) return null; if (old.lock && o.lock !== false) return old; if (keep) this.#note(this.#lists());
    if (!old.hand) { // cut the original, put a copy
      this.cut.push(this.#cutting(old));
      const { top, scattered, rank, dice: _, on, need, ...rest } = old; id = 'h' + ++this.count;
      this.put.push({ ...rest, y: top - this.height(old.x, old.z), id, from: old.id });
    }
    const i = this.put.findIndex((q) => q.id === id); this.put[i] = { ...this.put[i], ...o, id }; return this.#again(id);
  }
  remove(id) {
    const o = this.byId.get(id); if (!o || o.lock) return; this.#note(this.#lists());
    if (o.hand) this.put = this.put.filter((q) => q.id !== id); else this.cut.push(this.#cutting(o));
    this.#again();
  }
  /** While a finger drags or a slider moves: like change(…, false) for a thing placed by hand, but nothing else is worked out again. Finish with settle() */
  nudge(id, o) { const i = this.put.findIndex((q) => q.id === id), t = this.byId.get(id); if (i < 0 || !t) return null; this.put[i] = { ...this.put[i], ...o, id }; Object.assign(t, o); t.top = t.y + this.height(t.x, t.z); this.onchange({ moved: [t] }); return t; }
  settle() { this.#again(); }
  #cutting(o) { return { id: o.id, seed: this.recipe.seed, kind: o.kind, x: o.x, z: o.z, r: max(0.3, this.kinds[o.kind].r * o.size) }; }
  /** Give a moved thing back to the recipe */
  restore(id) { const o = this.put.find((q) => q.id === id); if (!o?.from || o.lock) return; this.#note(this.#lists()); this.put = this.put.filter((q) => q !== o); this.cut = this.cut.filter((c) => c.id !== o.from); this.#again(); }
  #again(id) { this.#things(); this.onchange({ things: true }); return this.byId.get(id); }
  /** The ground there, a thing nearest to a spot, how much was done by hand */
  nearest(x, z, r = 1.5) { let best = r, out = null; for (const o of this.things) { const d = hypot(o.x - x, o.z - z); if (d < best) { best = d; out = o; } } return out; }
  get edits() { let ground = 0; for (let i = 0; i < this.D.length; i++) if (this.D[i] || this.W[i] || this.paint[i]) ground++; return { ground, plants: Object.keys(this.dens).length, cut: this.cut.length, put: this.put.length, any: !!(ground || this.cut.length || this.put.length || Object.keys(this.dens).length) }; }
  /** Drop all hand work, or one layer of it: 'ground' | 'paint' | 'plants' | 'things' */
  clear(layer = 'all') {
    const on = (a) => layer === 'all' || layer === a, box = [0, 0, this.n, this.n]; this.#note({ box, grids: this.#crop([this.D, this.T, this.W, this.paint], box), dens: this.dens, ...this.#lists() });
    if (on('ground')) { this.D.fill(0); this.T.fill(0); this.W.fill(0); } if (on('paint')) this.paint.fill(0); if (on('plants')) this.dens = {}; if (on('things')) { this.cut = []; this.put = []; }
    this.build(); this.onchange({ all: true });
  }

  // ── undo: every note holds the OLD values of what changed; undoing swaps them with the present ones ─────
  #lists() { return { cut: this.cut.slice(), put: this.put.slice() }; }
  #note(n) { this.undo.push(n); if (this.undo.length > UNDO) this.undo.shift(); this.redo.length = 0; }
  #crop(grids, [i0, k0, i1, k1]) { const w = k1 - k0 + 1; return grids.map((g) => { const c = new g.constructor((i1 - i0 + 1) * w); for (let i = i0, m = 0; i <= i1; i++, m += w) c.set(g.subarray(i * this.M + k0, i * this.M + k1 + 1), m); return c; }); }
  #swap(n) {
    const now = {}, box = n.box;
    if (box) { const g = [this.D, this.T, this.W, this.paint], w = box[3] - box[1] + 1; now.box = box; now.grids = this.#crop(g, box); g.forEach((a, m) => { for (let i = box[0], s = 0; i <= box[2]; i++, s += w) a.set(n.grids[m].subarray(s, s + w), i * this.M + box[1]); }); }
    for (const k of ['dens', 'cut', 'put']) if (n[k]) { now[k] = this[k]; this[k] = n[k]; }
    if (n.recipe) { now.recipe = { ...this.recipe }; Object.assign(this.recipe, n.recipe); this.build(); this.onchange({ all: true }); } else { if (box) this.compose(box); this.#things(); this.onchange({ ground: box, things: true }); }
    return now;
  }
  back() { const n = this.undo.pop(); if (n) this.redo.push(this.#swap(n)); return !!n; }
  again() { const n = this.redo.pop(); if (n) this.undo.push(this.#swap(n)); return !!n; }

  // ── saving: recipe + edits as a small text ─────────────────────────────────
  save() {
    const cm = (a) => a.map((v) => round(v / 10)), any = (a) => a.some((v) => v !== 0), tidy = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && !/^(top|dice|hand|rank|scattered)$/.test(k)).map(([k, v]) => [k, typeof v === 'number' ? round(v * 1000) / 1000 : v]));
    const o = { v: 1, place: this.world.id, made: this.world.version ?? 1, recipe: this.recipe, count: this.count, n: this.n };
    if (any(this.D)) o.D = pack(cm(this.D)); if (any(this.W)) { o.W = pack(this.W); o.T = pack(cm(this.T).map((v, i) => (this.W[i] ? v : 0))); }
    if (any(this.paint)) { o.paint = pack(this.paint); o.paints = this.paints.map((q) => q.name); }
    const dens = Object.entries(this.dens).filter(([, g]) => any(g)); if (dens.length) o.dens = Object.fromEntries(dens.map(([k, g]) => [k, pack(g)]));
    if (this.cut.length) o.cut = this.cut.map(tidy); if (this.put.length) o.put = this.put.map(tidy);
    return JSON.stringify(o);
  }
  /** Read a saved text. Throws with a plain sentence if it does not fit, and then nothing has changed. → list of things it had to leave out */
  load(text) {
    let o; try { o = JSON.parse(text); } catch { throw new Error('This is not a saved place'); }
    if (o?.v !== 1 || !o.recipe) throw new Error('This is not a saved place'); if (o.place !== this.world.id) throw new Error(`This text belongs to another place (${o.place})`);
    const all = this.M * this.M, left = [], fits = o.n === this.n, num = (v, d) => (Number.isFinite(v) ? v : d), grid = (t, type, by = 1) => { const a = new type(all); if (t && fits) { unpack(t, a); if (by !== 1) for (let i = 0; i < all; i++) a[i] *= by; } return a; };
    const D = grid(o.D, Int16Array, 10), T = grid(o.T, Int16Array, 10), W = grid(o.W, Uint8Array), paint = grid(o.paint, Uint8Array), dens = {};
    if (!fits && (o.D || o.paint || o.W)) left.push('ground edits (the grid has changed)');
    if (o.paint && fits) { const to = (o.paints ?? []).map((name) => this.paints.findIndex((q) => q.name === name) + 1); for (let i = 0; i < all; i++) if (paint[i]) paint[i] = to[paint[i] - 1] ?? 0; }
    // (pasted text may hold anything: only what can be drawn and stood on comes in)
    const list = (a) => (Array.isArray(a) ? a.filter((q) => q && typeof q === 'object') : []), nums = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && abs(v) < 100), known = (k) => typeof k === 'string' && Object.hasOwn(this.kinds, k), ids = new Set();
    const put = list(o.put).slice(0, 2000).filter((q) => { const ok = known(q.kind) && typeof q.id === 'string' && !ids.has(q.id) && nums([q.x, q.z, q.y ?? 0, q.turn ?? 0, q.size ?? 1], 5); if (!ok) left.push(String(q.kind)); ids.add(q.id); return ok; }).map((q) => {
      const n = { ...q, size: clamp(q.size ?? 1, 0.05, 10) }; if (n.s && !nums(n.s, 3) && !nums(n.s, 2)) delete n.s; if (n.lean && !nums(n.lean, 2)) delete n.lean; if (n.on && !nums(n.on, 2)) delete n.on; if (n.colour && !/^#[0-9a-f]{3,8}$/i.test(n.colour)) delete n.colour;
      if (!Number.isInteger(n.v) || n.v < 0 || n.v >= (this.kinds[n.kind].variants ?? 1)) delete n.v; return n; });
    for (const k in o.dens ?? {}) if (known(k)) dens[k] = unpack(o.dens[k], new Int8Array(TILES * TILES)); else left.push(k);
    this.#note({ recipe: { ...this.recipe }, box: [0, 0, this.n, this.n], grids: [this.D, this.T, this.W, this.paint], dens: this.dens, ...this.#lists() });
    Object.assign(this, { D, T, W, paint, dens, put, cut: list(o.cut).filter((c) => typeof c.id === 'string' && nums([c.x, c.z, c.r], 3)).slice(0, 5000), count: Math.max(num(o.count, 0), ...put.map((q) => +q.id.slice(1) || 0)) });
    // made by an older version of the generator? then the old ids mean nothing: treat the cuts as if the seed had changed
    if ((o.made ?? 1) !== (this.world.version ?? 1)) for (const c of this.cut) c.seed = -1;
    this.recipe = { seed: num(o.recipe.seed, 1), rich: clamp(num(o.recipe.rich, 0.5)), hard: clamp(num(o.recipe.hard, 0.3)) };
    this.build(); this.onchange({ all: true }); return left;
  }
}

// A grid as text: the difference to the value before, runs of equal values as a count, few bits per number, then base64
const zig = (v) => v << 1 ^ v >> 31, zag = (v) => v >>> 1 ^ -(v & 1);
export function pack(g) {
  let s = '', last = 0; const num = (v) => { while (v > 127) { s += String.fromCharCode(v & 127 | 128); v >>>= 7; } s += String.fromCharCode(v); };
  for (let i = 0; i < g.length;) { const d = g[i] - last; let n = 1; if (d === 0) { while (i + n < g.length && g[i + n] === last) n++; num(0); num(n); } else num(zig(d)); last = g[i]; i += n; }
  return btoa(s);
}
export function unpack(t, out) {
  const s = atob(t); let i = 0, p = 0, last = 0; const num = () => { let v = 0, k = 0, c; do { c = s.charCodeAt(p++); v |= (c & 127) << k; k += 7; } while (c & 128); return v >>> 0; };
  while (p < s.length && i < out.length) { const v = num(); if (v === 0) { const n = num(); out.fill(last, i, i + n); i += n; } else out[i++] = last += zag(v); }
  if (i !== out.length) throw new Error('The saved ground is damaged'); return out;
}
