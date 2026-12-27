// ─────────────────────────────────────────────────────────────────────────────
// input.js — keyboard + mouse and touch, boiled down to one small object.
// ─────────────────────────────────────────────────────────────────────────────
// A thumb never holds still. Handed on as it is, every little shake makes him steer: he weaves, twists his hips and loses speed.
// So small changes of direction come through slowly and real turns at once. The same goes for how far the stick is pushed.
export class SteadyHand {
  constructor() { this.heading = 0; this.speed = 0; this.meant = false; }
  // wanted heading (rad) and speed (m/s) → the ones to follow
  follow(heading, speed, dt) {
    if (speed < 0.05) { this.speed = 0; return this; }
    if (this.speed < 0.05) { this.heading = heading; this.speed = speed; return this; }        // setting off: straight to it
    const e = Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading)), a = Math.abs(e);
    if (a > 0.3) this.meant = true; else if (a < 0.03) this.meant = false;      // beyond 17° it is meant, and goes through at once to the end
    this.heading += e * (1 - Math.exp(-dt * (this.meant ? 45 : 2 + 12 * a / 0.3)));
    const d = speed - this.speed, real = Math.min(1, Math.max(0, (Math.abs(d) - 0.4) / 0.3));
    this.speed += d * (1 - Math.exp(-dt * (3 + 57 * real)));
    return this;
  }
}

// A button that works while another finger holds the stick. A phone only makes a "click" out of a single finger, so go by the finger coming down.
// (a click without a finger, detail 0, comes from the keyboard)
export function press(b, down, up) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); down(e); });
  for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => up?.());
  b.addEventListener('click', (e) => { if (e.detail === 0) { down(e); up?.(); } });
}

export class Input {
  constructor(el, ui) {
    this.keys = new Set(); this.stick = { x: 0, y: 0, on: false, id: null }; this.look = { x: 0, y: 0 };
    this.jump = false; this.crouch = false; this.aim = false; this.fire = false; this.shove = false; this.act = null;     // act: number of the action in the list
    this.touch = matchMedia('(pointer: coarse)').matches; this.pushTime = 0; this.wheel = 0;
    this.#keyboard(); this.#pointer(el); this.#pads(ui);
  }

  #keyboard() {
    const used = /^(Key[WASDCGXTRF]|Arrow|Shift|Space|Control|Digit)/;
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input,button,select,textarea') && e.code !== 'KeyW') { if (/^(Space|Enter|Tab|Arrow)/.test(e.code)) return; }
      if (e.metaKey || e.ctrlKey && e.code !== 'ControlLeft') return;
      if (used.test(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.jump = true;
      if (e.code === 'KeyC') this.crouch = !this.crouch;
      if (e.code === 'KeyF') this.aim = !this.aim;
      if (e.code === 'KeyG') this.shove = true;
      if (/^Digit[1-9]$/.test(e.code)) this.act = +e.code[5] - 1;
      this.onKey?.(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fire = false; });
  }

  // drag to look; mouse: left = fire while aiming, right (held) = aim
  #pointer(el) {
    const drag = new Map();
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') { if (e.button === 2) { this.aim = true; this.held = true; } else if (e.button === 0 && this.aim) this.fire = true; }
      drag.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    });
    el.addEventListener('pointermove', (e) => {
      const p = drag.get(e.pointerId); if (!p) return;
      const s = e.pointerType === 'touch' ? 1.35 : 1;
      this.look.x += (e.clientX - p[0]) * s; this.look.y += (e.clientY - p[1]) * s; p[0] = e.clientX; p[1] = e.clientY;
    });
    const up = (e) => { drag.delete(e.pointerId); if (e.pointerType === 'mouse') { if (e.button === 2 && this.held) { this.aim = false; this.held = false; } if (e.button === 0) this.fire = false; } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { this.wheel += e.deltaY; e.preventDefault(); }, { passive: false });
  }

  #pads(ui) {
    const { stick, knob } = ui, S = this.stick, R = 52;
    const move = (e) => {
      const b = stick.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / R, y = (e.clientY - b.top - b.height / 2) / R;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      S.x = x; S.y = y; knob.style.transform = `translate(${x * R}px,${y * R}px)`;
    };
    stick.addEventListener('pointerdown', (e) => { S.on = true; S.id = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } move(e); e.preventDefault(); });
    stick.addEventListener('pointermove', (e) => { if (S.on && e.pointerId === S.id) move(e); });
    const end = (e) => { if (e.pointerId !== S.id) return; S.on = false; S.x = S.y = 0; knob.style.transform = ''; };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
    press(ui.jump, () => { this.jump = true; }); press(ui.crouch, () => { this.crouch = !this.crouch; }); press(ui.aim, () => { this.aim = !this.aim; });
    press(ui.fire, () => { this.fire = true; }, () => { this.fire = false; }); press(ui.shove, () => { this.shove = true; });
  }

  // → wanted speed (m/s) and direction in camera space. Stick: up to 0.6 of the way he walks, beyond that he runs, and held at the rim it becomes a sprint.
  // With Crouch on the first part is a sneak, the slower the less you push, and all beyond it means "quietly" (QUIET in config.js)
  read(dt) {
    const K = this.keys, S = this.stick;
    let x = (K.has('KeyD') || K.has('ArrowRight')) - (K.has('KeyA') || K.has('ArrowLeft')), y = (K.has('KeyS') || K.has('ArrowDown')) - (K.has('KeyW') || K.has('ArrowUp'));
    let speed = 0;
    if (x || y) { const l = Math.hypot(x, y); x /= l; y /= l; speed = K.has('ShiftLeft') || K.has('ShiftRight') ? 3.3 : this.crouch ? 0.65 : 1.35; }
    else if (S.on) { const l = Math.hypot(S.x, S.y); if (l > 0.12) { x = S.x / l; y = S.y / l; speed = l < 0.62 ? this.crouch ? 0.25 + l * 1.1 : 0.4 + l * 1.6 : 2.6 + Math.min(1, (l - 0.62) / 0.3) * 0.7; } }
    this.pushTime = speed > 3.29 ? this.pushTime + dt : 0;
    if (this.pushTime > 1.4) speed = 4.8;
    return { x, y, speed };
  }
}
