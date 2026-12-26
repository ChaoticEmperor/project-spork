// ─────────────────────────────────────────────────────────────────────────────
// looks-2.js — more materials and more seen shapes for the new look. Made for harbour, house, roofs, site and metro; any place may use them.
//
// MORE    new materials. stuff.js adds them to its list. With `glsl` a material gets its own picture (about 1.6 MB at Phone); with `from` it borrows the picture of
//         another one at another size and gloss, which costs nothing but three numbers.
// shapes  functions (b, …) for a kind's `real.make`: b is the Shape of shape.js. None of them makes a collider.
// ─────────────────────────────────────────────────────────────────────────────
const { sin, cos, PI, hypot, atan2, acos, max, min, round, abs } = Math, TAU = 2 * PI;

export const MORE = {
  // steel that has been painted and then stood outside for ten years: run-off in streaks, chips, scratches. Streaks run downwards on every upright side
  weathered: { size: 2.6, bump: 0.6, rough: [0.38, 0.7], wear: 0.8, deep: 0.004, glsl: `
    float a = fbm(uv, ivec2(2, 3), 5, 6), s = fbm(uv, ivec2(34, 2), 4, 12), s2 = fbm(uv, ivec2(9, 1), 4, 31), run = smoothstep(0.02, 0.5, s + 0.5 * s2), chip = smoothstep(0.37, 0.45, fbm(uv, ivec2(22, 17), 5, 21) + 0.5 * smoothstep(-0.1, 0.5, fbm(uv, ivec2(3), 3, 50)) - 0.06), fine = strokes(uv, ivec2(23, 3), 2, 60, 0.05).x;
    h = 0.62 + 0.06 * a + 0.02 * bumps(uv * 90.0, ivec2(90), 3) - 0.09 * chip - 0.02 * fine; c = vec3(1.04) * (1.0 + 0.2 * a) * mix(vec3(1.0), vec3(0.66, 0.6, 0.55), 0.75 * run) * (1.0 - 0.05 * fine); float deep = smoothstep(0.42, 0.56, fbm(uv, ivec2(22, 17), 5, 21) + 0.5 * smoothstep(-0.1, 0.5, fbm(uv, ivec2(3), 3, 50)) - 0.06); c = mix(c, mix(vec3(1.32, 1.24, 1.16), vec3(0.4, 0.29, 0.23) * (0.8 + 0.9 * abs(s)), deep), 0.8 * chip);      // the rim of a chip is the bleached coat below, lighter than the paint and of its kind; rust only where it goes deep` },
  // sheet metal in waves of 7.5 cm, standing up
  corrugated: { size: 1.2, bump: 1, rough: [0.35, 0.65], wear: 0.5, deep: 0.016, glsl: `
    float w = 0.5 + 0.5 * sin(uv.x * 6.2832 * 16.0), a = fbm(uv, ivec2(2, 3), 5, 6), run = smoothstep(0.0, 0.5, fbm(uv, ivec2(24, 2), 4, 12)); h = 0.15 + 0.7 * w; c = vec3(0.86 + 0.2 * w) * (1.0 + 0.22 * a) * mix(vec3(1.0), vec3(0.72, 0.66, 0.6), 0.6 * run);` },
  // glazed wall tiles, 20 × 10 cm, each one set a hair crooked, so each shines a little differently
  glazed: { size: 1.2, bump: 1, rough: [0.1, 0.34], wear: 0.25, deep: 0.0055, glsl: `
    vec2 p = uv * vec2(6.0, 12.0); float row = floor(p.y); p.x += 0.5 * mod(row, 2.0); ivec2 b = wrap(ivec2(floor(p)), ivec2(6, 12)); vec2 f = fract(p), m = min(f, 1.0 - f) * vec2(0.2, 0.1); float e = smoothstep(0.0012, 0.0042, min(m.x, m.y)), r = rnd(b, 5), a = fbm(uv, ivec2(3), 5, 4), g = fbm(uv, ivec2(12), 3, 9);
    h = mix(0.12 + 0.1 * g, 0.72 + 0.16 * (f.x - 0.5) * (rnd(b, 6) - 0.5) + 0.16 * (f.y - 0.5) * (rnd(b, 7) - 0.5) + 0.02 * g, e); c = mix(vec3(0.5, 0.46, 0.4) * (1.0 + 0.5 * a), vec3(1.0) * (0.93 + 0.13 * r) * (1.0 + 0.1 * a), e); if (r > 0.965) c *= 0.72;` },
  flagstones: { from: 'rock', size: 2.2, bump: 1, rough: [0.55, 0.92], wear: 2 },                                            // wear over 1: each slab is laid from one, two or three stones (shade.js, SPLIT)
  floorboards: { from: 'boards', size: 0.84, bump: 0.35, rough: [0.26, 0.5], grain: true, wear: 0.15, vary: 0.75 },        // 14 cm wide, varnished
  smalltiles: { from: 'tiles', size: 0.6, bump: 0.8, rough: [0.12, 0.36], wear: 0.1 },                                      // 20 × 20 cm, glazed: bath and kitchen
  terrazzo: { from: 'asphalt', size: 0.5, bump: 0.05, rough: [0.2, 0.42], vary: 0.45, wear: 0.1 },                          // polished stone chips in cement: floors that thousands walk on
  oldconcrete: { from: 'asphalt', size: 2.3, bump: 0.7, rough: [0.68, 0.95], vary: 0.6 },                                  // yards and quays: worn until the stones show
  finegravel: { from: 'gravel', size: 0.62, bump: 0.7, rough: [0.7, 0.98], vary: 0.75 },                                     // garden path, railway ballast is 'gravel' itself
  wallpaint: { from: 'plaster', size: 3.4, bump: 0.22, rough: [0.7, 0.92], wear: 0.08, vary: 0.45 },                         // an indoor wall
  canvas: { from: 'snow', size: 1.7, bump: 0.12, rough: [0.72, 0.95], wear: 0.55, vary: 0.75 },                              // waxed cloth of stalls and parasols: stains, no threads (threads shimmer from afar)
  // snow in a busy street: trodden into lumps, grey, melting. In its holes the wet road shows
  slush: { size: 2.2, bump: 1, rough: [0.4, 0.9], wear: 0, deep: 0.09, glsl: `
    vec2 q = uv + 0.05 * vec2(fbm(uv, ivec2(5), 3, 1), fbm(uv, ivec2(5), 3, 6)); float a = fbm(uv, ivec2(3), 5, 4), b = fbm(q, ivec2(9), 4, 12), g = rnd(ivec2(uv * 384.0), 3); vec4 k2 = cells(q * 24.0 + 1.4 * b, ivec2(24), 15, 1.0); float lump = abs(fbm(q, ivec2(7), 4, 33)), tread = smoothstep(0.05, 0.3, fbm(q, ivec2(6), 4, 51)), hole = smoothstep(0.02, 0.2, a + 0.5 * b - 0.02);
    h = clamp(0.5 + 0.22 * a + 0.16 * b + 0.5 * lump - 0.14 * tread + 0.16 * (0.5 - k2.x) - 0.5 * hole, 0.0, 1.0); c = mix(vec3(0.62, 0.64, 0.68), vec3(1.12, 1.12, 1.11), smoothstep(0.3, 0.75, h)) * (0.92 + 0.14 * g); c = mix(c, vec3(0.17, 0.16, 0.155) * (0.8 + 0.5 * g), smoothstep(0.35, 0.75, hole)); c *= mix(vec3(1.0), vec3(0.72, 0.7, 0.67), tread);` },
  // a street that thousands have driven on, after hours of rain: fine grit, patches of tar, a few hair cracks that are only dark, not carved (market.js)
  wetstreet: { size: 1.9, bump: 0.3, rough: [0.66, 0.92], deep: 0.0022, glsl: `
    float w = fbm(uv, ivec2(3), 5, 7), m = fbm(uv, ivec2(11), 4, 27), g = rnd(ivec2(uv * 384.0), 5), g2 = bumps(uv * 170.0, ivec2(170), 9); vec4 st = cells(uv * 150.0, ivec2(150), 5, 1.0), k = cells((uv + 0.11 * w + 0.02 * m) * 2.0, ivec2(2), 21, 1.0); float stone = clamp(1.0 - 2.2 * st.x, 0.0, 1.0) * step(0.55, st.z), cr = 1.0 - (1.0 - smoothstep(0.0, 0.006, k.y - k.x)) * smoothstep(0.0, 0.16, w);
    h = 0.46 + 0.16 * w + 0.07 * m + 0.05 * (g - 0.5) + 0.05 * g2 + 0.09 * stone; c = vec3(1.0) * (0.9 + 0.13 * g + 0.1 * g2) * mix(vec3(1.0), vec3(1.2, 1.18, 1.14) * (0.85 + 0.3 * st.z), stone) * (1.0 + 0.3 * w + 0.16 * m) * mix(0.55, 1.0, cr); c *= mix(1.0, 0.8, smoothstep(0.08, 0.13, fbm(uv, ivec2(2), 4, 61)));` },
};

// ── small helpers ────────────────────────────────────────────────────────────
/** a square bar from A to B */
export const bar = (b, A, B, w, colour, o = {}) => { const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], l = hypot(x, y, z); return b.box(w, l, o.flat ?? w, colour, { at: A, turn: atan2(x, z), lean: [acos(max(-1, min(1, y / l))), 0], ...o }); };
/** a round tube through points */
export const pipe = (b, points, r, colour, o = {}) => b.limb(points, r, r, colour, { sides: r > 0.06 ? 10 : r > 0.025 ? 7 : 5, stuff: 'steel', ...o });
const quad = (T, A, B, D, E) => T.push(...A, ...B, ...D, ...A, ...D, ...E);

// Letters drawn with straight strokes on a grid of 4 × 6, like a stencil. Two triangles per stroke
const FONT = { A: '00 04 16 36 44 40/03 43', B: '00 06 36 45 44 33 03/33 42 41 30 00', C: '45 36 16 05 01 10 30 41', D: '00 06 26 44 42 20 00', E: '46 06 00 40/03 33', F: '46 06 00/03 33', G: '45 36 16 05 01 10 30 41 43 23', H: '00 06/40 46/03 43', I: '20 26', J: '46 41 30 10 01', K: '00 06/46 03 40', L: '06 00 40', M: '00 06 23 46 40', N: '00 06 40 46', O: '10 01 05 16 36 45 41 30 10', P: '00 06 36 45 44 33 03', Q: '10 01 05 16 36 45 41 30 10/22 40', R: '00 06 36 45 44 33 03/23 40', S: '01 10 30 41 42 33 13 04 05 16 36 45', T: '06 46/26 20', U: '06 01 10 30 41 46', V: '06 20 46', W: '06 10 23 30 46', X: '00 46/06 40', Y: '06 23 46/23 20', Z: '06 46 00 40',
  0: '10 01 05 16 36 45 41 30 10', 1: '15 26 20/10 30', 2: '05 16 36 45 44 00 40', 3: '05 16 36 45 44 33 42 41 30 10 01/13 33', 4: '30 36 02 42', 5: '46 06 03 33 42 41 30 10 01', 6: '45 36 16 05 01 10 30 41 42 33 03', 7: '06 46 10', 8: '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33', 9: '01 10 30 41 45 36 16 05 04 13 43', '-': '13 33' };
/** words painted on something: h metres high, looks at +z of its own direction, its middle at `at` */
export function letters(b, text, h, colour, o = {}) {
  const u = h / 6, t = h * (o.bold ?? 0.15) / 2, T = [], wide = (c) => (c === 'I' ? 2.6 : 5.6); let x0 = -([...text].reduce((a, c) => a + wide(c), 0) - 1.6) / 2;
  for (const ch of text) { const off = ch === 'I' ? x0 - 1.5 : x0; x0 += wide(ch); for (const line of (FONT[ch] ?? '').split('/')) {
    const P = line.split(' ').filter(Boolean).map((s) => [(+s[0] + off) * u, (+s[1] - 3) * u]), n = P.length, ring = n > 3 && P[0][0] === P[n - 1][0] && P[0][1] === P[n - 1][1], way = (k) => atan2(P[k][1] - P[k - 1][1], P[k][0] - P[k - 1][0]);
    const more = (k) => { if (!ring && (k === 0 || k === n - 1)) return 1; const a = abs(way(k === n - 1 ? 1 : k + 1) - way(k || n - 1)) % TAU, w = a > PI ? TAU - a : a; return min(1, Math.tan(min(w, 2) / 2)); };      // how far a stroke has to reach past its end, so that the outer corner closes and nothing sticks out
    for (let k = 1; k < n; k++) { const [x, y] = P[k - 1], [X, Y] = P[k], a = way(k), c = cos(a) * t, e = sin(a) * t, p = more(k - 1), q = more(k); quad(T, [x - c * p + e, y - e * p - c, 0], [X + c * q + e, Y + e * q - c, 0], [X + c * q - e, Y + e * q + c, 0], [x - c * p - e, y - e * p + c, 0]); }
  } }
  const { bold, ...rest } = o; return b.tris(T, colour, { stuff: 'metal', ...rest });
}
/** rust that has run down from an edge or a bolt: thin streaks, w × h metres, looks at +z, starts at `at`. k: first number of the dice it uses */
export function rust(b, d, k, w, h, o = {}) {
  const T = []; for (let i = 0; i < 9; i++) { const x = w * (d(k + 20 + i) - 0.5), q = 0.004 + 0.014 * d(k + 30 + i); T.push(x - q, 0, 0, x + q * 0.3, -h * (0.3 + 0.9 * d(k + 40 + i)), 0, x + q, 0, 0); } return b.tris(T, o.colour ?? '#5e4031', { stuff: 'rust', ...o });
}
/** a sheet folded into ribs (side of a container, fence). w wide, h high, looks at +z, stands on `at` */
export function ribs(b, w, h, colour, o = {}) {
  const n = round(w / (o.pitch ?? 0.278)), p = w / n, e = o.deep ?? 0.036, T = [], x0 = -w / 2; for (let i = 0; i < n; i++) { const X = (f) => x0 + (i + f) * p, S = [[X(0), 0], [X(0.26), 0], [X(0.5), -e], [X(0.76), -e], [X(1), 0]]; for (let k = 0; k < 4; k++) { const [a, z] = S[k], [c, y] = S[k + 1]; quad(T, [a, 0, z], [c, 0, y], [c, h, y], [a, h, z]); } }
  const { pitch, deep, ...rest } = o; return b.tris(T, colour, { angle: 0.3, ...rest });
}
/** a wheel, its axle along x (or turn it) */
export function wheel(b, r, w, o = {}) {
  const at = o.at ?? [0, r, 0], q = { ...o, at, lean: [0, PI / 2] }; b.lathe([[r * 0.58, -w * 0.42], [r * 0.9, -w / 2], [r, -w * 0.32], [r, w * 0.32], [r * 0.9, w / 2], [r * 0.58, w * 0.42]], '#1b1b1c', { ...q, sides: 16, stuff: 'plastic' }); return b.lathe([[0, -w * 0.3], [r * 0.2, -w * 0.36], [r * 0.3, -w * 0.22], [r * 0.6, -w * 0.44], [r * 0.6, w * 0.44], [r * 0.3, w * 0.22], [r * 0.2, w * 0.36], [0, w * 0.3]], o.hub ?? '#8b8a86', { ...q, sides: 12, stuff: 'metal' });
}
/** a steel drum of 200 litres: 0.57 m wide, 0.86 high */
export function drum(b, colour = 'tint', r = 0.285, h = 0.86, stuff = 'weathered') { return b.lathe([[r * 0.93, 0], [r, 0.012], [r, 0.03], [r * 0.955, 0.045], [r * 0.955, h * 0.31], [r, h * 0.33], [r * 0.955, h * 0.35], [r * 0.955, h * 0.64], [r, h * 0.66], [r * 0.955, h * 0.68], [r * 0.955, h - 0.04], [r, h - 0.025], [r, h], [r * 0.93, h], [r * 0.92, h - 0.022], [0, h - 0.022]], colour, { sides: 11, stuff }).post(0.035, 0.035, 0.015, '#77756f', { at: [r * 0.6, h - 0.022, 0], sides: 6 }); }
/** a wooden pallet, w × 0.13 × d */
export function pallet(b, d, { w = 1.15, l = 1, y = 0, k = 0, colour = '#8d7758' } = {}) { for (const x of [-1, 0, 1]) { for (const z of [-1, 0, 1]) b.box(0.13, 0.075, 0.1, colour, { at: [x * (w / 2 - 0.065), y + 0.02, z * (l / 2 - 0.05)], stuff: 'wood' }); b.box(0.12, 0.02, l, colour, { at: [x * (w / 2 - 0.065), y, 0], stuff: 'wood' }); } for (let i = 0; i < 7; i++) b.box(w, 0.022, l / 7 - 0.025 - 0.03 * d(k + i), i % 3 ? colour : '#9c8767', { at: [0.012 * (d(k + 9 + i) - 0.5), y + 0.095, -l / 2 + (i + 0.5) * l / 7], stuff: 'wood' }); return b; }
/** a rope lying in a coil */
export function coil(b, r = 0.34, turns = 4, thick = 0.032, colour = '#a08f6d') { const P = []; for (let i = 0; i <= turns * 14; i++) { const t = i / 14, a = t * TAU; P.push([sin(a) * (r - 0.035 * (t % 2)), thick + thick * 1.55 * t, cos(a) * (r - 0.035 * (t % 2))]); } return b.limb([...P, [r * 1.5, thick, r * 0.6], [r * 1.7, thick, r * 1.1]], thick, thick, colour, { sides: 6, stuff: 'straw' }); }
/** a small block that is only seen from the front, and from above and below or from both sides: 6 triangles instead of 12. at: middle of its back, looks at +z */
export function lump(b, w, h, d, colour, o = {}) { const x = w / 2, T = []; quad(T, [-x, 0, d], [x, 0, d], [x, h, d], [-x, h, d]); if (w >= h) { quad(T, [-x, h, d], [x, h, d], [x, h, 0], [-x, h, 0]); quad(T, [-x, 0, 0], [x, 0, 0], [x, 0, d], [-x, 0, d]); } else { quad(T, [x, 0, d], [x, 0, 0], [x, h, 0], [x, h, d]); quad(T, [-x, 0, 0], [-x, 0, d], [-x, h, d], [-x, h, 0]); } return b.tris(T, colour, o); }
/** a freight container 6 × 2.5 × 2.4 m, doors at +x. word: big name on its sides, code: its number */
export function container(b, d, { y = 0, word = '', code = '', colour = 'tint' } = {}) {
  const L = 6, H = 2.5, W = 2.4, o = { stuff: 'weathered' }, X = L / 2, Z = W / 2;
  for (const s of [-1, 1]) {
    const t = s > 0 ? 0 : PI; ribs(b, L - 0.26, H - 0.3, colour, { ...o, pitch: 0.34, at: [0, y + 0.16, s * (Z - 0.012)], turn: t }); b.box(L - 0.2, 0.17, 0.1, colour, { ...o, at: [0, y, s * (Z - 0.05)] }).box(L - 0.2, 0.13, 0.09, colour, { ...o, at: [0, y + H - 0.15, s * (Z - 0.045)] });
    for (const x of [-1, 1]) { b.box(0.15, H - 0.1, 0.13, colour, { ...o, at: [x * (X - 0.075), y + 0.05, s * (Z - 0.065)] }); for (const q of [0, H - 0.12]) { const T = [], k = Z + 0.006, r = X + 0.006, a = X - 0.185, c = Z - 0.165, A = (P) => { quad(T, ...(x * s > 0 ? P : [P[1], P[0], P[3], P[2]]).map(([u, v, w]) => [x * u, y + v, s * w])); }; A([[a, q, k], [r, q, k], [r, q + 0.12, k], [a, q + 0.12, k]]); A([[r, q, k], [r, q, c], [r, q + 0.12, c], [r, q + 0.12, k]]); A([[a, q + 0.121, k], [r, q + 0.121, k], [r, q + 0.121, c], [a, q + 0.121, c]]); b.tris(T, colour, { ...o, shade: 0.75 }); T.length = 0; A([[X - 0.13, q + 0.035, k + 0.002], [X - 0.05, q + 0.035, k + 0.002], [X - 0.05, q + 0.085, k + 0.002], [X - 0.13, q + 0.085, k + 0.002]]); b.tris(T, '#0d0d0e', o); } }
    const at = (x, h) => [x * s, y + h, s * (Z + 0.001)]; if (word) letters(b, word, 0.62, '#c3c1b8', { at: at(0, 1.5), turn: t, bold: 0.2 }); if (code && s < 0) letters(b, code, 0.115, '#c9c7be', { at: at(X - 0.95, 2.18), turn: t });
  }
  ribs(b, W - 0.24, H - 0.3, colour, { ...o, at: [-X + 0.012, y + 0.16, 0], turn: -PI / 2 }); for (const q of [0, H - 0.14]) for (const x of [-1, 1]) b.box(0.1, 0.14, W - 0.2, colour, { ...o, at: [x * (X - 0.05), y + q, 0] });
  // the doors: two leaves, four rods with their handles, hinges
  for (const s of [-1, 1]) { b.box(0.04, H - 0.32, 1.02, colour, { ...o, at: [X - 0.04, y + 0.16, s * 0.52] }); for (let i = 0; i < 3; i++) lump(lump(b, 0.86, 0.05, 0.015, colour, { ...o, at: [X - 0.02, y + 0.5 + i * 0.7, s * 0.52], turn: PI / 2 }), 0.05, 0.11, 0.05, '#4b4a47', { at: [X - 0.045, y + 0.35 + i * 0.8, s * 1.06], turn: PI / 2, stuff: 'metal' });
    for (const z of [0.24, 0.74]) { b.post(0.017, 0.017, H - 0.24, '#8f8f8a', { at: [X + 0.03, y + 0.1, s * z], sides: 4, stuff: 'steel' }); lump(b, 0.42, 0.028, 0.03, '#8f8f8a', { at: [X + 0.035, y + (z > 0.5 ? 1.0 : 1.12), s * (z - 0.16)], turn: PI / 2, stuff: 'steel' }); for (const h of [0.2, 1.9]) lump(b, 0.07, 0.07, 0.05, '#5a5955', { at: [X - 0.01, y + h, s * z], turn: PI / 2, stuff: 'steel' }); } }
  if (code) letters(b, code, 0.1, '#c9c7be', { at: [X + 0.001, y + 2.22, -0.5], turn: PI / 2 });
  // the roof, folded across, a little below its rails
  const T = [], n = 11, p = (L - 0.2) / n; for (let i = 0; i < n; i++) { const S = [[0, 0], [0.42, 0], [0.5, -0.02], [0.92, -0.02], [1, 0]].map(([f, e]) => [-X + 0.1 + (i + f) * p, y + H - 0.02 + e]); for (let k = 0; k < 4; k++) quad(T, [S[k][0], S[k][1], Z - 0.05], [S[k + 1][0], S[k + 1][1], Z - 0.05], [S[k + 1][0], S[k + 1][1], 0.05 - Z], [S[k][0], S[k][1], 0.05 - Z]); } return b.tris(T, colour, { ...o, angle: 0.15 });
}
/** a soft thing: cushion, mattress, bathtub, suitcase, bonnet. w × h × d with corners of radius r; puff: how far its top bulges */
export function soft(b, w, h, d, r, colour, o = {}) {
  const n = o.fine ?? 3, ring = (inset, y) => { const P = []; for (let c = 0; c < 4; c++) for (let i = 0; i <= n; i++) { const a = (c + i / n) * PI / 2, q = max(0.001, r - inset), sx = [1, -1, -1, 1][c], sz = [1, 1, -1, -1][c]; P.push([sx * (w / 2 - r) + q * cos(a), y, sz * (d / 2 - r) + q * sin(a)]); } return P; }, e = min(r, h / 2) * (o.edge ?? 1), R = [];
  for (let i = 0; i <= 2; i++) { const a = i / 2 * PI / 2; R.push(ring(e * (1 - sin(a)), e * (1 - cos(a)))); } for (let i = 0; i <= 2; i++) { const a = i / 2 * PI / 2; R.push(ring(e * (1 - cos(a)), h - e + e * sin(a))); }
  const T = [], N = R[0].length, puff = o.puff ?? 0; for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; quad(T, R[k][i], R[k + 1][i], R[k + 1][j], R[k][j]); } const L = R[R.length - 1], F = R[0]; for (let i = 0; i < N; i++) { const j = (i + 1) % N, m = (p) => [p[0] * 0.55, h + puff * 0.8, p[2] * 0.55]; if (puff) { quad(T, L[i], m(L[i]), m(L[j]), L[j]); T.push(...m(L[i]), 0, h + puff, 0, ...m(L[j])); } else T.push(...L[i], 0, h, 0, ...L[j]); T.push(...F[j], 0, 0, 0, ...F[i]); }
  const { fine, puff: _, edge, ...rest } = o; return b.tris(T, colour, { angle: 1.1, ...rest });
}
/** an open bowl with a rounded-off square plan: tub, basin. The rim is 5 cm wide */
export function basin(b, w, h, d, r, deep, colour, o = {}) {
  const n = 4, ring = (k, y) => { const P = []; for (let c = 0; c < 4; c++) for (let i = 0; i <= n; i++) { const a = (c + i / n) * PI / 2, sx = [1, -1, -1, 1][c], sz = [1, 1, -1, -1][c], q = max(0.02, r - k); P.push([sx * (w / 2 - k - q) + q * cos(a), y, sz * (d / 2 - k - q) + q * sin(a)]); } return P; }, R = [ring(0.1, 0), ring(0.05, h * 0.25), ring(0.015, h - 0.05), ring(0, h - 0.02), ring(0.01, h), ring(0.045, h), ring(0.06, h - 0.03), ring(0.1, h - deep + 0.1), ring(0.18, h - deep)], T = [], N = R[0].length;
  for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < N; i++) quad(T, R[k][i], R[k + 1][i], R[k + 1][(i + 1) % N], R[k][(i + 1) % N]); const L = R[R.length - 1]; for (let i = 0; i < N; i++) T.push(...L[i], 0, h - deep, 0, ...L[(i + 1) % N]); return b.tris(T, colour, { angle: 0.9, stuff: 'skin', ...o });
}
/** a flower pot with earth */
export const pot = (b, r, h, colour, o = {}) => b.lathe([[r * 0.68, 0], [r * 0.92, h * 0.8], [r, h * 0.82], [r, h], [r * 0.9, h], [r * 0.88, h * 0.9], [0, h * 0.9]], colour, { sides: 14, stuff: 'roof', ...o, stuff: o.stuff ?? 'plaster' }).post(r * 0.87, r * 0.87, 0.01, '#3b2e24', { at: [o.at?.[0] ?? 0, (o.at?.[1] ?? 0) + h * 0.9, o.at?.[2] ?? 0], sides: 10, stuff: 'soil' });
/** a block of flats seen from afar: w × h × depth, windows on its front (+z) and both sides, most of them dark. wall, stuff: what it is built of. lit: share of windows with a lamp */
export function flats(b, d, { w = 6, h = 15, depth = 5, wall = 'tint', stuff = 'brick', lit = 0.16, shine = 0.12, storey = 2.9, trim = '#8b8579', roof = '#4b4a48', gable = false, back = false } = {}) {
  const W = ['#ffd08c', '#ffe4bb', '#e8ab5e', '#cfd8d8'], dark = [], bars = [], z = depth / 2, wide = 1.05, tall = 1.5; b.box(w, h, depth, wall, { stuff }); if (gable) b.roof(w + 0.7, w * 0.42, depth + 0.7, gable, { at: [0, h - 0.02, 0], stuff: 'roof' }).box(0.6, 1.5, 0.5, '#7a5243', { at: [w * 0.22, h + w * 0.16, depth * 0.2], stuff: 'brick' }); else { b.box(w + 0.3, 0.3, depth + 0.3, trim, { at: [0, h - 0.35, 0], stuff: 'concrete' }).box(w - 0.4, 0.02, depth - 0.4, roof, { at: [0, h, 0], stuff: 'asphalt' }); for (const [x, q, a, c] of [[0, z, w, 0.2], [0, -z, w, 0.2], [w / 2, 0, 0.2, depth], [-w / 2, 0, 0.2, depth]]) b.box(a + (a > 1 ? 0.2 : 0), 0.45, c, wall, { at: [x, h, q], stuff });
  b.box(1.5, 1.7, 1.9, wall, { at: [w * 0.2, h, -0.6], stuff }).box(1.7, 0.12, 2.1, trim, { at: [w * 0.2, h + 1.7, -0.6], stuff: 'concrete' }); if (d(5) < 0.6) b.box(0.9, 0.7, 0.8, '#77776f', { at: [-w * 0.25, h, 0.4], stuff: 'metal' }); b.post(0.03, 0.02, 2.4, '#33312e', { at: [-w * 0.35, h, -0.9], sides: 4, stuff: 'metal' }); }
  const side = (n, put, k0) => { for (let r = 0, y = h - storey; y > 0.4; r++, y -= storey) for (let i = 0; i < n; i++) { const e = k0 + r * 24 + i, x = (i + 0.5 - n / 2), P = (a, c, o) => put(x, a, y + c, o), q = [P(-wide / 2, 0, 0.012), P(wide / 2, 0, 0.012), P(wide / 2, tall, 0.012), P(-wide / 2, tall, 0.012)]; if (d(e) < lit) b.tris([q[0], q[1], q[2], q[0], q[2], q[3]].flat(), W[Math.floor(4 * d(e + 700))], { glow: shine + 0.4 * d(e + 1400) ** 2 }); else quad(dark, ...q); quad(bars, P(-wide / 2 - 0.1, -0.16, 0.05), P(wide / 2 + 0.1, -0.16, 0.05), P(wide / 2 + 0.1, 0, 0.05), P(-wide / 2 - 0.1, 0, 0.05)); quad(bars, P(-wide / 2, tall * 0.48, 0.02), P(wide / 2, tall * 0.48, 0.02), P(wide / 2, tall * 0.53, 0.02), P(-wide / 2, tall * 0.53, 0.02)); quad(bars, P(-wide / 2 - 0.08, tall, 0.035), P(wide / 2 + 0.08, tall, 0.035), P(wide / 2 + 0.08, tall + 0.2, 0.035), P(-wide / 2 - 0.08, tall + 0.2, 0.035)); } };
  const n = max(2, round(w / 1.9)), m = max(2, round(depth / 2.2)); side(n, (x, a, y, o) => [x * w / n + a, y, z + o], 10); side(m, (x, a, y, o) => [w / 2 + o, y, -(x * depth / m + a)], 2010); side(m, (x, a, y, o) => [-w / 2 - o, y, x * depth / m + a], 4010); if (back) side(n, (x, a, y, o) => [-x * w / n - a, y, -z - o], 6010); b.tris(dark, '#1a2024', { stuff: 'plastic' }); return b.tris(bars, trim, { stuff: 'concrete' });
}
/** cloth hanging from a line, w × h, in folds. k: first number of the dice */
export function hanging(b, d, k, x, y, w, h, colour, o = {}) { const T = [], n = 8, m = 4, P = (i, j) => { const u = i / n - 0.5, v = j / m; return [x + u * w * (1 - 0.05 * v), y - v * h - 0.012 * abs(sin(u * PI * 3)) * v, 0.035 * (0.25 + v) * sin(u * 11 + 6 * d(k)) + 0.02 * v * sin(u * 23 + 6 * d(k + 1))]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const A = P(i, j), B = P(i + 1, j), D = P(i + 1, j + 1), E = P(i, j + 1); quad(T, E, D, B, A); quad(T, ...[A, B, D, E].map((p) => [p[0], p[1], p[2] - 0.004])); } return b.tris(T, colour, { stuff: 'cloth', angle: 1.2, sway: 0.45, swing: (_, q) => (y - q) / h, ...o }); }
/** a parasol of 8 panels that sag between their ribs. r wide, top at y */
export function parasol(b, r, y, h, colour, other = colour) { for (const e of [0, 1]) { const T = []; for (let i = e; i < 8; i += 2) { const P = (u, v) => { const a = (i + u) / 8 * TAU, sag = 0.05 * sin(u * PI) * v; return [r * v * sin(a) * (1 - sag), y + h * (1 - v ** 1.25) - sag * 0.6, r * v * cos(a) * (1 - sag)]; }; for (let j = 0; j < 4; j++) for (let q = 0; q < 3; q++) { const A = P(j / 4, q / 3), B = P((j + 1) / 4, q / 3), D = P((j + 1) / 4, (q + 1) / 3), E = P(j / 4, (q + 1) / 3); quad(T, A, E, D, B); quad(T, ...[A, B, D, E].map((p) => [p[0], p[1] - 0.006, p[2]])); } const F = [P(0, 1), P(0.5, 1), P(1, 1)]; for (let q = 0; q < 2; q++) { const [A, B] = [F[q], F[q + 1]], a = [A[0], A[1] - 0.1, A[2]], c = [B[0], B[1] - 0.1, B[2]]; quad(T, a, c, B, A); quad(T, c, a, A, B); } } b.tris(T, e ? other : colour, { stuff: 'cloth', angle: 0.5 }); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.limb([[0, y + h - 0.45, 0], [r * 0.5 * sin(a), y + h * (1 - 0.5 ** 1.25) - 0.02, r * 0.5 * cos(a)]], 0.007, 0.007, '#8f8d86', { sides: 3, stuff: 'steel' }); } return b; }
/** a body with the same cross-section all along z, from z0 to z1. profile: [[x, y], …] of its right half from below to the middle of the roof; paint(k): colour and stuff of the k-th strip → [colour, stuff] */
export function hull(b, profile, z0, z1, paint, o = {}) {
  const n = profile.length, full = [...profile, ...profile.slice(0, -1).reverse().map(([x, y]) => [-x, y])], groups = new Map(); for (let k = 0; k + 1 < full.length; k++) { const key = paint(k < n - 1 ? k : 2 * n - 3 - k).join('|'), T = groups.get(key) ?? groups.set(key, []).get(key), [x, y] = full[k], [X, Y] = full[k + 1]; quad(T, [x, y, z1], [x, y, z0], [X, Y, z0], [X, Y, z1]); }
  for (const [key, T] of groups) { const [colour, stuff] = key.split('|'); b.tris(T, colour, { stuff, angle: 0.75, ...o }); } return b;
}
