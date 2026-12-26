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
- `node test/stop.mjs 24` stops and starts: seconds, metres, extra steps · `node test/cut.mjs 24 1 crouch,jump` a stop out of a run cut short at a random moment by something else, falls per kind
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
- Never change the plan under a landing foot. Letting go of a sprint in the first eighth of a step made him fall in 37 of 90 stops, at any other moment in 0 of 102 (`RUN.stopWait`). Tried again with the firm stop: 9 falls in 144 with a wait of 0.05, 0 in 288 with 0.14.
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
- How hard he can brake is weight on the foot × how far the foot is ahead of him ÷ his height, about 3 m/s² at a run. Only a foot that is down brakes: no long flight, land it on time (a leg asked to reach too far hangs in the air until he sits), push early in the stance.
- Toes must come up early when he brakes too, or they catch the floor with the foot still 20 cm up.
- Rolling on while he stops is no speed error: the learned drift correction sent him backwards after nearly every stop.
- After a hard stop he is deep in his knees: come up slowly, in `stand()` as well, or his feet lose their weight and he steps again (`Gait.low`).
- Up on the toes of one front foot he brakes hardest but falls sideways, and lifting a foot then costs a wide side step. With both feet down brake just enough (`STAND.brake`).
- The stick comes back while he still stops: the foot in the air lands first, then he goes (`finishing()` in `src/gait.js`). Asked to push off at once, that foot shot out in front and he sat down backwards.
- Never hurry a step more than the leg can swing (`#legRate`). The clock asked for 0.9 m in 0.17 s: the foot lagged, shot past its spot and threw him over. Most falls when tapping the stick came from that. Lending the leg a runner's strength for it made him fall more (26 in 600 against 9).
- A foot that brushes the floor on its way forward has not landed (`landSlow`, `foldCaught`), or he puts his weight on a foot that is still flying.
- The last foot of a stop has to land outside the spot he is falling to (`stopOut`). Where a walk puts it, he falls on past it.
- Rolling on in a stop is meant. Counted as sliding, it switched off the relaxed swing, and he kicked the braking foot up to knee height (`#swing`, `slip`).
- The firm stop is for stopping only (`firm`). Turning back at a run with its numbers he fell 7 times in 96, with the old ones never.
- What limits a stop is tipping over, not grip: brake = push of the floor × how far the pressure lies ahead of his weight ÷ its height. A leg reaches about 0.45 m, plus the toes. A small model of one landing gives 2.1 to 2.8 m/s at the very most, over about 0.5 m. So from a run he needs one braking step first, and from a sprint three or four.
- A braking foot that leaves again gives the rest of its brake away. So once he is slow enough it stays (`halt.js`), and the other one closes up beside it.
- A foot in front and to the side brakes him AND pushes him over to the other side. So the foot he stops on lands a little further out (`HALT.wider`) and throws him towards the other one first. If that one lands more than 0.25 m ahead while he is still quick, the first one must come along at once.
- The pendulum law creeps up to its goal. A stop needs a real brake until he stands, and that must end just short of the middle of his feet: too early and he tips back over his heels.
- The hard stop needs room and a straight line (`#mayBrake` in `src/gait.js`). With a wall close ahead, out of a bend, still speeding up (`HALT.pushing`, 4 falls in 310 without that rule, 0 with it), sliding sideways or with crouch pressed he stops the old careful way: one switch, `gait.soft`, turns off all of the new braking at once. A foot 0.5 m ahead is no use once the wall has taken his speed.
- Two wishes for lower hips are never added up. Deep in his knees from the stop AND told to crouch he was asked for 0.25 m of hip height and dropped straight through his legs (7 falls in 96, then 1). Take the lower of the two.
- Crouch pressed while a braking foot is about to land, or while both feet stop him: that comes first, 0.2 s or so (`committed`). Else the foot is pulled back under him in the air.
- Whatever belongs to setting off needs an end. In a tight circle he walks, always wants more speed than he has, and so counted as "just setting off" for ever: leaning in like that he tripped over his own feet (`WALK.goFor`).
- Turning a tight circle the feet come round fast and toes first. The rule "that foot only brushes the floor" is for going straight (`WALK.landTurn`).
- A test that turns back every 1.2 s fits a whole number of steps, so he hits the same moment of the step again and again and a tiny change at the start shifts all falls. Turn at random moments as well before you believe a difference (`revAny`).
- To see whether a change really leaves a movement alone, run the old and the new version on the same seed and look for the first tick that differs. Turning back at a run was the same to the last digit once the setting-off numbers were equal.
- The foot that closes up has to land where he falls to, however wide that is (`HALT.wide`). Held to 0.34 m he fell sideways past it.
- He leaves a hard stop only once his fall ends in front of his feet (`Halt.holds`), or his first step goes backwards. Until then his hips stay square to his feet, whatever the stick says.
- With deep knees he can neither turn nor step: wanting to go another way after a stop, he comes up faster first (`HALT.riseGo`), also while he turns on the spot. Straight on he may not: that fast it is a hop. Turning back with low hips failed 14 times in 440, now 6.
- Every running step needs some time in the air, or the clock takes the leg that has just left for one that is due (`duty` above one half). Letting go in the first quick steps gave him a flight of minus 0.01 s, and he fell 4 times in 100.
- Whether he may brake hard is decided when he lets go. Changing his mind with the braking foot on its way out made him sit down on it.
- Straight out of a braking step he must not throw himself into a sharp turn (`RUN.stopTired`).
- One step is only enough for a turn on the spot while the new way is within 86° of the standing foot (`TURN.goReach`). After a stop the feet point straight ahead, and the foot did not get round.
- Do not jump off while his weight is still behind his feet from braking: he landed on his back 6 times in 64 (`Halt.back` waits for it).
- Reversing every 1.2 s always hits the same moment of a start. Vary the time as well, or one bad moment looks like a trend.
- Test starts after a short stand too, with the feet side by side: caring less about a steady chest looked harmless and fell in 7 of 400. `node test/stop.mjs` measures stops and starts.

- Sideways push is decided by where the foot lands, nothing else: `out` beside him gives out × g ÷ height. So work out the sideways speed he will have at touch-down and place the foot for the speed he should leave with (`gait.js #corner`). Correct small sways softly, or a straight sprint loses 0.7 m/s.
- `roll` + is to the RIGHT. The trunk leaned out of every bend until 25 December because of that sign.
- Turning back at a run he must stay a runner while he passes zero speed. As a walker he falls.
- Sprinting into a bend he must lose a little speed, or his feet land too late and he pitches over them. But a braking foot that also leaves early throws him down: in a bend it has to stand almost its full time (`bendQuick`).
- `trouble` may only count what he did not mean to do. The wanted lean in a bend counted as a stumble, and he held his arms out like a tightrope walker in every turn.
- A skill that sets `speed` must not leave the old `vDes` behind: after a vault he fell for that.
- The camera that swings behind him also turns the way the stick points. Too fast, and a slanted stick is an endless bend.
- How long he flies is decided by the push, and the push by its plan. The old plan wanted the hips back at landing height when the foot left. So just as leg and calf stretched, it pulled him down again and a third of the flight was gone. Now it starts from how he really came down (`gait.js #bounce`).
- Up on the toes the calf carries only about 2.5 times his weight. So the push has to be long and even (`RUN.wave`), and most of it done before the heel comes up. A sprint of fewer than about 150 steps a minute would need more than that.
- A foot that is down a little too early lands under him instead of ahead of him: the leg is straight, he runs past it and the next flight is short. It has to come down as fast as the body falls (`landWith`).
- A table row stays in `now` when he changes from run to walk. A number that only RUN has must be read with `this.running`, or the walk quietly uses it: that made him fall on the ramp two seconds after a run.
- When he bounces long, the moment of an order counts even more. "Sprint, then turn after exactly 4.5 s" always met the same foot: the same version fell 11 times in 48, and not once in 48 with the moment spread over a stride.
- What he learned about the long flight (`tips`) must survive the quick steps in between, and while he still speeds up out of a turn a foot that lands hardly ahead of him means quick steps again (`quickShort`). Without both he dived on his chest 3 s after a hard turn at a sprint. At full speed that rule must be off: one quick step there breaks the rhythm for good.
- Above 4.8 m/s the long flight does not hold: the swinging legs pitch him further than one push can make up for, and he fell in 9 of 32 long runs at 5.5 m/s. So the steps get short again there (last row of `RUN.table`), although no player asks for that speed: `npm test` does.
- Off one foot, the knee that comes up tips him over to the side. Every running jump landed 18° crooked until the take-off got some spin the other way (`LEAP.roll`).
- The head nods if it takes its share of a wobble of the trunk, or if the neck's damping holds it against the chest. It is held against the world (`posture.js`, `#absorbShortfall`).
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

## State (25 December 2026, evening)
Falls on seeds from 20301 on: walking 1 in 222, running 0 in 246, hard stick play 10 in 480, obstacles 10 in 360, letting go of a sprint at a random moment 0 in 192, tapping the stick at running strength 4 in 500. `npm test` all well. A 90° turn takes about 1.3 s at a run and two steps on the spot (`test/spot.mjs`). (Those falls were counted before the longer stride and the repaired hard stop.) He stops from 1.35 / 3.3 / 4.8 m/s in about 0.8 / 1.25 / 1.5 s and 0.6 / 2.6 / 3.8 m, with 0 falls in 200 / 320 / 320 plain stops, and his first foot is up 0.26 s after the stick (`test/stop.mjs`). Steered at a walk his weight swings past the new way by about 7°.

## Next
- The hard stop with the stick to the side or back while he is still stopping: about 1 fall in 100, as before the hard stop, but he answers about 0.3 s (back) to 1 s (side) later. `node test/stick.mjs "stop, stick back" 100 1001` and `node test/cut.mjs 48 101 side,back` show it. A crouch pressed just after a stop fails about 6 times in 1000, before the hard stop never. A jump just after a walking stop fails about 5 times in 100 (before: 3). After a stop he stays in a half squat (hips 0.80 m) for about 0.4 s.
- Weak spots: a 90° turn at a walk (about one in three swings too far, a foot can slide), stopping and turning hard at once out of a run, ramp at full stick, turning round half-way on stairs (about 1 in 9 falls), stairs of 25 cm tread going down. Push-off at a walk is weak and the knees still bend a little too much. The walking vault is safe but slow, because he backs up before the hop.
- Steady hand: climbing stairs and kerbs (`climb.js`) allows it 0.4 (`support.climbHand`) and it carries about 2% of his weight. Bars, broken ground, and stairs he crosses with the ordinary walk (steeper than about 32° to his way, or after a stumble) still use `roughHand` 0.75. Smooth ramps need only 0.2 (`slopeHand`). The bar on the screen shows what the hand really does, not what it may do.
- `test/tune.mjs` ran for 140 rounds each (`SIGMA=0.05`). The full RUN result looked best but fell 14 times in 192 with quick stick changes, against 4, so RUN now sits half-way between the old numbers and that result. The WALK result fell more on obstacles and was dropped. Next time, weigh the joystick situations more and add the yard.
- Longer, more human muscle delays with more `foresight`, then tiredness.
- Ideas from the Unreal 5.8 Game Animation Sample, as physics only: tackles, a moving-obstacle course. Its clips are not to be used: they are keyframes, and the licence quoted on Epic's forum is Unreal-only.
