# Notes for Claude Code

Ragdoll yard: a browser game whose character is an active ragdoll. The owner's rule is **zero keyframe animation**. Everything he does comes from joint torques in a physics engine. Read `README.md` first for the set-up, file map and tuning guide.

## Commands
- `npm start` serves the game on http://localhost:8080 (no build step)
- `npm test` fixed flat-ground scenarios · `npm run yard` bots that play every station (`N=8`, `ROUGH=0.5`, `SUP=0` as env)
- `node test/compare.mjs run|walk <situations|all> <seeds> '{}' '{"RUN.tilt":1}'` success rate for settings side by side
- `node test/gate.mjs [old] [new]` **the merge check**: both versions play the same seeds, one verdict. Exit code 0 yes, 1 no, 2 broken, 3 = `--quick` saw nothing bad, which is no yes. Default: HEAD against the files on disk. `--quick` for a first look (it misses more than half of the medium-sized mistakes), `--film` for strips in `out/gate/`, `--cost=0.3` allowed extra % of a core, `FROM=` first seed
- `node test/gate-odds.mjs [--quick]` how often the gate itself is wrong, worked out from the last gate. Run it after changing a rule or a number of runs in the gate
- `node test/golden.mjs [old] [new]` fingerprint of 16 scenes. Use it for a clean-up that must not change the motion
- `node test/stick.mjs [name|gate|all] <runs> <first seed>` hard stick play · `node test/sprint.mjs` long sprints · `node test/obstacles.mjs [station|all] <runs>` every obstacle, and how much the steady hand did
- `node test/look.mjs all 4 '{}' '{"RUN.tilt":1}'` how human he moves, 0 = a person, 100 = hopeless (`look.mjs film <scene> <seed> <from> <seconds> <frames>` draws it)
- `node test/replay.mjs run 4 901 2.8 1.2 30 10 side` film strip of one run → `out/film.png` (needs Python with cairocffi)
- `node test/trace.mjs run 4 901 2.8 3.4` the numbers behind it
- `node test/tune.mjs run 40 14` optimiser, uses every core for a while, writes `out/tuned_run.json`; `node test/apply.mjs out/tuned_run.json RUN` puts the result into `src/config.js`
- `python3 tools/bake_skin.py <base.glb>` rebuilds the smooth body `src/skin-data.js` from the CC0 mannequin of Mesh2Motion. Run it again if PARTS in `src/config.js` changes. It is looks only: physics and tests never read it
- `node test/stairs.mjs up|down|both <runs> <first seed> [shapes|yard|kerb|slant|run|stop|turn|one]` stairs: which foot on which stair, falls, lean, what the steady hand does
- `node test/turn.mjs 8 '{}' r90,s45` how fast he turns, how much speed he keeps, how far he leans
- `node test/spot.mjs 1 12 '{}' 45,90,135,178` turning on the spot: steps, and when head, chest, hips and feet face the new way (`90@1.35` = he walks off that way)
- `node test/ways.mjs [back,left,right,sneak|all] <runs> <first seed> '{"BACK.strike":0.15}'` walking backwards, sideways and in a crouch: drift, step width, how far hips and chest turn, falls
- `node test/sneak.mjs [runs] [first seed] [creep|sneak|fast|quiet|all]` sneak and quiet walk: rhythm, how softly the soles land, turning, stopping, shoves
- `test/page.py` drives the real page in headless Chrome

## Rules
- Never set the position or velocity of a body part during play. The only outside force is `src/support.js`, and the HUD shows it.
- Torques are always applied in pairs, + on the child and − on the parent.
- Never judge by falls alone: a safe squat falls least. Check the look score and a film strip as well, and run the whole of `npm test` after every merge. Nothing is merged unless `test/gate.mjs` says yes.
- Balance is chaotic. Judge a change by success rate over 12 or more seeds, never by one run, and confirm on other seeds (`FROM=921`).
- Seeds: tune on 1 to 899. Work package N of the skeleton plan confirms on 10000 + 100 × N (`FROM=`). 20000 and up belong to the gate: never tune on them.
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
- A push only counts when a hand touches his chest. Standing close, the hands meet his hips and arms first: a push spent there does not tip him over. He also gives way faster than soft arms can follow, so step in, aim behind his chest and use stiff arms (`SHOVE` in `src/config.js`).
- With over 20 patterns in the gate, plain luck makes one look worse with p < 0.05 in about every fourth gate. That is why whatever looks worse plays again on fresh seeds before it counts.
- Muscles that need 15 ms to tense up make him fall, unless the brain orders force ahead of time (`STRAND.foresight`).
- A long stand needs more solver passes (`STAND.passes`) than a walk. With 6 the soles creep outward until he has to take a step. A pull that holds the feet back only winds him up like a spring.
- Never change the plan under a landing foot. Letting go of a sprint in the first eighth of a step made him fall in 37 of 90 stops, at any other moment in 0 of 102 (`RUN.stopWait`).
- 24 sprints that all start and stop at the same time are one sprint, 24 times. Vary the moment of starting and letting go.
- In a crouch the rear heel may only rise as far as the hips have come down (`CROUCH.heelFrom`). Any sooner and the straight leg drags the foot forward and he loses his stance.
- Braking hard and folding into a crouch at the same moment throws him over the front foot. With crouch pressed he runs out softly.
- The physics itself is sound (checked: 9.81 in the air, no outside pull, no spin out of nothing, grip never above the soles' 1.1). What feels wrong is what the planner asks for.
- The floor must be an endless plane (`addFloor` in `src/level.js`). Under a very wide box Rapier now and then reports a contact 10 m deep under a standing foot and kicks the whole body up.
- Braking pushes at the feet, below his weight, so it tips him forward: at 4 m/s² the foot has to stand about 0.37 m ahead of the centre of mass. Lean back more or brake less.
- The loose numbers of the stroll are for walking only. Standing still with them he drifted off whenever he went down into a crouch.
- A relaxed walking arm: upper arm about 15° back on average, elbow bent about 43°, the forearm held loosely (`armLoose`).
- Never plan a step further round than the turn that is left (`turnLeft`), or his weight swings past the new way and has to come back: that is what looked drunk when he was steered.
- Turning on the spot is not marching on the spot. `pivot.js` plans two steps for 90°: weight onto the inner foot, the outer one swings round. The swinging leg pulls at him with up to 100 N·m, so the fall never ends quite where planned and the foothold has to move along. The first foot must land behind the other one, where his weight already is, or he ends up falling backwards.
- An ankle can push no harder than the floor pushes back (`ANKLE.free`, `ANKLE.lever`). With the full pull of the calf on a foot that has just lost the floor, one tick spins it like a top and throws the leg up. Too strict a limit makes him weak when he sets off: the calf has to pull a moment before the floor answers.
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
- Speed that swings slowly up and down for ever: the learned shift (`learn` in the run table) was quicker than the correction (`brakeEven`). Look at the mean speed per second over 16 s, a mean over a whole run hides it.
- One leg swinging high and the other low is a limp: a yes/no choice per step (`foldSway`) that a little sway can flip.
- The look score measures against real people, the comparison page against a stylised clip. They disagree on the run: the clip bends the swinging knee to 150°, people to about 120°. Say which one you follow.

- Sideways push is decided by where the foot lands, nothing else: `out` beside him gives out × g ÷ height. So work out the sideways speed he will have at touch-down and place the foot for the speed he should leave with (`gait.js #corner`). Correct small sways softly, or a straight sprint loses 0.7 m/s.
- `roll` + is to the RIGHT. The trunk leaned out of every bend until 25 December because of that sign.
- Turning back at a run he must stay a runner while he passes zero speed. As a walker he falls.
- Told to run back while he is still setting off (a walker at 0.5 to 1.5 m/s) the wish must go straight from the old way to the new one (`b.back` in `character.js`, `WALK.backFrom`). Tied to where he faces, it swept round through the side, his feet followed it, and he fell a second later.
- A braking step is planned short. If he comes to a stop on that very foot, it must stand its whole time after all (`RUN.stopStill`), or the next foot is not ready and he drops.
- Turning back at random moments falls in 1 to 6 of 100 runs of 8 s, and the rate jumps about from one set of 400 seeds to the next. Compare over 1200 seeds or more, on seeds nobody has picked because of their falls.
- Sprinting into a bend he must lose a little speed, or his feet land too late and he pitches over them. But a braking foot that also leaves early throws him down: in a bend it has to stand almost its full time (`bendQuick`).
- `trouble` may only count what he did not mean to do. The wanted lean in a bend counted as a stumble, and he held his arms out like a tightrope walker in every turn.
- A skill that sets `speed` must not leave the old `vDes` behind: after a vault he fell for that.
- The camera that swings behind him also turns the way the stick points. Too fast, and a slanted stick is an endless bend.
- Backwards the TOES land first and the heel sinks after them (`BACK` in `src/config.js`, `ways.js`). With the ankle still up the knee is bent as the foot takes the weight. On a straight leg every step was a jolt of 0.25 m/s, and he staggered.
- Going back, toes on the floor in the second half of the swing ARE the landing. Taken for "caught", the foot was pulled up again, he floated on for 0.15 s and came down far too fast.
- The ankle's own damping drags a swinging foot along with the shin (about 13° at the back of the swing). `freeAnkle` in `ways.js` lets it damp towards standing still in the world. Walking ahead still has this fault.
- Before the first step sideways or backwards the weight has to be over the foot that stays, and the foot that goes is the one that carries less.
- Both feet down, one ahead of the other: "push forward" and "push sideways" are one and the same choice, the point on the line between the soles. Sideways has to win while he walks, for the legs do not cross.
- A sneaking man's hip height must not follow his momentary speed: it went up and down with every sway to the side and pumped him up (`fastH`).
- Do not learn drift from the steps that set him off. His weight goes to one side on purpose there.
- A plan that no leg can carry out ends in a fall. Sideways he planned for full speed at once, his weight ran past the leading foot, and the next foot had to land 0.94 to 1.2 m out. Look one step ahead (`inReach`, `place`, `soon` in `ways.js`): his lean grows about threefold in a step.
- Cut a foothold short only while the side step runs calmly. When he has to catch himself the long step is right: clipped at 0.78 m there he fell in 12 of 40 shoves instead of 4.
- An average that starts at zero lies: coming out of a run, his slide counted as a calm side step for half a second.
- Aim pressed in a run: he first runs out the way he is going (`STRAFE.from`). Turned sideways at 3 m/s, he has to throw one leg over the other.
- How long he flies is decided by the push, and the push by its plan. The old plan wanted the hips back at landing height when the foot left. So just as leg and calf stretched, it pulled him down again and a third of the flight was gone. Now it starts from how he really came down (`gait.js #bounce`).
- Up on the toes the calf carries only about 2.5 times his weight. So the push has to be long and even (`RUN.wave`), and most of it done before the heel comes up. A sprint of fewer than about 150 steps a minute would need more than that.
- A foot that is down a little too early lands under him instead of ahead of him: the leg is straight, he runs past it and the next flight is short. It has to come down as fast as the body falls (`landWith`).
- A table row stays in `now` when he changes from run to walk. A number that only RUN has must be read with `this.running`, or the walk quietly uses it: that made him fall on the ramp two seconds after a run.
- When he bounces long, the moment of an order counts even more. "Sprint, then turn after exactly 4.5 s" always met the same foot: the same version fell 11 times in 48, and not once in 48 with the moment spread over a stride.
- What he learned about the long flight (`tips`) must survive the quick steps in between, and while he still speeds up out of a turn a foot that lands hardly ahead of him means quick steps again (`quickShort`). Without both he dived on his chest 3 s after a hard turn at a sprint. At full speed that rule must be off: one quick step there breaks the rhythm for good.
- Above 4.8 m/s the long flight does not hold: the swinging legs pitch him further than one push can make up for, and he fell in 9 of 32 long runs at 5.5 m/s. So the steps get short again there (last row of `RUN.table`), although no player asks for that speed: `npm test` does.
- Off one foot, the knee that comes up tips him over to the side. Every running jump landed 18° crooked until the take-off got some spin the other way (`LEAP.roll`).
- The head nods if it takes its share of a wobble of the trunk, or if the neck's damping holds it against the chest. It is held against the world (`posture.js`, `#absorbShortfall`). Only while he runs (`muscles.level`): in a walk that made him fall at the crane rails of the harbour in 6 of 12 walks, and the gate did not see it. After a change to the walk, run `node places/test/walk.mjs harbour 12 0.5` too.
- On stairs (`climb.js`) the treads say where the feet go and the body follows, the other way round from walking. A foot in the air keeps its stair: a foothold that jumps to another one in mid-swing is never reached.
- Coming to a stop, the last foot must land OUTSIDE of where his weight will be. At a fixed width he tipped over it sideways, and leaning forward made that far more frequent: it was never the lean itself.
- With both soles flat, weight in the middle is no fall. A rule made for one foot ("too far to the side, lift now") threw him over out of a stand.
- `startStepping` sets the mode to walk first. Code that asks `mode === 'stand'` to know where he comes from never sees it: pass it on.
- What the eyes cannot read is not "no floor". Between two treads met at an angle they see nothing, and the path cut that corner and hung on the edge.
- Toes right in front of the next stair: draw the foot back before it goes up, with room to spare, for a foot follows its path a little late.
- Do not start climbing out of a stumble or half-way through a turn, and hand over to the ordinary walk early (`CLIMB.lost`), while its quick steps can still catch him.
- Going down never plan the longest steps: they end on the edge.
- Getting down into a crouch is a drop: hardly any weight on the feet, so the rear foot can slip back meanwhile. Every wait on the way down needs a way out. He waited half-way for a rear heel that was never allowed to rise (`CROUCH.heelApart` must stay below `apart` − `near`).
- For a jump his weight must be over the toes and between both feet at take-off, and he lands where his fall ends, not under his hips. That took the 4 steps after a landing down to about 1.
- Sneaking and the quiet walk are no controlled fall (`stalk.js`): weight over one foot first, then the other foot travels and lands empty. The pressure under the soles has a timetable, and where his fall has to be follows from it, worked out backwards.
- One sole alone creeps round by 30° in half a second with 6 solver passes, although its speed reads zero. That is why the first slow sneak fell every time. `SNEAK.passes` cures it.
- The stiff ankle spring of a walk moves the pressure by 1 to 2 cm by itself. On one narrow sole that is all the room there is: hold it loosely (`SNEAK.hold`).
- The ankle stops dead at 0.95 rad. Read its bend off the joint and lift the rear heel before that (`#stand` in `stalk.js`), above all when that foot points another way than the hips.
- While both feet are down the pressure still comes from the old foot. A foothold moved by 1 cm moves his fall by only about half of that (`SNEAK.answer`). And a turned foot takes its pressure along sideways: once the plan knew that, steering went from half of the time lost to none.
- A foot rarely lands exactly on time. Let the timetable go on from that moment, do not start it at zero.
- On one foot he cannot speed up. More speed is planned only while both feet are down, and what one sole cannot give sideways must not cost him his way forward.
- At rest after a sneak his feet are close together: both soles must stay down, with the rear heel up nothing is left behind his weight.
- Bent far forward, "chest turns" exaggerates threefold: the chest looks at the floor, and a small roll of the shoulders swings its front a long way round.
- Never change over from the long steps to the quick ones in mid-step because of an order (come up, jump, other pace). The foot in the air then lands close ahead, his weight never gets over it, and he falls back. Finish the step first (`done`, `jumps` in `stalk.js`).
- The quick steps cannot get out of "weight behind the front foot, and told to go ahead": the rear foot swings past him to the front and he runs backwards until he falls. After a hand-over he may plan no faster than he really goes (`SNEAK.shaky`), and with both feet down and his fall between them he goes straight on with long steps (`SNEAK.again`).
- Told to sneak off while a foot was still on its way into the crouch, he began with ten hasty steps. Waiting for that foot (`goWait`) and `again` together took the long steps from a third to 85% of the time under a restless thumb.
- Jumping out of a rest after a sneak: straighten the back first, then push (`SNEAK.rise`). His hips are high there, so the push is short, and a back that has to come up 50° within it throws him over backwards. A push that goes a little ahead also saves the jump just as the stick is let go.
- Both feet down after a shove, his fall behind the front foot: the walk only knows the line between the feet, and there sideways wins. All his weight went onto the front foot and braked him just when the rear one should have pushed. Use the whole area between the soles (`press` in `stalk.js`).
- A calm rest on both soles after the landing of a hop was tried and dropped: out of the creep his feet land side by side, and he fell in 39 of 120.
- `k` in a test script is often not the seed itself (`random(k * 7 + 13)`). Keep the result under 20000 too.
- A search-and-replace for `start` once hit `ACT.start` too, and six actions never began again. `npm test` now asks for every one of them.

## State (25 December 2026, evening)
Falls on seeds from 20301 on: walking 0 in 222, running 2 in 246, hard stick play 6 in 480, obstacles 8 in 360, letting go of a sprint at a random moment 12 in 192, crouch in 17 ways 1 in 102. `npm test` 33 of 33. A 90° turn takes about 1.3 s at a run and two steps on the spot (`test/spot.mjs`). He stops from 1.3 / 3.3 / 5 m/s in about 0.9 / 2.2 / 5.4 m, which is still too soft. Steered at a walk his weight swings past the new way by about 7°.

Backwards, sideways, sneaking (`test/ways.mjs all 24 14000`): 0 falls in 120, drift 10 / 1 to 2 / 19 cm (sneaking 35 before). Since 26 December he sneaks at 0.6 m/s with 61 steps a minute of 58 cm (135 of 25 cm before; the clip 49 of 70 cm), and the quiet walk goes 0.91 m/s with 79 steps of 70 cm. Aiming, old against new on seeds from 12000: stick tapped sideways 1 and 0 in 240, Aim switched on and off at a walk or run 7 and 3 in 240, random directions 6 and 1 in 200, shoved going sideways 11 and 1 in 72, shoved going backwards 37 and 7 in 72.

## Next
- Aim: weak spots left are shoves (backwards about 1 in 10 falls when hit hard) and pressing Aim half-way through a turn. The side step opens and closes like a shuffle; people cross their legs.
- Sneak and quiet walk: over rough ground, on ramps and after a hard shove he takes quick steps. Falls left, on seeds nobody tuned on: shoved with up to 40 N·s while sneaking 1 in 300 runs of three or four shoves (10 before; live 0), with up to 25 N·s 1 in 300 (2 before; live 0 in 200); jump out of a rest 0 in 700 within 4 s, but about 1 in 80 falls later, because the deep crouch drifts after the landing (live 1 in 30); jump just as the stick is let go 2 in 600 (live 1 in 11); uneven tiles 1 in 8, as live. A 90° turn takes 1.5 s in the sneak and 1.0 s in the quiet walk, the old shuffle needed 0.8 s. Weaving by ±23° he keeps 0.74 of 0.9 m/s (the shuffle 0.88). Aim is answered after the step he is in, at worst after 1.3 s. The stealth clip goes half sideways, ours straight ahead. Before the very first step his weight moves over by about 12 cm, for his feet stand wide in the crouch.
- Weak spots: a 90° turn at a walk (about one in three swings too far, a foot can slide), stopping and turning hard at once out of a run, ramp at full stick, turning round half-way on stairs (about 1 in 9 falls), stairs of 25 cm tread going down. Push-off at a walk is weak and the knees still bend a little too much. The walking vault is safe but slow, because he backs up before the hop.
- Steady hand: climbing stairs and kerbs (`climb.js`) allows it 0.4 (`support.climbHand`) and it carries about 2% of his weight. Bars, broken ground, and stairs he crosses with the ordinary walk (steeper than about 32° to his way, or after a stumble) still use `roughHand` 0.75. Smooth ramps need only 0.2 (`slopeHand`). The bar on the screen shows what the hand really does, not what it may do.
- `test/tune.mjs` ran for 140 rounds each (`SIGMA=0.05`). The full RUN result looked best but fell 14 times in 192 with quick stick changes, against 4, so RUN now sits half-way between the old numbers and that result. The WALK result fell more on obstacles and was dropped. Next time, weigh the joystick situations more and add the yard.
- Longer, more human muscle delays with more `foresight`, then tiredness.
- Ideas from the Unreal 5.8 Game Animation Sample, as physics only: tackles, a moving-obstacle course. Its clips are not to be used: they are keyframes, and the licence quoted on Epic's forum is Unreal-only.
