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
