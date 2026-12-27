# Ragdoll yard

An active ragdoll in Three.js and Rapier. There are no animation clips and no keyframes. Every pose comes from joint torques that are worked out 240 times a second and pushed through a physics engine.

Inspired by MetallCore999's active-ragdoll videos.

## Run it

```bash
npm install
npm start            # http://localhost:8080
```

There is no build step. `index.html` loads Three.js and Rapier from a CDN through an import map, and the game is plain ES modules in `src/`. `npm install` is only needed for the tests and the tuner.

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Walk | WASD | left stick, up to half-way |
| Run, then sprint | Shift (keep holding) | left stick, past half-way to run; hold it at the rim to sprint |
| Jump or vault | Space | Jump (reads "Vault" near a wall) |
| Crouch, and sneak | C, then WASD | Crouch, then the stick up to half-way: the less you push, the slower he creeps |
| Quiet walk | C, then WASD with Shift | Crouch, then the stick all the way: faster, half-way up, on long soft steps |
| Aim, fire | hold right mouse, left click | Aim, Fire |
| Shove | G | "Shove him" when he is in front of you, near enough for your hands and not on his way out of reach. Otherwise "Shove me" |
| Wave, clap, cheer, jab, cross, pick up, kneel, throw, kick | 1 to 9 | Actions, then pick one. Wave, clap and cheer also work while he walks |
| X-ray, slow motion | X, T | X-ray, Slow |
| Back to start | R | Tune → Back to start |

## Where things are

| File | Job |
|---|---|
| `config.js` | every number you may want to tune: body parts, limits, gaits |
| `rig.js` | the box limbs: Rapier bodies, joints, joint limits, passive springs |
| `muscles.js` | turns "where each limb should be" into joint torques |
| `strands.js` | the named muscles that make those torques: 42 strands that can only pull |
| `balance.js` | centre of mass, capture point, support polygon |
| `climb.js` | stairs and kerbs, up and down: reads the treads, plans one foot per stair, waits until the weight is over the front foot |
| `gait.js` | the step clock, footholds, step-catching, walking and running |
| `posture.js` | spine, head, arm swing, aiming |
| `rest.js` | how he stands about: one foot ahead, weight on one leg, a look around |
| `pivot.js` | turning round on the spot: eyes, chest, hips, then the outer foot swings round and the other follows |
| `ways.js` | walking backwards and sideways while he faces ahead, and what the quick steps in a crouch need besides: which foot goes first, toes that land first, steps that open and close |
| `stalk.js` | sneaking and the quiet walk: long slow steps, the weight goes over one foot first, and the other one comes down empty |
| `halt.js` | the end of a stop out of a run: one foot stays planted well ahead, the other closes up beside it, the knees give, he stands. Jump pressed meanwhile: he goes off the foot that has just come down |
| `launch.js` | the first steps out of a stand: which foot pushes, where he presses, how far he leans, where the first feet land |
| `actions.js` | wave, punch, throw, kick …: turns a short list of goals (`ACTIONS` in `config.js`) into movement |
| `skin.js`, `skin-data.js` | the smooth body stretched over the 14 parts (made by `tools/bake_skin.py`) |
| `skills.js` | jump, vault, shove, fall, get up |
| `support.js` | the optional hand on the hips |
| `terrain.js` | short rays that find footholds, edges and walls |
| `character.js` | runs all of the above in order, once per physics step |
| `level.js`, `shooter.js`, `input.js`, `view.js`, `sound.js`, `main.js` | the game around it |

Nothing except `view.js` and `main.js` touches rendering, so the same character also runs in Node. That is how the tests work.

## Set it up from scratch

**1. World.** Small fixed steps matter more than anything else for stiff joints.

```js
await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 240;
world.numSolverIterations = 6;
```

**2. Body parts.** One dynamic body with one cuboid collider per limb. Give the limbs human masses (here 74 kg in total). Put the whole ragdoll in one collision group that ignores itself, or overlapping boxes at the joints will fight each other. Round the edges of the feet a little.

**3. Joints.** Ball joints for spine, neck, shoulders, hips and ankles. Hinges for elbows and knees. Set limits on all of them.

In `@dimforge/rapier3d-compat` 0.21, `createImpulseJoint(JointData.spherical(...))` returns an object without the per-axis motor methods. Wrap the same handle to get them:

```js
const raw = world.createImpulseJoint(RAPIER.JointData.spherical(a, b), parent, child, true);
const joint = new RAPIER.SphericalImpulseJoint(raw.rawSet, raw.bodySet, raw.handle);
```

**4. Loop.** Bank real time, spend it in fixed steps, and never try to catch up more than a few steps.

```js
bank += Math.min(0.1, frameSeconds);
let n = 0;
while (bank >= DT && n < 10) { character.tick(); world.step(); bank -= DT; n++; }
if (n === 10) bank = 0;          // too slow: play in slow motion instead of spiralling
```

**5. Sync.** Three.js only ever reads. Each limb is a `THREE.Group` that copies its body's transform, blended between the last two physics steps so motion is smooth at any frame rate.

```js
const alpha = bank / DT;
group.position.copy(part.p).lerp(body.translation(), alpha);     // part.p = position one step ago
group.quaternion.copy(part.q).slerp(bodyRotation, alpha);
```

## What happens in one physics step

1. **Read** every limb's position, rotation and velocity.
2. **Sense balance.** The capture point is the spot where a foot would have to be for the body to come to rest: `ξ = x + v·√(h/g)`.
3. **Decide.** If ξ is inside the feet, the ankles can hold it. If it leaves the feet, take a step toward where ξ is heading. Walking is the same rule used on purpose: place each foot a little short of ξ and you keep falling forward at a steady speed.
4. **Aim the limbs.** Each limb gets a target angle and a damped spring toward it. The swing foot follows a least-effort path that is planned again every step, so a shove bends it and never snaps it.
5. **Pull.** The springs ask for accelerations. `muscles.js` works out the push from the floor those need, shares it between the soles that really touch (respecting friction and foot size), then sums torques from the tips of the limbs to the pelvis. The named muscles in `strands.js` make those torques. Each one acts on two bones, plus on the child and minus on the parent.

Step 5 is why the springs can stay soft. Gravity and floor contact are already accounted for, so the springs only correct errors.

## Actions: goals instead of poses

An action is a short list of goals in `ACTIONS` (`config.js`): "this fist to that point by 0.6 s, still moving at 1.5 m/s", "turn hips and chest so far", "weight onto this foot", "this foot to that point, and stand on it". `actions.js` turns every goal into movement with one and the same solver:

1. From where the hand or foot really is, it plans the smoothest way to the goal. That curve follows from place and speed at both ends, nobody draws it. It is worked out again 240 times a second.
2. Two-bone geometry gives the angles for shoulder and elbow, or hip and knee. The muscles are told place, speed and push. With the place alone their own damping would fight every quick move.
3. For the weight, the capture point is what gets steered from foot to foot. The feet then only have to push from behind, and the new foot never has to catch him.
4. A `gate` stops the clock until something is really so: no foot leaves the floor before his weight is off it.
5. Shoved, off balance, or you push the stick? The action gives way at once. If a foot is in the air, it comes down where he is falling to.

What went wrong while these moves were built, so you need not find it again:

- **Steer his fall, not his weight.** Plan the weight itself from foot to foot and the new foot has to brake it from beyond its own edge. He topples.
- **Slow weight shifts need soft ankle and knee springs.** The stiff ones are not in the plan and push him sideways by 25 to 30 N.
- **A heel that rises too fast hops.** The floor can push a foot but not pull it down.
- **Give a leg a goal it can only reach stretched.** The first kick aimed at a point 0.64 m from the hip. The leg is 0.85 m long, so the plan itself asked for a bent knee.
- **Plan a kick as a leg moves:** how far it has swung up and how long it is, seen from the hip (`leg: true`). In a straight line the foot runs right past the hip, and there the knee folds up and flicks open.
- **The knee points ahead of the leg, not ahead of him.** As soon as a leg rises above level, "always forward" flips the knee over and the hips spin round.
- **Never straighten the trunk while a leg comes down.** Both turn him the same way, the floor has to hold against it, and that pushes him onto his heel.
- **A stretched arm is too heavy to throw with.** The chest stays behind and the hips spin the wrong way. Keep the elbow bent while the chest turns (`chest: true`) and shoot the arm out last.

A new action is one more entry in `ACTIONS`. `node test/actions.mjs 12 myaction` plays it from a stand, after a stop, shoved, broken off by the stick and twice in a row. `none` instead of a name shows how often he falls in the same situations without any action.

## Bones and muscles

The skeleton is 14 rigid bones with human weights and 13 joints. `muscles.js` works out the torque each joint needs, and `strands.js` makes it the way a body does: with 42 named strands (quads, hamstrings, glutes, calves, biceps and so on) that are fixed to two bones and can only pull. Each strand has a lever arm, a strength limit, a short delay before it tenses, and gets weaker the faster it shortens. If the strands cannot deliver a torque, the joint does not get it.

Not every direction has strands yet. The joint between belly and chest has none at all, nothing makes a joint twist about its own length (hips, shoulders, ankles, waist, neck), and the neck has none for tilting sideways. There the torque from `muscles.js` goes straight to the bones, held back only by the joint's own torque limit. It is still a pair, plus on one bone and minus on the other. The spine and the ankles also have a springy "tissue" inside the physics engine (`SPINE` and `ANKLE` in `config.js`) that works beside the muscles.

The delay is the interesting knob. At 3 ms he is about as steady as with instant muscles, because `foresight` lets the brain order force a little ahead of time. At 15 ms without foresight he falls over at once. `STRAND` in `config.js` holds these numbers. Tap X-ray in the game to see every muscle light up as it pulls.

## Tuning without explosions or jitter

Work in this order: stand, step in place, walk, run. Start with hip support at 100% and lower it as each stage works.

| You see | Likely cause | Try |
|---|---|---|
| Limbs explode in one frame | stiffness × step² is too big | halve the timestep before you touch solver iterations |
| Fast buzzing | damping too high for the step | keep `kd · dt` well under 1 |
| Slow wobble | damping too low | set `kd = 2·√kp`, then adjust by ±30% |
| A knee or elbow snaps | a target jumped | re-plan from the current target, never from zero, and cap its acceleration |
| A leg whips or kicks when straight | the knee is at its singular point | keep the leg at 98–99% of full length at most, and end a push before it gets there |
| Feet chatter | hard contact on box corners | round the feet, fade each foot's load in and out |
| Character floats or drifts | torque without its opposite | child gets +τ, parent gets −τ, always |
| Sags at a fixed angle | gravity is not compensated | add the gravity torque, do not raise stiffness |

More rules that paid off here:

- **Write stiffness per unit of inertia** (`kp` in 1/s²), then multiply by the limb's inertia. One number then suits a heavy thigh and a light forearm.
- **Put steady stiffness in the solver.** Rapier's joint motors are implicit and stay stable at values that would explode as hand-made torques. Spine, ankles and passive joint damping use them.
- **Cap everything.** There is a limit on angular acceleration, a torque limit per joint and a friction limit per foot.
- **Check joint limits before you blame a gain.** An ankle that could not bend far enough cost this character three quarters of its crouch-walking speed.
- **Change one thing at a time** and run the tests. Balance is chaotic, so judge by success rate over many runs.

## How honest is the physics?

- Standing, walking, running, sprinting, jumping, crouching, aiming and catching a shove use muscle force only.
- **Rough ground:** on stairs, bars and ramps a steady hand on the hips switches on. Untick it in the Tune sheet to see the character cope alone. It falls much more often. This hand is not a rare helper: over the yard's obstacles it is on about 70% of the time and pushes with 12% of his weight on average (bots that play the whole yard: 55% and 11%). It stays on for a second after the last step, so part of that is on level ground. On flat ground it is off.
- **Vaulting** and **getting up** also borrow that hand, like a gym teacher spotting you. The HUD shows how much is in use.
- **Shoving** the other character only works while a hand really touches his chest. He steps in as he pushes, or the arms would soon be too short. From close up a shove throws the other one over about half the time or more, at the edge of your reach it only sends him back a few steps. He gets the push at the point of touch and you get the same push back, in the opposite direction. "Shove me" is a push from nowhere, there for you to test his balance.
- The only time a body is moved directly is "Back to start".
- He still falls. In random play on settings nobody tuned on (joystick moves, shoves, stairs, vaults, jumps), about 98% of runs end without a fall. A thumb that works the stick hard is another matter: over seven patterns he falls in about 1 of 9 runs of 8 seconds, and in about 1 of 4 when it zigzags. On single obstacles about 1 try in 10 ends in a fall or gets stuck. A hard enough shove will always win.

## Tests and tuner

```bash
npm test                                # 35 checks, headless
node test/compare.mjs run all 12        # success rate over random situations
node test/stick.mjs                     # a player who works the stick: circles, zigzags, jumps in a turn
node test/sprint.mjs                    # 8 seconds flat out, 24 times
node test/stairs.mjs both 6             # stairs of many shapes: which foot lands on which stair, falls, help from the steady hand
node test/obstacles.mjs all 12          # every obstacle of the yard from many starts
node test/golden.mjs                    # did the motion change at all since the last commit?
node test/gate.mjs --quick              # worse than the last commit? A few minutes. It can say no, never yes
node test/gate.mjs main . --film        # the full answer against any version, with film strips
node test/gate-odds.mjs                 # how often is the gate itself wrong? Rolls dice with the last gate's fall rates
node test/ways.mjs                      # backwards, sideways, sneaking: how steady is he?
node test/stop.mjs                      # stopping and setting off: seconds, metres, extra steps
node test/start.mjs                     # setting off out of a stand: how quick, where the feet land, falls
node test/sneak.mjs                     # sneak and quiet walk: rhythm, soft feet, turning, stopping, shoves
node test/crouch.mjs 24                  # into, out of and around the crouch: falls and sideways lurches
node test/look.mjs all 4                # how human he moves: 0 = a person, 100 = hopeless
npm run yard                            # bots play every station of the yard
node test/tune.mjs walk 40 14           # let an optimiser look for better gait numbers
node test/film.mjs run 4 0.7 20 10 both # draw a film strip (needs Python with cairocffi)
```

## Ideas behind it

- Coros, Beaudoin, van de Panne: *Generalized Biped Walking Control* (2010), https://www.cs.ubc.ca/~van/papers/2010-TOG-gbwc
- Pratt et al.: capture point and step recovery (2006)
- Raibert: hopping and running machines, foot placement for speed control

## Credits

The smooth body is the mannequin of [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app) (CC0), fitted to the physics parts. Only its shape is used, none of its animations.
