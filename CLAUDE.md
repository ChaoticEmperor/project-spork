# Notes for Claude Code

Ragdoll yard: a browser game whose character is an active ragdoll. The owner's rule is **zero keyframe animation**. Everything he does comes from joint torques in a physics engine. Read `README.md` first for the set-up, file map and tuning guide.

## Commands
- `npm start` serves the game on http://localhost:8080 (no build step)
- `npm test` fixed flat-ground scenarios · `npm run yard` bots that play every station (`N=8`, `ROUGH=0.5`, `SUP=0` as env)
- `node test/compare.mjs run|walk <situations|all> <seeds> '{}' '{"RUN.tilt":1}'` success rate for settings side by side
- `node test/look.mjs all 4 '{}' '{"RUN.tilt":1}'` how human he moves, 0 = a person, 100 = hopeless (`look.mjs film <scene> <seed> <from> <seconds> <frames>` draws it)
- `node test/replay.mjs run 4 901 2.8 1.2 30 10 side` film strip of one run → `out/film.png` (needs Python with cairocffi)
- `node test/trace.mjs run 4 901 2.8 3.4` the numbers behind it
- `node test/tune.mjs run 40 14` optimiser, uses every core for a while, writes `out/tuned_run.json`; `node test/apply.mjs out/tuned_run.json RUN` puts the result into `src/config.js`
- `python3 tools/bake_skin.py <base.glb>` rebuilds the smooth body `src/skin-data.js` from the CC0 mannequin of Mesh2Motion. Run it again if PARTS in `src/config.js` changes. It is looks only: physics and tests never read it
- `test/page.py` drives the real page in headless Chrome

## Rules
- Never set the position or velocity of a body part during play. The only outside force is `src/support.js`, and the HUD shows it.
- Torques are always applied in pairs, + on the child and − on the parent.
- Never judge by falls alone: a safe squat falls least. Check the look score and a film strip as well, and run the whole of `npm test` after every merge.
- Balance is chaotic. Judge a change by success rate over 12 or more seeds, never by one run, and confirm on other seeds (`FROM=921`).
- Look for the cause before turning a knob. Nearly every big gain so far was a logic bug found on a film strip.
- Numbers belong in `src/config.js` with a comment. Comments are written for a hobby game developer, in plain words.
- He must play well on a phone: touch controls, about 5% to 10% of a desktop core per character.

## What has been learned
- Ankles need to bend 0.95 rad, or crouching brakes him.
- Footholds must check the whole sole. Heel and toe alone let him stand on a bar. Plan them on fixed ground only; loose crates get kicked aside.
- A foot stands only when it really touches. The engine also lists soles that hover up to 2 cm above the floor.
- The step clock must never jump while both feet are in the air.
- The heading may not run away from the hips, on the spot or in a fast turn.
- A standing leg is not dead weight: at a run its own inertia costs up to a third of the push, so the plan has to count it (`legInertia`).
- A dead straight knee kicks back. Lift the heel or end the push before the leg runs out of length.
- For a jump, do not ask the feet for a steady chest. Ask for the whole-body spin that has the chest upright at landing (`muscles.spinGoal`).
- Hip height follows the reach the next foothold needs: tall on a straight, lower into a turn. Tall everywhere makes the leg run out of length in turns.
- A sprint that rocks a little more each step ends in a fall after 5 to 10 s, so test long sprints (run situation 12). A braking stance must also set the spin he flies off with.
- To speed up, land the foot further back with short quick steps, and bring the toes up early, or they catch the floor.
- Shoved over the standing foot: cross over at once. A short step beside it first is what made him fall at the bags.
- A number that divides by zero (NaN) freezes him for good and looks like "did not fall". `fallen()` in `test/harness.mjs` counts it as a fall. Settings that only WALK or only RUN has must be read from that table, not from `G`.
- Muscles that need 15 ms to tense up make him fall, unless the brain orders force ahead of time (`STRAND.foresight`).
- A long stand needs more solver passes (`STAND.passes`) than a walk. With 6 the soles creep outward until he has to take a step. A pull that holds the feet back only winds him up like a spring.
- Never change the plan under a landing foot. Letting go of a sprint in the first eighth of a step made him fall in 37 of 90 stops, at any other moment in 0 of 102 (`RUN.stopWait`).
- 24 sprints that all start and stop at the same time are one sprint, 24 times. Vary the moment of starting and letting go.
- One foot ahead: before the first step the rear foot must push the body over the front one, and sideways too, or the step comes to nothing.
- A walking leg folds first, then swings, then reaches (`#foldSwing` in `src/gait.js`), planned as seen from the hip. Hanging toes need a height check or they trip him. A step that has to catch him must not fold: with it he fell in 14 of 24 quick reversals out of a run.
- A foot that may not land far enough ahead (`STROLL.aimReach`) cannot brake, and he walks faster and faster.
- Setting off has its own rules: careful at first (`goCalm`), or the first foot lands behind him. Whatever helps a walk to start must be tried on starts into a run too, that is where it made him fall.
- Raising the heel needs the foot target with `tip` and `pivot` (`#heelEarly`), as in the run. The ankle spring alone is pressed flat by his weight.
- Do not learn the walking speed while he is still speeding up. He then asks for far too much and lunges for seconds (`learnWithin`, `chase`).
- Running, straight on (`RUN.table`: `step`, `duty`) and careful (`quick`, `quickDuty`) are two different runs. The long flying bounce looks right but cannot turn or catch a shove, so `Gait.#brisk` changes to quick steps at once when something is up. New looks for the run belong on the straight side only (`1 - gait.brisk`), and need a check with "sprint, then turn 90°": that is where nearly all of them fell first.
- A height measured from the ankle lies while the heel is up: the floor seemed to rise in every step and he ran flat (`Character.#under`). And how long he flies depends on the whole body, not the hips (`RUN.bounce`).
- `RUN` has numbers per speed that `WALK` has not (`out`, `back`, `hold`, …). They stay in `gait.now` after a run: read them only while `gait.running`.
- Arms: tell the muscles place, speed AND how hard to speed up (`RUN.armSoft`), but only at a run. In a walk the same thing made him fall while turning on the spot (10 of 24).
- Speed that swings slowly up and down for ever: the learned shift (`learnTrim`) was quicker than the correction (`brakeEven`). Look at the mean speed per second over 16 s, a mean over a whole run hides it.
- One leg swinging high and the other low is a limp: a yes/no choice per step (`foldSway`) that a little sway can flip.
- The look score measures against real people, the comparison page against a stylised clip. They disagree on the run: the clip bends the swinging knee to 150°, people to about 120°. Say which one you follow.

## State (25 December 2026)
Measured on seeds nobody tuned on. Look score 3.7 (`FROM=1201 node test/look.mjs all 12`), it was about 12 a day earlier. `npm test` 29 of 29. `FROM=1101 node test/compare.mjs run|walk all 24`: 243 of 246 runs without a fall for running, 217 of 222 for walking. Long sprints 24 of 24. Standing to running speed takes 1.8 s. He runs 3.2 m/s and sprints 4.8 m/s. A light steady hand on flat ground (`support.amount` 0.1 to 0.25) hardly changes looks or falls.

## Next
- Weak spots: a 90° turn at a walk (about one in three swings too far, a foot can slide), stopping and turning hard at once out of a run, ramp and stairs at full stick, both feet on each stair going up. Push-off at a walk is weak and the knees still bend a little too much. The walking vault is safe but slow, because he backs up before the hop.
- Stairs and broken ground still borrow a steady hand (`support.roughHand` 0.75; 0.55 fell 8 times in 24 going down stairs, against 2). Smooth ramps need only 0.2 (`slopeHand`).
- `test/tune.mjs` ran for 140 rounds each (`SIGMA=0.05`). The full RUN result looked best but fell 14 times in 192 with quick stick changes, against 4, so RUN now sits half-way between the old numbers and that result. The WALK result fell more on obstacles and was dropped. Next time, weigh the joystick situations more and add the yard.
- Longer, more human muscle delays with more `foresight`, then tiredness.
- Ideas from the Unreal 5.8 Game Animation Sample, as physics only: tackles, a moving-obstacle course. Its clips are not to be used: they are keyframes, and the licence quoted on Epic's forum is Unreal-only.
