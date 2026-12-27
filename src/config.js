// ─────────────────────────────────────────────────────────────────────────────
// config.js — every number you will want to tune lives here.
//
// Units are SI (metres, kilograms, seconds, newtons, radians).
// Character space: +Y up, +Z forward, +X to the character's LEFT.
// ─────────────────────────────────────────────────────────────────────────────

export const PHYSICS = {
  dt: 1 / 240,          // fixed step. Stiff joints need SMALL steps far more than they need more iterations
  solverIterations: 6,  // Rapier sub-steps inside each step; raise this first if limbs drift apart
  gravity: 9.81,
  maxStepsPerFrame: 10, // slow phones drop to slow motion instead of spiralling
};

// Collision groups: (membership << 16) | filter
export const GROUPS = {
  world:   (0x0001 << 16) | 0xffff,
  ragdoll: (0x0002 << 16) | 0xfffd, // the player: everything except its own parts
  partner: (0x0020 << 16) | 0xffdf, // a second character: same rule, so the two of them do collide
  prop:    (0x0004 << 16) | 0xffff,
  palm:    (0x0040 << 16) | 0x0040, // hands that clap: they meet each other and nothing else
  bag:     (0x0010 << 16) | 0xffff, // swinging things: they hit us, but nobody plans a foothold on them
  onlyWorld: (0xffff << 16) | 0x0005, // ray/shape queries that must ignore the character
  fixed:   (0xffff << 16) | 0x0001, // …and loose things too
};

// ── The skeleton ─────────────────────────────────────────────────────────────
// half   : box half-extents
// at     : box centre in the standing T0 pose (feet flat on y = 0)
// joint  : where this part hinges on its parent, in the same standing pose
// type   : 'ball' = 3 DOF spherical joint, 'hinge' = 1 DOF about the X axis
// limits : ball → [[x],[y],[z]] radians, hinge → [min,max]
// max    : muscle torque ceiling (N·m). A strong human peaks around hip 350, knee 350, ankle 300;
//          ours is a bit of an action hero. Walking uses less than a third of this.
// Order matters: a parent must come before its children.
export const PARTS = [
  { name: 'pelvis',  parent: null,      mass: 10.0, half: [0.155, 0.090, 0.100], at: [0, 0.995, 0] },
  { name: 'abdomen', parent: 'pelvis',  mass: 8.0,  half: [0.130, 0.090, 0.090], at: [0, 1.150, 0], joint: [0, 1.075, 0], type: 'ball',
    limits: [[-0.5, 0.9], [-0.7, 0.7], [-0.5, 0.5]], max: 320 },
  { name: 'chest',   parent: 'abdomen', mass: 19.0, half: [0.185, 0.165, 0.115], at: [0, 1.385, 0], joint: [0, 1.230, 0], type: 'ball',
    limits: [[-0.4, 0.7], [-0.7, 0.7], [-0.4, 0.4]], max: 320 },
  { name: 'head',    parent: 'chest',   mass: 4.8,  half: [0.100, 0.125, 0.112], at: [0, 1.700, 0.01], joint: [0, 1.560, 0], type: 'ball',
    limits: [[-0.8, 0.8], [-1.2, 1.2], [-0.6, 0.6]], max: 45 },

  { name: 'upperArmL', parent: 'chest', mass: 2.1, half: [0.052, 0.150, 0.058], at: [0.245, 1.355, 0], joint: [0.245, 1.490, 0], type: 'ball',
    limits: [[-3.0, 1.2], [-1.6, 1.6], [-0.95, 2.6]], max: 110 },
  { name: 'forearmL',  parent: 'upperArmL', mass: 1.8, half: [0.044, 0.175, 0.050], at: [0.245, 1.045, 0], joint: [0.245, 1.210, 0], type: 'hinge',
    limits: [-2.5, 0.02], max: 80 },
  { name: 'upperArmR', parent: 'chest', mass: 2.1, half: [0.052, 0.150, 0.058], at: [-0.245, 1.355, 0], joint: [-0.245, 1.490, 0], type: 'ball',
    limits: [[-3.0, 1.2], [-1.6, 1.6], [-2.6, 0.95]], max: 110 },
  { name: 'forearmR',  parent: 'upperArmR', mass: 1.8, half: [0.044, 0.175, 0.050], at: [-0.245, 1.045, 0], joint: [-0.245, 1.210, 0], type: 'hinge',
    limits: [-2.5, 0.02], max: 80 },

  { name: 'thighL', parent: 'pelvis', mass: 7.6, half: [0.074, 0.215, 0.085], at: [0.095, 0.725, 0], joint: [0.095, 0.940, 0], type: 'ball',
    limits: [[-2.3, 0.7], [-0.8, 0.8], [-0.5, 1.0]], max: 450 },
  { name: 'shinL',  parent: 'thighL', mass: 3.4, half: [0.055, 0.210, 0.065], at: [0.095, 0.300, 0], joint: [0.095, 0.510, 0], type: 'hinge',
    limits: [0.0, 2.6], max: 560 },
  { name: 'footL',  parent: 'shinL',  mass: 1.2, half: [0.050, 0.040, 0.135], at: [0.095, 0.040, 0.065], joint: [0.095, 0.090, 0], type: 'ball',
    limits: [[-0.95, 1.0], [-0.35, 0.35], [-0.5, 0.5]], max: 380 },
  { name: 'thighR', parent: 'pelvis', mass: 7.6, half: [0.074, 0.215, 0.085], at: [-0.095, 0.725, 0], joint: [-0.095, 0.940, 0], type: 'ball',
    limits: [[-2.3, 0.7], [-0.8, 0.8], [-1.0, 0.5]], max: 450 },
  { name: 'shinR',  parent: 'thighR', mass: 3.4, half: [0.055, 0.210, 0.065], at: [-0.095, 0.300, 0], joint: [-0.095, 0.510, 0], type: 'hinge',
    limits: [0.0, 2.6], max: 560 },
  { name: 'footR',  parent: 'shinR',  mass: 1.2, half: [0.050, 0.040, 0.135], at: [-0.095, 0.040, 0.065], joint: [-0.095, 0.090, 0], type: 'ball',
    limits: [[-0.95, 1.0], [-0.35, 0.35], [-0.5, 0.5]], max: 380 },
];

// Lengths the controller needs to know (must match PARTS)
export const SIZE = {
  THIGH: 0.43, SHIN: 0.42, ANKLE_H: 0.09,      // ankle height when the foot is flat
  HIP: 0.985, HIP_DROP: 0.055,                 // pelvis centre when standing / above the hip joints
  TOE: 0.17, SOLE: { heel: 0.055, toe: 0.165, half: 0.036 }, // toe pivot and usable sole, measured from the ankle
  UPPER_ARM: 0.28, FORE_ARM: 0.31, SHOULDER: 0.245,
};

// ── Two gaits, two parameter sets ────────────────────────────────────────────
// table rows are interpolated by speed:
//   step  : seconds from one foot-fall to the next      duty : share of the stride a foot spends on the ground
//   lift  : ankle clearance in the swing (m)            h    : hip-line height over the floor (m)
//   lean  : forward lean of the chest (rad)             arm  : arm swing gain     elbow : resting elbow bend
//   running only — fold: shortest hip-to-ankle length in the swing (m), smaller = heel closer to the seat   out: arms this far from the body (rad)
//     quick, quickDuty: `step` and `duty` while something is up (a turn, a shove, braking, the first steps)
//     hold: the thigh swings on backwards until this share of the swing, while the heel already comes up behind him
//     till: share of the swing after which the leg is folded most   back: arms hang this far back (rad)
//     chest, hips: how far they turn with each step (rad). The hips turn against the chest, as a person's do. With quick steps the chest turns by twistChest and the hips not at all
//     learn: how fast he learns to land the foot a little further back when he is too slow, or further ahead when too fast (m per m/s, each step). Less at a sprint, or he overshoots his speed and cannot turn
//   strike: foot pitch at touch-down (− = heel first)
//   (lift in a walk counts for broken ground and crouching, see `clear` for level ground)
export const RUN_FROM = 2.0; // m/s: walk below, run above

export const WALK = {
  table: [
    { v: 0.0, step: 0.394, duty: 0.609, lift: 0.07, h: 0.985, lean: 0.02, arm: 0.5, elbow: 0.3, strike: 0 },
    { v: 0.7, step: 0.483, duty: 0.59, lift: 0.064, h: 0.974, lean: 0.24, arm: 0.62, elbow: 0.80, strike: -0.12 },
    { v: 1.4, step: 0.5, duty: 0.631, lift: 0.111, h: 0.973, lean: 0.27, arm: 0.68, elbow: 0.85, strike: -0.22 },
    { v: 2.0, step: 0.471, duty: 0.603, lift: 0.123, h: 0.955, lean: 0.29, arm: 0.8, elbow: 1.0, strike: -0.22 },
  ],
  width: [0.241, 0.138],                       // step width when standing still / at the top of the gait
  legKp: 987, legKd: 69.6, capThigh: 121, capKnee: 244,   // swing-leg spring (per unit of inertia) and its limits
  trunkKp: 107, trunkKd: 29, trunkCap: 51.5,    // posture spring
  heightKp: 120, heightKd: 20,                  // hip-height spring
  push: 1, tilt: 5.086, yaw: 0.2,                    // priorities when the feet cannot deliver everything
  copBack: -0.024, copFront: 0.099, copSide: 0.024, copFwd: 0.038, // where under the sole the pressure may go
  land: 0.79, soonest: 0.071, reach: 0.486,     // foot speed at landing, shortest re-plan horizon, longest step from the hip
  legReach: 0.848, slowFrom: 0.88,             // good ground: longest hip-to-ankle distance in the swing (m), and from which share of that reach the foot slows down
  footAcc: 75.2, peel: 0.681, peelAt: 0.36,                 // swing-foot acceleration limit, heel-off angle
  crossShort: 0.122, crossLong: -0.096,        // how close to the midline a short / long step may land
  crossFrom: 0.08, crossGain: 2.5, crossMax: 0.45,   // shoved: once ξ is this far outside the standing foot (m), the other may cross over it, this much per metre, at most so far (m)
  noWait: 0.05,                                // …and once ξ is this far outside the standing foot (m), he no longer waits for his weight to come over it
  wait: 0.6, hurry: 0.5, hurryFrom: 1.1, rush: 0.5, rushFrom: 0.05, sag: 0.16, swap: 0.08,      // lead ξ needs before the rear foot may leave; how much a step may speed up
  // relaxed (STROLL, below) or careful (these numbers)? A person strolls loosely on good ground and walks with care in a turn, after a shove or on stairs.
  // Each of these alone makes him fully careful: turning (rad/s), chest off balance, drifting sideways and being off the wanted speed (m/s)
  calmTurn: 1.12, calmTrouble: 0.28, calmDrift: 0.56, calmLag: 0.49, calmBack: 1.5, calmEase: 2.2, strollTill: 1.7,   // calmEase: how much of this he shrugs off before he turns careful. strollTill: no stroll above this speed (m/s), it is not steady there
  stand: 0.997,                                // hip height while standing still (m): knees all but straight
  // setting off from standing still: press with the heels at once (sole pressure this far behind the ankle, m), take the first step this much
  // quicker (to walk, to run), and let the asked speed rise this fast (m/s²)
  goBack: -0.045, goHurry: [1.1, 1.3], goAcc: 12,
  stepOff: [0.5, 1.2, 2],                      // wants to go behind him: step off that way at once while turning. At most this fast, only while slower than this (m/s), only if it is further round than this (rad)
  clear: 0.09, swingUp: 0.01,                  // level ground: ankle clearance over the floor, and how much it still rises after the toes leave (m)
  // coming to a stop: one firm step out in front, one to close up, and he stands
  stopAcc: 12, stopFront: 0.145,               // how fast the asked speed drops (m/s²), and how far forward under the sole the pressure may go (up on the toes, m)
  stopFirm: 0.05, stopWide: [0.07, 0.18],      // the braking foot lands this much further ahead than it has to (m); least step width of that foot and of the last one (m)
  stopHurry: [1, 1.3], stopDip: [0.04, 0.07],            // how much quicker those feet come down, and how much lower the hips go (both: out of a walk, out of a run), so that the leg reaches out (m)
  stopOut: 0.09,                               // …and that last foot lands at least this far outside the spot he is falling to (m)
  legQuick: 40,                                // …and that quick step takes at least the time a leg needs for the way (it can speed a foot up and slow it down by about this much, m/s²)
  stopKeep: 0.2,                               // the stick comes back while he stops: a foot further through its swing than this share lands first
  overEdge: 0.06,                              // stairs and bars: a foot rises at most about this much higher than it needs to clear the edge (m)
  commit: 0.8, leash: 0.12,                    // …after this share of the swing he no longer picks a spot behind another edge; and the plan never runs further ahead of the real foot than this (m)
  lightly: 0.05,                               // rough ground: a foot this much overdue (s) has landed as soon as it touches, with or without weight on it
  stepAgain: [0.32, 1.3],                      // …and one that hangs over a spot he is already falling past, by this much (m), is carried on forward at once. Only while slower than this (m/s): not when he stumbles out of a run
  lowerFrom: 0.4,                              // going down a stair, the hips start to sink at this share of the swing
  sinkAcc: 6,                                  // stairs and kerbs: how hard the hips may drop (m/s²). Too gentle and the foot hangs above the next stair while the body runs away
  downNow: 0.02,                               // on a slope a foot this much overdue (s) stops chasing the planned spot and goes straight down
  riseLead: 0.08,                              // the hips follow their wanted height late, so ask this much earlier (s), or the knee stays bent
  heelUp: 0, heelFrom: 0.1, heelSpan: 0.3, heelFull: 0.8,    // the heel rises before the other foot lands: angle (rad), from this far behind the hips, full after this much more (m) and only from this speed on (m/s), a slow walk hardly lifts it
  heelDrive: 1, heelKp: 900, heelKd: 60,       // how firmly the muscles turn the foot over its toes (0..1), with this spring
  footDown: 0.1,                               // seconds the foot takes to roll down from the heel. Shorter slaps
  learn: 0.25, gainMax: 0.2, gain0: -0.05,     // how fast he learns to ask for more speed than he wants, the most he may ask extra, and what he starts out with
  learnWithin: 0.4,                              // …and not while he is still further off than this (m/s): then he is only speeding up
  extra: 0.3,                                  // …on top of this much, which a careful walk always asks: it is only pushed along by falling forward
  chase: 0.6,                                  // good ground: while he is still too slow he asks for this much more (share of what is missing), up to the speed of a stroll. (Not on the way into a run: there it threw him over.) It fades by itself as he gets there
  // on his way already and wants to run back: from this speed the old way on (m/s) the wish goes straight across to the new way. How fast it changes (m/s²), how far ahead of him the old
  // wish may still be (m/s), and until how little is left to turn (rad)
  backFrom: 0.35, backAcc: 6, backAhead: 0.6, backTill: 0.15,
  turnSlip: 0.3,                               // turning: the heading waits while the body still slides more than this (m/s) the old way
  turnMore: 0.6, turnBrave: 0.3,                 // …with a long way still to turn it may slide this much more (m/s); and how much more trouble it takes in a turn before the arms go out to the sides
  legInertia: 0, toesHold: 0, evenPeel: 1, aimReach: 0.486, aimRate: 40, roll: 0, rise: 0, fresh: 0, narrow: 1,   // see STROLL
  steady: 0.15,                                // …but he only learns while the wish holds still: at most this much change per step (m/s)
  fastLegs: 1,                                 // 1 = just out of a run the swinging leg still has a runner's strength (0 = it kicks out in front)
  hurryAt: 1.2, legHurry: 0.6, legTrail: 0.12, // speeding up to more than this (m/s): how much quicker he may swap feet, and how far the heel-off lets a leg trail beyond its length (m)
  // the swinging leg on good ground (gait.js, foldSwing)
  // fold: 1 = knee first, 0 = the old way, the foot is just carried over the floor.   foldLen, foldTill: the knee folds until hip and ankle are this far apart (m), at this share of the swing
  // foldHold: the thigh swings freely until this share, then it is steered.   foldLand: foot speed over the floor at landing (share of the walking speed)
  // foldTrail: the toes hang this far below the line of the shin (rad).   foldToes: from this share on they come up to land.   foldToe: room they keep over the floor (m)
  // foldCalm: going this much too fast or sideways (m/s), he takes the old short way instead, to catch himself in time
  fold: 1, foldLen: 0.62, foldTill: 0.38, foldHold: 0.1, foldLand: 0.9, foldTrail: 0.2, foldToes: 0.45, foldToe: 0.02, foldCalm: 0.4,
  // foldCaught: a swinging foot that touches the floor with its toes pointing down more than this (rad) has got caught: up with it at once. It counts as landed only when its time is up
  foldCaught: 0.35,
  landSlow: 4.5,                               // a foot that touches the floor faster than this (m/s) only brushes it, it has not landed. (Walking, the heel lands at about 3)
  landTurn: 0.5,                               // …both only while the way he wants to go is no further round than this (rad). In a tight circle a foot comes round fast and toes first, and that is a landing
  // foldLeast: how far the knee folds in a step that has to be careful (m, as foldLen): when he slides within foldFade (m/s) of foldCalm, or goes slower than foldPace (m/s).   foldTurn: a turn slides him sideways by itself, this many seconds of turning do not count
  // foldMost: with low hips the knee folds further, so that the foot clears the floor, but never further than this (m)
  foldMost: 0.45, foldLeast: 0.72, foldFade: 0.15, foldPace: 0.6, foldTurn: 0.4,
  // setting off: seconds the weight shifts before the first foot lifts, and how far ahead of the standing foot the first step lands at least (m)
  goHold: 0.1, goStep: 0.08, goCalm: 0,
  // the style of the walk (words as in RUN): a relaxed lean from the waist, the chest turns over quiet hips, long loose arms that swing past the hips to behind the body
  armLead: 1, armLoose: 0.7,                   // armLoose: 1 = the forearm just hangs from the elbow and swings on by itself, 0 = held stiffly
  twistHips: 0, twistChest: 0.13, hipLean: 0.3, headLean: 0.7, armBack: 0.50, armOut: 0.17,
  tipHips: 0.04, tipChest: 0.08,               // …and tip from side to side this far (rad), towards the foot that lands
  bank: 0,                                     // lean in a turn (see RUN). Upright is safest: leaning inwards he fell over when a fast walk in a circle turned into a run
  leanBack: 0.15,                              // when the stick is let go he leans back this much (rad per m/s too fast)
  roughLean: 0.3,                              // share of that lean he keeps on stairs and broken ground
};

// The relaxed walk: what changes against WALK while all is well (good ground, no turn, no shove). Here he pushes off:
// the pressure rolls from heel to toe, the rear leg lifts him over, and the next foothold keeps the speed right.
export const STROLL = {
  table: [
    { v: 0.0, step: 0.394, duty: 0.609, lift: 0.07, h: 0.985, lean: 0.02, arm: 0.5, elbow: 0.3, strike: 0 },
    { v: 0.7, step: 0.649, duty: 0.665, lift: 0.064, h: 0.987, lean: 0.24, arm: 0.62, elbow: 0.80, strike: -0.3 },
    { v: 1.4, step: 0.477, duty: 0.578, lift: 0.111, h: 0.972, lean: 0.27, arm: 0.68, elbow: 0.85, strike: -0.3 },
    { v: 2.0, step: 0.452, duty: 0.617, lift: 0.123, h: 0.994, lean: 0.29, arm: 0.8, elbow: 1.0, strike: -0.3 },
  ],
  roll: 0.655, rollFrom: -0.0406, rollTo: 0.102, steer: 0.0695,   // how much the pressure under the sole runs by itself (0..1), from where to where (m ahead of the ankle), and how far it may leave that to steer (m)
  rise: 0.9, dip: 0.035, lowAt: 0.12,             // how much the hips follow one smooth wave per step (0..1), how much deeper than the legs demand (m), and when they are lowest (share of the step, 0 = foot lands)
  legInertia: 0.458,                           // how much of the standing leg's own weight the plan counts. Without it the knee gives way under him
  toesHold: 0.1,                             // share of the change of feet in which the old toes keep their full load: that catches the landing
  peel: 1.22, peelAt: 0.198, evenPeel: 0,  // heel-off angle (rad), reached when the foot is this far behind the hips (m). evenPeel 0 = the heel gathers speed, so the leg swings through with a running start
  heelUp: 0.5, heelFrom: 0.0543, heelSpan: 0.325,
  aimReach: 0.33, aimRate: 27.4,             // how far ahead of the hip he aims a foot at most (m), how fast the aim may move (1/s)
  land: 1.15, footAcc: 93.3, clear: 0.0769, swingUp: 0.0132, wait: 0.104,
  heightKp: 80, heightKd: 26.7, trunkKp: 115, trunkKd: 33.8, tilt: 3.42, yaw: 1, copFwd: 0.11, extra: 0.2, gainMax: 0.3, fresh: 1, narrow: 0.65,
};

// Walking backwards while he faces ahead (ways.js): what is different from walking on
export const BACK = {
  full: 0.4,                                   // all of this counts from this speed on (m/s)
  h: 0.96,                                     // hip height (m): lower than ahead, for the leg has to reach back with the ankle up
  strike: 0.25,                                // the foot lands toes first, pointing down this much (rad)…
  heelDown: 0.12, from: 0.05,                  // …and the heel sinks after them in this time (s), if it pointed down more than this (rad)
  extra: 0.35,                                 // he asks for this share more speed than he wants, or he stays too slow
  fold: 0.6, foldTill: 0.5,                    // how far the knee folds in the air (share of what a relaxed walk does), and when it is folded most (share of the swing)
  hang: 0.3, calm: 0.45,                       // in the air the toes hang down no more than this (rad). Sliding faster than `calm` (m/s) he keeps the leg long and quick
};

// Setting off backwards or sideways: his weight goes over the standing foot first
export const STRAFE = {
  fastest: 0.75,                               // top speed sideways (m/s). People do about 0.7. Faster only means more and more short steps with the legs wide apart (at 0.85 it was 168 a minute)
  from: 1.5,                                   // aiming in a run, he turns to face the target once he is slower than this (m/s)
  still: 0.3,                                  // only out of a real stand: moving faster than this (m/s) he is catching himself, and steps at once
  shift: 0.6, near: 0.025,                     // the first foot waits until his fall is this close to where it should be (m), but no longer than this (s)
  inside: 0.04, middle: 0.04, ahead: 0.03,     // that spot: this far inside the standing foot, this far in front of its ankle, and this much further the way he goes (m)
  widest: 0.78, closest: 0.17, quickest: 0.34, // sideways: feet at most and at least this far apart (m, ankle to ankle), and the shortest step (s)
  spare: 0.1, over: 0.1,                       // once he has got up to speed he may lean this much further past the standing foot, and aim a foot this much further out (m). The steady side step balances itself; the strict limits only turned his hips
  rush: 1.6,                                   // swaying too far, the clock may run this much faster so that the foot is down before the spot it needs is out of reach
  h: 0.91,                                     // sideways: hip height (m), so that both legs still reach the floor with the feet wide apart
  hang: 0.12, fold: 0.5,                       // …the toes of the foot in the air hang at most so far (rad); the knee folds this share of the way (0 = as in a careful step)
  strike: 0.1, extra: 0.3,                     // sideways: the foot lands a little on its toes (rad); he asks for this share more speed than he wants
  sideFirst: 8,                                // changing feet, keeping his balance sideways counts this many times more than forward. (In a crouch too)
  longFirst: 4,                                // one foot ahead of the other: how much more falling forward or back counts than sideways while he shifts his weight
  astray: [0.15, 0.2], follow: 0.01,            // moving another way than he wants, or faster, by more than this he goes back to ordinary careful steps, fully after so much more (m/s). Judged by his speed over the last step or so (share, each tick)
  hurryFrom: 0.9,                              // sideways he runs out of leg sooner: the clock speeds up from this share of the longest step on (WALK: 1.1)
  yaw: 1,                                      // how much the soles mind the hips being turned round by the swinging leg (WALK: 0.2). Turned too far, the leg behind him hits the end of its joint and the foot flies up
  eager: 3, most: 0.08,                        // how hard he pushes his weight over there, and from how far away on he pushes no harder (m)
};

export const RUN = {
  // step = time from one landing to the next (s), duty = share of two steps that a foot stands. quick, quickDuty, quickH = the same and the hip height for quick steps.
  // rise = how much higher than he lands he leaves the ground (m), landWith = how fast the foot comes down, times the speed of his fall, soonest = shortest time the path of the foot plans ahead (s),
  // leaveAt = how far behind the body a foot can still push (m), spin, spinFrom = spinHold and spinFrom of a long step
  table: [
    { v: 2.2, step: 0.4, duty: 0.33, quick: 0.385, quickDuty: 0.389, lift: 0.181, fold: 0.4, till: 0.34, hold: 0.15, h: 0.971, quickH: 0.971, lean: 0.33, arm: 0.9, back: 0.6, elbow: 1.4, out: 0.35, hips: -0.2, chest: 0.5, learn: 0.02, strike: -0.05, rise: 0.03, spin: 0.545, spinFrom: 0.5, landWith: 1.4, soonest: 0.053, leaveAt: 0.55 },
    { v: 3.4, step: 0.45, duty: 0.24, quick: 0.33, quickDuty: 0.319, lift: 0.221, fold: 0.33, till: 0.34, hold: 0.15, h: 0.91, quickH: 0.965, lean: 0.425, arm: 1.35, back: 0.82, elbow: 1.55, out: 0.35, hips: -0.2, chest: 0.5, learn: 0.02, strike: -0.03, rise: 0.03, spin: 0.545, spinFrom: 0.5, landWith: 1.4, soonest: 0.053, leaveAt: 0.55 },
    { v: 4.4, step: 0.46, duty: 0.24, quick: 0.303, quickDuty: 0.287, lift: 0.304, fold: 0.335, till: 0.42, hold: 0.12, h: 0.88, quickH: 0.964, lean: 0.514, arm: 1.12, back: 0.8, elbow: 1.57, out: 0.44, hips: 0, chest: 0.4, learn: 0.015, strike: 0.03, rise: 0.05, spin: 0.8, spinFrom: 0.4, landWith: 1.3, soonest: 0.035, leaveAt: 0.57 },
    { v: 4.8, step: 0.4567, duty: 0.2333, quick: 0.2923, quickDuty: 0.2743, lift: 0.337, fold: 0.3367, till: 0.42, hold: 0.1133, h: 0.8767, quickH: 0.9637, lean: 0.5493, arm: 1.0967, back: 0.7667, elbow: 1.58, out: 0.4767, hips: 0, chest: 0.4, learn: 0.015, strike: 0.0533, rise: 0.05, spin: 0.8, spinFrom: 0.4, landWith: 1.3, soonest: 0.035, leaveAt: 0.57 },
    { v: 5.6, step: 0.35, duty: 0.26, quick: 0.271, quickDuty: 0.249, lift: 0.403, fold: 0.34, till: 0.42, hold: 0.1, h: 0.92, quickH: 0.963, lean: 0.62, arm: 1.05, back: 0.7, elbow: 1.6, out: 0.55, hips: 0, chest: 0.4, learn: 0.015, strike: 0.1, rise: 0.03, spin: 0.8, spinFrom: 0.4, landWith: 1.3, soonest: 0.035, leaveAt: 0.57 },
  ],
  sink: 0.136, reachLeg: 0.849, sideFar: 4.982,    // he runs tall, but sinks up to this much (m) when the next foothold is out of reach for a leg of this length (m, a little generous: he always runs a few cm lower than planned); extra weight for reaching sideways
  // (above 4.8 m/s, more than the player can ask for, the steps get short again: over so long a flight the swinging legs pitch him further than the push of one foot can make up for)
  // running on evenly, with a long flight (gait.js #bounce, `brisk` = 0). Quick steps (turns, braking, a shove, rough ground) use the older numbers below
  wave: [0.25, 0.45], pushPeak: 3.4,            // the push of the leg: at its full height from this share of the stance to that one, then fading out. The hardest push he may ask for at the end (times his weight): up on the toes the calf carries no more
  riseMost: 0.08,                               // landed low? He may come up by this much more within one stance (m)
  narrowEven: 0.2,                              // the feet land nearly in one line: this share of `width`. The longer the flight, the further a wide step throws him from side to side
  sinkEven: 0.3, riseEven: 0.2,                 // his hips go down and up more slowly here (m/s), so one crooked landing does not send him into a crouch
  leaveSoon: 0.7,                               // a stance that would end on a straight leg (`leaveAt` in the table) is cut short, down to this share of its time
  legAhead: 1,                                  // how much of the speeding up and slowing down of the swing the leg muscles are told (0..1), so the foot follows its path instead of stamping on the floor
  tipLearn: 0.3, tipMost: 0.4,                  // the swinging legs pitch the chest forward in the air. He learns by how much: share per step, and the most (rad)
  quickLow: [0.06, 0.05], quickWall: [2, 0.8],  // landed this much lower than planned (m, fully after so much more), or a wall to vault within this many metres (plus so much per m/s): quick steps
  quickShort: [0.045, 0.025], quickBehind: 0.4,  // …or still slower than he wants to be by this much (m/s, fully at twice that) and landed with the foot less than this far ahead of his weight (s: he is over it that soon. Running evenly it is 0.06 to 0.07; fully after so much less): quick steps too. Not at his full speed: there one quick step breaks the rhythm, and the next landing is short again
  quickLand: 0.7, quickSpin: 6,                 // `land` and `spinMost` for quick steps
  landReach: 0.03,                              // a turn or stop ordered during the push of a long step: he lands about this much lower than he left (m)
  sinkRate: 1.397, riseRate: 0.06, riseFast: 0.25,  // how fast he may come down and up again (m/s), and up again while speeding up: slower, and he runs off in a crouch after every sharp turn
  trail: 0.299, trailMax: 1.6, trailFrom: 0.5,    // swinging foot: toes point this far below the line of the shin, steepest foot angle (rad), share of the swing after which it turns level to land
  landLower: 0.12, landFast: 3.8,               // left the ground lower than planned, a sprinter counts on landing at most this much lower (m). Only above this speed (m/s): slower he has time to come up again, and has to, or he meets the next wall too low
  brushed: [0.03, 0.03],                        // a foot that is off the floor again for so long (s) and so high (m) right after it came down has not landed at all
  toeRoom: 0.02, toesLand: 0.7,                   // …with this much room between toes and floor (m). A foot tipped further than this (rad) that touches the floor only brushed it with the toes: it has not landed
  // when does he change from the long bounce to quick steps? Fully at 1.3 times one of these: turning (rad/s), way still to turn (rad), sliding sideways ([from, and this much more], m/s), chest off balance.
  // quickBack: how fast he returns to the long bounce (1/s)
  quickTurn: 0.6, quickLeft: 0.3, quickSlide: [0.25, 0.35], quickTrouble: 0.15, quickBack: 1.5,
  // the style of the run: a big turning chest over quiet hips, a real lean, elbows driven back
  twistChest: 0.4,                              // how far the chest turns with each quick step (rad), see `chest` in the table
  hipLean: 0.2, headLean: 0.8,                  // share of the lean that the hips and the head take part in: the bend comes from the waist, and the head goes with the chest
  armTurn: 0.45, armBend: 0.45,                 // arms turned inwards, so the hand comes up in front of the chest and not beside it (rad); how much more the elbow bends per rad the arm swings forward
  bank: 0.8,                                    // lean in a turn, 1 = all that the turn needs. + is OUTWARDS (as it always was, see WALK for the other way)
  armLoose: 0,
  armBoth: 0.6,                                 // both thighs further forward than this on average (rad) is sitting, not swinging: the arms ignore the rest
  armMost: 1.4, armSlow: 0.35,                  // highest an upper arm may swing up behind him (rad from hanging, the lean of the chest counts too), and how long before that it slows down (rad)
  elbowKp: 320,                                 // how firmly he holds his elbows bent (spring per unit of inertia; walking: 140)
  armSoft: 45,                                  // how closely an arm copies the swing of the opposite thigh (1/s). Lower = softer, but it falls behind the legs
  armLead: 1,                                   // 1 = the arm muscles know how fast the arm should move, so it keeps time with the legs; 0 = it trails behind
  width: [0.081, 0.095],
  legKp: 732, legKd: 57.7, capThigh: 233, capKnee: 511,
  trunkKp: 179, trunkKd: 31.2, trunkCap: 136,
  heightKp: 88.1, heightKd: 15.3, bounce: 1,     // …and 1 = the push goes on until the whole body flies up as fast as planned, 0 = only until the hips do
  push: 1, tilt: 2.528, yaw: 1.775,
  copStart: 0.064, copEnd: 0.145, copGain: 0.059, copFwd: 0.08,
  land: 0.85, landDown: 0.55, soonest: 0.053, reach: 0.654,   // foot speed at touch-down: forward (share of the running speed) and down (m/s)
  footAcc: 67.4, footAccV: 3.105,
  airAcc: 30,                                   // how hard the trailing leg may swing forward in the air. The leading leg brakes at that moment, so the two cancel out
  // the big swing of a run and a sprint: fold the leg (`fold` in the table) and drive the knee forward. Half-way the foot takes over again and lands on its spot as ever
  foldFrom: 2.4, foldSlow: 0.9,                 // only above this speed (m/s), and while he is at most this much faster than he wants to be (m/s). Braking, the foot takes its old short way
  foldTurn: 0.35, twistMost: 0.6, twistCalm: 0.15,  // …and not in hard steering: he had to turn further than this (rad), a memory of at most so much (rad) that fades this fast (rad/s), so 1 to 2 s after a sharp turn it is back. Gentle bends keep the big swing
  foldCross: 0.15,                              // …and not for a foot that has to land across the other one, because he slides that way faster than this (m/s), as in a slalom: it needs its whole time to get there
  foldSway: 0.6,                               // …running straight on he may sway this fast (m/s). Refusing the big swing for a little sway made him limp: one leg high, the other low
  foldAcc: 180, legAcc: 120, sideLeg: 85,       // how hard it may fold (m/s²), swing (rad/s²) and move sideways (m/s²)
  landAt: 0.35,                                 // …aiming for a foot that already swings back when it lands: speed over the floor as a share of his running speed
  foldTo: 0.5,                                  // share of the swing after which the foot takes over
  foldHigh: 0.42,                               // a big swing cut short (he brakes): the ankle rises no higher than this any more (m), or the knee flies up to the chest
  foldLean: 0.2,  foldLeanRate: 15, foldEase: 1.5,   // two legs thrown forward so hard pitch the chest forward too. Ask for this much less lean (rad) then, and he gets the lean he should have. How fast that follows, running on and when he turns or brakes (1/s)
  airLegs: 0.728, airFade: 0.12,                  // share of the leftover spin the legs take in the air, fading this many seconds before landing
  half: 0.477, brake: 0.068, brakeEven: 0.12, evenWithin: 0.5,     // touch-down point: ahead by half the stance travel + k·(speed error). brakeEven = that k while he runs straight on and is close to the wanted speed (fading out until he is evenWithin m/s off it): too small and his speed swings up and down for ever
  spinHold: 0.545, spinFrom: 0.5, spinMost: 9,   // end of a stance: how firmly (0..1) and from which share of it he sets the spin he will fly with, and the most he may take along (kg·m²/s). Too little and a braking step tips him over
  unlearn: 2, foldTrim: 0.12,                   // he unlearns this many times faster when he is too fast, and with the big swing the shift may be at most this (m). Set off in a turn with more, and he runs away from his own feet
  trimWithin: 0.7,                              // …plus a shift learned step by step (`learn` in the table), not while he is this much too fast (m/s), and forgotten as soon as he slows down
  crossShort: -0.039, crossLong: -0.033,
  crossFrom: 0.25, crossGain: 0.8, crossMax: 0.4,   // sliding sideways over the standing foot faster than this (m/s), as in a zigzag: the other foot may cross it, this much per m/s, at most so far (m)
  heel: 0.681, heelFrom: 0.514, heelTime: 0.154,      // heel lift: angle at toe-off (rad), when it starts and how fast the heel hands over its load (shares of the stance)
  heelKp: 900, heelKd: 60, toeEdge: 0.19,       // spring that turns the foot over its toes, and where that edge is (m ahead of the ankle)
  legMax: 0.842,                                // longest hip-to-ankle distance a runner may use (m): a dead straight knee kicks back
  legInertia: 1,                                // 1 = the plan counts the weight of the standing leg as it is flung along
  sideAcc: 2.8, slowAcc: 3,   ahead: 1.5,       // limits on the player's wish: turning, after a long bend or a jump (m/s²), slowing down (m/s²), speed asked for beyond what is reached (m/s)
  // speeding up: the push comes from a foot that stands further BACK, and a leg is only so long, so the steps get short and quick
  pushFrom: 0.2,                                // no extra push while he is less than this too slow (m/s)
  pushGain: 4, pushMost: 2, pushRate: 20,       // push asked for per m/s too slow beyond that, the most (m/s²), and how fast it may change (m/s³)
  pushTill: 3.2,                                // no extra push above this speed (m/s): a sprint builds up gently, or he rocks himself over
  pushBack: 0.6,                                // how much further back the foot lands: 1 = all that the push needs, 0 = as in a steady run
  pushReach: 0.5, pushQuick: 0.6,               // a foot stands until it is this far behind the body (m), but at least this share of its usual time
  pushFly: 0.09, pushSwing: 0.36,               // time in the air per step (s). A leg needs at least this long to swing through (s), or it does not get there
  pushToes: [0.2, 0.7],                         // the toes come up in this part of the swing, sooner than in a steady run: hanging toes caught the floor and threw him on his nose
  pushSink: 0.03,                               // hips lower by this much per m/s² of push (m), so the leg can reach back
  turnMost: 3, turnFrom: 2.4,                   // not running yet and wants to run off somewhere behind him (further round than turnFrom, rad): turn at most this fast (rad/s; a walker does 2)
  bendPace: 2.3, bendTill: 1.9,                 // running up to a jump and in the air, #cut is off. Then in a bend he slows down to this at most (m/s, just above a walk), unless the new way is further round than this (rad)
  // turning at a run (character.js #cut): the wanted velocity over the floor goes straight from the old one to the new one, and the body faces along it
  cutAcc: 6, cutSlow: 5, cutPace: 4.2,          // how fast it may change sideways, and how fast he may lose speed in a sharp turn (m/s²; going straight it is slowAcc, or he crawls up to every kerb). In a bend a sprinter wants no more than cutPace (m/s)
  cutLong: 3, cutRest: 2,                       // after this many seconds of hard turning only sideAcc is left; seconds of straight running until he is fresh again
  asideMost: 2.2, behind: 1.2,                  // the wish stays this close to the speed he really has: sideways, and when it drops (m/s)
  faceGain: 4, faceMost: 3, faceUp: 15,         // turning the body that way: rad/s per rad, the most (rad/s), and how fast that may change (rad/s²)
  brakeFrom: 0.8, turnSlow: 2.4,                // new way more than about 143° off (cosine; anything less is run as a tight bend, which keeps far more speed): brake hard. All but stopped he turns at turnSlow ÷ speed
  turnTime: 1,                                  // about this long (s) after a new wish it is no stumble that he still moves the old way
  swingFrom: 3.2, swingSlide: 0.9,              // …slower than this (m/s) he already turns round while the feet still brake, unless he slides sideways faster than swingSlide (m/s)
  // …and the feet (gait.js #corner): how far out to the side the next foot must land to push him round
  cornerMost: 5.5, cornerFast: 3.8,             // hardest push to the side he plans for (m/s²): at a run, and from 5 m/s on, where a foot stands too briefly to catch a body that leans further
  cornerLong: 2.75, cornerBack: 4,              // …after a while of hard turning, and while braking to go back
  cornerPlant: 0.8, cornerRate: 100,            // share of the outward step that this needs on paper (at a sprint the push turns out stronger than planned); how fast the plan may change (m/s³)
  flipFor: 0.8, flipFrom: 1.5,                  // just pushed the other way? Remembered this long (s); from this much on (m/s²) only cornerLong is asked for
  sway: 2.5,                                    // pushes smaller than this (m/s²) are asked for softly: running straight he sways from foot to foot, and fighting that costs speed
  sideFrom: 0.5,                                // from this much side push (m/s²) on, the landing is timed as when braking
  bendBrake: 2, bendFast: 4.3, bendQuick: 0.9,  // sprinting into a bend faster than bendFast (m/s) he brakes a little with every step, at most this hard (m/s²), or his feet land too late and he pitches over them. Those feet still stand at least bendQuick of their usual time
  bendPlant: 0.8, bendCatch: 0.2, bendLean: 0.09, bendSwing: 0.4,   // …and how such a step differs from a real stop, see stopPlant, stopCatch, stopLean and stopSwing
  bank: 0.8,                                    // how much of the lean of the legs the trunk joins in
  // braking: the foot lands further ahead and leaves early, hips low, chest back
  stopBelow: 0.6,                               // …when the player wants less than this (m/s). For a little slower, or a turn, he just coasts: braking hard there made him trip
  stopAcc: 8,                                   // the wished speed drops this fast (m/s²), but never further than this below the speed he still has (m/s)
  stopWait: 0.14, stopEarly: 0.02,              // no braking begins from just before a foot comes down until this long after it (shares of a stride)
  stopGain: 4, stopFrom: 0.2, stopMost: 4,      // brake asked for per m/s too fast beyond `stopFrom` (m/s), and the most (m/s²)…
  stopRate: 40,                                 // …and how fast that builds up (m/s³)
  stopPlant: 1.2, stopCatch: 0.26,              // how much further ahead the foot lands: 1 = all that the brake needs. At most this many seconds of travel in front of the body
  stopLeg: 0.80,                                // …and never further than a leg of this length reaches (m). With a straight leg he hangs in the air until his hips have dropped, and lands sitting
  stopLeg1: [0.84, 0.86],                       // …but the first braking foot (out of a run, out of a sprint) comes out of a long, high flight. Held to 0.80 it had to wait close under him until he had run past it: he slid over it and sat down on the next one as if on a chair. (From 0.86 on he pitches over it at a run)
  stopReach: 0.1, stopQuick: 0.5,               // a braking foot leaves once the body is this far past it (m), but stands at least this share of its usual time
  // the next two: [out of a run, out of a sprint]
  stopFly: [0.05, 0.1],                         // the foot on the ground when he makes up his mind is behind him and cannot brake: only this long in the air after it (s), then the first braking foot is down
  stopSwing: [0.36, 0.42],                      // time a leg gets to swing through from then on (s). Too little out of a sprint and the foot lands beside the other one, and he pitches over it
  stopStay: 0.17, stopDeep: [0.08, 0.08, 0.12], // …this much further (m) when he lands hard: judged by how low his hips will be this soon after (s), beyond so much (m), fully after so much more (m)
  stopStill: [0.8, 0.4],                        // …but slower than this (m/s, fully by so much less) it stands its whole time: he is turning round on it, and there is no flight in which the next foot could get ready
  stopTired: 0,                                 // straight after such a step he turns only as hard as after a long bend (0 = as if he were fresh, 1 = sideAcc)
  stopEarlyPush: 1,                             // 1 = most of the push comes early in the stance, while the foot is still far ahead; 0 = evenly, as in a run
  stopSink: [0.01, 0.02], bendSink: 0.02, stopLean: 0.1,  // per m/s² of braking: hips lower (m; to stop out of a run, out of a sprint, and for a bend or to turn back), chest further back (rad).
                                                // (Told to sink while he brakes to a stop, the leg on the floor carried him too softly, he dropped into the next step and sat down. Both together: 8 of 10 stops out of a run before, now 1 of 4)
  aheadSlow: 0.5,                               // …and this much more while he still runs slower than 2 m/s (gone at 3 m/s: a sprint does not like it)
  slip: 0.03,                                   // the heading waits while the body still slides sideways by more than this share of its speed: turn only as fast as the feet really push him round
  walkBelow: 2.1, stopWalk: 1.6, runAbove: 0.8, riseBy: 0.2,   // walk again below this real speed (stopWalk: when he brakes), run only above that one; how fast the hips come up to walking height (m/s)
  learn: 0.25, gainMax: 0.5, steady: 0.15,
};

// The end of a stop out of a run (halt.js): one foot planted well ahead, the other one closes up beside it, knees give, done
export const HALT = {
  over: 0.3, least: 0.9,                      // he stays on a braking foot if his fall ends no further than this beyond its toes (m), and only if he still moves this fast (m/s)
  overLater: 0.22,                             // the same limit once the foot is down already and has taken some speed away
  stuck: 0.05,                                 // the stick is back? Then only if his fall ends no further than this beyond the ankle (m)
  aside: 0.6, steady: 0.35,                    // …not while he slides sideways faster than this (m/s) or stumbles (trouble, 0..1)
  wall: [0.5, 0.2],                            // a wall closer than this (m), plus so much per (m/s)²? Then no hard stop: a foot far out in front is no use once the wall has taken his speed
  ease: 0.6,                                   // the stick is back, but only for a walk? He brakes until he is no more than this much too fast for it (m/s), and never stands still for it
  hasty: 1.2,                                  // let go in the first quick steps, he stays a runner while he goes faster than this (m/s), until that push has faded
  pushing: 0.5,                                // …nor while he is still speeding up harder than this (m/s²): in those quick steps the braking foot lands too far out, stops him dead behind it, and he falls back
  bend: 0.45, slide: 0.5,                      // …nor while he turns faster than this (rad/s) or slides sideways faster than this (m/s)
  commit: 0.6, finish: 3.4,                    // jump or crouch pressed while a braking foot is further through its swing than this (share)? It lands first. And slower than `finish` (m/s) he stops first and crouches then
  bent: 0.45,                                  // …and no jump while his chest leans further forward than this (sine of the angle)
  close: 0.25, closeFrom: 1.2,                 // it landed further ahead than this (m) and he is still faster than this (m/s)? Then the first one closes up again
  clear: 0.05,                                 // the other foot is carried this high over the floor (m)
  legAcc: 70, quick: 0.1, slow: 0.24,          // the other foot follows as fast as a leg can (m/s²), within these times (s)
  catch: 0.05, behind: -0.28, ahead: 0.3,     // it lands this far short of where his fall gets to, no further behind / ahead of the planted foot than this (m)
  spare: 0.15, far: 0.55,                      // …but his fall may never end further than this beyond that (m): then the foot lands further out, up to this far ahead of the other one (m)
  steps: 3,                                    // still quick, and his fall goes past his toes? Then the foot behind comes along again, at most this many times
  wide: [0.17, 0.55], outside: 0.05,           // …this far to the side of it (m), and this far outside his balance point. (0.34 at most was too little: pushed over by the first foot he fell past the second one)
  stop: 0.05,                                  // both feet down, he takes out what speed is left within about this time (s)
  wider: 0.06, widerAt: 3.4,                   // the foot he may stop on lands this much further out to the side (m), below this speed (m/s)
  slowWider: 0.05, slowAt: 1.9,                // …and this much further still when he is slow already (m, below this speed, m/s). The other foot then lands ahead of it, pushes him back over it, and he slowly tipped past it sideways
  toward: 0.9,                                 // while he stands on one foot he falls towards the other: this share of the way. A foot in front of him and to the side pushes him back AND over to the other side
  front: 0.8,                                  // one foot further ahead than the other: how much more of his weight goes over that one (share per m)
  short: 0.12,                                 // …this far short of that will do (m)
  astray: 0.1,                                 // …unless his fall goes this far to the side of where he should come to rest (m): then the feet need their push for that
  middle: 0.05, firm: 0.6,                     // he comes to rest this far ahead of the middle of his ankles (m). How far beyond his balance point he presses for it
  low: 0.94, give: 14, rise: 1.1,             // the hips give down to this height (m), with at most this much extra push (m/s²)
  riseFrom: 1.5, riseOver: 1,                  // …once he is slower than this, fully so much slower (m/s)
  // the braking steps before that (gait.js)
  soonest: 0.02,                               // the braking foot comes straight down to the floor: its path may be this short (s). With the 0.05 of a run it hung 3 cm above the floor while his hips fell on, and he sank to 0.6 m on nearly every stop
  capThigh: 390,                               // how hard that leg may be swung (rad/s²; a run needs 233). With less it shot 15 cm past its spot, came down late and far out in front, and threw him over
  ready: 0.27, reach: 0.4, waits: 0.4,         // the foot he stands on stays until the other one can be down: it needs `ready` × √(its way to a spot `reach` m ahead of him) seconds. For that the step clock slows down to at most this share
  sinks: 0.85,                                 // of the way down to the lower hips of a braking step he takes this share while a foot stands. All of it took the weight off the foot, and it tipped onto its toes
  past: 0.06, brief: 0.45,                     // a braking foot leaves once he is this far past it (m), but stands at least this share of its usual time
  duckFrom: 0.05,                              // crouch pressed after a stop: he gets down once his hips are no lower than this below a normal stand (m)
  riseGo: 0.8,                                 // …and this fast if he wants to be off another way: with deep knees he has no legs left to turn with. (Straight on that fast is a hop, and he loses the floor)
  riseTurn: 0.6, riseFor: 1.5,                 // …that is: a way further round than this (rad), within so long after a hard stop (s)
  riseBy: 0.9,                                // standing, he comes up out of his knees this fast (m/s)
  heightKp: 90, heightKd: 19,
  swing: 1.5, tilt: 1.2,                       // extra braking the chest pays for by swinging forward (m/s²), and how much an upright trunk matters meanwhile
  lean: -0.2, rest: 0.06, hips: 0.5, trunkKp: 170, trunkKd: 26,     // trunk back while he is fast, upright at the end (rad)
  jumpOn: 0.06, jumpDone: 0.25,                // jump pressed while he stops: he comes to rest at least this much further ahead (m), over his feet instead of behind them, and may crouch for it as soon as he is slower than this (m/s)
  jumpStop: 0.1,                               // …and then takes out what speed is left within this time (s)
  // …but better still he jumps right out of the stop
  leapFrom: 0.9, leapAhead: 0.1, leapUp: 2.35, // the second foot has just come down, at least so far ahead of him (m), and he is still this fast (m/s)? It throws him up at once, at this speed (m/s)
  springIn: 0.35, springOver: 0.02,            // or off both feet: if his weight will be at least this far ahead of the middle of his ankles (m) by the time the legs have pushed (s),
  springFast: 0.8, springAside: 0.3, springGap: 0.12, springLow: 0.7,  // he is no faster than this, straight on and sideways (m/s), his feet are no further apart front to back (m), and his hips this high (m)
  jumpFrom: -0.02,                             // asked to jump, he first gets his weight this far behind the middle of his ankles, − = in front (m). Any further back and he turns over backwards in the air
  arms: 0.45,                                  // arms come forward this far (rad)
  goOn: 0.3,                                   // the stick is back and says straight on: he comes to rest this much further ahead (m), so he brakes less
  overFeet: 0.05, slowFor: 1,                  // …and he goes once his fall ends this far in front of the middle of his ankles (m). To the side or back not before he is slower than this either (m/s)
  done: 0.2, lost: 0.08,                       // standing below this speed (m/s). His fall ends this far beyond his toes: one more step
};

// The first steps out of a stand (launch.js). Pairs are [into a walk, into a run], what lies between is mixed
export const START = {
  on: true,                                    // false = always the old, careful start
  from: 0.7, walk: 1.4, run: 3,                // from this wish on (m/s). Up to `walk` it is all walk, from `run` on all run
  turn: 0.9, still: 0.35, trouble: 0.2,        // only if the way is no further round than this (rad), he stands this still (m/s) and is this steady (0..1)
  sure: 0.04, circling: 0.08,                  // before he puts a foot back he waits this long (s). Has the stick swung round by this much meanwhile (rad)? Then he sets off carefully: started hard into a circle he fell later on
  ramp: 7,                                     // …and not with a ramp or a stair closer than this (m)
  stair: 0.25,                                 // …a stair being whatever leads this far up or down (m)
  steer: 0.3, quit: 0.1,                       // the stick swings round by this much (rad) while he sets off? Then the careful start takes over, within this time (s): speeding up AND turning threw him over in 35 of 48 circles
  swung: 0.2, calm: 0.5,                       // …and not while the stick keeps swinging round: by more than this lately (rad), a memory that fades within this time (s)
  till: 0.85, time: 1.6,                       // over once he has this share of the speed he wants, and after this long in any case (s)
  lean: 0.15, fade: 0.4,                       // seconds until he leans in, and until all this has faded out again
  // the push
  push: [2, 5], most: [3, 9],                  // how hard he wants to push forward (m/s²), and the hardest push his fall may give him: a walk starts gently…
  firstPush: 2.4, firstMost: 4,                // …but not before the first foot is down: with no speed it would come down where it stood
  heel: -0.05,                                 // he presses this far behind the ankle (m)
  hold: [0.1, 0.08],                           // both feet push for so long before the first one leaves (s)
  wait: 0.25,                                  // a foot still on its way down that is to do the pushing: he waits for it, at most this long (s)
  leg: 0.846,                                  // pushing off, the leg is at most this long from hip to ankle (m). Beyond that the heel comes up
  // the feet
  backFrom: 0.15, back: 0.28, backTime: 0.15,  // wants to run with no foot at least this far behind his weight (m)? Then one goes this far behind the other first (m), in this time (s): something to push off from
  frontFrom: 0.08, near: [0.3, 0.22], first: -0.06,    // a foot this far behind him already (m)? Then it pushes and the front one goes first: a short step (s), that lands at most this far behind where it stood (m, − = behind)
  step: [0.4, 0.3], duty: [0.6, 0.5],          // the other first steps: time (s), and share of the stride a foot stands
  behind: [0, 0.13], blend: [0.35, 0.35],      // they land this far behind his weight (m). The nearer he is to `till`, the more they go where they always go: fading over this share of his speed
  ahead: [0.12, -0.08],                        // …but the very first one so far ahead of it (m)
  long: [0.34, 0.34],                          // …and takes this long (s). A longer first step into a walk lets him drift 0.1 m to the side
  knee: [0.66, 0.5], kneeTill: 0.5,            // on the way the knee folds until hip and ankle are this far apart (m), at this share of the swing
  sway: 0.4,                                   // …even while he sways this much more to the side than an ordinary step may (m/s): off feet that stand wide he always does
  rush: 1, catch: 0.85,                        // let go in the middle of it: the steps until so many more feet are down are this much quicker (share)
  runFrom: 0.8, runLead: 0.18,                 // he changes over to a run from this speed on (m/s; any sooner and the rear leg drags his hips down), once his weight is this far ahead of the standing foot (m): a runner presses under the middle of the foot, and nearer than that it does not drive him
  runDuty: 0.5, runDutyTill: 2, boost: 3.5,    // the first running steps hardly leave the floor, for in the air he cannot push: share of the stride a foot stands, back to normal over so many m/s; and how hard he speeds up there (m/s², later RUN.pushMost)
  quick: 3, quickBack: 0.7, quickTill: 4.4,    // then quick steps while this much times the start still counts, back to the long bounce this fast (1/s). Not when he wants to go faster than this (m/s)
  spent: 0.45, spentAt: 1.8, quicken: 1,       // the first running steps: is the standing foot further behind his weight than this (m; more from this speed on, m/s)? Then the other one comes down quicker, by up to this share
  // the body
  h: [0.96, 0.93], tilt: [5, 4],               // hips a little lower, so that the rear leg reaches back further (m); how much a steady trunk matters
  chest: [0.2, 0.42], hips: 0.8,               // lean (rad), and the share of it the hips take part in: he leans as one piece, from the ankles
  arm: 1.6, elbow: 1.4, armBack: 0.5, armTime: 0.05,   // into a run the arms start with the first step: how far they swing, elbow bend and how far back they hang (rad), and how soon they are there (s)
};

// Standing about, relaxed (rest.js). A person is never symmetrical when nobody is looking.
export const STAND = {
  ahead: 0.28, wide: 0.29,                     // one foot this far in front of the other, and this far apart (m)…
  aheadFrom: 0.12, wideFrom: 0.20, aheadStop: 0.08,          // …or less, down to this, if that is where he comes to a stop. (aheadStop: straight out of a walk or a run the last foot lands where he falls to, but at least this much ahead, or he stands like a soldier.
                                               // With 0.11 m he fell in 2 of 500 crouches right after, with 0.08 m in none)
  out: [0.10, 0.50],                           // feet turned out (rad): the one in front, the one behind
  near: 0.18, catch: [0.03, 0.13],             // the last step may land this far from where balance alone would put it (m), if his fall then ends no further behind / in front of his ankles than this (m)
  after: 0.7,                                  // standing with the feet side by side he waits this long (s), then takes one easy step
  most: [0.62, 0.62],                          // feet further apart than this (m, front to back and sideways)? Then he has to step at once. After a crouch he stands up first and takes an easy step when he is up
  long: 0.08, up: 0.86,                        // …if his feet are this much further apart than `ahead` or `wide` (m), once his hips are this high again (m)
  easy: 0.23,                                  // …this far back (m)
  lift: 0.045, stepTime: 0.50, clear: 0.07,    // …he lifts the foot once his weight is this close to the other one (m), swings it for so long (s) and this high (m)
  h: 0.952, hip: 0.085,                        // hip height (m): soft knees. The hip over the loaded leg is higher by this angle (rad), so the other knee bends more
  lean: [0.13, 0.24], shift: [5, 15], move: 1.6,   // weight off the middle by this share (from … to), changing legs after so many seconds, how briskly (1/s)
  settle: 0.9, short: 0.04,                    // just stopped, he takes this long (s) to shift the last few centimetres (m) to the middle…
  brake: 0.15, toes: 0.185,                    // …and until then brakes this much harder than he has to (m/s²), and stands on his toes to the very tip (m ahead of the ankle)
  middle: 0.03,                                // the balance point is this far in front of the ankles (m). A foot that points outward reaches less far forward
  sway: 0.006,                                 // nobody stands like a post: slow drift of the balance point (m)
  hips: -0.03, belly: 0.03, chest: 0.15, head: 0.05,   // tilt forward from hips to head (rad): the back curves a little
  turnHips: 0.13, turnChest: 0.22,             // hips and chest turned towards the foot behind (rad)
  arms: { back: [0.12, 0.34], out: [0.19, 0.21], elbow: [0.52, 0.72] },   // arm on the side of the foot in front / behind (rad)
  look: 0.85, lookTime: [1.6, 5],              // how far he looks round (rad), and how long he looks at one thing (s)
  curious: 0.6, away: 0.35,                    // how often he looks at something that moves, and how often he looks away from the person he stands with
  breath: 0.018,                               // the chest rocks by this much with each breath (rad)
  pushAside: 3,                                // …while he steers his weight to just inside that foot this eagerly
  push: 0.45, over: 0.09,                      // setting off with one foot ahead: the foot behind pushes until his fall carries him this far past the front ankle (m), but no longer than this (s)
  leg: 0.985,                                  // no leg is asked to be longer than this share of its length, or its foot hangs in the air
  passes: 8,                                   // extra solver passes for his joints and soles while he stands
  ease: [0.9, 5],                              // how fast he relaxes, and how fast he is back on duty (1/s)
};

// Reading the floor for the next foothold: a drop of more than `drop` (m) is too deep for one step if there is a stair on the way,
// at most `back` × 6 cm short of the planned spot. Up to `steepest` (rise per metre) a slope is ground to stand on.
// `short` × 6 cm: a step that has to stop shorter than this is worse than a big step up or down (a kerb).
// `retreat`: going down, how far (m) a foot may be pulled back again to reach the stair he has chosen. `again`: the same going up (m).
// `toesOver`: going down, a foot stands if the floor reaches at least this far in front of the ankle (m).
// `pace`: walking speed over high steps (m/s)
export const FLOOR = { drop: 0.22, back: 8, short: 4, retreat: 0.15, again: 0.5, steepest: 0.35, toesOver: 0.04, pace: 0.65 };

// Climbing stairs and kerbs (climb.js). Lengths in m along the way he goes, seen from the ankle; times in s; angles in rad
export const CLIMB = {
  on: true,                                    // false = cross them with the ordinary walk
  step: 0.6, stepDown: 0.62, stepFlat: 0.52,   // time per stair going up, going down, and per step on the level in between: about 100 steps a minute
  slow: 0.7, perRise: 0.8,                     // …with the stick hardly pushed, and how much longer per metre of rise above 17 cm
  both: 0.26,                                  // share of a step with both feet down
  tall: 0.965, hipK: 300, heightKp: 120, heightKd: 20,   // hips this high over the foot that carries, how softly their wanted height changes, and the hip-height spring
  leanUp: 0.21, leanDown: 0.03, arm: 0.8, elbow: 0.55,   // chest lean, arm swing, elbow bend
  tilt: 0.7,                                   // how much a steady trunk matters compared with getting forward. High (5, as in a walk) he stays stiff and falls behind on every stair
  // the balance point and the pressure under the sole
  press: 0.065, heel: -0.035, toe: 0.15, side: 0.026, inside: 0.01,   // where the pressure should be, how far back, forward and sideways it may go, and how far inside the middle of the sole it aims
  leadUp: 0.04, leadDown: 0,                   // aim the balance point this much further ahead
  gripFirst: 0.25,                             // a foot that has only just landed may push sideways or brake this much (share of its load) until it really carries. With full grip it slid away under him
  sideFirst: 20, sideLess: 4,                  // both feet down: getting over the front foot sideways counts this much more than forward; less when he is stuck
  // when may the rear foot leave the floor? Weight this far over the front foot (up or down a stair, on the level), and no more than this beside it
  go: 0, goFlat: -0.1, lean: 0.05, tooFar: 0.13, outside: 0.08, flatFall: -0.03,      // …but at once when he falls this far to the inside or the outside; with both soles flat only when his weight leaves them by this much
  patience: 1.2, heelBack: 0.03, backStep: 0.13, oneMore: 0.16,       // longest wait; heel of the rear foot back down if he sinks back this close to its toes; step back once he is this far behind; one more step if he wants to stop but is this far ahead
  wait: 0.6, hurry: 1.25, hurryMore: 4, hurrySide: 0.35,     // slowest and fastest clock while a foot is in the air, how much faster (up to 0.5) per metre that the pressure would have to go beyond the toes, and when he falls sideways
  // the foot in the air
  commit: 0.7, caught: 0.07,                   // the foothold is settled after this share of the swing; a foot that touches this much too high is caught on an edge
  further: 0.02, furtherUp: 0.08, nearer: 0.05, // how far it may shift along the tread to catch him
  clear: 0.04, clearHeel: 0.03, toeLag: 0.035, brisk: 0.8,    // room over the edges for the toes and the heel, and in front of the toes when he sets off from a stand: the foot follows its path a little late; 1 = lowest top speed forward, 0 = softest start and end
  topAt: 0.55, topDown: 0.42,                  // when the foot is highest going up and down (share of the swing)
  legMost: 0.835, legPush: 0.84, legSink: 0.12,               // longest hip-to-ankle distance for the foot reaching down, and for the rear foot pushing off (for that he sinks no deeper than legSink)
  toesUp: -0.08, toesFirst: 0.3, footLead: 0.12, heelDown: 0.16, ankle: 0.7,   // foot angle in the air and landing on a lower stair (toes first), asked this much ahead of time, how long the heel takes to follow, and how far the shin leans before the heel must lift
  // where the feet go
  wide: 0.17, stand: 0.21, beside: 0.06, narrowest: 0.1, widest: 0.42,     // feet apart sideways: usual, when he stops (and then at least this far outside of where his weight will be), and the limits
  heelRoom: 0.085, heelOver: 0.015, toeRoom: 0.25, ball: 0.13, onUp: 0.065, onDown: 0.13,   // an ankle stays this far off the stair behind it (going down), off its own front edge (going up), off the next stair, and off an edge it may hang its toes over; best spot going up and down
  reach: 0.5, reachStair: 0.56, twoAtOnce: 0.24,             // longest step on the level and to a stair; two low stairs at once only when his weight is already this far ahead
  steepest: 0.63,                              // met at more of an angle than this (0.58 = 30°) he crosses them walking
  askew: [0.2, 0.5, 0.12, 0.62],               // stairs going up at an angle: from this slant to this one (sideways per metre ahead, 0.58 = 30°) he brings his feet this close together and reaches this far to a stair
  // the eyes, and what counts as a stair
  look: 1.7, grid: 0.03, half: 0.045,          // how far, how fine, half the width of a sole
  narrow: 0.17, highest: 0.25, regular: 0.03, least: 0.07,   // shorter than this is no tread, higher is no stair, more uneven is no flight, lower is no step at all
  from: 1.2, till: 1.45, fastest: 1.3,         // he starts climbing with the first edge this near and at most this fast (m/s), and stops with none left within `till`
  // his weight this far behind or ahead of the foot he stands on, or to the outside or inside of it (m)? Then the ordinary walk takes over and catches him
  lost: { back: -0.2, ahead: 0.75, out: -0.12, in: 0.35 },
  // out of a walk he starts climbing only when all is well: at least this fast forward, at most this fast sideways (m/s), feet this far apart sideways, the rear one at most this far behind, hips this high over the lower foot, weight at most this far behind the front foot (m)
  steady: { go: 0.3, aside: 0.4, feet: [0.1, 0.5], long: 0.65, tall: 0.8, over: -0.08 },
  turnRate: 1.3,                               // on stairs he turns no faster than this (rad/s), or the feet cannot keep up on the narrow treads
  turnFirst: 0.9, turnTill: 0.2,               // wants to go this far round? Then he turns first, with ordinary steps, until he faces it this well
};

// Jumping from a run: the last stride comes in lower, then one short strong push
export const LEAP = {
  sink: 0.10, plant: -0.08, width: 0.2,        // hips lower by, foot this much further ahead, and nearly under the middle (share of the step width)
  ahead: 0.057,                                // s of travel the foot must be in front, or the jump waits for the next step
  time: 0.22, full: 0.995, heel: 0.8,          // length of the push (s); it ends early once the leg is this straight; heel-off angle
  tilt: 8, yaw: 8,                             // how much the spin at take-off matters compared with the push
  inertia: 7, lean: 0.3, fold: 4,              // spin to leave with: kg·m² that turn, wanted chest lean at landing, extra for the folding legs
  roll: 5.5,                                   // …and extra towards the leading leg: off one foot, that knee coming up tips him over the other way. Without it he landed leaning 18° to the side (kg·m²/s)
  from: 0.3, till: 0.7,                        // part of the push in which the spin goal takes over from "chest steady"
  knee: { out: 0.40, down: 0.46, toes: 0.35 }, reach: 0.22,      // the leading foot in the air: knee high, foot this far in front of and below the hip (m), toes hanging (rad); it reaches for the floor this many seconds before landing
  turn: 0,                                     // how fast the heading may still turn while he flies (rad/s)
  dive: 0.35, air: 0.42,                       // chest lean at take-off and in the air (rad)
  trail: { back: 0.56, down: 0.48 },           // where the push-off foot hangs in the air, seen from the hip (m)
};

// Jumping from standing: drop into the knees, throw the arms back, and let the push grow out of the drop. One leg leads in the air and lands in front.
export const JUMP = {
  drop: 9, dropRate: 300,                        // how hard the hips drop at the start (m/s²; 9.8 = he lets go completely, but then a foot with no weight on it can slide under him), and how suddenly (m/s³)
  turn: 0.66, high: 1.0, catch: 24,            // lowest hip height of the dip, the height at which he leaves the floor (m), and how hard the legs catch the drop (m/s²)
  keep: 10,                                    // how firmly he keeps to the planned speed on the way up (1/s)
  shift: 0.04, toes: 0.16, centre: 40,         // his weight in front of the middle between the ankles (m): in the dip, and at take-off, when it has to be over the toes of BOTH feet. centre: how firmly it is kept in the middle sideways (1/s²)
  heel: 0.7, heelFrom: 0.6,                    // the heels rise this far (rad), from this share of the push on
  unroll: 0.7, spinFrom: 0.6,                  // the back is straight again after this share of the push; from this share on the spin he takes along counts most
  dipLean: 0.85, dipHips: 0.55, pushLean: 0.25, // chest lean at the bottom (rad), the share the hips take, and the lean while the legs are pushing
  airLean: 0.42, airHips: -0.5,                // in the air the chest curls forward and the hips tuck under it
  landLean: 0.45, softLean: 1.05, softHips: 0.35,  // lean at touch-down and at the lowest point of the landing
  twist: 0.28,                                 // the chest turns away from the leading knee by this much (rad)
  fold: 15,                                    // spin he leaves the floor with, so that lifting the legs does not tip the chest back (kg·m²/s, + = forward). Too little and he lands on his heels, too much (21) and he dives
  split: 0.32, foldSplit: 40,                  // …and this much more per metre that his feet are further apart than `split`, front to back (m)
  back: 0.95, up: -2.6, held: -2.1, wide: 0.95,    // arms: thrown back, swung up, held in the air (rad, − = forward and up), and how far out they balance in the air
  lead: { out: 0.24, down: 0.44, knee: 0.5 },  // the leading foot in the air, seen from the hip (m), and how far its toes hang (rad)
  rear: { out: -0.13, down: 0.70, knee: 0.75 },
  apart: 0.32,                                 // the feet land this far apart, front to back (m)…
  under: -0.1, stop: 0.3,                      // …with their middle this far ahead of where his fall ends (m), which is `stop` seconds of travel after touch-down
  reach: 0.22,                                 // seconds before the landing in which the legs reach for the floor
  soft: 0.55, brake: 24, wait: 0.05,           // the landing gives until the hips are this low (m), with at most this much force (m/s²), stays down for a moment (s)
  even: 0.11, behind: 0.04, evenFor: 1.2,                    // so soon after a stop (s) he also waits until his weight is this close to the middle between his feet (share of their distance)
  patience: 0.45, still: 0.25,                 // asked to jump in the last step before he stands, he waits at most this long for that foot (s), and until he moves slower than this (m/s)
  nod: 0.12,                                   // on the way down the chest leans at most this much further than it is already (rad). Hurried, it pushes him back over his heels
  softGo: 0.74,                                // …but only this low if the player already pushes the stick: he runs straight out of the landing (m)
  wobble: 0.02,                                // off balance by this much (m) he gives up the pose and takes a step
  rise: 0.55,                                  // …and comes up again this fast (m/s)
};

// Crouching: low, one foot ahead, the rear heel up, the chest forward and turned a little: ready to go
export const CROUCH = {
  h: 0.56, walkH: 0.64, fastH: 0.72,          // hip height at rest, sneaking slowly, and at top sneaking speed (m)
  lean: 1.25, hips: 0.38, head: 0.45,          // chest lean (rad), and the shares of it that hips and head take part in
  bend: 12,                                    // how quickly the back bends on the way down (1/s): 12 = there in about 0.35 s
  apart: 0.42, wide: 0.26, heel: 0.75,         // one foot this far ahead of the other and this far to the side (m), the rear heel this high (rad)
  twist: 0.22, swing: 0.15,                    // the chest turns towards the rear leg (rad), and swings this far with each step when sneaking
  ankle: 0.8, walkTilt: 5,                     // an ankle bends this far with the foot flat (rad), beyond that the heel comes up; how much a steady trunk matters when sneaking
  quick: 0.36, shift: 0.05,                    // getting down: seconds for the one step he takes, and how close his weight must be to the other foot before it (m)
  over: 0.5, steady: 0.06, heelRate: 3, tilt: 3,     // share of the weight on the front foot; the rear heel comes up when his weight is this close to that spot (m), and this fast (rad/s); how much a steady trunk matters down there
  heelFrom: 0.86,                              // the rear heel starts to rise when the hips are this low (m)
  wait: 0.16,                                  // he stays this much higher until the rear heel is up (m)
  // The step back while he drops. Hardly any weight is on his feet then, so nothing can be shifted: the rear foot has to go where his weight will be in the middle
  even: 2, room: 0.1, widest: 0.46,            // …sideways: `even` times as far as his weight is from the front foot, plus `room`, at most `widest` (m)
  further: 0.36, least: 0.3,                   // …and back: `further`, less if his weight is far forward, but at least `least` (m)
  still: 0.18, tipping: 0.05,                  // he only lets himself drop when he is this still, and does not sway towards the foot that leaves (m/s)…
  behind: 0.04, patience: 0.4,                 // …with his weight no further than this ahead of the front ankle (m). He tries that for at most so long (s)
  leanBack: 0.03, onFront: 0.1,                // …and meanwhile leans back this much (m) and moves this share of his weight onto the front foot
  settle: 1.1, swayDrop: 0.08, arrive: 0.7,    // for so long after the drop (s) he may be this far off balance without taking a step (m); and told to come up at once, he still goes down first for this long (s)
  duck: 0.55,                                  // on the way out of a walk or a run he only goes down by this share, the rest once he stands
  line: 0.3, beside: 0.1,                      // feet further apart than this (m): falling past the line between them, the foot he falls towards stays and the other one steps. The rear foot may only come along if his weight is this close to the front one (m)
  heelApart: 0.05,                             // the rear heel comes up only if that foot is at least this far behind (m). It must be less than the closest feet he accepts (`apart` − `near`), or he waits half-way down for a heel that never comes up
  ahead: 0.05, sway: 0.03,                     // …leaning this far forward too (m); once down, he may be this far outside his feet for a moment without taking another step (m)
  walkHeel: 0.5, walkFrom: 0.55,                // sneaking, the heel of the standing foot comes up early: this high (rad), from this share of the other foot's swing on
  noWait: 0.5,                                 // sneaking, the clock never waits for his weight to come over the front foot (above this much crouch): while it waited he fell to the side
  heels: 1.7,                                  // setting off he presses with his heels: 1 = as standing up (`goBack` in WALK), more = further back
  firstMiss: -0.1, learnMiss: 0.4, mostMiss: 0,   // how far short of the plan he falls in a step when he sets off (m), how fast he learns it from there (share, each step), and the most he believes sideways (m; learning that made him swing)
  step: 0.47, lift: 0.09, arm: 0.5,            // sneaking: seconds per step, foot clearance (m), arm swing
  armFwd: 0.05, armOut: 0.42, elbow: 0.45,    // arms hang low in front of the body, away from the knees
  turn: 0.3,                                   // has to turn further than this (rad)? then he stands up from the deep crouch into the sneak and steps round
  goFrom: 0.03,                                // from the deep crouch he comes up to this much below `walkH` before he takes a step (m)
  knee: [15, 4], foot: 240, kneeFoot: 1,                   // how firmly the knees are kept pointing forward down there, and the feet kept where they are (N·m/rad, N·m·s/rad)
  glide: 9,                                    // how hard he shifts his weight between the feet down there (m/s²)
  near: 0.3,                                   // getting down, this far off `apart` is good enough (m), so that he goes straight down out of his relaxed stance. Asking for more made him step out twice and lose his balance
  over1: 0.03,                                 // the first foot steps out only once his weight is this far in front of the other ankle (m)
  stopAt: 0.45,                                // halfway down or up he may stop with his feet this far apart, front to back (m)
  goOver: 0.07,                                // …and leans this far past the front foot, so that the rear one is free to come along (m)
  goPast: 0.06, goShort: 0.035,                // …his fall is steered this far past it, and this far short of it is near enough to go (m): his heel is there already, and waiting longer only took him on over the side of it
  goIn: 0.10,                                  // …but stays this far inside it, or he tips over that side (m)
  lost: 0.2,                                   // further off balance than this (m) he forgets about getting down and just catches himself
  calm: 0.3, turnRate: 1.2,                    // moving faster than this (m/s) he does not try to settle down yet; how fast he turns down there (rad/s)
  fastest: 0.95,                               // top sneaking speed (m/s)
  drop: 8, catch: 9,                           // how hard the hips drop on the way down, and how hard the legs catch them (m/s²)
  short: 0.1, dropFrom: 0.8,                   // feet this much closer together than `apart` (m)? Then the rear foot slips back while he drops, if his hips are still higher than this (m)
  stepTime: 0.26, farTime: 0.4, clear: 0.03, land: 0.8,      // …within this time (s), this high (m), and it lands with the heel this far up already (share of `heel`)
  passes: 16,                                  // extra solver passes down there, as in STAND. With 8 his feet creep together by 1 cm a second, until he has to step
  slow: 1.5, rushLean: 0.55, rushStep: 0.44,   // moving faster than this (m/s) he first brakes, with this lean (rad) and this many seconds per step
};

// Sneaking with long slow steps (stalk.js): both feet down while the weight moves over, then one sole carries him while the other foot travels
export const SNEAK = {
  on: true, from: 0.85, turnTill: 3.2,         // not before he is this far down (0 to 1), and not with further than this to turn (rad): that takes the quick steps
  // for each speed: time per step, and how much of it both feet are down (s), foot clearance and hip height (m)
  table: [
    { v: 0.0, step: 1.1, both: 0.40, lift: 0.07, h: 0.60 },
    { v: 0.55, step: 1.0, both: 0.34, lift: 0.08, h: 0.61 },
    { v: 0.95, step: 0.70, both: 0.22, lift: 0.08, h: 0.71 },
  ],
  trust: 0.08,                                 // a foot that has just landed may carry him fully after this time (s)
  press: [0.0, 0.14], inside: 0.015,            // the pressure goes from here to here along the standing sole, seen from the ankle (m), this far inside its middle
  heel: -0.045, toe: 0.15, side: 0.035, half: 0.038,        // …and never further than this (m)
  pull: 4,                                     // how quickly a fall that is off comes back (1/s)
  wide: 0.18, closest: 0.11, across: -0.04, widest: 0.42, least: 0.08, start: 0.42, longest: 0.72, rest: [0.26, 0.24, 0.48],     // feet this far apart; the closest and widest a foothold may be, and the closest well ahead of the other foot; shortest step, longest first step and longest step; stopping, how far ahead or behind and how far aside the last foot lands, and up to how far apart his feet may stay as they are (m)
  ready: [-0.03, 0.05, 0.03, 0.015], patience: 0.9, ease: 0.15, outFor: 0.05, outBy: 0.02,   // the rear foot leaves once his fall is no further than this behind, ahead, to the inside and to the outside of where it should be (m). He waits at most so long (s). Waiting for longer than outFor (s) while his fall is more than outBy (m) past the outer edge, he goes too: waiting on, he only tipped over that edge and backwards
  stance: 0.56,                                // he sets off into a sneak with his feet no further apart than this, sideways (m)
  crooked: 1.2,                                // …and no foot turned further than this against the hips (rad): on one that points backwards the plan is worth nothing
  lost: [0.02, 0.10, 0.30, 0.45, 0.25],        // …gives up when his fall is this far outside both feet, past the outer edge, past the inner edge, when the foothold would have to move this far, or when a shove puts him this far off at once (m)
  again: [0.01, 1.0, 0.0, 0.1],                     // …and takes over again at once when his fall is this far inside his soles (m), he goes no faster than this (m/s) and leans no further than this to the outside of the front foot (m), and he does not go back faster than this (m/s)
  nearer: 0.05,                                // giving up with both feet down, the other foot carries him if his fall is nearer to it by this much (m)
  stopRush: 0.35,                              // told to stop, the free foot comes down this much quicker
  turnFrom: [0, 0.5, 1.0],                     // turning by this much he begins to go slower, by so much more he is down to `turnPace` (rad); the fastest he plans at all (m/s)
  // shoved out of a long step, both feet down, his fall still this far behind the front one, [1] (m), and the feet this far apart, [2] (m)? Then the rear foot stays and pushes for at most [3] s, until his fall is
  // [6] m ahead of the front ankle, unless it is more than [5] m to the rear foot's outside. Past the front foot's outer edge by more than [0] m that foot steps again at once, if the rear one is nearer than [4] m to his fall
  outAgain: [0.06, -0.07, 0.2, 0.25, 0.55, 0.04, 0.05],
  crossFrom: 0.03,                             // …and with his fall this far outside the standing foot the other one may cross over it (m), a little sooner than in a walk
  shaky: [0.8, 0.15, 1.4],                     // after he has given up, for so long (s) he plans no more than this above the speed he has (m/s); and for so long after a shove (s)
  calm: [0.12, 0.3, 0.5, 0.4],                      // quick steps go over into long ones when he is this close to the wanted speed sideways and ahead (m/s, averaged over the last number, s) for so long (s)
  speedUp: 1.2, brake: 1.5, still: [0.03, 0.12],       // how fast the plan changes its speed (m/s²); he has come to rest with his fall this far inside his feet (m), slower than this (m/s)
  keepUp: [-0.08, -0.04],                      // …but the plan gets faster only as long as he keeps up with it: this far behind (m) not at all, this far fully. It ran away from him, and his weight never got over the front foot
  giveWay: [-0.03, 0.015, 4],                  // …and when his weight is still this far behind as the rear foot is about to leave (m), the plan slows down: so much further behind (m) it does so this quickly (m/s²)
  catchRush: 2.5, catchFrom: 0.12,             // just given up, and his fall is further than this from the middle of the standing foot (m)? Then the other foot comes down up to this much quicker
  turn: 0.8, twist: 0.6, turnRate: 1.4, turnPace: 0.5, turnStep: 0.7, drop: 0.9,      // a foothold is turned by at most this much further than he faces, hips and chest go no further than this past the standing foot (rad), and this fast (rad/s). While he turns he plans no faster than this (m/s), and his steps take only this share of their time. Let go, he drops the rest of a turn if it is no more than this (rad)
  push: 3, lean: 1.25, tilt: 3, yaw: 0.5, hipK: 60,     // chest lean (rad), how much a steady trunk matters, how briskly the hips change their height
  arm: 0.3, elbow: 0.7, swing: 0.06,           // arm swing, resting bend of the elbow (rad), and how far the chest turns with each step (rad)
  ankle: 0.9, ankleBack: 0.8, heelUp: 0.35, footDown: 0.2,     // beyond this bend of the ankle the heel comes up (rad): the foot that carries, and the one behind that is about to leave. The joint itself stops at 0.95; how high it is when the foot leaves (rad); time to roll down from the heel (s)
  footAcc: 40, top: 0.45, land: 0.08, strike: -0.12, toeOut: 0.12,   // free foot: strongest push (m/s²), highest at this share of its way, its speed when it touches (m/s), heel first by this angle, turned out by this (rad)
  passes: 16,                                  // extra solver passes, as in CROUCH: with none the one sole that carries him creeps round by 30° in half a second, although it never slides
  hold: 40,                                    // how firmly the ankle keeps a flat sole level (N·m/rad). As firmly as in a walk (300) it moves the pressure by up to 2 cm all by itself, and that is all the room there is
  grip: 0.5,                                   // on one foot he counts on no more grip than this
  follow: 0, slowest: 0.25, quickest: 1.4,    // both feet down, the timetable waits for him if he is behind it, and hurries if he is ahead: by this much per metre, within these limits
  knee: [60, 8],                               // resting, the knees are kept pointing forward this firmly (N·m/rad, N·m·s/rad)
  lies: 0, restH: 0.60, stay: 0.6,                        // at rest his weight lies this far ahead of the middle between his feet, and his hips are this high (m). Told to face another way by more than `stay` (rad) he steps round
  rush: [0.03, 15, 0.8],                       // falling to the side of the free foot by more than this (m), that foot hurries: this much per metre, at most this much faster
  answer: 1,                                   // how fully the foothold answers for what the sole could not put right
  goWait: [0.4, 0.2],                          // told to go while his feet do not stand right yet, he waits at most this long (s), and with a foot still in the air as long as his fall is no further outside the other sole than this (m)
  upAhead: 0.25, upH: 0.80,                    // told to come up, he finishes the step. Meanwhile he asks for no more than this above the speed he has (m/s), with the hips already this high (m)
  hop: [0.0, 0.35, 0.5, 2.7, 0.5, 0.7, 0.6, 0.25],   // told to jump, he does so once his fall is this far inside his feet (m) and he goes no faster than this (m/s). The free foot comes down this much quicker. Take-off speed, and the most of it that goes forward (m/s); how far he straightens up for it (rad); feet no further apart than this (m); and he waits at most so long for his back to be straight (s)
  rise: [0.25, 0.75],                          // told to jump, he first straightens his back: in so long (s), to this lean (rad)
  late: 0.08,                                  // a foot may come down so much later than planned (s) and the timetable goes on from there
  edge: [0.015, 0.03],                         // on one foot: this far off to the outside he begins to put that right first, so much further he does so fully (m)
  sideFirst: 3,                                // both feet down: sideways counts so much more than ahead
};
// Walking quietly: the same way of stepping with the hips higher and the back up. It takes over when Crouch is on and the stick is pushed all the way
export const QUIET = { ...SNEAK,
  push: 2, fastest: 1.0,                       // the stick has to ask for more than this (m/s), and he goes this fast (m/s)
  low: 0.45, from: 0.35,                       // how far down he goes for it (0 = standing, 1 = deep crouch), and how far down he must be to begin
  table: [
    { v: 0.0, step: 0.95, both: 0.30, lift: 0.08, h: 0.82 },
    { v: 0.7, step: 0.82, both: 0.24, lift: 0.09, h: 0.81 },
    { v: 1.0, step: 0.75, both: 0.20, lift: 0.10, h: 0.80 },
  ],
  lean: 0.95, arm: 0.35, elbow: 0.75, armFwd: -0.42, armOut: 0.32, start: 0.5, speedUp: 1.8, turnPace: 0.65,
};

// Falling and getting up
export const FALL = {
  tilt: 1.137, leaning: 0.75, upAgain: 1.5,                   // tipped over further than this (rad) he gives up and goes limp. Leaning forward on purpose (more than 0.3 rad) adds this share of the lean, or a deep crouch counts as half a fall
  rest: 0.45, keen: 0.15,                      // how long he lies still before he gets up (s): normally, and while the player pushes the stick
  one: 0.9, upright: 0.7, high: 0.5,           // from this time on (s) one foot on the floor is enough, if the chest is this upright and the hips this high (m): the other foot takes a step
};

// Shoving the other character. He only gets pushed while a hand really touches him
export const SHOVE = {
  force: 520, time: 0.26,                      // most push per hand (N). It swells and fades while the hand has been on his chest for this long (s)
  reach: 0.75,                                 // "Shove him" is offered when his chest is nearer than this (m). Further off a shove has little force left…
  soon: 0.3,                                   // … and he must still be that near after this long, if he is just walking or stumbling away (s)
  facing: 0.7,                                 // … and his chest must point at him: at least this much (cosine, 1 = straight at him, 0.7 = 45° off)
  wind: 0.08, throw: 0.16,                     // elbows go back until here (s), then the arms fly out within this time (s)
  through: 0.30, arm: 900,                     // aim this far behind the front of his chest (m) with arms this stiff (1/s²): hands that only aim at it lose him at once
  step: 0.6, stepMost: 1.3, follow: 0.3,       // step in: this much faster than he gives way, never faster than that (m/s), and only this long (s)
  lean: 0.30, over: 0.75,                      // how far he leans in (rad), and when the whole move ends (s)
};

// Turning: people look where they want to go first, then the shoulders come round, then the hips. The head runs ahead of the hips by up to
// this much (rad), the chest by this share of the way still to go and at most so far; how fast they get there (1/s)
export const LOOK = {
  head: 1.0, chest: 0.4, chestMost: 0.4, headSpeed: 10, chestSpeed: 6,
  headMost: 3.5,                                // …and the neck never turns faster than this (rad/s): snapping round looks like a bird
  gazeSpeed: 7, restSpeed: 3.4,                 // looking at something interesting on the way, and standing at ease (1/s)
};

export const SPINE = { stiffness: 1000, damping: 40 };   // N·m/rad, N·m·s/rad — implicit springs
// free, lever: an ankle turns its foot with at most `free` (N·m) in the air, and this much more for every newton the floor carries (m: more than the foot is long, for the calf has to pull a moment before the floor pushes back)
export const ANKLE = { stiffness: 300, damping: 6, free: 70, lever: 0.35, fade: 0.02 };

// The named muscles (strands.js): seconds to tense up and to let go, and the joint speed (rad/s) at which they give out.
// Real muscle needs about 0.02 to 0.04 s to build force. Longer = heavier and more human, but harder to balance.
export const STRAND = { tense: 0.003, relax: 0.006, fastest: 40, foresight: 0.5 };

// ── Looks only: the bones of the smooth body (bones.js) ──────────────────────
// Physics never reads any of this. Angles in radians.
export const BONES = {
  shoulder: { from: 0.52, share: 0.20, max: 0.24, turn: [1.4, 2.2], speed: 15 },   // the collarbone starts to lift at this arm height, by this share of what comes on top, at most this far. turn = arm heights between which the shoulder stops thinking of a hanging arm (see bones.js), speed = how fast it changes its mind (1/s)
  // How far each finger bends at its three joints when its number "close" is 1, and how much more or less than its neighbours it closes when the hand hangs loose
  fingers: {
    index:  { bend: [1.35, 1.55, 0.95], loose: -0.07 },
    middle: { bend: [1.45, 1.60, 1.00], loose: 0.00 },
    ring:   { bend: [1.50, 1.60, 1.00], loose: 0.05 },
    pinky:  { bend: [1.50, 1.50, 0.95], loose: 0.09 },
    thumb:  { bend: [0.55, 0.70, 0.75], loose: 0.05 },
  },
  uneven: 0.03,                                 // …and the left hand closes this much more than the right, nobody hangs two equal hands
  hand: { rest: 0.55, run: 0.46, fist: 0.88, fistFrom: [2.2, 3.2], open: 0.10, gun: 0.62, steady: 0.40, speed: 9 },   // "close" when nobody asks for anything: standing, moving, a runner's fist (closing between these two speeds, m/s), catching himself, holding the gun, steadying it. speed = how fast fingers follow (1/s)
  toes: { tip: 0.17, ball: 0.136, edge: 0.200, long: 0.077, speed: 18 },   // heel up: the drawn foot tips at most this much further, so that the ball gets down to the floor and the toes lie flat. Ball, sole edge and length of the toes in m
  breath: { slow: 1.5, fast: 4.2, small: 0.010, big: 0.026, lift: 0.020, tire: 6, rest: 14 },   // breaths (rad/s) and growth of the chest at rest and out of breath, lift of the collarbones, seconds to get out of breath and to recover
  gaze: { max: 0.14, speed: 14 },               // the drawn head runs ahead of the physical one by at most this much, like eyes do
};

// Turning round on the spot (pivot.js): eyes first, then the chest, then the hips, then the feet
export const TURN = {
  from: 0.35,                                  // he only moves his feet for a turn of more than this (rad)
  hipsFrom: 0.10, gain: 5, most: 2.6, up: 14,  // the hips start this much later than the eyes (s), slow down towards the end (1/s), turn at most this fast (rad/s) and get there this quickly (rad/s²)
  twist: 0.85,                                 // how far the hips may turn on a standing foot (rad)
  hip: 1.0, feet: 1.4,                         // how far a foot may be turned against the hips, and against the other foot (rad)
  inward: 0.3, outward: 0.8,                   // a foot that points between this far inward and this far outward may stay where it is (rad)
  step: 0.38, clear: 0.055,                    // time for one step (s), and how high the ankle comes (m)
  turnFree: 1.8, turnTime: 0.3,                // a foot that has to turn further than this (rad) gets this much more time for it (s per rad). Without it the inner foot came down half-way, and a turn right round took four hasty steps
  shift: 0.12, lift: 0.035, early: 0.08,       // the weight goes over in about this time (s); the foot leaves once that is done to within this (m), but not sooner than this after the order (s)
  wide: 0.24, first: -0.14, second: 0.05, ahead: 0.24, behind: -0.02, face: 1.5,   // feet this far apart; how far ahead of the other one the first foot lands, and at most how far ahead or behind the last one, which goes in front if it is further ahead than `behind` (m); a foothold is planned for hips turned at most this far from the standing foot (rad)
  over: 0.8, settle: 0.42, mid: 0.05,          // where his fall ends, as a share of the way to the new foothold: in the middle of a turn, and on the last step. And this far in front of the ankle (m)
  heel: 0.05, toe: 0.12, side: 0.025,          // where under the standing sole the pressure may go (m)
  follow: 0.20,                                // falling somewhere else than planned, the foothold moves along, at most this far (m)
  // wants to walk off that way? For a turn of goFrom to goTill (rad; into a run from runFrom on) he turns his feet first. Less is not worth it, and
  // to go right behind him he sets off at once and turns on the way (WALK.stepOff). As soon as the new way is within goReach of the standing foot (rad),
  // the next foot goes forward by goStep (m), his fall ends this share of the way and this far ahead of that (m), so he keeps going, and the walk starts out this much faster than he moves (m/s)
  goFrom: 0.7, runFrom: 0.95, goTill: 2.45,
  goReach: 1.5, goStep: 0.2, goOver: 0.7, goAhead: 0.22, goSpeed: 0.3,
  goPast: 0.10, goIn: 0.03, goWait: 0.4,       // …but first both feet push him until his fall is this far past the front foot and this far to the inside of it (m), for at most so long (s)
  tilt: 2,                                     // how much an upright trunk matters against landing where planned: the swinging leg pulls at him, and the trunk may give way a little (WALK has 5)
  square: 0.8,                                 // asked to jump, he waits until his feet point the same way to within this (rad)
  calm: 0.35,                                  // …and he begins one only when he moves slower than this (m/s): straight out of a stop, still rolling on, he fell past his feet in the middle of it
  slip: 0.04, offLost: 0.1, lost: 0.45,                                  // both feet down and falling this far outside them, or further than this away from the standing foot (m)? He gives up the turn and catches himself
  look: [0.75, 9, 3.5],                         // the head goes ahead of the hips by at most this (rad), how eagerly (1/s), and no faster than this (rad/s)
  chest: [0.5, 0.35, 7],                       // the shoulders go ahead by this share of what is left to turn, at most this far (rad), and how eagerly (1/s)
};

// ── Actions (actions.js): waving, punching, picking things up … ─────────────
// How the solver behaves
export const ACT = {
  lag: 0.05,                                   // hips turn first, the chest this much later (s), then the arm: that is where the speed of a punch or a throw comes from
  arm: [160, 900],                             // how firmly an arm follows its plan: relaxed (`firm: 0`) and like a punch (`firm: 1`), spring per unit of inertia (1/s²). The strength of the muscles stays what it is
  push: 450,                                   // no joint is asked to speed up harder than this (rad/s²)
  leash: 0.2,                                  // the plan never runs further ahead of the real hand than this (m)
  elbow: [0.4, -0.75, -0.5],                   // where an elbow points unless the action says otherwise: out, up, ahead
  armShare: 0.052,                             // one arm's share of his weight: that much his middle has to give way when it shoots out
  leg: [233, 511],                             // limits for a leg in the air: those of a runner, see RUN.capThigh and capKnee (rad/s²)
  tilt: 3, tiltOne: 1, yaw: [1, 3],                        // how much an upright trunk matters against keeping his balance: on two feet, on one; the same for not being spun round
  ankle: [80, 3],                              // how firmly the ankles hold the soles flat by themselves (N·m/rad, N·m·s/rad)
  over: [-0.028, 0.014, -0.02, 0.10],           // his weight is over one foot when his fall is here: sideways from and to (− = on the inner side, for beyond the outer edge nothing can bring him back), along the sole from and to (m)
  calm: 0.15, start: 0.035, settle: 0.12,      // slower than this (m/s), with his fall this far inside his soles (m) and weight on both feet for so long (s) he stands still enough to begin
  trouble: 0.4, lostTwo: 0.02, lostOne: 0.045, lostStep: 0.13, // breaks off when he is this much in trouble, or his fall is this far outside his soles: on two feet, on one, beside the line to the foot that is just coming down (m)
  sway: 0.45,                                  // how fast his fall may move from foot to foot (m/s). Asked for more, the shift takes longer
  learn: 0.25, learnMost: 0.6,                 // how fast he notices that the floor pushes him differently than planned (s), and the most he allows for it (m/s²)
  toes: [0.02, 0.05],                          // a heel starts to rise when his fall is this close to the edge of the toes, and is free this much further on (m)
  heelTime: 0.2,                               // …and it takes at least so long (s): the floor cannot pull a foot down, so one that goes up faster hops
  leave: 0.35, letGo: 0.55, rise: 0.7, lowest: 0.82, putDown: 0.25,   // giving way: seconds for the trunk, for the arms, to come up when the hips are lower than this (m), and to put a foot down
  clear: 0.07,                                 // a foot on its way to a new place clears the floor by this much (m)
  lands: 80,                                   // …and has landed once the floor pushes back this hard (N)
  knee: [150, 8, 60],                          // how firmly a kneeling leg keeps its knee in front (N·m/rad, N·m·s/rad), and with how much at most (N·m)
  kneeBelow: 0.7,                              // with the hips lower than this (m) a knee on the floor carries him too
  level: 0.07,                                   // to kneel or kick one foot must be at least this far ahead of the other (m)
  patience: 2.5,                                 // asked for while he is busy: he still does it within this time (s)
  palm: [0.016, 0.085, 0.040],                 // half of a palm with its fingers: thickness, length, width (m)
  ballFor: 8, ballsMost: 4, ballDrag: 1.2,     // seconds until a thrown ball is tidied away, how many may lie about, and how fast a rolling one slows down (1/s)
};

// The actions themselves. Every line is one GOAL, from … by are seconds:
//   hand  left, right, front, rear or both → `to` a point seen from the middle between his shoulders [out to that side, up, ahead] (m), arriving at `speed` [m/s].
//         floor: true → the point is seen from the middle between his feet instead. chest: true → the point turns along with the chest. free: true → the arm hangs and swings as usual again. elbow: where the elbow points
//   turn  [hips, chest] (rad), + = away from the side in `toward`, so with toward: 'front' a + turn brings the REAR shoulder forward
//   lean, bow: chest and hips further forward (rad)    weight: 0 = all on the rear foot, 1 = on the front one    ahead, in: weight this far in front of the ankles, and to the inside of the loaded one (m)    high: hip height (m)    brisk: the weight may move this many times faster than usual, for a step in which he lets himself fall forward
//   heel  [foot, angle]: up on the toes (rad)    foot: that foot goes `to` [out, up, ahead], seen from the other ankle, toes hanging by `pitch` (rad). leg: true → `to` is [out, angle, length] of the leg itself, seen from its hip: angle 0 = hanging down, 1.57 = straight ahead; 0.85 m long when stretched. down: true → and stands there
//   again: repeat so often, every: … s. `to` may then hold two points to go back and forth between
// close: fingers, 0 = flat hand, 1 = fist (looks only)    gates: the clock stops at `at` until it is really so (over: his weight is over that foot, inside: his fall is this far inside his soles, m), at most so long (s)    look: eyes on a point [ahead, height] (m)    walking: true → he may do it while he walks    turning: he takes his arms down for a sharper turn than this (rad): with both of them up high he fell in it
const CLAP_ELBOW = [0.3, -0.93, -0.1];
export const ACTIONS = {
  // Measured on the clip (compare/tools/moves.json): hand 0.32 ahead of the shoulder and level with it after 0.8 s, 4 waves of 0.68 s, 10 cm to each side
  wave: { walking: true, firm: 0.5, close: 0.04, goals: [
    { hand: 'right', from: 0, by: 0.75, to: [0.36, 0.06, 0.30], elbow: [0.6, -0.8, 0] },
    { hand: 'right', from: 0.75, by: 1.09, to: [[0.50, 0.04, 0.28], [0.30, 0.06, 0.30]], elbow: [0.6, -0.8, 0], again: 7 },
    { hand: 'right', from: 3.47, by: 4.3, free: true },
  ] },
  // Palms together 0.4 ahead of the chest and 0.2 below the shoulders, every 0.37 s: open slowly, close fast. The claps grow out of the raise.
  // The elbows hang, so the palms face each other. The hands are real plates while he claps (`palms`): they meet, stop each other and make the sound.
  // `wrist`: how far the hands turn outwards at the wrist (rad), or only the fingertips would meet. The point aimed at lies a little beyond the other palm
  clap: { walking: true, firm: 0.8, close: 0.04, palms: true, wrist: 0.6, goals: [
    { hand: 'both', from: 0, by: 0.55, to: [0.15, -0.16, 0.36], elbow: CLAP_ELBOW },
    { hand: 'both', from: 0.55, by: 0.67, every: 0.37, again: 7, to: [0, -0.17, 0.38], speed: [-0.3, 0, 0], elbow: CLAP_ELBOW, claps: true },
    { hand: 'both', from: 0.67, by: 0.92, every: 0.37, again: 6, to: [0.15, -0.16, 0.36], elbow: CLAP_ELBOW },
    { hand: 'both', from: 3.32, by: 4.1, free: true },
  ] },
  // Both fists above the shoulders, stretched up again and again. Slower than the clip, whose balance point leaves the soles
  cheer: { walking: true, turning: 0.7, firm: 0.6, close: 0.9, look: [4, 2.6], goals: [
    { hand: 'both', from: 0, by: 0.55, to: [0.42, 0.28, 0.16], elbow: [0.9, -0.3, -0.3] },
    { hand: 'both', from: 0.55, by: 0.83, again: 7, to: [[0.36, 0.50, 0.13], [0.41, 0.36, 0.17]], elbow: [0.9, -0.3, -0.3] },
    { hand: 'both', from: 2.79, by: 3.7, free: true },
    { lean: -0.12, from: 0.1, by: 0.7 }, { lean: 0, from: 2.8, by: 3.4 },
    { high: 0.93, from: 0, by: 0.55 }, { high: [0.955, 0.93], from: 0.55, by: 0.83, again: 7 },
  ] },
  // Front fist straight ahead at shoulder height. The clip needs 0.1 s, more grip than our soles have and 1.5 times the strength of our waist
  jab: { firm: 1, close: 0.9, look: [4, 1.5], goals: [
    { hand: 'front', from: 0, by: 0.38, to: [0.14, 0.04, 0.26], elbow: [0.4, -0.9, 0] }, { hand: 'rear', from: 0, by: 0.38, to: [0.16, -0.03, 0.22], elbow: [0.5, -0.8, 0] },
    { turn: [0.08, 0.15], toward: 'front', from: 0.1, by: 0.42 },
    { turn: [-0.22, -0.78], toward: 'front', from: 0.36, by: 0.62 },
    { hand: 'front', from: 0.44, by: 0.60, to: [0.09, 0.05, 0.74], speed: [0, 0, 1.5], elbow: [0.5, -0.8, 0] },
    { hand: 'front', from: 0.60, by: 0.98, to: [0.14, 0.04, 0.26], elbow: [0.4, -0.9, 0] },
    { turn: [0, 0], toward: 'front', from: 0.68, by: 1.2 },
    { weight: 0.6, ahead: 0.045, from: 0, by: 0.6 }, { weight: 0.5, ahead: 0.035, from: 0.75, by: 1.4 }, { high: 0.93, from: 0, by: 0.35 }, { high: 0.952, from: 1.1, by: 1.6 },
    { hand: 'both', from: 1.05, by: 1.7, free: true },
  ] },
  // Rear fist. The weight goes to the front foot, the rear heel comes up and lets the hips turn, the arm comes last
  cross: { firm: 1, close: 0.9, look: [4, 1.5], goals: [
    { hand: 'front', from: 0, by: 0.38, to: [0.13, 0.02, 0.30], elbow: [0.4, -0.9, 0] }, { hand: 'rear', from: 0, by: 0.38, to: [0.22, -0.03, 0.18], elbow: [0.5, -0.8, 0] },
    { turn: [-0.08, -0.2], toward: 'front', from: 0.1, by: 0.42 },
    { turn: [0.34, 0.95], toward: 'front', from: 0.38, by: 0.66 }, { heel: ['rear', 0.4], from: 0.34, by: 0.78 },
    { hand: 'rear', from: 0.49, by: 0.66, to: [0.13, 0.0, 0.73], speed: [0, 0, 1.5], elbow: [0.5, -0.8, 0] },
    { hand: 'rear', from: 0.66, by: 1.05, to: [0.22, -0.03, 0.20], elbow: [0.5, -0.8, 0] },
    { turn: [0, 0], toward: 'front', from: 0.74, by: 1.3 }, { heel: ['rear', 0], from: 0.8, by: 1.15 }, { lean: 0.12, from: 0.42, by: 0.66 }, { lean: 0, from: 0.75, by: 1.2 },
    { weight: 0.6, ahead: 0.06, from: 0.02, by: 0.66 }, { weight: 0.5, ahead: 0.035, from: 1.1, by: 1.65 }, { high: 0.93, from: 0, by: 0.35 }, { high: 0.952, from: 1.2, by: 1.7 },
    { hand: 'both', from: 1.15, by: 1.8, free: true },
  ] },
  // Hands to the floor and up again: the hips go back and down so that his weight stays over the soles
  pickup: { firm: 0.4, look: [0.5, 0], gates: [{ at: 0.05, inside: 0.055, most: 1 }], goals: [
    { hand: 'both', from: 0.25, by: 0.95, to: [0.09, 0.08, 0.34], floor: true, elbow: [0.6, 0, -0.8] },
    { weight: 0.5, ahead: 0.045, from: 0, by: 0.6 },
    { high: 0.47, from: 0.06, by: 0.9 }, { lean: 1.2, bow: 0.8, from: 0.06, by: 0.9 },
    { high: 0.952, from: 1.1, by: 1.95 }, { lean: 0, bow: 0, from: 1.1, by: 1.95 },
    { hand: 'both', from: 1.1, by: 1.7, to: [0.16, -0.32, 0.30], elbow: [0.4, -0.2, -0.9] },
    { hand: 'both', from: 1.75, by: 2.5, free: true },
  ] },
  // Down on one knee and up again. The clip drags its loaded foot 57 cm over the floor. Ours lifts it: weight onto the front foot, the other one back onto its toes, then down
  kneel: { firm: 0.3, look: [2.5, 0.8], gates: [{ at: 0.58, over: 'front', most: 1 }, { at: 3.58, over: 'front', most: 1 }], goals: [
    { weight: 1, ahead: 0.025, in: 0.015, from: 0, by: 0.6 }, { high: 0.78, from: 0.1, by: 1.1 }, { lean: 0.25, bow: 0.15, from: 0.2, by: 1.0 },
    { foot: 'rear', from: 0.6, by: 1.15, to: [0.22, 0, -0.52], pitch: 0.9, down: true },
    { weight: 0.5, ahead: 0, in: 0, from: 1.0, by: 1.9 }, { high: 0.545, from: 1.2, by: 2.2 }, { lean: 0.05, bow: 0, from: 1.3, by: 2.0 },
    { weight: 1, ahead: 0.03, in: 0.02, from: 2.7, by: 3.6 }, { high: 0.78, from: 2.9, by: 3.7 }, { lean: 0.35, bow: 0.2, from: 2.6, by: 3.3 },
    { foot: 'rear', from: 3.6, by: 4.15, to: [0.22, 0, -0.14], down: true },
    { high: 0.952, from: 3.7, by: 4.5 }, { lean: 0, bow: 0, from: 3.7, by: 4.5 }, { weight: 0.5, ahead: 0.035, in: 0, from: 4.2, by: 4.8 },
    { hand: 'front', from: 1.2, by: 2.0, to: [0.14, -0.38, 0.34], elbow: [0.6, -0.2, -0.6] }, { hand: 'front', from: 2.7, by: 3.6, free: true },
  ] },
  // A real ball. Wind up over the rear foot, then weight, hips, chest, shoulder, elbow. It leaves the hand in front of him, where the hand is fastest.
  // The hand swings down and far back. Then it rides on the turning chest with a bent elbow (chest: true) and only at the end does the arm shoot out:
  // stretched all the time, the arm is so heavy to turn that the chest stays behind and the hips spin the wrong way instead
  throw: { firm: 1, close: 0.55, look: [6, 1.6], ball: { hand: 'rear', size: 0.055, mass: 0.25, at: 0.2, go: 1.0 }, goals: [
    { weight: 0.35, ahead: 0.03, from: 0, by: 0.3 }, { weight: 0.6, ahead: 0.06, from: 0.32, by: 1.0 }, { weight: 0.5, ahead: 0.035, from: 1.75, by: 2.4 }, { high: 0.92, from: 0.1, by: 0.7 }, { high: 0.87, from: 0.7, by: 1.1 }, { high: 0.952, from: 1.7, by: 2.4 },
    { turn: [-0.4, -0.75], toward: 'front', from: 0.1, by: 0.58 }, { turn: [0.35, 0.8], toward: 'front', from: 0.58, by: 1.06 }, { turn: [0, 0], toward: 'front', from: 1.35, by: 2.1 },
    { lean: -0.08, from: 0.1, by: 0.6 }, { lean: 0.6, bow: 0.2, from: 0.55, by: 1.08 }, { lean: 0, bow: 0, from: 1.35, by: 2.1 },
    { heel: ['rear', 0.4], from: 0.75, by: 1.25 }, { heel: ['rear', 0], from: 1.3, by: 1.7 },
    { hand: 'rear', from: 0, by: 0.36, to: [0.36, -0.36, -0.26], elbow: [0.7, -0.3, -0.6] }, { hand: 'front', from: 0, by: 0.6, to: [0.18, -0.02, 0.42] },
    { hand: 'rear', chest: true, from: 0.36, by: 0.70, to: [0.45, 0, -0.16], elbow: [0.7, -0.5, -0.4] },
    { hand: 'rear', chest: true, from: 0.70, by: 0.88, to: [0.40, 0.18, -0.12], elbow: [0.7, -0.5, -0.4] },
    { hand: 'rear', from: 0.88, by: 1.05, to: [0.36, 0.28, 0.62], speed: [-2, 2, 5], elbow: [0.7, -0.6, 0] },
    { hand: 'front', from: 0.7, by: 1.1, to: [0.25, -0.30, 0.10] },
    { hand: 'rear', from: 1.05, by: 1.47, to: [-0.1, -0.32, 0.40] }, { hand: 'both', from: 1.5, by: 2.3, free: true },
  ] },
  // All his weight on the front foot first, then the knee, then the foot. The chest goes back against the leg
  // Seen from the hip: the folded leg swings forward, and while the thigh is still rising the shin whips out, almost to the full length of the leg.
  // The trunk comes up only when the leg is down again. Both at once turn him the same way, the floor has to hold against it, and that pushed him back onto his heel
  kick: { firm: 0.6, close: 0.8, look: [4, 1.4], gates: [{ at: 0.53, over: 'front', most: 0.8 }], goals: [
    { weight: 1, ahead: 0.05, in: 0.02, from: 0, by: 0.55 }, { high: 0.955, from: 0, by: 0.5 },
    { hand: 'front', from: 0, by: 0.5, to: [0.16, -0.08, 0.28] }, { hand: 'rear', from: 0, by: 0.5, to: [0.18, -0.10, 0.24] },
    { foot: 'rear', leg: true, from: 0.55, by: 0.85, to: [0, 0.5, 0.50], speed: [0, 6, 0], pitch: 0.5 },
    { foot: 'rear', leg: true, from: 0.85, by: 1.04, to: [0, 1.94, 0.84], pitch: -0.1 }, { lean: -0.4, bow: -0.3, from: 0.65, by: 1.06 },
    { foot: 'rear', leg: true, from: 1.10, by: 1.35, to: [0, 0.4, 0.48], pitch: 0.4 }, { ahead: 0.075, from: 0.6, by: 1.0 }, { ahead: 0.025, from: 1.35, by: 1.8 }, { lean: 0, bow: 0, from: 1.4, by: 2.0 },
    { foot: 'rear', from: 1.35, by: 1.78, to: [0.22, 0, -0.12], down: true }, { weight: 0.5, in: 0, from: 1.62, by: 2.4 }, { ahead: 0.035, from: 1.9, by: 2.4 },
    { hand: 'both', from: 1.8, by: 2.5, free: true },
  ] },
};
