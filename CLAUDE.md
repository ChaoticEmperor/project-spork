# Notes for Claude Code

Ragdoll yard: a browser game whose character is an active ragdoll. The owner's rule is **zero keyframe animation**. Everything he does comes from joint torques in a physics engine. Read `README.md` first for the set-up, file map and tuning guide.

## Commands
- `npm start` serves the game on http://localhost:8080 (no build step)
- `npm test` fixed flat-ground scenarios · `npm run yard` bots that play every station (`N=8`, `ROUGH=0.5`, `SUP=0` as env)
- `node test/compare.mjs run|walk <situations|all> <seeds> '{}' '{"RUN.tilt":1}'` success rate for settings side by side
- `node test/replay.mjs run 4 901 2.8 1.2 30 10 side` film strip of one run → `out/film.png` (needs Python with cairocffi)
- `node test/trace.mjs run 4 901 2.8 3.4` the numbers behind it
- `node test/tune.mjs run 40 14` optimiser, uses every core for a while, writes `out/tuned_run.json`; `node test/apply.mjs out/tuned_run.json RUN` puts the result into `src/config.js`
- `test/page.py` drives the real page in headless Chrome

## Rules
- Never set the position or velocity of a body part during play. The only outside force is `src/support.js`, and the HUD shows it.
- Torques are always applied in pairs, + on the child and − on the parent.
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
- Muscles that need 15 ms to tense up make him fall, unless the brain orders force ahead of time (`STRAND.foresight`).

## State (24 December 2026)
Measured on seeds nobody tuned on (`FROM=941 node test/compare.mjs run|walk all 12`): 108 of 114 runs without a fall for running, 108 of 114 for walking. `npm test` 28 of 28. He runs 3.3 m/s and sprints 4.4 to 4.8 m/s.

## Next
- Weak spots: stopping or turning hard out of a sprint into a walk, turns at a walk while being shoved, the foot of the ramp, swinging bags. The walking vault is safe but slow, because he backs up before the hop.
- Rough ground still borrows a steady hand (`support.roughHand` 0.75). Lower it as footwork improves.
- `test/tune.mjs` has not been run since the running rewrite. A run of an hour on a machine with many cores should help.
- Longer, more human muscle delays with more `foresight`, then tiredness.
- Ideas from the Unreal 5.8 Game Animation Sample, as physics only: tackles, a moving-obstacle course. Its clips are not to be used: they are keyframes, and the licence quoted on Epic's forum is Unreal-only.
