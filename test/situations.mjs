// Randomised situations, shared by the tuner and the replay tool. Same seed → same situation.
export const random = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const go = (i, v, h) => { i.heading = h; i.move.set(Math.sin(h) * v, 0, Math.cos(h) * v); };
const box = (x, y, z, w, h, d) => ({ p: [x, y, z], s: [w, h, d] });
// a player with a joystick: every second or two a new speed and direction
const joystick = (R, speeds, turn) => { let next = 0, h = 0, v = speeds[0]; return (t, b) => { if (t >= next) { next = t + 1 + 1.5 * R(); v = speeds[Math.floor(R() * speeds.length)]; h += (R() * 2 - 1) * (R() < 0.25 ? 3.1 : turn); } go(b.input, v, h); }; };
const shoves = (R, size, every) => { let next = 1.5 + R(); return (t, b) => { if (t >= next) { next = t + every * (0.8 + 0.4 * R()); const a = R() * 6.283, k = size * (0.7 + 0.3 * R()); b.push({ x: Math.sin(a) * k, y: 0, z: Math.cos(a) * k }); } }; };
const world = {
  stairs: (R) => { const z = 1.3 + R() * 0.5, r = 0.12 + R() * 0.05, d = 0.36 + R() * 0.06, n = 5, B = []; for (let i = 0; i < n; i++) B.push(box(0, r * (i + 1) / 2, z + (i + 0.5) * d, 4, r * (i + 1), d)); const top = r * n, zd = z + n * d; B.push(box(0, top / 2, zd + 0.7, 4, top, 1.4)); const L = 3.4, a = Math.asin(top / L); B.push({ p: [0, top / 2 - Math.cos(a) * 0.1, zd + 1.4 + Math.cos(a) * L / 2 - Math.sin(a) * 0.1], s: [4, 0.2, L], rx: a }); return B; },
  bars: (R) => { const B = []; let z = 1.4 + R() * 0.6; for (let i = 0; i < 6; i++) { const h = 0.08 + R() * 0.16; B.push(box(0, h / 2, z, 5, h, 0.14)); z += 1.0 + R() * 0.5; } return B; },
  tiles: (R) => { const B = []; for (let r = 0; r < 10; r++) for (let c = 0; c < 5; c++) { const h = 0.03 + R() * 0.13; B.push(box((c - 2) * 0.6, h / 2, 1.2 + r * 0.6, 0.6, h, 0.6)); } return B; },
  drop: (R) => [box(0, 0.2, 1.2, 5, 0.4, 6 + R())],
};
// [seconds, reference speed (or null), make(R) → { boxes, pos, act(t, brain) }]
export const SITUATIONS = {
  walk: [
    [6, null, (R) => { const p = shoves(R, 46, 1.7), j = joystick(R, [0, 0, 0.9], 1.2); return { act: (t, b) => { j(t, b); p(t, b); } }; }],
    [9, null, (R) => { const w = 0.9 + 0.45 * R(); return { boxes: world.stairs(R), act: (t, b) => go(b.input, w, 0) }; }],
    [9, null, (R) => ({ boxes: world.bars(R), act: (t, b) => go(b.input, 1.35, 0) })],
    [7, null, (R) => { const w = 0.9 + 0.45 * R(); return { boxes: world.tiles(R), act: (t, b) => go(b.input, w, 0) }; }],
    [8, null, (R) => { const j = joystick(R, [1.35, 1.35, 0.9, 0.5, 0], 1.3); return { act: j }; }],
    [8, null, (R) => { const j = joystick(R, [1.35, 1.35, 0], 1.6), p = shoves(R, 34, 2.2); return { act: (t, b) => { j(t, b); p(t, b); } }; }],
    [5, null, (R) => { const s = R() < 0.5 ? 1 : -1; return { act: (t, b) => go(b.input, 0, t < 0.4 ? 0 : t < 2.6 ? 2.9 * s : 0.2) }; }],
    [6, null, (R) => { const a = R() * 6.28; return { act: (t, b) => { b.input.strafe = true; b.input.heading = 0; b.input.move.set(Math.sin(a + (t > 3 ? 2.5 : 0)) * 0.85, 0, Math.cos(a + (t > 3 ? 2.5 : 0)) * 0.85); } }; }],
    [6, null, (R) => { const j = joystick(R, [1.35, 0.9, 0], 1.2); return { act: (t, b) => { j(t, b); b.input.crouch = t > 0.8 && t < 4.6; } }; }],
    [6, 1.35, () => ({ act: (t, b) => go(b.input, 1.35, 0) })], [6, 1.75, () => ({ act: (t, b) => go(b.input, 1.75, 0) })], [5, 0.6, () => ({ act: (t, b) => go(b.input, 0.6, 0) })],
  ],
  run: [
    [8, null, (R) => { const j = joystick(R, [3.3, 3.3, 4.8, 1.35], 1.5); return { act: j }; }],
    [8, null, (R) => { const j = joystick(R, [3.3, 4.8, 0], 1.0); return { act: j }; }],
    [7, null, (R) => { const s = R() < 0.5 ? 1 : -1, v = 2.8 + R() * 2; return { act: (t, b) => go(b.input, v, t < 2.6 ? 0 : 3.05 * s) }; }],
    [7, null, (R) => { const p = shoves(R, 30, 1.5); return { act: (t, b) => { go(b.input, 3.3, 0); if (t > 2) p(t, b); } }; }],
    [7, null, (R) => { const t1 = 2.4 + R() * 0.4, t2 = t1 + 1.8 + R() * 0.4; let n = 0; return { act: (t, b) => { go(b.input, 3.4, 0); if ((n === 0 && t > t1) || (n === 1 && t > t2)) { n++; b.input.jump = true; } } }; }],
    [6, null, (R) => ({ boxes: world.drop(R), pos: [0, 0.402, -1.2], act: (t, b) => go(b.input, 3.3, 0) })],
    [6, null, (R) => { const h = 0.6 + R() * 0.35, z = 5 + R() * 1.2; let done = false; return { boxes: [box(0, h / 2, z, 5, h, 0.34)], act: (t, b) => { go(b.input, 3.3, 0); if (!done && t > 1 && b.pelvis.p.z > z - 2.6) { done = true; b.input.jump = true; } } }; }],
    [6, null, (R) => { const h = 0.6 + R() * 0.35, z = 6 + R() * 1.2; let done = false; return { boxes: [box(0, h / 2, z, 5, h, 0.34)], act: (t, b) => { go(b.input, 4.8, 0); if (!done && t > 1 && b.pelvis.p.z > z - 3.2) { done = true; b.input.jump = true; } } }; }],
    [7, 3.3, () => ({ act: (t, b) => go(b.input, 3.3, 0) })], [8, 4.8, () => ({ act: (t, b) => go(b.input, 4.8, 0) })], [6, 2.5, () => ({ act: (t, b) => go(b.input, 2.5, 0) })],
    [8, null, (R) => { const w = 0.4 + R() * 0.4; return { act: (t, b) => go(b.input, 3.3, t < 2.4 ? 0 : (t - 2.4) * w) }; }],
    // the phone player's sprint: stick at the rim, 8 s flat out, then let go. Rocking that builds up slowly only shows here
    [13, null, (R) => { const t0 = R(); return { act: (t, b) => { t -= t0; go(b.input, t < 0 || t > 9.4 ? 0 : t < 1.4 ? 3.3 : 4.8, 0); } }; }],
  ],
};
export const rng = (seed, i) => random(seed * 101 + i * 7919);
