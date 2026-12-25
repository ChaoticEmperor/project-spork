// How human does he LOOK? The other tests count falls. This one measures the way he moves and holds it next to people.
//   node test/look.mjs [scenes|all|steady|moves] [seeds=3] ['<json>' '<json>' …]     e.g. node test/look.mjs all 3 '{}' '{"RUN.tilt":1}'
//        one setting: the full table. Two or more: one line each, like compare.mjs. LOWER = BETTER.
//        env: JSON=1 (or JSON=file) machine-readable · ALL=1 also print what is fine · FROM=941 first seed · CORES=4
//   node test/look.mjs film <scene> <seed> <from> <seconds> <frames> [cols] [side|front|both] → out/look.png and the raw angles of those frames
//   import { look } from './look.mjs'; look({ seeds: [1, 2], scenes: ['walk1.35', 'run3.3'] }).score            (for an optimiser; one core, about 0.4 s per scene and seed)
//
// THE SCORE. Every metric has a human range [lo, hi] and a tolerance (default: half the width of that range, so for most of them
// about 2 standard deviations). Inside the range costs 0. Outside costs (distance ÷ tolerance), at most 4. A scene is the weighted mean of
// its metrics, a fall is a flat 4. The look score is 100 × the mean over scenes ÷ 4 (two in-between speeds count half): 0 = human in every metric, 100 = hopeless.
// Weights: 3 = you see it at once (knee, trunk, sliding feet, snapping joints), 2 = you notice, 1 = detail, 0 = printed only.
//
// SIGNS. Hip + = thigh forward of the pelvis · knee + = bent · ankle + = toes up · foot pitch + = toes up · lean + = forward · arm + = forward.
//
// WHERE THE HUMAN NUMBERS COME FROM   (D = data, X = extended from data to a speed nobody measured, E = estimate from simple mechanics)
//  [W] walking curves, 24 adults, about 1.25 m/s: Fukuchi 2018, peerj.com/articles/4640   D
//  [R] running curves, stance, cadence, bounce, 28 runners at 2.5/3.5/4.5 m/s: Fukuchi 2017, peerj.com/articles/3298   D
//      both averaged by github.com/htlin222/walk-cycle-animation (analysis/data/normative_*.json, data CC-BY 4.0)
//  [C] arms, trunk, head: CMU motion capture, same repository (7 walks, 11 runs, single people)   D, small sample
//  [S] walking cadence/step/stance at three speeds: ncbi.nlm.nih.gov/pmc/articles/PMC1866234   D
//  [O] centre of mass bounce 2.7 cm at 0.7 to 4.8 cm at 1.6 m/s: Orendurff 2004, pubmed.ncbi.nlm.nih.gov/15685471   D
//  [T] running trunk lean 7.3 ± 3.6° at 3.4 m/s: Teng & Powers 2014, pubmed.ncbi.nlm.nih.gov/25155651   D
//  [A] step width: walking about 12 cm, running 3.6 ± 2.6 cm: Arellano & Kram 2011, pubmed.ncbi.nlm.nih.gov/21316058   D
//  [G] starting takes about 3 steps, stopping about 2, 1.6 s: rehab.research.va.gov/jour/05/42/2/miff.html   D
//  [D] athletes brake at 3.3 to 4.4 m/s² on average: ncbi.nlm.nih.gov/pmc/articles/PMC9474351   D, so an ordinary stop from a run is 2 to 4.5   E
//  [H] head pitch stays within a standard deviation of 2.2° (walk), 2.9° (run): core.ac.uk/download/pdf/190328136.pdf   D
//  [F] 99 % of gait lies below 6 Hz (walk), 12 Hz is the usual limit for running: nature.com/articles/s41598-022-12452-6   D
//  [N] 90° turn at a walk: 2 to 5 steps: nature.com/articles/s41598-023-33667-1   D. Times for turns at a run   E
//  [B] quiet standing: knees all but straight, feet about hip-wide   E
//  [J] standing jump: 0.47 s in the air, knees 93° at the bottom, seven jumps from CMU   D, small sample
// The curves are only ever a ruler in this test. Nothing in the game reads them.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { writeFileSync } from 'node:fs'; import { execSync } from 'node:child_process'; import { pathToFileURL } from 'node:url';
import { makeSim, run, fallen, snapshot, saveFilm, Vector3 } from './harness.mjs'; import { random } from './situations.mjs'; import { go } from './scen.mjs'; import * as C from '../src/config.js';

const { min, max, abs, sin, cos, PI, atan2, asin, hypot, sqrt, round } = Math, DEG = 180 / PI, DT = C.PHYSICS.dt, HZ = 1 / DT;
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1), rms = (a) => sqrt(mean(a.map((x) => x * x))), dev = (a) => { const m = mean(a); return rms(a.map((x) => x - m)); };
const top = (a) => a.reduce((s, x) => max(s, x), -Infinity), low = (a) => a.reduce((s, x) => min(s, x), Infinity), span = (a) => top(a) - low(a), wrap = (a) => atan2(sin(a), cos(a));
const diff = (a) => a.map((_, i) => (a[min(i + 1, a.length - 1)] - a[max(i - 1, 0)]) * HZ / (min(i + 1, a.length - 1) - max(i - 1, 0)));
const mix = (rows, v) => { let i = 0; while (i < rows.length - 2 && v > rows[i + 1][0]) i++; const [a, b] = [rows[i], rows[i + 1]], t = (v - a[0]) / (b[0] - a[0]); return a.slice(1).map((x, k) => (Array.isArray(x) ? x.map((y, j) => y + (b[k + 1][j] - y) * t) : x + (b[k + 1] - x) * t)); };
// low-pass without delay (Butterworth, forward and back), the filter gait labs use
const smoothed = (x, hz) => { const c = 1 / Math.tan(PI * hz / HZ), d = 1 + Math.SQRT2 * c + c * c, b = 1 / d, a1 = 2 * (1 - c * c) / d, a2 = (1 - Math.SQRT2 * c + c * c) / d; const pass = (s) => { let x1 = s[0], x2 = x1, y1 = x1, y2 = x1; return s.map((v) => { const y = b * (v + 2 * x1 + x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; return y; }); }; return pass(pass(x).reverse()).reverse(); };

// ── the human ruler ──────────────────────────────────────────────────────────
// one stride from foot-fall to foot-fall, every 5 % (degrees), then rms angular jerk of hip, knee, ankle below 15 Hz (rad/s³), same data
const CURVES = {
  walk: [[1.25, [30, 30, 29, 24, 19, 13, 8, 3, -1, -4, -7, -8, -4, 4, 14, 22, 28, 31, 32, 31], [0, 6, 14, 14, 12, 9, 6, 4, 4, 5, 8, 16, 30, 48, 60, 62, 54, 39, 19, 2], [1, -4, -2, 2, 5, 7, 9, 10, 12, 13, 12, 6, -6, -13, -7, 0, 5, 6, 4, 1], [446, 1161, 1503]]],
  run: [[2.5, [33, 32, 32, 29, 23, 15, 7, 0, -3, -3, 0, 4, 10, 19, 30, 38, 43, 43, 40, 35], [11, 21, 36, 43, 41, 35, 25, 17, 16, 24, 40, 59, 76, 88, 92, 87, 73, 52, 29, 13], [2, 2, 10, 18, 22, 20, 11, -3, -14, -19, -18, -15, -12, -7, -2, 1, 2, 3, 3, 3], [791, 1974, 1955]],
    [3.5, [37, 35, 35, 31, 22, 11, 1, -6, -8, -6, -2, 2, 11, 24, 38, 47, 52, 52, 48, 42], [11, 22, 38, 44, 41, 32, 21, 13, 18, 33, 53, 74, 92, 105, 106, 97, 80, 58, 33, 14], [2, 0, 9, 18, 22, 18, 2, -16, -23, -21, -20, -19, -14, -9, -5, -2, -1, 1, 3, 3], [1286, 2747, 3171]],
    [4.5, [42, 38, 38, 32, 21, 8, -4, -11, -11, -8, -5, 1, 12, 28, 44, 54, 59, 60, 55, 48], [13, 23, 38, 45, 41, 30, 18, 13, 23, 42, 64, 86, 104, 116, 116, 105, 86, 63, 37, 17], [1, -2, 7, 18, 22, 15, -5, -23, -25, -23, -23, -21, -16, -10, -6, -4, -2, 1, 3, 3], [2064, 3827, 4569]]],
};
const curves = (g, v) => (g === 'walk' ? CURVES.walk[0].slice(1) : mix(CURVES.run, min(v, 5)));
// steady gait: [what, unit, weight, source, ranges at the listed speeds, tolerance if not half the range]
const SPEEDS = { walk: [0.6, 1.35, 1.75], run: [2.5, 3.3, 4.8] };
const STEADY = {
  walk: {
    speedErr: ['speed off the wish', '%', 2, 'E', [0, 5], [0, 5], [0, 5], 10],
    cadence: ['steps per minute', '/min', 2, 'S,X', [68, 95], [106, 128], [122, 146]],
    stepLen: ['step length', 'm', 0, 'S,X', [0.38, 0.53], [0.62, 0.76], [0.70, 0.86]],
    duty: ['share of the stride on the ground', '%', 2, 'S,W', [62, 70], [58, 64], [56, 62]],
    width: ['step width', 'cm', 1, 'A', [6, 16], [6, 15], [5, 15]],
    bounce: ['centre of mass up and down', 'cm', 2, 'O', [1.6, 3.6], [3.0, 5.4], [3.6, 6.4]],
    ripple: ['speed change within a stride (hips)', '%', 1, 'E', [5, 40], [8, 30], [8, 28]],
    lean: ['trunk lean, mean', '°', 2, 'C', [-4, 6], [-4, 6], [-3, 8]],
    pitchRom: ['trunk pitch, range per stride', '°', 3, 'C', [1, 6], [1, 6], [1, 7]],
    rollRom: ['trunk roll, range per stride', '°', 2, 'C', [1, 8], [1, 8], [1, 9]],
    headRom: ['head pitch, range per stride', '°', 2, 'H,C', [0, 7], [0, 7], [0, 8]],
    hipRom: ['hip swing', '°', 2, 'W', [24, 38], [34, 48], [38, 54]],
    kneeHit: ['knee at foot-fall', '°', 2, 'W', [-3, 12], [-3, 12], [-3, 13]],
    kneeLoad: ['knee bend taking the weight', '°', 2, 'W', [2, 16], [8, 23], [10, 27]],
    kneeLate: ['straightest knee in mid to late stance', '°', 3, 'W', [-2, 11], [-2, 11], [-2, 11]],
    kneeSwing: ['knee peak in the swing', '°', 3, 'W,X', [42, 64], [54, 71], [55, 73]],
    ankleUp: ['ankle: most bent in stance', '°', 1, 'W', [6, 20], [6, 20], [5, 19]],
    ankleOff: ['ankle: most stretched after push-off', '°', 2, 'W', [-20, -4], [-23, -7], [-27, -8]],
    footHit: ['foot pitch at foot-fall', '°', 1, 'W', [5, 25], [10, 32], [12, 35]],
    pelvisYaw: ['pelvis turn', '°', 1, 'W', [4, 14], [7, 19], [8, 21]],
    pelvisRoll: ['pelvis tilt side to side', '°', 1, 'W', [3, 12], [5, 15], [5, 16]],
    chestYaw: ['shoulder turn', '°', 1, 'C', [3, 12], [4, 13], [4, 15]],
    arm: ['arm swing', '°', 2, 'C,X', [10, 35], [25, 58], [30, 66]],
    elbow: ['elbow bend, mean', '°', 1, 'C', [12, 40], [15, 40], [15, 45]],
    peakForce: ['hardest push on the floor', 'BW', 1, 'E', [1.0, 1.25], [1.0, 1.45], [1.1, 1.65], 0.4],
    doubleHump: ['air time', '%', 2, 'definition of walking', [0, 0.5], [0, 0.5], [0, 0.5], 4],
  },
  run: {
    speedErr: ['speed off the wish', '%', 2, 'E', [0, 5], [0, 5], [0, 5], 10],
    cadence: ['steps per minute', '/min', 2, 'R', [150, 174], [157, 180], [170, 202]],
    stepLen: ['step length', 'm', 0, 'R', [0.86, 1.00], [1.10, 1.26], [1.43, 1.69]],
    duty: ['share of the stride on the ground', '%', 2, 'R', [35, 46], [32, 41], [28, 38]],
    width: ['step width', 'cm', 1, 'A', [-2, 9], [-2, 9], [-2, 9]],
    bounce: ['hips up and down', 'cm', 2, 'R', [7.5, 12], [7.3, 11.8], [6, 10.8]],
    ripple: ['speed change within a stride (centre of mass)', '%', 1, 'R', [2, 8], [2, 8], [2, 8]],
    lean: ['trunk lean, mean', '°', 2, 'T,C', [0, 14], [0, 15], [2, 18]],
    pitchRom: ['trunk pitch, range per stride', '°', 3, 'C', [3, 11], [3, 11], [3, 12]],
    rollRom: ['trunk roll, range per stride', '°', 2, 'E', [2, 12], [2, 12], [2, 13]],
    headRom: ['head pitch, range per stride', '°', 2, 'H,C', [0, 9], [0, 9], [0, 10]],
    hipRom: ['hip swing', '°', 2, 'R', [37, 56], [48, 67], [62, 82]],
    kneeHit: ['knee at foot-fall', '°', 2, 'R', [1, 22], [1, 23], [1, 25]],
    kneeLoad: ['knee bend at mid-stance', '°', 2, 'R', [34, 52], [35, 53], [35, 54]],
    kneeLate: ['straightest knee at push-off', '°', 2, 'R', [5, 26], [4, 24], [4, 24]],
    kneeSwing: ['knee peak in the swing', '°', 3, 'R', [76, 109], [87, 121], [101, 135]],
    ankleUp: ['ankle: most bent in stance', '°', 1, 'R', [14, 31], [14, 31], [14, 31]],
    ankleOff: ['ankle: most stretched after push-off', '°', 2, 'R', [-30, -9], [-33, -12], [-37, -14]],
    footHit: ['foot pitch at foot-fall', '°', 1, 'R', [-8, 25], [-8, 27], [-10, 28]],
    pelvisYaw: ['pelvis turn', '°', 1, 'R', [2, 14], [4, 18], [6, 22]],
    pelvisRoll: ['pelvis tilt side to side', '°', 1, 'R', [5, 15], [6, 17], [7, 20]],
    chestYaw: ['shoulder turn', '°', 1, 'C', [10, 28], [14, 30], [14, 34]],
    arm: ['arm swing', '°', 2, 'C', [22, 52], [26, 56], [32, 66]],
    elbow: ['elbow bend, mean', '°', 1, 'C', [75, 118], [80, 118], [80, 118]],
    peakForce: ['hardest push on the floor', 'BW', 1, 'R', [1.9, 2.8], [2.0, 3.0], [2.2, 3.3]],
  },
};
// both gaits, same range at every speed: [what, unit, weight, source, walk, run, tolerance]
const BOTH = {
  hipShape: ['hip curve, rms distance from the human one', '°', 2, 'W,R', [0, 5], [0, 6], 5], kneeShape: ['knee curve, rms distance', '°', 3, 'W,R', [0, 7], [0, 9], 7], ankleShape: ['ankle curve, rms distance', '°', 2, 'W,R', [0, 6], [0, 7], 6],
  slip: ['foot slides while it carries weight, per step', 'cm', 3, 'E', [0, 1], [0, 1.5], 1.5], dragged: ['toe or heel brushes the floor in the swing', '% of steps', 1, 'E', [0, 3], [0, 3], 15],
  shake: ['snapping joints (foot slap, trembling): share of joint speed above 10 Hz', '%', 3, 'F', [0, 14], [0, 11], 8], jerk: ['joint jerk ÷ human', '×', 2, 'W,R', [0, 1.6], [0, 1.6], 1], headJerk: ['head jerk ÷ a smooth human bounce', '×', 2, 'E', [0, 2.2], [0, 2.2], 1.5],
  limp: ['left and right differ (step length, time, knee)', '%', 2, 'E', [0, 6], [0, 6], 8], uneven: ['step to step variation (length, time)', '%', 2, 'E', [0, 5], [0, 5], 5],
};

// ── what he is asked to do ───────────────────────────────────────────────────
// at(R) → the player's input over time. `t` = 0 is when the asked-for change happens (every seed at another moment of the stride).
const steady = (g, v) => ({ gait: g, v, pre: 3.2, post: 4.2, act: (t, i) => go(i, v, 0) }), walk = 1.35, jog = 3.3;
const change = (from, to, pre, post, more = {}) => ({ from, to, pre, post, act: (t, i) => go(i, t < 0 ? from : to, 0), ...more });
const turn = (v, a, post) => ({ from: v, to: v, turn: a, pre: 2.8, post, act: (t, i, s) => go(i, v, t < 0 ? 0 : a * s) });
const press = (t, i) => { if (t >= 0 && t < DT * 1.5) i.jump = true; };
export const SCENES = {
  'walk0.6': { ...steady('walk', 0.6), post: 8 }, 'walk1.35': steady('walk', walk), 'walk1.75': steady('walk', 1.75), 'run2.5': steady('run', 2.5), 'run3.3': steady('run', jog), 'run4.8': { ...steady('run', 4.8), pre: 4.5, post: 3.2 },
  'stand': change(0, 0, 0.8, 2),
  'stand>walk': change(0, walk, 0.6, 3), 'walk>stop': change(walk, 0, 2.6, 2.6), 'stand>run': change(0, jog, 0.6, 3.4), 'walk>run': change(walk, jog, 2.6, 3), 'run>walk': change(jog, walk, 3, 3.2), 'run>stop': change(jog, 0, 3, 3.2),
  'walk90': turn(walk, PI / 2, 3), 'walk180': turn(walk, PI * 0.97, 4), 'run90': turn(jog, PI / 2, 3.4), 'run180': turn(jog, PI * 0.97, 4.5),
  'jump': { from: 0, to: 0, jump: true, pre: 0.8, post: 2.2, act: (t, i) => { go(i, 0, 0); press(t, i); } }, 'runjump': { from: jog, to: jog, jump: true, pre: 3, post: 2.4, act: (t, i) => { go(i, jog, 0); press(t, i); } },
  'crouch': { from: 0, to: 0, crouch: true, pre: 0.8, post: 3.2, act: (t, i) => { go(i, 0, 0); i.crouch = t >= 0 && t < 1.6; } }, 'crouchwalk': { from: 0.9, to: 0.9, crouch: true, pre: 2.4, post: 3.2, act: (t, i) => { go(i, 0.9, 0); i.crouch = t >= 0; } },
};
// changes: { scene: { metric: [range, weight, tolerance] } }. MOVE holds what is asked of every one of them.
const WHAT = {
  standKnee: ['knee bend while just standing', '°'], standWidth: ['feet apart while standing', 'cm'], sway: ['centre of mass drifts', 'cm'], react: ['time until he moves off at 0.3 m/s', 's'],
  t90: ['time until 90 % of the new speed', 's'], stopTime: ['time until he stands still', 's'], stopDist: ['way to a stop', 'm'], extra: ['steps after he has all but stopped', ''], dip: ['lowest speed on the way ÷ slower of the two', '×'], over: ['overshoot or undershoot of the new speed', '%'],
  turnTime: ['time until he moves the new way (within 15°)', 's'], turnSpeed: ['lowest speed in the turn', '× wish'], turnSwing: ['swings past the new direction', '°'],
  fwdLean: ['furthest forward lean', '°'], backLean: ['furthest backward lean', '°'], roll: ['furthest sideways lean', '°'], hipDrop: ['hips up and down over the change', 'cm'],
  slip: ['foot slides under load, worst step', 'cm'], shake: ['snapping joints (foot slap, trembling): speed above 10 Hz', 'rad/s'], trunkShake: ['trunk wobble: turning speed above 4 Hz', '°/s'], headJerk: ['head jerk', 'm/s³'], armsOut: ['arms thrown out sideways', '°'],
  delay: ['button to take-off', 's'], air: ['time in the air', 's'], rise: ['centre of mass rises from take-off', 'cm'], dipKnee: ['knee at the bottom before take-off', '°'], settle: ['landing until steady', 's'], keep: ['speed kept over the jump', '×'],
  crouchTime: ['time to get down', 's'], crouchDrop: ['hips lower by', 'cm'], crouchKnee: ['knee bend down there', '°'], crouchLean: ['trunk lean down there', '°'], riseTime: ['time to get up', 's'],
};
const MOVE = { fwdLean: [[-9, 20], 3, 10], backLean: [[-9, 7], 3, 8], roll: [[0, 9], 3, 8], slip: [[0, 2.5], 3, 3], shake: [[0, 0.7], 2, 0.6], trunkShake: [[0, 14], 2, 14], headJerk: [[0, 380], 2, 250], armsOut: [[0, 25], 2, 20] };
const CALM = { headJerk: [[0, 110], 2, 90] };               // …and in scenes without running the head has to be steadier (a smooth human bounce is 35 at a walk, 200 at a run)
const CHANGES = {
  'stand': { standKnee: [[-3, 9], 3], standWidth: [[10, 28], 1], sway: [[0, 2], 2, 2], hipDrop: [[0, 2], 1, 2], fwdLean: [[-5, 6], 3, 8] },
  'stand>walk': { react: [[0.15, 0.55], 2, 0.25], t90: [[0.7, 1.9], 3], over: [[0, 12], 1, 15], hipDrop: [[2, 8], 1, 5] }, 'walk>stop': { stopTime: [[0.6, 1.8], 3], stopDist: [[0.4, 1.3], 2], extra: [[0, 1], 2, 1], hipDrop: [[2, 8], 1, 5] },
  'stand>run': { react: [[0.15, 0.5], 2, 0.25], t90: [[0.9, 2.1], 3], over: [[0, 10], 1, 15], fwdLean: [[5, 32], 3, 10], hipDrop: [[8, 20], 1, 8] }, 'walk>run': { t90: [[0.5, 1.5], 3], dip: [[0.9, 1.1], 2, 0.15], hipDrop: [[8, 18], 1, 8] },
  'run>walk': { t90: [[0.5, 1.6], 3], dip: [[0.75, 1.1], 2, 0.2], backLean: [[-9, 12], 3, 8], hipDrop: [[8, 18], 1, 8] }, 'run>stop': { stopTime: [[0.8, 2.2], 3], stopDist: [[1.3, 3.2], 3], extra: [[0, 2], 2, 1], backLean: [[-9, 15], 3, 8], hipDrop: [[8, 24], 1, 8] },
  'walk90': { turnTime: [[0.7, 1.9], 3], turnSpeed: [[0.55, 1.05], 1], turnSwing: [[0, 12], 2, 15] }, 'walk180': { turnTime: [[1.1, 2.8], 3], turnSpeed: [[0.05, 1], 1], turnSwing: [[0, 15], 2, 15], roll: [[0, 11], 3, 8] },
  'run90': { turnTime: [[0.6, 1.8], 3], turnSpeed: [[0.5, 1.05], 1], turnSwing: [[0, 12], 2, 15], roll: [[3, 25], 3, 8] }, 'run180': { turnTime: [[1.2, 3.0], 3], turnSpeed: [[0, 1], 1], turnSwing: [[0, 15], 2, 15], roll: [[0, 25], 3, 8], backLean: [[-9, 15], 3, 8] },
  'jump': { delay: [[0.4, 0.95], 2], air: [[0.36, 0.55], 3], rise: [[14, 34], 2], dipKnee: [[70, 110], 2], settle: [[0.2, 1.1], 2], fwdLean: [[10, 50], 2, 12], hipDrop: null, headJerk: [[0, 700], 1, 400] }, 'runjump': { delay: [[0.1, 0.65], 2], air: [[0.3, 0.6], 3], rise: [[12, 40], 2], keep: [[0.8, 1.05], 2, 0.2], settle: [[0, 1], 2], headJerk: [[0, 700], 1, 400] },
  'crouch': { crouchTime: [[0.4, 1.2], 2], riseTime: [[0.4, 1.2], 2], crouchDrop: [[25, 55], 1], crouchKnee: [[70, 130], 1], crouchLean: [[10, 45], 2], fwdLean: [[0, 50], 2, 10] }, 'crouchwalk': { crouchTime: [[0.4, 1.4], 2], crouchDrop: [[20, 45], 1], crouchKnee: [[60, 120], 1], crouchLean: [[15, 45], 2], fwdLean: [[0, 50], 2, 10] },
};

// ── play a scene and write down every tick ───────────────────────────────────
const up = new Vector3(), v = new Vector3(), w = new Vector3();
const inFrame = (axis, of, frame) => v.set(...axis).applyQuaternion(of.q).applyQuaternion(frame.q.clone().conjugate());
export function record(name, seed, film) {
  const S = SCENES[name], R = random(seed * 7919 + 13), sim = makeSim(), b = sim.brain, n = b.rig.byName, legs = b.gait.legs; run(sim, 0.35);
  const pre = S.pre + R() * 0.7, side = R() < 0.5 ? -1 : 1, a = R() * 2 * PI, nudge = R() * pre * 0.5, kick = 2 + 3 * R(), t0 = b.time + pre;  // a small shove early on: every seed is another run
  const F = [], N = round((pre + S.post) * HZ); let fell = false, shoved = false;
  for (let k = 0; k < N; k++) {
    const t = b.time - t0; if (!shoved && t + pre > nudge) { shoved = true; b.push({ x: sin(a) * kick, y: 0, z: cos(a) * kick }); b.alert = 0; }
    S.act(t, b.input, side); b.tick();
    if (fallen(sim)) { fell = true; break; }
    const pel = n.pelvis, che = n.chest, V = b.balance.vel, f = { t, mode: b.mode, runs: b.gait.running, com: b.balance.com.clone(), vel: V.clone(), hip: pel.p.clone(), hipV: pel.v.clone(), head: n.head.p.clone(), headV: n.head.v.clone(), heading: b.heading, fwd: b.fwd.clone(), left: b.left.clone(), legs: [] };
    for (const [part, key] of [[che, 'chest'], [pel, 'pelvis'], [n.head, 'headT']]) { up.set(0, 1, 0).applyQuaternion(part.q); v.set(0, 0, 1).applyQuaternion(part.q); f[key] = { pitch: DEG * asin(max(-1, min(1, up.dot(b.fwd)))), roll: DEG * asin(max(-1, min(1, up.dot(b.left)))), yaw: DEG * wrap(atan2(v.x, v.z) - b.heading) }; }
    f.spin = [che.w.dot(b.left) * DEG, che.w.dot(b.fwd) * DEG];
    for (const [i, L] of legs.entries()) {
      const T = i ? 'R' : 'L', o = { force: L.force / (b.rig.totalMass * 9.81), state: L.state, ankleP: L.ankle.clone() };
      inFrame([0, -1, 0], L.thigh, pel); o.hip = DEG * atan2(v.z, -v.y); inFrame([0, -1, 0], L.shin, L.thigh); o.knee = DEG * atan2(-v.z, -v.y); inFrame([0, 0, 1], L.foot, L.shin); o.ankle = DEG * atan2(v.y, v.z);
      v.set(0, 0, 1).applyQuaternion(L.foot.q); o.pitch = DEG * asin(max(-1, min(1, v.y)));
      inFrame([0, -1, 0], n['upperArm' + T], che); o.arm = DEG * atan2(v.z, -v.y); o.out = DEG * asin(max(-1, min(1, v.x * (i ? -1 : 1)))); inFrame([0, -1, 0], n['forearm' + T], n['upperArm' + T]); o.elbow = DEG * Math.acos(max(-1, min(1, -v.y)));
      // sliding = how fast the part of the sole that touches moves over the floor: the slowest-moving of the corners that are down
      let y0 = Infinity; const P = []; for (const z of [-0.135, 0.135]) for (const x of [-0.05, 0.05]) { v.set(x, -0.04, z).applyQuaternion(L.foot.q); w.copy(L.foot.w).cross(v).add(L.foot.v); const y = L.foot.p.y + v.y; y0 = min(y0, y); P.push([y, hypot(w.x, w.z)]); }
      o.low = y0; o.slide = low(P.filter((p) => p[0] < y0 + 0.006).map((p) => p[1]));
      f.legs.push(o);
    }
    F.push(f); if (film && t >= film.from && t < film.from + film.dur && (film.last === undefined || t - film.last >= film.dur / film.n - 1e-6)) { film.last = t; sim.frames.push({ ...snapshot(sim), t }); film.rows.push(f); }
    sim.world.step(); b.events.length = 0;
  }
  if (film) saveFilm(sim, film.file); sim.world.free();
  // foot-falls: more than 7 % of body weight on the sole. Gaps under 40 ms are the same step (as with force plates)
  const steps = []; for (const i of [0, 1]) { let on = -1, off = -99; const list = []; F.forEach((f, k) => { const c = f.legs[i].force > 0.07; if (c && on < 0) { if (k - off < 0.04 * HZ && list.length) on = list.pop().on; else on = k; } if (!c && on >= 0) { list.push({ i, on, off: k }); off = k; on = -1; } }); if (on >= 0) list.push({ i, on, off: F.length, open: true }); steps.push(...list.filter((s) => s.off - s.on > 0.03 * HZ || s.open)); }
  return { name, S, F, side, fell, steps: steps.sort((x, y) => x.on - y.on) };
}
const slipOf = (F, s) => { let d = 0; for (let k = s.on; k < s.off; k++) if (F[k].legs[s.i].force > 0.1) d += F[k].legs[s.i].slide * DT; return d * 100; };
const col = (F, f) => F.map(f), shakeOf = (x, hz) => { const y = smoothed(x, hz); return x.map((a, i) => a - y[i]); };
const jointSpeeds = (F) => { const o = []; for (const i of [0, 1]) for (const j of ['hip', 'knee', 'ankle']) o.push(diff(col(F, (f) => f.legs[i][j] / DEG))); return o; };
const jerkOf = (F, key) => { const J = ['x', 'y', 'z'].map((k) => diff(diff(smoothed(col(F, (f) => f[key][k]), 15)))); return rms(J[0].map((x, i) => hypot(x, J[1][i], J[2][i]))); };

// ── steady gait: take it apart stride by stride ──────────────────────────────
function measureSteady({ S, F, steps }) {
  const k0 = F.findIndex((f) => f.t >= 0), E = F.slice(k0), g = S.gait, m = {}, H = curves(g, S.v), L = ['hip', 'knee', 'ankle'];
  const good = steps.filter((s) => s.on >= k0 && !s.open), strides = [], pairs = []; for (const i of [0, 1]) { const c = good.filter((s) => s.i === i); for (let k = 0; k + 1 < c.length; k++) strides.push({ i, on: c[k].on, off: c[k].off, end: c[k + 1].on }); }
  for (let k = 0; k + 1 < good.length; k++) if (good[k].i !== good[k + 1].i) pairs.push([good[k], good[k + 1]]);
  if (strides.length < 4) return null;
  const V = mean(col(E, (f) => f.vel.dot(f.fwd))), each = (fn) => mean(strides.map(fn)), part = (s, a = s.on, b = s.end) => F.slice(a, b), rom = (fn) => each((s) => span(col(part(s), fn)));
  const at = (s) => F[min(F.length - 1, s.on + round(0.02 * HZ))].legs[s.i].ankleP, T = pairs.map(([a, b]) => (b.on - a.on) * DT), D = pairs.map(([a, b]) => at(b).clone().sub(at(a)).dot(F[b.on].fwd)), W = pairs.map(([a, b]) => at(b).clone().sub(at(a)).dot(F[b.on].left) * (b.i ? -1 : 1));
  m.speedErr = 100 * abs(V / S.v - 1); m.speed = V; m.cadence = 60 / mean(T); m.stepLen = mean(D); m.width = 100 * mean(W); m.duty = 100 * each((s) => (s.off - s.on) / (s.end - s.on));
  m.bounce = 100 * rom(g === 'walk' ? (f) => f.com.y : (f) => f.hip.y); m.ripple = 100 * rom((f) => (g === 'walk' ? f.hipV : f.vel).dot(f.fwd)) / V;
  m.lean = mean(col(E, (f) => f.chest.pitch)); m.pitchRom = rom((f) => f.chest.pitch); m.rollRom = rom((f) => f.chest.roll); m.headRom = rom((f) => f.headT.pitch); m.pelvisYaw = rom((f) => f.pelvis.yaw); m.pelvisRoll = rom((f) => f.pelvis.roll); m.chestYaw = rom((f) => f.chest.yaw);
  m.hipRom = each((s) => span(col(part(s), (f) => f.legs[s.i].hip))); m.arm = each((s) => span(col(part(s), (f) => f.legs[s.i].arm))); m.elbow = mean(E.flatMap((f) => [f.legs[0].elbow, f.legs[1].elbow]));
  const leg = (s, j, a, b) => { const n = s.off - s.on; return col(part(s, s.on + round(n * a), s.on + max(round(n * a) + 1, round(n * b))), (f) => f.legs[s.i][j]); };
  m.kneeHit = each((s) => F[s.on].legs[s.i].knee); m.footHit = each((s) => F[s.on].legs[s.i].pitch); m.kneeLoad = each((s) => top(leg(s, 'knee', 0, g === 'walk' ? 0.45 : 0.75))); m.kneeLate = each((s) => low(leg(s, 'knee', 0.4, g === 'walk' ? 0.85 : 1.05))); m.kneeSwing = each((s) => top(col(part(s, s.off), (f) => f.legs[s.i].knee)));
  m.ankleUp = each((s) => top(leg(s, 'ankle', 0.1, 1))); m.ankleOff = each((s) => { const n = s.end - s.on; return low(col(part(s, s.off - round(n * 0.1), min(s.end, s.off + round(n * 0.12))), (f) => f.legs[s.i].ankle)); });
  m.peakForce = each((s) => top(smoothed(col(part(s, s.on, s.off), (f) => f.legs[s.i].force), 25))); if (g === 'walk') m.doubleHump = 100 * mean(col(E, (f) => +(f.legs[0].force < 0.01 && f.legs[1].force < 0.01)));
  // his average stride against the human one. Hip and ankle: shape only (their zero depends on how a lab glues its markers on)
  const his = L.map((j) => H[0].map((_, p) => each((s) => F[min(F.length - 1, s.on + round((s.end - s.on) * p / 20))].legs[s.i][j]))); m.curves = his.map((c) => c.map((x) => round(x)));
  [m.hipShape, m.kneeShape, m.ankleShape] = his.map((c, j) => { const off = j === 1 ? 0 : mean(c) - mean(H[j]); return rms(c.map((x, p) => x - off - H[j][p])); });
  m.slip = mean(good.map((s) => slipOf(F, s))); m.dragged = 100 * each((s) => +(top([0, ...col(part(s, s.off + round(0.05 * HZ), s.end - round(0.05 * HZ)), (f) => f.legs[s.i].force)]) > 0.01));
  const J = jointSpeeds(E); m.shake = 100 * mean(J.map((x) => rms(shakeOf(x, 10)) / rms(x)));
  m.jerk = mean(L.flatMap((j, c) => [0, 1].map((i) => rms(diff(diff(diff(smoothed(col(E, (f) => f.legs[i][j] / DEG), 15))))) / H[3][c])));
  const om = 2 * PI * (g === 'walk' ? mix([[0.6, 80], [1.35, 117], [1.75, 134]], S.v)[0] : mix([[2.5, 161], [3.3, 169], [4.8, 186]], S.v)[0]) / 60, amp = (g === 'walk' ? mix([[0.6, 2.6], [1.35, 4.2], [1.75, 5]], S.v)[0] : mix([[2.5, 9.8], [4.5, 8.3]], S.v)[0]) / 200; m.headJerk = jerkOf(E, 'headV') / (amp * om ** 3 / Math.SQRT2);
  const lr = (x, i) => mean(pairs.map((p, k) => [p[1].i, x[k]]).filter((p) => p[0] === i).map((p) => p[1])), kn = (i) => mean(strides.filter((s) => s.i === i).map((s) => top(col(part(s), (f) => f.legs[i].knee))));
  m.limp = 100 * mean([[lr(D, 0), lr(D, 1)], [lr(T, 0), lr(T, 1)], [kn(0), kn(1)]].map(([a, b]) => abs(a - b) / (0.5 * (a + b)))); m.uneven = 50 * [D, T].reduce((s, x) => s + mean([0, 1].map((i) => { const y = x.filter((_, k) => pairs[k][1].i === i); return dev(y) / mean(y); })), 0);
  return m;
}

// ── a change: the moment that counts is t = 0 ────────────────────────────────
function measureMove({ name, S, F, side, steps }) {
  const k0 = F.findIndex((f) => f.t >= 0), E = F.slice(k0), m = {}, after = steps.filter((s) => s.off > k0), pace = smoothed(col(F, (f) => hypot(f.vel.x, f.vel.z)), 3).slice(k0), when = (fn, from = 0) => { for (let k = from; k < E.length; k++) if (fn(k)) return k * DT; return E.length * DT; };
  const holds = (fn, sec) => when((k) => { for (let j = k; j < min(E.length, k + sec * HZ); j++) if (!fn(j)) return false; return true; });
  const P = col(E, (f) => f.chest.pitch), still = (k) => pace[k] < 0.12;
  m.fwdLean = top(P); m.backLean = -low(P); m.roll = top(col(E, (f) => abs(f.chest.roll))); m.hipDrop = 100 * span(col(E, (f) => f.hip.y)); m.slip = top([0, ...after.map((s) => slipOf(F, { ...s, on: max(s.on, k0) }))]);
  m.shake = mean(jointSpeeds(E).map((x) => rms(shakeOf(x, 10)))); m.trunkShake = hypot(...[0, 1].map((a) => rms(shakeOf(col(E, (f) => f.spin[a]), 4)))); m.headJerk = jerkOf(E, 'headV'); m.armsOut = top(E.flatMap((f) => [f.legs[0].out, f.legs[1].out]));
  if (name === 'stand') { m.standKnee = mean(E.flatMap((f) => [f.legs[0].knee, f.legs[1].knee])); m.standWidth = 100 * mean(col(E, (f) => abs(f.legs[0].ankleP.clone().sub(f.legs[1].ankleP).dot(f.left)))); m.sway = 100 * hypot(span(col(E, (f) => f.com.x)), span(col(E, (f) => f.com.z))); }
  if (S.from !== S.to) {
    if (!S.from) m.react = when((k) => pace[k] > 0.3);
    if (S.to === 0) { m.stopTime = holds(still, 0.4); const e = E[min(E.length - 1, round(m.stopTime * HZ))]; m.stopDist = hypot(e.com.x - E[0].com.x, e.com.z - E[0].com.z); const slow = when((k) => pace[k] < 0.25 * S.from); m.extra = after.filter((s) => (s.on - k0) * DT > slow).length; }
    else { const e0 = S.from, d = S.to - e0; m.t90 = holds((k) => (pace[k] - e0) / d > 0.9, 0.3); const rest = pace.slice(round(m.t90 * HZ)); m.over = 100 * max(0, S.to > e0 ? top([0, ...rest]) / S.to - 1 : 1 - low([S.to, ...pace]) / S.to); m.dip = low(pace) / max(0.1, min(S.from || 0.1, S.to)); if (!S.from) delete m.dip; }
  }
  if (S.turn) { const way = (k) => DEG * wrap(atan2(E[k].vel.x, E[k].vel.z) - S.turn * side) * side; m.turnTime = holds((k) => abs(way(k)) < 15 && pace[k] > 0.3, 0.3); m.turnSpeed = low(pace) / S.from; m.turnSwing = max(0, ...E.map((_, k) => k).slice(round(m.turnTime * HZ)).map(way)); }
  if (S.jump) {
    const both = (k) => E[k].legs[0].force < 0.01 && E[k].legs[1].force < 0.01; let a = 0, b = 0; for (let k = 0, s = -1; k < E.length; k++) { if (both(k)) { if (s < 0) s = k; if (k - s > b - a) { a = s; b = k; } } else s = -1; }
    m.delay = a * DT; m.air = (b - a) * DT; m.rise = 100 * (top(col(E.slice(a, b + 1), (f) => f.com.y)) - E[a].com.y); m.dipKnee = top(col(E.slice(0, max(1, a)), (f) => mean([f.legs[0].knee, f.legs[1].knee])));
    if (S.from) { m.keep = low(pace.slice(a)) / mean(pace.slice(0, 24)); delete m.dipKnee; } const lean = S.from ? 8 : 0; m.settle = when((k) => { for (let j = k; j < min(E.length, k + 0.35 * HZ); j++) if (abs(E[j].chest.pitch - lean) > 8 || (!S.from && pace[j] > 0.15)) return false; return true; }, b) - b * DT;
  }
  if (S.crouch) { const y0 = mean(col(F.slice(max(0, k0 - 120), k0), (f) => f.hip.y)), y = smoothed(col(E, (f) => f.hip.y), 3), end = S.from ? E.length : round(1.6 * HZ), lowY = mean(y.slice(end - 100, end)); m.crouchDrop = 100 * (y0 - lowY); m.crouchTime = when((k) => y0 - y[k] > 0.9 * (y0 - lowY)); const D = E.slice(end - 100, end); m.crouchKnee = mean(D.flatMap((f) => [f.legs[0].knee, f.legs[1].knee])); m.crouchLean = mean(col(D, (f) => f.chest.pitch)); if (!S.from) m.riseTime = when((k) => y[k] - lowY > 0.9 * (y0 - lowY), end) - 1.6; }
  return m;
}

// ── measured value + human range → cost ──────────────────────────────────────
export function ruler(name) {
  const S = SCENES[name], out = {}; const put = (k, [what, unit], weight, from, r, tol) => { out[k] = { what, unit, weight, from, lo: r[0], hi: r[1], tol: tol ?? (r[1] - r[0]) / 2 }; };
  if (S.gait) { const i = SPEEDS[S.gait].indexOf(S.v); for (const [k, r] of Object.entries(STEADY[S.gait])) put(k, r, r[2], r[3], r[4 + i], r[7]); for (const [k, r] of Object.entries(BOTH)) put(k, r, r[2] * (S.v === 0.6 && /Shape|jerk/.test(k) ? 0.5 : 1), r[3], r[S.gait === 'walk' ? 4 : 5], r[6]); }
  else for (const [k, r] of Object.entries({ ...MOVE, ...(max(S.from, S.to) < 2 ? CALM : {}), ...CHANGES[name] })) if (r) put(k, WHAT[k], r[1], '', r[0], r[2]);
  return out;
}
export function judge(name, runs) { // runs = the measurements of every seed; null = fell
  const R = ruler(name), ok = runs.filter(Boolean), rows = {}; let cost = 0, weight = 0;
  for (const k in R) { const r = R[k], x = ok.map((m) => m[k]).filter((y) => Number.isFinite(y)); if (!x.length) continue; const c = mean(x.map((y) => min(4, max(0, r.lo - y, y - r.hi) / r.tol))); rows[k] = { ...r, value: mean(x), worst: [low(x), top(x)], cost: c }; cost += c * r.weight; weight += r.weight; }
  return { name, falls: runs.length - ok.length, runs: runs.length, cost: runs.length ? (ok.length * (weight ? cost / weight : 0) + 4 * (runs.length - ok.length)) / runs.length : 0, rows, curves: ok[0]?.curves, speed: ok[0]?.speed && mean(ok.map((m) => m.speed)) };
}
const SHARE = { 'walk1.75': 0.5, 'run2.5': 0.5 };           // the player only passes through these speeds (keys and stick ask for up to 1.4, 3.3 and 4.8 m/s)
const total = (scenes) => ({ score: 25 * scenes.reduce((a, s) => a + s.cost * (SHARE[s.name] ?? 1), 0) / scenes.reduce((a, s) => a + (SHARE[s.name] ?? 1), 0), falls: scenes.reduce((a, s) => a + s.falls, 0), runs: scenes.reduce((a, s) => a + s.runs, 0), scenes });
const one = (name, seed) => { const r = record(name, seed); return r.fell ? null : r.S.gait ? measureSteady(r) : measureMove(r); };
export const pick = (s) => (!s || s === 'all' ? Object.keys(SCENES) : s === 'steady' ? Object.keys(SCENES).filter((k) => SCENES[k].gait) : s === 'moves' ? Object.keys(SCENES).filter((k) => !SCENES[k].gait) : s.split(','));
/** Look score for the settings now in src/config.js. Lower = better. Runs on this thread. */
export function look({ seeds = [901, 902], scenes = pick('all') } = {}) { return total(scenes.map((n) => judge(n, seeds.map((s) => one(n, s))))); }

// ── command line ─────────────────────────────────────────────────────────────
const flat = JSON.stringify({ WALK: C.WALK, STROLL: C.STROLL, RUN: C.RUN, LEAP: C.LEAP, SPINE: C.SPINE, ANKLE: C.ANKLE, STRAND: C.STRAND });
const use = (json) => { const d = JSON.parse(flat); for (const k in d) Object.assign(C[k], d[k]); for (const [k, x] of Object.entries(JSON.parse(json))) { const path = k.split('.'); let t = C[path[0]]; for (const p of path.slice(1, -1)) t = t[p]; t[path.at(-1)] = x; } };
if (!isMainThread && workerData?.look) parentPort.on('message', ({ id, set, name, seed }) => { use(set); let m = null, err; try { m = one(name, seed); } catch (e) { err = e.stack; } parentPort.postMessage({ id, m, err }); });
else if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [,, what = 'all', ...rest] = process.argv, OUT = new URL('../out/', import.meta.url).pathname, num = (x) => (abs(x) >= 100 ? x.toFixed(0) : abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));
  if (what === 'film') {
    const [name, seed, from, dur, n, cols = 10, view = 'side'] = rest, film = { from: +from, dur: +dur, n: +n, rows: [], file: OUT + 'look.json' }; const r = record(name, +seed, film); execSync(`python3 ${new URL('./film.py', import.meta.url).pathname} ${film.file} ${OUT}look.png ${cols} ${view}`);
    for (const f of film.rows) console.log(f.t.toFixed(3), (f.mode + (f.runs ? 'R' : '')).padEnd(6), 'v', hypot(f.vel.x, f.vel.z).toFixed(2), '| chest', num(f.chest.pitch), 'roll', num(f.chest.roll), 'yaw', num(f.chest.yaw), 'pelvis yaw', num(f.pelvis.yaw), '|', f.legs.map((l, i) => `${'LR'[i]} hip ${num(l.hip)} knee ${num(l.knee)} ankle ${num(l.ankle)} foot ${num(l.pitch)} force ${l.force.toFixed(2)} slide ${l.slide.toFixed(2)} arm ${num(l.arm)} elbow ${num(l.elbow)}`).join(' | '));
    if (r.fell) console.log('FELL');
  } else {
    const [seeds = 3, ...sets] = rest, first = +(process.env.FROM ?? 901), names = pick(what), T0 = Date.now(), jobs = []; if (!sets.length) sets.push('{}');
    for (const [s, set] of sets.entries()) for (const name of names) for (let k = 0; k < +seeds; k++) jobs.push({ id: jobs.length, s, set, name, seed: first + k });
    const res = [], cores = min(jobs.length, +(process.env.CORES ?? 4)); let next = 0;
    await Promise.all(Array.from({ length: cores }, () => new Promise((done) => { const W = new Worker(new URL(import.meta.url), { workerData: { look: true } }), feed = () => { if (next < jobs.length) W.postMessage(jobs[next++]); else { W.terminate(); done(); } }; W.on('message', (r) => { if (r.err) console.error(r.err); res[r.id] = r.m; feed(); }); feed(); })));
    const all = sets.map((set, s) => ({ set, ...total(names.map((name) => judge(name, jobs.filter((j) => j.s === s && j.name === name).map((j) => res[j.id])))) }));
    if (process.env.JSON) { const t = JSON.stringify(sets.length > 1 ? all : all[0], null, 1); if (process.env.JSON === '1') console.log(t); else writeFileSync(process.env.JSON, t); }
    if (process.env.JSON !== '1') {
      if (sets.length === 1) for (const s of all[0].scenes) {
        console.log(`\n${s.name.padEnd(11)} cost ${s.cost.toFixed(2)}  ${s.falls ? `FELL ${s.falls} of ${s.runs}` : `${s.runs} runs`}${s.speed ? `  ${s.speed.toFixed(2)} m/s` : ''}`);
        for (const [k, r] of Object.entries(s.rows).sort((a, b) => b[1].cost * b[1].weight - a[1].cost * a[1].weight)) if (process.env.ALL || r.cost * r.weight > 0) console.log(`  ${r.cost > 1.5 ? '!!' : r.cost > 0.5 ? '! ' : '  '} ${k.padEnd(11)}${num(r.value).padStart(7)} ${r.unit.padEnd(5)} human ${(num(r.lo) + ' to ' + num(r.hi)).padEnd(15)} (${num(r.worst[0])} … ${num(r.worst[1])})  cost ${r.cost.toFixed(1)}×${r.weight}  ${r.what}`);
      }
      console.log(); for (const a of all) console.log(`look ${a.score.toFixed(1).padStart(5)}  falls ${a.falls}/${a.runs}`, a.set, a.scenes.map((s) => `${s.name}:${(25 * s.cost).toFixed(0)}`).join(' '));
      console.log(`(${((Date.now() - T0) / 1000).toFixed(0)} s, 0 = human, 100 = hopeless)`);
    }
  }
}
