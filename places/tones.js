// ─────────────────────────────────────────────────────────────────────────────
// tones.js — single sounds as plain numbers: a footstep on snow, a drip, a bird. No audio engine in here, so it can be tested in Node.
// Each sound is worked out once, when it is first needed (about 1 ms), and then only played. That way a footstep costs four audio nodes and not twenty.
//
// Three building blocks:   ring   a tone that dies away (wood, metal, a drip)
//                          hiss   filtered noise that dies away (a shoe on sand)
//                          grains many tiny hisses one after the other (gravel, snow, leaves)
// ─────────────────────────────────────────────────────────────────────────────
import { NAMES } from './stuff.js';

export const RATE = 24000;                                    // numbers per second. Nothing here needs more than 12 kHz, and it halves the work and the memory
const { sin, cos, exp, tan, PI, min, max, abs, sqrt, round, floor } = Math, TAU = 2 * PI;

/** random numbers of its own, so that the same sound can be made again (tests) and no place ever notices */
export function luck(seed = 1) { let s = seed >>> 0 || 1; const f = () => { s = s + 0x6d2b79f5 >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.range = (a, b) => a + (b - a) * f(); return f; }

class Tape {
  constructor(len, r) { this.d = new Float32Array(round(len * RATE)); this.r = r; }
  /** o: at s · attack s · g strength · to: where the pitch ends · wob [times per s, share]: trembling pitch · over [2, 0.3, 3, 0.1]: overtones */
  ring(f, len, g, o = {}) {
    const { d } = this, { at = 0, attack = 0.001, to = f, wob, over = [], hold = 0 } = o, a = round(at * RATE), n = min(round(len * RATE), d.length - a); let p = 0;
    for (let i = 0; i < n; i++) { const t = i / RATE, k = t / len, e = min(1, t / attack) * exp(-5 * max(0, k - hold) / (1 - hold)) * min(1, (1 - k) * 12); p += TAU * f * (to / f) ** k * (1 + (wob ? wob[1] * sin(TAU * wob[0] * t) : 0)) / RATE; let y = sin(p); for (let j = 0; j < over.length; j += 2) y += over[j + 1] * sin(p * over[j]); d[a + i] += g * e * y; }
    return this;
  }
  /** type: 'low', 'band', 'high' · q: how narrow · to: where the filter ends */
  hiss(type, f, len, g, o = {}) {
    const { d, r } = this, { at = 0, attack = 0.002, q = 0.7, to = f } = o, a = round(at * RATE), n = min(round(len * RATE), d.length - a), k = 1 / q; let s1 = 0, s2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / RATE, u = t / len, w = tan(PI * min(0.45, f * (to / f) ** u / RATE)), c = 1 / (1 + w * (w + k)), x = 2 * r() - 1, v3 = x - s2, v1 = c * s1 + w * c * v3, v2 = s2 + w * c * s1 + w * w * c * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      d[a + i] += g * min(1, t / attack) * exp(-5 * u) * min(1, (1 - u) * 12) * (type === 'low' ? v2 : type === 'band' ? k * v1 : x - k * v1 - v2);
    }
    return this;
  }
  /** n tiny hisses within `span` seconds, more at its beginning */
  grains(n, span, f0, f1, len, g, o = {}) { const { r } = this; for (let i = 0; i < n; i++) { const u = r() ** (o.early ?? 1.5); this.hiss('band', r.range(f0, f1), len * r.range(0.6, 1.5), g * r.range(0.3, 1) * (1 - 0.6 * u), { at: (o.at ?? 0) + u * span, attack: 0.0006, q: 1.4 }); } return this; }
  /** loudest point = level, and no click at either end */
  done(level) { const { d } = this; let top = 1e-9; for (const x of d) top = max(top, abs(x)); for (let i = 0; i < d.length; i++) d[i] *= level / top * min(1, (d.length - 1 - i) / 100); return d; }
}

// ── steps: heel first, then the ball of the foot. The number at the end is how loud this ground is ──
export const STEPS = {
  stone: (t) => t.ring(190, 0.06, 0.3, { to: 110 }).ring(430, 0.035, 0.2).hiss('band', 1700, 0.05, 1, { q: 0.8 }).hiss('band', 2600, 0.035, 0.4, { at: 0.075, attack: 0.004 }).done(0.42),
  tile: (t) => t.ring(210, 0.045, 0.25, { to: 130 }).ring(920, 0.045, 0.16).hiss('band', 3100, 0.022, 1, { q: 1.2 }).hiss('band', 3500, 0.02, 0.45, { at: 0.07, attack: 0.002 }).done(0.4),
  grass: (t) => t.ring(92, 0.06, 0.22, { to: 60, attack: 0.004 }).hiss('band', 2500, 0.13, 0.55, { q: 0.5, attack: 0.012 }).grains(10, 0.13, 2800, 6200, 0.014, 0.5, { at: 0.01 }).done(0.26),
  leaves: (t) => t.ring(95, 0.06, 0.2, { to: 60, attack: 0.004 }).grains(30, 0.19, 2200, 7000, 0.011, 0.9).hiss('band', 3200, 0.14, 0.2, { attack: 0.01 }).done(0.34),
  soil: (t) => t.ring(130, 0.08, 0.3, { to: 75, attack: 0.003 }).hiss('low', 900, 0.1, 1.2, { attack: 0.004 }).grains(7, 0.1, 900, 2300, 0.012, 0.35).done(0.36),
  mud: (t) => t.ring(120, 0.08, 0.28, { to: 70, attack: 0.004 }).hiss('low', 700, 0.1, 0.8, { attack: 0.006 }).ring(260, 0.07, 0.25, { at: 0.06, to: 520, attack: 0.012 }).hiss('band', 1300, 0.07, 0.35, { at: 0.07, attack: 0.02, q: 2 }).done(0.36),
  sand: (t) => t.ring(85, 0.07, 0.18, { to: 55, attack: 0.006 }).hiss('band', 1500, 0.19, 0.7, { q: 0.6, attack: 0.022, to: 2300 }).grains(12, 0.15, 2500, 5000, 0.012, 0.2, { at: 0.02 }).done(0.26),
  snow: (t) => t.ring(100, 0.07, 0.25, { to: 65, attack: 0.005 }).grains(46, 0.2, 800, 2700, 0.013, 0.9, { early: 1 }).hiss('band', 1300, 0.17, 0.3, { attack: 0.015 }).ring(640, 0.06, 0.05, { at: 0.09, to: 470, attack: 0.02 }).done(0.38),
  ice: (t) => t.ring(170, 0.05, 0.25, { to: 110 }).ring(1850, 0.05, 0.14).hiss('band', 4100, 0.018, 0.9, { q: 1.6 }).hiss('band', 2900, 0.12, 0.3, { at: 0.04, attack: 0.035, to: 3900 }).done(0.36),
  wood: (t) => t.ring(188, 0.13, 0.8, { to: 170 }).ring(405, 0.08, 0.35).ring(690, 0.05, 0.18).hiss('band', 1300, 0.03, 0.4).ring(225, 0.07, 0.25, { at: 0.08 }).done(0.42),
  metal: (t) => t.ring(120, 0.07, 0.4, { to: 80 }).ring(312, 0.36, 0.4).ring(823, 0.26, 0.24).ring(1487, 0.18, 0.15).ring(2630, 0.11, 0.09).hiss('band', 3400, 0.02, 0.6).done(0.38),
  gravel: (t) => t.ring(110, 0.06, 0.25, { to: 70, attack: 0.003 }).grains(30, 0.17, 1700, 5200, 0.008, 1, { early: 1.2 }).grains(6, 0.14, 2600, 4200, 0.02, 0.5).done(0.36),
  water: (t) => { t.hiss('band', 1300, 0.24, 0.7, { attack: 0.009, to: 620, q: 0.7 }).hiss('high', 3800, 0.12, 0.25, { attack: 0.008 }); for (let i = 0; i < 8; i++) { const f = t.r.range(380, 900); t.ring(f, t.r.range(0.02, 0.05), 0.22, { at: 0.04 + 0.2 * t.r(), to: f * 1.6, attack: 0.004 }); } return t.done(0.36); },
  dust: (t) => t.ring(165, 0.12, 0.35, { to: 80, attack: 0.006 }).hiss('low', 330, 0.17, 1.3, { attack: 0.01 }).done(0.4),
  cloth: (t) => t.ring(125, 0.08, 0.35, { to: 75, attack: 0.004 }).hiss('low', 850, 0.08, 1, { attack: 0.006 }).done(0.28),
};

// ── everything else that is heard now and then ──
const TONES = {
  bird: (t) => { const n = 2 + floor(t.r() * 4), f = t.r.range(3100, 4600), w = t.r.range(0.09, 0.15); for (let i = 0; i < n; i++) t.ring(f * t.r.range(0.94, 1.06), 0.075, 0.6, { at: i * w, to: f * (t.r() > 0.5 ? 1.22 : 0.8), attack: 0.012, hold: 0.4 }); return t.done(0.3); },
  trill: (t) => t.ring(t.r.range(3500, 4400), 0.7, 0.6, { attack: 0.06, hold: 0.7, wob: [t.r.range(18, 27), 0.07] }).done(0.24),
  coo: (t) => { for (const [at, f] of [[0, 470], [0.3, 520], [0.72, 455]]) t.ring(f, 0.26, 0.6, { at, to: f * 0.94, attack: 0.05, hold: 0.5, over: [2, 0.12] }); return t.done(0.3); },
  whoop: (t) => { for (let i = 0; i < 3; i++) t.ring(620 + 60 * i, 0.2, 0.6, { at: i * 0.27, to: 1050 + 80 * i, attack: 0.04, hold: 0.5, over: [2, 0.2] }); return t.done(0.28); },
  frog: (t) => { for (let i = 0; i < 9; i++) t.ring(760, 0.03, 0.6, { at: i * 0.036, attack: 0.004, over: [2, 0.5, 3, 0.25] }); return t.done(0.22); },
  gull: (t) => { for (const [at, l] of [[0, 0.3], [0.38, 0.22], [0.66, 0.2]]) t.ring(1250, l, 0.6, { at, to: 880, attack: 0.03, hold: 0.55, over: [2, 0.55, 3, 0.35, 4, 0.12], wob: [31, 0.02] }); return t.done(0.3); },
  hawk: (t) => t.ring(2500, 0.8, 0.5, { to: 1650, attack: 0.05, hold: 0.6, over: [2, 0.25], wob: [38, 0.012] }).hiss('band', 2300, 0.6, 0.25, { attack: 0.05, q: 4 }).done(0.24),
  hen: (t) => { for (let i = 0; i < 4; i++) t.ring(430, i === 3 ? 0.18 : 0.06, 0.6, { at: i * 0.17 + 0.03 * t.r(), to: i === 3 ? 640 : 380, attack: 0.008, hold: 0.3, over: [2, 0.6, 3, 0.4, 4, 0.2] }); return t.done(0.24); },
  drip: (t) => { const f = t.r.range(900, 1700); return t.ring(f, 0.07, 0.7, { to: f * 1.5, attack: 0.002 }).ring(f * 0.8, 0.09, 0.3, { at: 0.05, to: f * 1.3, attack: 0.004 }).done(0.36); },
  bubble: (t) => { for (let i = 0; i < 5; i++) { const f = t.r.range(65, 150); t.ring(f, t.r.range(0.1, 0.2), 0.6, { at: t.r() * 0.45, to: f * 2, attack: 0.02, hold: 0.3 }); } return t.hiss('low', 420, 0.35, 0.5, { at: 0.2, attack: 0.04 }).done(0.5); },
  boom: (t) => t.hiss('low', 130, 2.6, 1, { attack: 0.12, to: 55 }).ring(48, 2, 0.6, { to: 30, attack: 0.08 }).done(0.5),
  knock: (t) => t.ring(440, 0.13, 0.7, { to: 415 }).ring(985, 0.07, 0.3).ring(1720, 0.04, 0.14).hiss('band', 2200, 0.012, 0.3).done(0.4),
  tick: (t) => t.ring(2150, 0.018, 0.5).ring(910, 0.03, 0.35).hiss('band', 3600, 0.008, 0.6).done(0.3),
  creak: (t) => { let at = 0; for (let i = 0; i < 26; i++) { at += t.r.range(0.012, 0.03) * (1 + 0.8 * abs(i / 26 - 0.5)); t.ring(310 + 90 * sin(i * 0.22), 0.03, 0.4 * sin(PI * (i + 1) / 27), { at, over: [2.3, 0.6, 3.9, 0.35] }); } return t.done(0.3); },
  groan: (t) => t.ring(92, 1.6, 0.5, { to: 74, attack: 0.3, hold: 0.5, over: [2, 0.6, 3, 0.45, 5, 0.2], wob: [13, 0.03] }).done(0.32),
  clang: (t) => { const k = t.r.range(0.85, 1.2); return t.ring(530 * k, 0.9, 0.4).ring(1247 * k, 0.7, 0.3).ring(2114 * k, 0.45, 0.22).ring(3390 * k, 0.25, 0.12).hiss('band', 3800, 0.015, 0.5).done(0.36); },
  chain: (t) => { for (let i = 0; i < 6; i++) { const at = t.r() * 0.4; t.ring(t.r.range(1900, 3300), 0.12, 0.35, { at }).ring(t.r.range(3600, 5200), 0.07, 0.2, { at }); } return t.done(0.22); },
  joint: (t) => { for (const at of [0, 0.09]) t.ring(82, 0.12, 0.7, { at, to: 60 }).hiss('band', 620, 0.05, 0.7, { at, q: 1.2 }); return t.done(0.46); },
  horn: (t) => { for (const f of [87.3, 110]) t.ring(f, 2.7, 0.4, { attack: 0.25, hold: 0.72, over: [2, 0.7, 3, 0.45, 4, 0.22, 5, 0.1] }); return t.done(0.42); },
  chime: (t) => t.ring(659, 0.9, 0.5, { attack: 0.004, over: [2, 0.2] }).ring(523, 1.1, 0.5, { at: 0.45, attack: 0.004, over: [2, 0.2] }).done(0.3),
  brakes: (t) => t.hiss('band', 3000, 0.9, 0.8, { attack: 0.03, q: 0.6, to: 1700 }).done(0.3),
  bell: (t) => { const f = [1047, 1175, 1397, 1568, 1760][floor(t.r() * 5)]; return t.ring(f, 1.6, 0.5, { attack: 0.003 }).ring(f * 2.76, 0.7, 0.18).done(0.22); },
  sing: (t) => t.ring(1500, 0.9, 0.5, { to: 190, attack: 0.004, hold: 0.05, over: [1.5, 0.3] }).done(0.32),      // ice that is under strain
  flap: (t) => { for (let i = 0; i < 3; i++) t.hiss('low', 820, 0.09, 0.8, { at: i * t.r.range(0.09, 0.14), attack: 0.012 }); return t.done(0.3); },
  slosh: (t) => { t.hiss('band', 750, 0.55, 0.7, { attack: 0.12, q: 0.8, to: 1300 }); for (let i = 0; i < 7; i++) { const f = t.r.range(320, 760); t.ring(f, 0.04, 0.25, { at: 0.1 + 0.4 * t.r(), to: f * 1.5, attack: 0.005 }); } return t.done(0.32); },
  thud: (t) => t.ring(85, 0.24, 0.8, { to: 38, attack: 0.003 }).hiss('low', 380, 0.16, 0.9, { attack: 0.003 }).done(0.6),
};
const LONG = { trill: 0.75, coo: 1.05, whoop: 0.8, gull: 0.95, hawk: 0.9, hen: 0.8, bird: 0.95, boom: 2.7, creak: 1, groan: 1.7, clang: 1, chain: 0.6, horn: 2.8, chime: 1.6, brakes: 1, bell: 1.7, sing: 1, slosh: 0.7, bubble: 0.75 };

export const TONE_NAMES = Object.keys(TONES), STEP_NAMES = Object.keys(STEPS);
/** one of them as numbers between -1 and 1 */
export const make = (name, r) => (STEPS[name] ? STEPS[name](new Tape(name === 'metal' ? 0.4 : 0.3, r)) : TONES[name](new Tape(LONG[name] ?? 0.4, r)));

// ── noise without end, for wind and water. The end runs into the beginning, so nobody hears where it repeats ──
/** colour: white (hiss) | pink (wind) | brown (rumble) | grit (single crackles) · all equally strong, 0.2 on average */
export function noise(colour, seconds, r) {
  const n = round(seconds * RATE), lap = round(0.25 * RATE), raw = new Float32Array(n + lap), d = new Float32Array(n); let a = 0, b = 0, c = 0, last = 0;
  for (let i = 0; i < raw.length; i++) {
    const w = 2 * r() - 1;
    if (colour === 'pink') { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; raw[i] = a + b + c + w * 0.1848; } else if (colour === 'brown') raw[i] = last = 0.996 * last + w * 0.06; else if (colour === 'grit') { if (r() < 45 / RATE) last = (r() > 0.5 ? 1 : -1) * (0.15 + 0.85 * r()) ** 2; raw[i] = last; last *= 0.86; } else raw[i] = w;
  }
  let sum = 0, mean = 0; for (let i = 0; i < n; i++) { const k = i / lap; d[i] = i < lap ? raw[i] * sqrt(k) + raw[n + i] * sqrt(1 - k) : raw[i]; mean += d[i] / n; }
  for (let i = 0; i < n; i++) { d[i] -= mean; sum += d[i] * d[i]; } const k = 0.2 / sqrt(sum / n); for (let i = 0; i < n; i++) d[i] *= k; return d;
}
/** the echo of a room: noise that dies away. o: long s · dull 0..1 how quickly the high part goes · gap s until the first echo · taps: single walls [s, strength, …] → left and right */
export function echo(o, rate, r) {
  const n = round((o.gap + o.long) * rate), a = round(o.gap * rate); return [0, 1].map((side) => {
    const d = new Float32Array(n); let y = 0; for (let i = a; i < n; i++) { const u = (i - a) / (n - a), k = min(0.98, 0.25 + o.dull * 0.6 + 0.35 * u * o.dull); y = k * y + (1 - k) * (2 * r() - 1); d[i] = y * exp(-6.9 * u) * min(1, (1 - u) * 20); }
    let sum = 0; for (const x of d) sum += x * x; const g = 1 / sqrt(sum || 1); for (let i = 0; i < n; i++) d[i] *= g;
    for (let i = 0; i < (o.taps?.length ?? 0); i += 2) { const p = round((o.taps[i] + side * 0.007) * rate); for (let j = 0; j < 60 && p + j < n; j++) d[p + j] += o.taps[i + 1] * (2 * r() - 1) * exp(-j / 14); }
    return d;
  });
}

// ── which ground sounds like what: the names of the materials (stuff.js) → the names of the steps above ──
const AS = {
  grass: 'grass moss', soil: 'soil', leaves: 'litter straw', sand: 'sand', gravel: 'gravel finegravel clinker lava', snow: 'snow slush', ice: 'ice', tile: 'tiles smalltiles terrazzo glazed', dust: 'regolith', cloth: 'cloth skin canvas',
  stone: 'rock brick plaster concrete oldconcrete flagstones flowstone crystal roof wallpaint asphalt wetstreet patchy', wood: 'bark wood lacquer painted boards floorboards palmtrunk plastic', metal: 'metal steel rust weathered corrugated foil hull cells',
};
const STEP_OF = {}; for (const k in AS) for (const n of AS[k].split(' ')) STEP_OF[n] = k; export const soundOf = (stuff) => STEP_OF[stuff];
export const known = () => NAMES.filter((n) => STEP_OF[n]);
// things whose list of materials does not say it: their kind does
const KIND = {
  wood: 'log stump root pine oak apple_tree poplar palm kapok hut fence gate cart cottage_door boards barrel chest table desk counter shelf bench pallets support old_tree tree fir deadtree stall water_tower track chair sledge rowboat lookout wheel_stand',
  metal: 'air_unit washing_line antenna pipe cabin crane digger barrow mixer toilet ship gantry cargo forklift bollard barrel_metal bin fridge bars car street_lamp lamp_post machine ticket_gate train scooter pipe_gate landing_pad dome small_dome hatch airlock tube solar_panel rover supply garden console bunk lander mast planet_table skylight buffer',
  cloth: 'bed sofa cow sheep pool parasol cone barrier deck_chair', ice: 'hole icefall icicles iceblock', snow: 'snowrock bank snowman', leaves: 'tumbleweed bush hay_roll bale basket shrub', sand: 'castle', tile: 'tub',
};
const BY_KIND = {}; for (const k in KIND) for (const n of KIND[k].split(' ')) BY_KIND[n] = k;
export const soundOfKind = (kind) => BY_KIND[kind];
