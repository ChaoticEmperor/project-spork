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
  ragdoll: (0x0002 << 16) | 0xfffd, // everything except other ragdoll parts
  prop:    (0x0004 << 16) | 0xffff,
  bullet:  (0x0008 << 16) | 0xffff,
  onlyWorld: (0xffff << 16) | 0x0005, // ray/shape queries that must ignore the character
};

// ── The skeleton ─────────────────────────────────────────────────────────────
// half   : box half-extents
// at     : box centre in the standing T0 pose (feet flat on y = 0)
// joint  : where this part hinges on its parent, in the same standing pose
// type   : 'ball' = 3 DOF spherical joint, 'hinge' = 1 DOF about the X axis
// limits : ball → [[x],[y],[z]] radians, hinge → [min,max]
// max    : muscle torque ceiling (N·m). Real humans: hip ≈ 250, knee ≈ 250, ankle ≈ 170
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
    limits: [[-3.0, 1.2], [-1.6, 1.6], [-0.4, 2.6]], max: 110 },
  { name: 'forearmL',  parent: 'upperArmL', mass: 1.8, half: [0.044, 0.175, 0.050], at: [0.245, 1.045, 0], joint: [0.245, 1.210, 0], type: 'hinge',
    limits: [-2.5, 0.02], max: 80 },
  { name: 'upperArmR', parent: 'chest', mass: 2.1, half: [0.052, 0.150, 0.058], at: [-0.245, 1.355, 0], joint: [-0.245, 1.490, 0], type: 'ball',
    limits: [[-3.0, 1.2], [-1.6, 1.6], [-2.6, 0.4]], max: 110 },
  { name: 'forearmR',  parent: 'upperArmR', mass: 1.8, half: [0.044, 0.175, 0.050], at: [-0.245, 1.045, 0], joint: [-0.245, 1.210, 0], type: 'hinge',
    limits: [-2.5, 0.02], max: 80 },

  { name: 'thighL', parent: 'pelvis', mass: 7.6, half: [0.074, 0.215, 0.085], at: [0.095, 0.725, 0], joint: [0.095, 0.940, 0], type: 'ball',
    limits: [[-2.3, 0.7], [-0.8, 0.8], [-0.5, 1.0]], max: 330 },
  { name: 'shinL',  parent: 'thighL', mass: 3.4, half: [0.055, 0.210, 0.065], at: [0.095, 0.300, 0], joint: [0.095, 0.510, 0], type: 'hinge',
    limits: [0.0, 2.6], max: 380 },
  { name: 'footL',  parent: 'shinL',  mass: 1.2, half: [0.050, 0.040, 0.135], at: [0.095, 0.040, 0.065], joint: [0.095, 0.090, 0], type: 'ball',
    limits: [[-0.6, 1.0], [-0.35, 0.35], [-0.5, 0.5]], max: 240 },
  { name: 'thighR', parent: 'pelvis', mass: 7.6, half: [0.074, 0.215, 0.085], at: [-0.095, 0.725, 0], joint: [-0.095, 0.940, 0], type: 'ball',
    limits: [[-2.3, 0.7], [-0.8, 0.8], [-1.0, 0.5]], max: 330 },
  { name: 'shinR',  parent: 'thighR', mass: 3.4, half: [0.055, 0.210, 0.065], at: [-0.095, 0.300, 0], joint: [-0.095, 0.510, 0], type: 'hinge',
    limits: [0.0, 2.6], max: 380 },
  { name: 'footR',  parent: 'shinR',  mass: 1.2, half: [0.050, 0.040, 0.135], at: [-0.095, 0.040, 0.065], joint: [-0.095, 0.090, 0], type: 'ball',
    limits: [[-0.6, 1.0], [-0.35, 0.35], [-0.5, 0.5]], max: 240 },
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
//   strike: foot pitch at touch-down (− = heel first)
export const RUN_FROM = 2.0; // m/s: walk below, run above

export const WALK = {
  table: [
    { v: 0.0, step: 0.42, duty: 0.60, lift: 0.07, h: 0.985, lean: 0.02, arm: 0.5, elbow: 0.25, strike: 0.00 },
    { v: 0.7, step: 0.50, duty: 0.61, lift: 0.07, h: 0.985, lean: 0.03, arm: 0.8, elbow: 0.25, strike: -0.12 },
    { v: 1.4, step: 0.51, duty: 0.59, lift: 0.08, h: 0.985, lean: 0.04, arm: 1.0, elbow: 0.35, strike: -0.22 },
    { v: 2.0, step: 0.45, duty: 0.56, lift: 0.10, h: 0.975, lean: 0.07, arm: 1.0, elbow: 0.60, strike: -0.22 },
  ],
  width: [0.24, 0.12],                       // step width when standing still / at the top of the gait
  legKp: 900, legKd: 60, capThigh: 120, capKnee: 250,   // swing-leg spring (per unit of inertia) and its limits
  trunkKp: 60, trunkKd: 15, trunkCap: 30,    // posture spring
  heightKp: 90, heightKd: 18,                // hip-height spring
  push: 1, tilt: 2, yaw: 1,                  // priorities when the feet cannot deliver everything
  copBack: -0.02, copFront: 0.13, copSide: 0.032, copFwd: 0.05, // where under the sole the pressure may go
  land: 0.5, soonest: 0.07, reach: 0.46,     // foot speed at landing, shortest re-plan horizon, longest step from the hip
  footAcc: 40, peel: 0.75,                   // swing-foot acceleration limit, heel-off angle
  crossShort: 0.11, crossLong: -0.03,        // how close to the midline a short / long step may land
  learn: 0.25, learnMax: 0.45,
};

export const RUN = {
  table: [
    { v: 2.2, step: 0.36, duty: 0.40, lift: 0.20, h: 0.930, lean: 0.09, arm: 0.9, elbow: 1.40, strike: -0.05 },
    { v: 3.4, step: 0.345, duty: 0.34, lift: 0.27, h: 0.925, lean: 0.12, arm: 0.9, elbow: 1.55, strike: -0.03 },
    { v: 5.6, step: 0.285, duty: 0.28, lift: 0.34, h: 0.925, lean: 0.20, arm: 0.9, elbow: 1.60, strike: 0.10 },
  ],
  width: [0.11, 0.09],
  legKp: 900, legKd: 60, capThigh: 350, capKnee: 700,
  trunkKp: 120, trunkKd: 22, trunkCap: 70,
  heightKp: 90, heightKd: 14,
  push: 1, tilt: 2, yaw: 1,
  copStart: 0.03, copEnd: 0.14, copGain: 0.06, copFwd: 0.05,
  land: 0.5, soonest: 0.07, reach: 0.62,
  footAcc: 40, footAccV: 12, airAcc: 4, heel: 0.75,
  half: 0.5, brake: 0.08,                    // touch-down point: ahead by half the stance travel + k·(speed error)
  crossShort: 0, crossLong: 0,
  learn: 0.25, learnMax: 1.6,
};

export const SPINE = { stiffness: 1000, damping: 40 };   // N·m/rad, N·m·s/rad — implicit springs
export const ANKLE = { stiffness: 300, damping: 6 };
