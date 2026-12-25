// ─────────────────────────────────────────────────────────────────────────────
// look.js — looking around a place by touch, and the finger rules an editor needs.
//
// mode 'look'   one finger turns, two fingers slide, pinch and twist
// mode 'brush'  one finger works (act.begin, act.work, act.end), two fingers still move the camera
// mode 'thing'  one finger works if act.grab(x, y) says it caught something, else it turns the camera
// A finger is only "maybe" for the first 90 ms or 8 px. What it would have done is kept and played back once it counts, so a pinch never leaves a smear.
// ─────────────────────────────────────────────────────────────────────────────
import { Vector3 } from 'three';
import { HALF, clamp, hypot } from './kit.js';

const WAIT = 90, MOVE = 8, OOPS = 220;                        // OOPS: a second finger this soon means "I wanted the camera": the stroke is taken back
const a = new Vector3(), b = new Vector3();

export class Look {
  constructor(canvas, camera) {
    this.canvas = canvas; this.camera = camera; this.on = true; this.mode = 'look'; this.f = new Map(); this.state = 'none';
    this.act = { begin() {}, work() {}, end() {}, tap() {}, grab: () => false };         // an editor puts its own functions here
    this.reset();
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => { if (!this.on) return; try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } this.#down(e.pointerId, ...at(e), e.timeStamp, e.button === 2 || e.shiftKey); });
    canvas.addEventListener('pointermove', (e) => { if (this.on) this.#move(e.pointerId, ...at(e), e.timeStamp); });
    canvas.addEventListener('pointerup', (e) => this.#up(e.pointerId)); canvas.addEventListener('pointercancel', (e) => this.#up(e.pointerId, true));
    canvas.addEventListener('wheel', (e) => { if (this.on) { this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.001), 3, 60); e.preventDefault(); } }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  reset(o = {}) { Object.assign(this, { yaw: Math.PI + 0.6, pitch: 0.62, dist: 34, x: 0, y: 0.5, z: 0 }, o); this.soft = [this.yaw, this.pitch, this.dist, this.x, this.y, this.z]; }

  #down(id, x, y, t, slide) {
    this.f.set(id, { x, y }); if (slide) { this.state = 'slide'; return; }
    if (this.f.size === 1) { this.first = { id, x, y, t }; this.state = 'maybe'; this.kept = [[x, y, t]]; }
    else if (this.f.size === 2) { if (this.state === 'work') this.act.end(t - this.first.t > OOPS); this.state = 'camera'; this.two = this.#pair(); }
  }
  #move(id, x, y, t) {
    const p = this.f.get(id); if (!p) return; const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y;
    if (this.state === 'camera') { if (this.f.size < 2) return; const q = this.#pair(), o = this.two; this.#slide(q.x - o.x, q.y - o.y); this.dist = clamp(this.dist * o.d / q.d, 3, 60); this.yaw += Math.atan2(Math.sin(q.a - o.a), Math.cos(q.a - o.a)); this.two = q; }
    else if (this.state === 'maybe') { this.kept.push([x, y, t]); this.#sure(t); }
    else if (this.state === 'work') this.act.work(x, y, t); else if (this.state === 'orbit') this.#orbit(dx, dy); else if (this.state === 'slide') this.#slide(dx, dy);
  }
  #sure(t) {
    if (this.state !== 'maybe') return; const o = this.first, p = this.f.get(o.id), far = hypot(p.x - o.x, p.y - o.y) > (this.mode === 'look' ? 2 : MOVE);
    if (!far && !(this.mode === 'brush' && t - o.t > WAIT)) return;
    if (this.mode === 'brush' || this.mode === 'thing' && this.act.grab(o.x, o.y)) { this.state = 'work'; this.act.begin(o.x, o.y, o.t); for (const k of this.kept) this.act.work(...k); } else { this.state = 'orbit'; this.#orbit(p.x - o.x, p.y - o.y); }
  }
  #up(id, cancelled = false) {
    if (!this.f.delete(id)) return;
    if (this.state === 'maybe') { if (!cancelled) this.act.tap(this.first.x, this.first.y); this.state = 'none'; } else if (this.state === 'work') { this.act.end(!cancelled); this.state = 'none'; }
    else if (this.f.size === 0) this.state = 'none'; else if (this.f.size >= 2) this.two = this.#pair();       // the finger left over after a pinch does nothing until it is lifted
  }
  #pair() { const [p, q] = [...this.f.values()]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.max(20, hypot(p.x - q.x, p.y - q.y)), a: Math.atan2(q.y - p.y, q.x - p.x) }; }
  #orbit(dx, dy) { this.yaw -= dx * 0.0065; this.pitch = clamp(this.pitch + dy * 0.005, 0.06, 1.54); }
  #slide(dx, dy) { const k = this.dist / this.canvas.clientHeight * 1.1, s = Math.sin(this.yaw), c = Math.cos(this.yaw), f = dy / Math.max(0.35, Math.sin(this.pitch)); this.x = clamp(this.x - (dx * c + f * s) * k, -HALF, HALF); this.z = clamp(this.z + (dx * s - f * c) * k, -HALF, HALF); }

  /** once per picture: a little glide, and never under the ground */
  frame(dt, place) {
    this.#sure(performance.now()); const k = 1 - Math.exp(-dt * 16), S = this.soft, C = this.camera; [this.yaw, this.pitch, this.dist, this.x, this.y, this.z].forEach((w, i) => { S[i] += (w - S[i]) * k; });
    const [yaw, pitch, dist, x, y, z] = S, d = dist * (C.aspect < 1 ? 1.22 : 1), h = place && place.world.ground ? place.height(x, z) : 0, p = Math.cos(pitch) * d;
    C.position.set(x + Math.sin(yaw) * p, h + y + Math.sin(pitch) * d, z + Math.cos(yaw) * p); if (place?.world.ground) C.position.y = Math.max(C.position.y, place.height(C.position.x, C.position.z) + 0.5); C.lookAt(x, h + y, z); C.updateMatrixWorld();
    const near = Math.max(0.1, dist * 0.02); if (Math.abs(near / C.near - 1) > 0.1) { C.near = near; C.updateProjectionMatrix(); }      // from far off a later start keeps flat things that lie on each other from flickering
    this.at = { x, y: h, z };
  }
  // ── what is under a finger? x, y in pixels of the canvas ──
  /** the spot on the ground → { x, y, z } or null */
  ground(x, y, place) {
    const C = this.camera; a.set(x / this.canvas.clientWidth * 2 - 1, 1 - y / this.canvas.clientHeight * 2, 0.5).unproject(C).sub(C.position).normalize(); let t = 0, step = 0.4;
    for (let i = 0; i < 400; i++) { b.copy(C.position).addScaledVector(a, t += step); const under = b.y - place.height(b.x, b.z); if (under < 0) { if (step < 0.005) break; t -= step; step /= 4; } if (t > 120) return null; }
    return Math.abs(b.x) <= HALF && Math.abs(b.z) <= HALF ? { x: b.x, y: b.y, z: b.z } : null;
  }
  /** the thing nearest to the finger, within `reach` pixels → thing or null */
  thing(x, y, place, reach = 30, ok = () => true) {
    let best = reach, out = null; const w = this.canvas.clientWidth, h = this.canvas.clientHeight, fwd = this.camera.getWorldDirection(new Vector3());
    for (const o of place.things) { if (!ok(o) || Math.abs(o.x) > HALF || Math.abs(o.z) > HALF) continue; a.set(o.x, o.top + 0.3 * (o.s?.[1] ?? 1) * o.size, o.z); if (b.copy(a).sub(this.camera.position).dot(fwd) < 0) continue; a.project(this.camera); const d = hypot((a.x + 1) / 2 * w - x, (1 - a.y) / 2 * h - y) + b.length() * 0.05; if (d < best) { best = d; out = o; } }
    return out;
  }
}
