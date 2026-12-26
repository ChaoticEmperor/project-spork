# All 250 clips of Mesh2Motion, measured

The clips are a yardstick only: the game never plays them and nothing is copied from them. This list says what each move is for, so that our man can do it with his own muscles.
Made by `compare/tools/catalogue.py`. The numbers are measured on our own 14 body parts, the last four columns are judged by hand (`catalogue.txt`). Every number per clip (contacts, paths, turn, lean, peaks) is in `tools/clips.json`. Nine moves have a full page in `tools/moves.json`.

- **Got it**: yes 35, partly 35, no 180. **Physics can do it**: yes 226, only a slower or smaller version 19, no 5.
- **Laws broken**: 110 of the 195 clips that can be judged fully. In the other 55 something is missing in the clip: a chair, the height of a jump, the way he travels, or anything that carries him.
- Blows and shots (hit-chest, hit-head, sword-block, idle-shield-break and the like) look worse than they are: the push of the other man is not in the clip.
- Of the 148 clips without travel and flight, 77 work at their own speed, 38 if he takes longer, and 29 only if he shifts his weight first or takes a step.

How to read it: **loop** goes round and round (or ends as it began), **once** does not. Speeds in m/s. "At 0.3 s" is when the hand or foot is fastest. **Balance point** is the point the floor has to push at, with all swinging of arms and legs counted in. If it lies outside the soles, no floor and no muscle can make that move. "Fine at 1.5 x the time": the same path, slower, stays inside the floor's push, the grip and the strength of our muscles. Hard: 1 easy to 5 very hard, seen from what our man can do today.

How far to trust it: the same ruler on recordings of our own man in Rapier finds a fall of 9.8 m/s² and 0 cm outside the soles for standing, walking, turning and jumping. With only 24 pictures a second, as the clips have, running shows up to 17 cm by mistake, so running counts from 20 cm. The clips are bent onto our body, so a few centimetres mean nothing. Knocks shorter than 0.04 s cannot be seen.

## Moving about

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| walk | 1.6 s loop | feet in turn, 63% each | goes 0.8, hand 2, foot 3 | balance point up to 13 cm outside the soles | yes | yes | Travel at 0.8 m/s, one step every 0.8 s, chest upright | 1 |
| walk-relaxed | 1.4 s loop | feet in turn, 62% each | goes 0.9, hand 1, foot 3 | ok | yes | yes | Travel at 0.9 m/s, one step every 0.7 s, arms loose | 1 |
| walk-female | 1.3 s loop | feet in turn, 44% each | goes 1.1, hand 2, foot 3 | ok | part | yes | 1.1 m/s with a narrow track: feet land nearly on one line, hips give sideways | 2 |
| walk-formal | 1.6 s loop | feet in turn, 63% each | goes 0.8, hand 1, foot 3 | balance point up to 13 cm outside the soles | part | yes | 0.8 m/s, straight back, small arm swing | 2 |
| walk-happy | 1.0 s loop | feet in turn, 57% each | goes 1.3, hand 3, foot 4 | balance point up to 19 cm outside the soles | part | yes | 1.3 m/s, push off harder so that the hips bounce 6 cm, wide arm swing, chest 6 degrees back | 2 |
| walk-large | 1.4 s loop | feet in turn, 47% each | goes 0.8, hand 2, foot 3 | balance point up to 24 cm outside the soles | part | yes | 0.8 m/s with heavy steps: hips drop 14 cm at each landing, chest 17 to 26 degrees forward | 2 |
| walk-injured | 1.6 s loop | feet in turn, 54% each | goes 0.6, foot 3 | balance point up to 18 cm outside the soles | no | yes | 0.6 m/s, one leg may carry only for a short time, so its step is short and the other foot lands early | 3 |
| walk-cautious | 1.8 s loop | feet in turn, 58% each | goes 0.4, foot 2 | ok | part | yes | 0.4 m/s, foot down softly, weight goes over only when the new foot stands | 2 |
| walk-stealth | 1.5 s loop | feet in turn, 37% each | goes 1.1, hand 1, foot 3 | balance point up to 28 cm outside the soles | part | yes | 1.1 m/s, hips 12 cm low, chest 40 degrees forward, soft landings | 2 |
| walk-carry | 2.0 s loop | feet in turn, 64% each | goes 0.7, foot 2 | ok | no | yes | 0.7 m/s while both hands hold a box in front of the belly. The box moves the balance point forward, so the chest goes back | 3 |
| texting-walk | 1.1 s loop | feet in turn, 56% each | goes 0.8, foot 3 | ok | part | yes | 0.8 m/s, one hand holds a phone in front of the chest, eyes on it | 1 |
| drunk-walk | 1.6 s loop | feet in turn, 57% each | goes 0.7, hand 1, foot 2 | ok | no | yes | Slow walk with a target that wanders sideways; each foot catches the sway | 3 |
| tightrope-walk | 2.3 s loop | something not shown, feet in turn, 65% each | goes 0.4, hand 1, foot 2 | foot up to 10 cm deep in the floor | no | yes | Every foot on one line at 0.4 m/s, arms out: swinging them must kill the sway that the narrow track cannot | 4 |
| moonwalk | 1.0 s loop | feet in turn, 31% each | goes 1.5, hand 2, foot 4 | ok | no | yes | Glide backwards at 1.5 m/s: the flat foot slides, the one on its toes carries. Needs a sole with hardly any weight on it | 4 |
| walk-backwards | 1.0 s loop | feet in turn, 31% each | goes 1.3, hand 2, foot 3 | ok | part | yes | 1.3 m/s backwards, toes land first, chest slightly forward, eyes stay ahead | 2 |
| strafe-left | 1.0 s loop | feet in turn, 34% each | goes 1.0, hand 1, foot 2 | balance point up to 20 cm outside the soles | part | yes | 1.0 m/s to the left, feet close up but do not cross, chest keeps facing ahead | 2 |
| strafe-right | 1.0 s loop | feet in turn, 24% each | goes 1.2, hand 2, foot 3 | balance point up to 11 cm outside the soles | part | yes | 1.3 m/s to the right, same rules | 2 |
| crouch-walk | 2.5 s loop | feet in turn, 61% each, left knee 11% | goes 0.6, foot 3 | balance point up to 18 cm outside the soles | yes | yes | 0.6 m/s with the hips at 0.55 m | 2 |
| jog | 1.2 s loop | feet in turn, 19% each, air 62% | goes 4.8, hand 9, foot 11 | falls with 8 instead of 9.8 m/s² for 0.4 s; spin changes in the air; floor pushes with 4 x his weight | yes | yes | Run at 4.8 m/s with a long flight (0.36 s) | 2 |
| sprint | 0.8 s loop | feet in turn, 15% each, air 46% | goes 7.1, hand 11, foot 12 | spin changes in the air; balance point up to 69 cm outside the soles | yes | yes | Fastest run, chest far forward | 3 |
| run-female | 0.8 s loop | feet in turn, 14% each, air 48% | goes 2.9, hand 6, foot 13 | falls with 4 instead of 9.8 m/s² for 0.2 s; spin changes in the air; soles would slip (needs grip 1.5, ours have 1.1) | yes | yes | Run at about 3 m/s, narrow track | 2 |
| run-anime | 0.7 s loop | feet in turn, 11% each, air 14% | goes 3.3, hand 7, foot 12 | spin changes in the air; soles would slip (needs grip 1.7, ours have 1.1); balance point up to 73 cm outside the soles | no | smaller | Run with the chest 43 degrees forward: only possible while speeding up hard or against wind | 4 |
| run-stealth | 0.5 s loop | feet in turn, 14% each | goes 7.2, hand 10, foot 21 | soles would slip (needs grip 2.3, ours have 1.1); balance point more than 1 m outside the soles | no | smaller | Run low (hips 0.74 m), chest 32 degrees forward. At the clip's 7 m/s no leg could do it, at 3 m/s yes | 4 |
| zombie-walk | 1.3 s loop | feet in turn, 49% each | goes 1.0, hand 2, foot 3 | balance point up to 41 cm outside the soles | part | yes | 1.0 m/s, chest 45 degrees forward, arms hang, late and heavy landings | 2 |
| zombie-walk-2 | 2.9 s loop | feet in turn, 36% each | goes 0.2, foot 2 | balance point up to 37 cm outside the soles | part | yes | 0.2 m/s, one leg drags: that foot stays on the floor while it is pulled up | 3 |
| zombie-walk-3 | 2.0 s loop | feet in turn, 40% each | goes 0.5, foot 3 | balance point up to 26 cm outside the soles | part | yes | 0.5 m/s, both hands held out to a point ahead | 2 |
| zombie-run | 0.8 s loop | feet in turn, 13% each, air 43% | goes 6.0, hand 7, foot 12 | falls with 0 instead of 9.8 m/s² for 0.2 s; spin changes in the air; balance point up to 41 cm outside the soles | no | yes | Run at 4 to 6 m/s, both hands reach for the target ahead | 3 |
| turn-left-90 | 2.0 s once | left foot 77%, right foot | slow | balance point up to 18 cm outside the soles. Fine at 1.5 x the time | yes | yes | Hips and feet 90 degrees round in 2 s, two steps, balance point never leaves the soles | 2 |
| turn-right-90 | 2.0 s once | both feet | slow | balance point up to 20 cm outside the soles. Fine at 1.8 x the time | yes | yes | Same, to the right | 2 |
| turn-left-180 | 2.5 s once | both feet | hand 1 at 1.3 s, foot 1 at 1.6 s | balance point up to 37 cm outside the soles. Fine at 1.8 x the time | yes | yes | Half a turn in 2.5 s, three or four steps | 2 |
| turn-right-180 | 4.0 s once | left foot, right foot 89% | slow | ok | yes | yes | Half a turn in 4 s, slow and careful | 2 |
| jump-start | 1.7 s once | left foot 11%, right foot 57% | hand 8 at 0.0 s, foot 4 at 0.3 s | height of the jump is missing; foot up to 14 cm deep in the floor | yes | yes | Go down 30 cm, leave the floor upwards at 2.5 to 2.8 m/s, whole-body spin 0 | 3 |
| jump-air | 3.1 s loop | right foot | slow | height of the jump is missing; foot up to 14 cm deep in the floor | yes | yes | Nothing to hold on to: only tuck or stretch, arms out, feet ready below the balance point | 1 |
| jump-land | 1.6 s once | both feet | hand 6 at 0.1 s | floor pushes with 5 x his weight. Fine at 1.2 x the time | yes | yes | Both feet meet the floor, hips give 45 cm within 0.4 s, end at rest without a step | 3 |
| jump-running | 1.2 s loop | left foot 64% | slow | height of the jump is missing; foot up to 7 cm deep in the floor | yes | yes | One foot pushes off, the flight carries on at running speed, land on the other foot | 2 |
| jump-2 | 1.7 s once | left foot 37%, right foot 43% | hand 4 at 1.1 s, foot 3 at 0.1 s | height of the jump is missing | yes | yes | As jump-2-rm, the height is missing | 3 |
| jump-2-rm | 1.7 s once | left foot 32%, right foot 37%, air 64% | hand 7 at 1.1 s, foot 8 at 0.2 s | spin changes in the air; floor would have to pull him down (0.06 s); floor pushes with 9 x his weight | yes | yes | Rise 1.45 m (about three times what a good jumper does), feet land below him, chest upright | 4 |
| jumping-jacks | 1.2 s loop | left foot 65%, right foot 65%, air 39% | hand 8 at 0.9 s, foot 2 at 1.1 s | falls with 18 instead of 9.8 m/s² for 0.2 s; balance point up to 39 cm outside the soles | no | yes | Hop every 0.6 s: feet land 0.7 m apart, then together, both hands over the head and back in the same time | 3 |
| ninjajump-start | 1.0 s once | left foot 7%, right foot 11% | hand 10 at 0.0 s, foot 7 at 0.1 s | height of the jump is missing; foot up to 7 cm deep in the floor | part | yes | Quick jump out of a low crouch | 3 |
| ninjajump-idle | 2.0 s loop | nothing | slow | height of the jump is missing | part | yes | Flight with the knees pulled up | 1 |
| ninjajump-land | 1.2 s once | left foot 93%, right foot 94%, air 7% | hand 9 at 0.1 s, foot 8 at 0.1 s | floor pushes with 6 x his weight; waist needs 1.7 x the strength we have | part | yes | Land in a deep crouch (hips 0.49 m) from 2 to 3 m/s, no step | 3 |
| wall-run | 0.7 s loop | something not shown | hand 6 at 0.7 s, foot 8 at 0.6 s | balance not judged | no | smaller | Run along a wall: every push must point into the wall and up. Works for about three steps at 5 m/s and more | 5 |

## Standing and gestures

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| idle-a | 3.1 s loop | both feet | slow | ok | yes | yes | Stand, weight on both feet, breathe | 1 |
| idle-subtle | 2.5 s loop | both feet | slow | ok | yes | yes | Stand, breathe | 1 |
| idle-listening | 1.6 s loop | both feet | slow | ok | part | yes | Stand, one hand at the chin, head tilted to the speaker | 1 |
| idle-talking | 3.6 s loop | both feet | slow | ok | no | yes | Stand, both hands move through points in front of the chest every 0.5 s or so | 1 |
| idle-foldarms | 2.5 s loop | both feet | slow | ok | no | yes | Each hand rests on the other upper arm. Arms touch each other: our limbs do not collide with their own body yet | 3 |
| idle-shakeoff | 2.5 s loop | both feet | slow | ok | no | yes | Stand and shake the hands out | 1 |
| idle-hurt | 1.6 s loop | both feet | slow | ok | no | yes | Stand 8 cm lower, chest 17 degrees forward, one hand pressed to the belly | 1 |
| idle-talkingphone | 2.9 s loop | both feet | slow | ok | no | yes | Hand at the ear, elbow bent, look about | 1 |
| idle-torch | 1.5 s loop | both feet | slow | ok | no | yes | One hand holds a light at shoulder height in front | 1 |
| idle-lantern | 2.5 s loop | both feet | slow | ok | no | yes | One hand holds a lantern up and ahead, the weight pulls the shoulder down | 1 |
| idle-rail | 2.5 s loop | something not shown, both feet | slow | balance not judged | no | yes | Lean 47 degrees forward on a rail: the hands carry part of the weight. Without the rail it is just possible, not restful | 2 |
| idle-rail-call | 2.5 s loop | something not shown, both feet | hand 1 at 0.2 s | balance not judged | no | yes | Same, one hand waves | 2 |
| greeting | 4.9 s loop | both feet | slow | ok | yes | yes | One hand up beside the head (1.5 m), forearm swings to and fro 4 times, feet and weight stay | 1 |
| clapping | 1.5 s loop | both feet | hand 2 at 1.4 s | ok | yes | yes | Both palms meet in front of the chest every 0.37 s: open slowly, close at about 2 m/s, body hardly moves | 2 |
| cheer-one-arms | 2.1 s loop | both feet | hand 1 at 0.0 s | ok | no | yes | One fist over the head (2.0 m), chest leans back 15 degrees | 1 |
| cheer-two-arms | 1.6 s loop | both feet | hand 1 at 0.0 s | balance point up to 21 cm outside the soles. Fine at 1.5 x the time | yes | yes | Both fists over the head (1.9 m), knees bob with the shout | 2 |
| victory-fist-pump | 2.5 s once | both feet | hand 2 at 1.0 s | ok | no | yes | Fist up to 1.5 m, pull it down to the hip at 2 m/s, knees give 3 cm | 1 |
| victory | 1.8 s once | left foot 69%, right foot 56%, air 32% | hand 7 at 0.5 s, foot 5 at 0.6 s | spin changes in the air; floor pushes with 4 x his weight; balance point more than 1 m outside the soles | no | yes | Jump 40 cm with one fist to 2.5 m, land on both feet without a step | 3 |
| salute | 4.4 s loop | both feet | hand 3 at 3.7 s | ok | no | yes | Right hand to the brow at 3 m/s, hold, chest upright | 1 |
| bow | 3.7 s loop | both feet | hand 1 at 2.3 s | balance point up to 17 cm outside the soles. Fine at 1.4 x the time | no | yes | Chest 48 degrees forward and back in 3.7 s, hips go back 10 cm so that the balance point stays | 2 |
| yes | 2.5 s loop | both feet | hand 3 at 0.2 s | ok | no | yes | One fist up to 1.6 m and nod | 1 |
| head-nod | 0.8 s loop | both feet | slow | ok | no | yes | Nod once in 0.8 s, nothing else moves | 1 |
| reject | 3.7 s loop | both feet | hand 1 at 0.3 s | ok | no | yes | Shake the head, both palms towards the other man | 1 |
| confused | 2.8 s loop | both feet | hand 3 at 0.2 s | ok | no | yes | Scratch the head, look left and right | 1 |
| angry | 0.8 s loop | both feet | hand 8 at 0.3 s | balance point up to 48 cm outside the soles. Fine at 2 x the time | no | yes | Shake both fists at chest height at 8 m/s, feet stay | 2 |
| insult | 2.8 s loop | both feet | hand 3 at 0.7 s | ok | no | yes | One arm out to a point ahead at shoulder height | 1 |
| help-one-arm | 2.6 s loop | both feet | hand 1 at 0.8 s | ok | no | yes | Wave one hand over the head at 1 m/s | 1 |
| help-two-arms | 1.6 s loop | both feet | hand 1 at 0.9 s | ok | no | yes | Wave both hands over the head | 1 |
| dab | 1.9 s loop | both feet | hand 4 at 0.3 s | ok | no | yes | One hand to the far shoulder, the other arm straight out and up within 0.35 s, chest twists | 2 |
| pray | 4.0 s loop | both feet, both knees | slow | ok | no | yes | Kneel on both knees, palms together, balance on knees and toes | 2 |
| shiver | 0.2 s loop | both feet | slow | ok | no | yes | Small quick trembling, 6 times a second, chest 35 degrees forward | 1 |
| singing | 4.0 s loop | both feet | slow | ok | no | yes | One hand holds a microphone at the mouth, weight sways from foot to foot | 1 |
| dizzy | 2.4 s loop | both feet | slow | balance point up to 12 cm outside the soles. Fine at 1.6 x the time | no | yes | Balance point goes round in a circle of 10 cm inside the soles | 2 |
| chest-open | 1.3 s loop | something not shown, both feet | hand 2 at 0.6 s | balance not judged | no | yes | Bend down 50 degrees, take a lid at knee height and swing it up | 2 |
| dance-simple | 1.2 s loop | both feet | hand 1 at 0.9 s | ok | no | yes | Weight from foot to foot every 0.6 s, knees give 5 cm | 2 |
| dance-arm-pump | 2.0 s loop | both feet | hand 2 at 1.3 s | ok | no | yes | Same beat with a small step, fists pump | 2 |
| dance-body-roll | 6.4 s loop | both feet | hand 4 at 0.5 s | a foot that carries him glides up to 30 cm | no | yes | Hips draw a circle 30 cm wide, chest follows late, feet stay | 3 |
| dance-charleston | 2.2 s loop | left foot, right foot 76% | hand 4 at 1.4 s, foot 4 at 1.9 s | a foot that carries him glides up to 74 cm; balance point up to 28 cm outside the soles. Shift the weight first, slowing alone does not help | no | yes | Kick one foot forward and back 0.8 m on the beat, always one foot carries | 4 |
| dance-reach-hip | 2.5 s loop | left foot 89%, right foot 91% | hand 5 at 1.3 s | balance point up to 21 cm outside the soles. Shift the weight first, slowing alone does not help | no | yes | Reach up to 2.0 m, then hand to the hip, weight goes 20 cm sideways | 3 |
| tired-hunched | 1.0 s loop | both knees, left hand, left forearm | slow | ok | no | yes | On both knees, hands on the floor, chest heaves | 2 |
| tired-kneeling | 0.8 s loop | left hand, right foot, left knee and more | slow | ok | no | yes | One knee down, one hand on the floor, heavy breath | 2 |
| zombie-idle | 3.0 s loop | both feet, both hands, right forearm | slow | ok | no | yes | Crouch with the hands on the floor, sway | 2 |
| zombie-idle-2 | 1.3 s loop | both feet | slow | ok | no | yes | Stand bent 50 degrees forward, arms hang, sway | 1 |
| zombie-yell | 3.7 s loop | both feet | hand 1 at 1.1 s | ok | no | yes | Chest goes from 21 to 68 degrees and back, shout | 1 |
| power-up | 0.7 s loop | both feet | slow | ok | no | yes | Crouch and tremble. The glow is a picture effect | 2 |
| power-burst | 4.2 s once | both feet | hand 4 at 1.7 s | balance point up to 42 cm outside the soles. Fine at 3.5 x the time | no | yes | Crouch, then throw the arms and chest up. The glow is a picture effect | 2 |
| consume-powerup | 4.1 s loop | both feet | hand 2 at 3.0 s | balance point up to 22 cm outside the soles. Fine at 2.2 x the time | no | yes | Hand to the mouth, then arch back 24 degrees and fold forward 31 | 2 |
| rest-pose | 0.3 s loop | both feet | slow | ok | no | yes | Stand with the arms out: a drawing aid, not a move | 1 |
| crouch-idle | 3.6 s loop | both feet | slow | ok | yes | yes | Hold the hips at 0.52 m, soles flat, no step | 1 |

## Fighting: hands and feet

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| fighting-idle | 1.6 s loop | both feet | slow | ok | no | yes | Stand with one foot ahead, fists at the chin, knees bent, weight shifts 6 cm | 2 |
| punch-jab | 1.0 s loop | both feet | hand 10 at 0.2 s | soles would slip (needs grip 1.7, ours have 1.1); balance point more than 1 m outside the soles; waist needs 1.5 x the strength we have. Fine at 3.5 x the time | yes | yes | Front fist to a point an arm's length ahead at shoulder height in 0.2 s, back in 0.3 s, feet stay | 3 |
| punch-cross | 1.2 s loop | both feet | hand 8 at 0.2 s, foot 1 at 0.2 s | balance point more than 1 m outside the soles; waist needs 1.6 x the strength we have. Fine at 2.5 x the time | yes | yes | Rear fist to the same point: rear heel turns out first, then hips, chest, arm. Weight goes to the front foot | 3 |
| fighting-left-jab | 0.9 s loop | both feet | hand 10 at 0.2 s | soles would slip (needs grip 1.7, ours have 1.1); balance point more than 1 m outside the soles; waist needs 2.0 x the strength we have. Shift the weight first, slowing alone does not help | no | yes | Same as punch-jab, both fists guard again at the end | 3 |
| fighting-right-jab | 0.8 s loop | both feet | hand 4 at 0.2 s | balance point up to 25 cm outside the soles. Fine at 1.3 x the time | no | yes | Same with the right | 3 |
| melee-hook | 0.5 s once | both feet | hand 32 at 0.2 s, foot 4 at 0.1 s | floor would have to pull him down (0.08 s); floor pushes with 8 x his weight; soles would slip (needs grip 9.9 and more, ours have 1.1). Shift the weight first, slowing alone does not help | no | yes | Fist comes round from the side and hits after 0.2 s. A person gets about 9 m/s, the clip shows 32 | 4 |
| melee-hook-rec | 0.6 s once | both feet | hand 4 at 0.4 s, foot 2 at 0.3 s | a foot that carries him glides up to 32 cm; balance point up to 39 cm outside the soles. Fine at 1.5 x the time | no | yes | Back to the guard in 0.6 s after the hook | 2 |
| kick-front | 1.3 s loop | left foot 50%, right foot | hand 4 at 0.4 s, foot 10 at 0.3 s | floor would have to pull him down (0.07 s); soles would slip (needs grip 2.4, ours have 1.1); balance point more than 1 m outside the soles. Shift the weight first, slowing alone does not help | yes | yes | Left foot to a point 1.2 m high and 1 m ahead at 0.35 s, right sole stays put, chest goes back 25 degrees against it | 4 |
| kick-side | 1.3 s loop | left foot, right foot 45% | hand 4 at 0.1 s, foot 10 at 0.2 s | soles would slip (needs grip 4.6, ours have 1.1); balance point more than 1 m outside the soles. Shift the weight first, slowing alone does not help | no | yes | Right foot out to the side at hip height or above, body leans away | 4 |
| kick-roundhouse | 1.3 s loop | left foot 44%, right foot | hand 4 at 0.6 s, foot 10 at 0.2 s | floor would have to pull him down (0.06 s); soles would slip (needs grip 5.9, ours have 1.1); balance point more than 1 m outside the soles. Shift the weight first, slowing alone does not help | no | yes | Foot swings round to a point at hip height, standing foot turns with it | 5 |
| kick-breach | 2.0 s loop | something not shown, left foot, right foot 63% | hand 5 at 0.8 s, foot 7 at 0.9 s | floor would have to pull him down (0.03 s); waist needs 1.2 x the strength we have | no | yes | Flat foot against a door at 0.8 s: push through the balance point, or he throws himself back | 4 |
| kick-spin | 1.9 s once | left foot 56%, right foot 91%, air 6% | hand 15 at 0.2 s, foot 13 at 0.7 s | falls with 30 instead of 9.8 m/s² for 0.1 s; spin changes in the air; soles would slip (needs grip 1.6, ours have 1.1) | no | yes | Once round on one foot, the other gets the speed; the push against the floor must make the spin before the foot lifts | 5 |
| defend | 0.9 s loop | both feet | slow | ok | no | yes | Crouch low behind the arms (hips 0.7 m), hold | 2 |
| dodge-left | 1.0 s once | left foot 82%, right foot 72%, air 18% | hand 4 at 0.1 s, foot 7 at 0.4 s | see dodge-left-rm | no | yes | As dodge-left-rm, without the travel | 4 |
| dodge-right | 1.0 s once | left foot 72%, right foot 82%, air 18% | hand 4 at 0.1 s, foot 7 at 0.4 s | see dodge-right-rm | no | yes | As dodge-right-rm, without the travel | 4 |
| dodge-back | 1.0 s once | left foot 71%, right foot 78%, air 16% | hand 3 at 0.4 s, foot 7 at 0.4 s | see dodge-back-rm | no | yes | As dodge-back-rm, without the travel | 3 |
| dodge-left-rm | 1.0 s once | left foot 78%, right foot 68%, air 18% | hand 7 at 0.2 s, foot 10 at 0.4 s | falls with 12 instead of 9.8 m/s² for 0.2 s; spin changes in the air; floor pushes with 6 x his weight | no | smaller | Get the body 2.0 m to the left within 0.6 s. A person manages about 1.2 m, both feet land wide | 4 |
| dodge-right-rm | 1.0 s once | left foot 68%, right foot 78%, air 18% | hand 7 at 0.2 s, foot 10 at 0.4 s | falls with 12 instead of 9.8 m/s² for 0.2 s; spin changes in the air; floor pushes with 6 x his weight | no | smaller | Same to the right | 4 |
| dodge-back-rm | 1.0 s once | left foot 71%, right foot 78%, air 16% | hand 5 at 0.4 s, foot 8 at 0.4 s | falls with 15 instead of 9.8 m/s² for 0.2 s; spin changes in the air; soles would slip (needs grip 3.7, ours have 1.1) | no | yes | Hop 1.2 m back, land with the balance point behind the front foot | 3 |
| hit-chest | 0.4 s once | both feet | hand 1 at 0.1 s | balance point up to 43 cm outside the soles. Fine at 1.8 x the time | part | yes | Not a move but an answer: a push at the chest, muscles go soft for 0.1 s, balance does the rest | 2 |
| hit-head | 0.5 s loop | both feet | slow | balance point up to 17 cm outside the soles. Fine at 1.4 x the time | part | yes | A push at the head, neck gives way first | 2 |
| hit-knockback | 0.8 s once | left foot 27%, left hand 13%, right foot 28% and more | hand 14 at 0.2 s, foot 11 at 0.1 s | see hit-knockback-rm | part | yes | As hit-knockback-rm, without the travel | 2 |
| hit-knockback-rm | 0.6 s once | left foot 8%, left hand 6%, right foot 16% and more | hand 19 at 0.2 s, foot 13 at 0.2 s | falls with 82 instead of 9.8 m/s² for 0.2 s; spin changes in the air; floor would have to pull him down (0.10 s) | part | yes | Thrown 3 m back: a real hit of about 300 N s would do it, then limp and get up | 2 |
| idle-shield-break | 1.0 s loop | both feet | hand 11 at 0.1 s | soles would slip (needs grip 4.5, ours have 1.1); balance point more than 1 m outside the soles; waist needs 2.6 x the strength we have. Shift the weight first, slowing alone does not help | no | yes | The shield arm is knocked away, chest thrown back 30 degrees, catch the balance | 3 |
| zombie-scratch | 1.8 s loop | both feet | hand 24 at 0.6 s, foot 1 at 0.1 s | floor would have to pull him down (0.07 s); soles would slip (needs grip 2.6, ours have 1.1); balance point up to 71 cm outside the soles. Shift the weight first, slowing alone does not help | no | yes | Claw down at a point ahead with a lunge, chest swings through 90 degrees | 4 |
| attack-ground-pound | 3.0 s once | left foot, left hand 4%, right foot 65% and more | hand 6 at 1.1 s, foot 4 at 0.1 s | floor would have to pull him down (0.24 s); soles would slip (needs grip 1.5, ours have 1.1); balance point up to 37 cm outside the soles. Shift the weight first, slowing alone does not help | no | yes | Both fists from 1.6 m to the floor ahead, hips drop to 0.43 m, up again | 3 |
| jump-attack | 2.4 s once | left foot 73%, right foot 79%, air 21% | hand 13 at 1.1 s, foot 6 at 1.1 s | falls with 14 instead of 9.8 m/s² for 0.5 s; spin changes in the air; floor would have to pull him down (0.03 s) | no | yes | Jump 50 cm, both hands come down on a point ahead when the feet land | 5 |
| burpee | 3.3 s loop | left foot 81%, left hand 43%, right foot 81% and more | hand 7 at 1.3 s, foot 3 at 3.0 s | spin changes in the air; balance point up to 92 cm outside the soles | no | yes | Hands to the floor, feet back, push-up, feet in, jump. Hands and feet take turns in carrying him | 4 |

## Fighting: weapons

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| one-hand-weapon-idle | 2.6 s loop | both feet | slow | ok | no | yes | Stand, weapon low in one hand | 1 |
| idle-sword | 2.0 s loop | both feet | slow | ok | no | yes | Stand 12 cm lower, sword low, front foot ahead | 1 |
| idle-shield | 2.5 s loop | both feet | slow | ok | no | yes | Stand, shield arm in front of the chest | 1 |
| polearm-idle | 2.6 s loop | both feet | slow | ok | no | yes | Stand, long pole upright in one hand | 1 |
| polearm-run | 0.8 s loop | left foot 49%, right foot 44%, air 9% | foot 7 at 0.5 s | soles would slip (needs grip 1.2, ours have 1.1); a foot that carries him glides more than 1 m; balance point up to 51 cm outside the soles | no | yes | Run at 3.3 m/s with a pole in both hands: arms cannot balance the legs, the chest has to | 3 |
| one-hand-slash-combo | 1.8 s loop | left foot 91%, right foot | hand 11 at 0.4 s, foot 1 at 0.3 s | soles would slip (needs grip 1.4, ours have 1.1); balance point more than 1 m outside the soles; waist needs 1.4 x the strength we have. Shift the weight first, slowing alone does not help | no | yes | Blade through two points ahead, first at 0.4 s, hand at 11 m/s, small step into it | 4 |
| dagger-stab | 1.4 s loop | both feet | hand 6 at 0.5 s, foot 2 at 0.2 s | soles would slip (needs grip 2.2, ours have 1.1); balance point more than 1 m outside the soles; waist needs 1.8 x the strength we have. Fine at 2.5 x the time | no | yes | Fist straight to a point ahead at 0.5 s, step in, back | 3 |
| dual-wield-combo | 2.2 s loop | left foot 96%, right foot | hand 8 at 1.2 s, foot 4 at 1.2 s | soles would slip (needs grip 2.0, ours have 1.1); a foot that carries him glides up to 57 cm; balance point more than 1 m outside the soles. Shift the weight first, slowing alone does not help | no | yes | Both hands take turns through points ahead, one step | 4 |
| dual-wield-cross-slash | 1.6 s loop | both feet | hand 6 at 0.5 s, foot 1 at 0.4 s | soles would slip (needs grip 2.4, ours have 1.1); balance point more than 1 m outside the soles; waist needs 1.4 x the strength we have. Fine at 3.5 x the time | no | yes | Both blades cross ahead at 0.5 s, chest goes from 18 back to 20 forward | 4 |
| sword-attack | 1.9 s once | left foot 89%, right foot | hand 27 at 0.5 s, foot 8 at 0.4 s | see sword-attack-rm | no | smaller | As sword-attack-rm, without the travel | 5 |
| sword-attack-rm | 1.9 s once | left foot 90%, right foot | hand 32 at 0.5 s, foot 13 at 0.4 s | floor would have to pull him down (0.07 s); soles would slip (needs grip 9.8, ours have 1.1); a foot that carries him glides more than 1 m. Shift the weight first, slowing alone does not help | no | smaller | Run in 1.5 m and cut at 0.5 s. The clip's hand gets 32 m/s, a person with a sword about 12 | 5 |
| sword-attack-air-vertical | 4.8 s once | nothing | hand 13 at 0.9 s, foot 11 at 1.0 s | height of the jump is missing | no | smaller | Cut downwards in the air, fall and land on the feet | 5 |
| sword-block | 1.2 s loop | both feet | hand 10 at 0.1 s | floor would have to pull him down (0.08 s); soles would slip (needs grip 1.6, ours have 1.1); balance point up to 41 cm outside the soles. Fine at 2.2 x the time | no | yes | Blade up in front of the head within 0.2 s, hips drop 20 cm to take the blow | 3 |
| sword-dash-rm | 1.6 s once | both feet | hand 38 at 0.3 s, foot 25 at 0.2 s | floor would have to pull him down (0.04 s); floor pushes with 5 x his weight; soles would slip (needs grip 9.9 and more, ours have 1.1). Shift the weight first, slowing alone does not help | no | no | 3.7 m in half a second needs a push of many times his weight. A real lunge gets 1.5 m | 5 |
| sword-regular-a | 0.4 s once | both feet | hand 28 at 0.2 s, foot 8 at 0.4 s | floor would have to pull him down (0.08 s); floor pushes with 7 x his weight; soles would slip (needs grip 9.9 and more, ours have 1.1). Shift the weight first, slowing alone does not help | no | smaller | First cut of three: chest turns 95 degrees, hand through the target. The clip is three times too fast | 5 |
| sword-regular-a-rec | 0.9 s once | both feet | hand 7 at 0.3 s, foot 5 at 0.3 s | floor would have to pull him down (0.03 s); soles would slip (needs grip 1.3, ours have 1.1); a foot that carries him glides up to 35 cm. Fine at 2.2 x the time | no | yes | Come back to the guard after the first cut, weight over the rear foot | 3 |
| sword-regular-b | 0.5 s loop | both feet | hand 43 at 0.5 s, foot 9 at 0.5 s | floor would have to pull him down (0.12 s); floor pushes with 8 x his weight; soles would slip (needs grip 9.9 and more, ours have 1.1). Shift the weight first, slowing alone does not help | no | smaller | Second cut, from below | 5 |
| sword-regular-b-rec | 1.0 s once | both feet | hand 6 at 1.0 s, foot 4 at 0.5 s | floor would have to pull him down (0.03 s); a foot that carries him glides up to 35 cm; balance point up to 44 cm outside the soles. Fine at 3.5 x the time | no | yes | Come back to the guard after the second cut | 3 |
| sword-regular-c | 1.7 s once | left foot 72%, right foot 63%, air 9% | hand 32 at 0.6 s, foot 11 at 0.5 s | see sword-regular-c-rm | no | smaller | As sword-regular-c-rm, without the travel | 5 |
| sword-regular-c-rm | 1.7 s once | left foot 72%, right foot 62%, air 10% | hand 33 at 0.6 s, foot 13 at 0.5 s | spin changes in the air; floor would have to pull him down (0.15 s); floor pushes with 4 x his weight | no | smaller | Third cut: once right round while travelling 1.5 m | 5 |
| sword-regular-combo | 3.0 s loop | left foot 87%, right foot 80%, air 6% | hand 30 at 1.5 s, foot 26 at 2.9 s | spin changes in the air; floor would have to pull him down (0.42 s); floor pushes with 6 x his weight | no | smaller | All three cuts without a pause | 5 |
| two-handed-horizontal-swing | 1.6 s loop | both feet | hand 5 at 0.5 s, foot 1 at 0.5 s | balance point up to 71 cm outside the soles. Fine at 2 x the time | no | yes | Heavy weapon through a point ahead at hip height; hips turn first, a step takes the swing | 4 |
| two-handed-overhead-slam | 1.8 s loop | both feet | hand 8 at 0.7 s, foot 2 at 0.5 s | floor would have to pull him down (0.03 s); soles would slip (needs grip 1.7, ours have 1.1); balance point more than 1 m outside the soles. Shift the weight first, slowing alone does not help | no | yes | Weapon from behind the head to a point low ahead at 0.7 s, knees give 20 cm | 4 |
| staff-combo | 3.0 s loop | left foot 95%, right foot | hand 6 at 0.6 s, foot 1 at 0.8 s | soles would slip (needs grip 1.6, ours have 1.1); a foot that carries him glides up to 31 cm; balance point more than 1 m outside the soles. Shift the weight first, slowing alone does not help | no | yes | Two hits with a long staff, one step | 4 |
| staff-spin | 0.8 s loop | both feet | hand 3 at 0.6 s | ok | no | yes | Spin a staff in the hands. Needs fingers, our fist cannot let go and catch | 3 |
| spear-thrust | 1.3 s loop | left foot 80%, right foot | hand 6 at 0.3 s, foot 4 at 0.2 s | floor would have to pull him down (0.04 s); soles would slip (needs grip 2.6, ours have 1.1); a foot that carries him glides up to 22 cm. Shift the weight first, slowing alone does not help | no | yes | Lunge half a metre and push the point ahead at 0.35 s, both hands on the spear | 4 |
| spear-throw | 1.3 s once | both feet | hand 10 at 0.4 s, foot 2 at 0.3 s | soles would slip (needs grip 1.9, ours have 1.1); balance point more than 1 m outside the soles; waist needs 2.2 x the strength we have. Shift the weight first, slowing alone does not help | no | yes | Run-up step, hips, chest, arm, let go at 0.4 s with the hand at 10 m/s and more | 4 |
| weapon-block | 1.9 s loop | both feet | hand 5 at 0.1 s, foot 1 at 0.1 s | a foot that carries him glides up to 45 cm; balance point up to 52 cm outside the soles; waist needs 1.4 x the strength we have. Fine at 2.5 x the time | no | yes | Both hands up to 1.8 m within 0.2 s, knees take the blow | 3 |
| weapon-draw | 1.5 s once | both feet | hand 3 at 0.6 s | balance point up to 29 cm outside the soles. Fine at 1.8 x the time | no | yes | Right hand behind the shoulder, take, swing to the front | 2 |
| shield-oneshot | 0.8 s loop | both feet | hand 9 at 0.1 s | balance point up to 42 cm outside the soles. Fine at 1.8 x the time | no | yes | Shield arm hits a point ahead at 9 m/s, feet stay | 3 |
| shield-dash-rm | 1.1 s once | both feet, left knee 16% | hand 16 at 0.1 s, foot 13 at 0.1 s | floor would have to pull him down (0.04 s); soles would slip (needs grip 8.7, ours have 1.1); a foot that carries him glides up to 21 cm. Shift the weight first, slowing alone does not help | no | smaller | Run 1 m into the target behind the shield, shoulder turned 66 degrees | 4 |
| bow-pull | 2.5 s once | both feet | hand 3 at 0.1 s | ok | no | yes | One hand out to the target, the other pulls the string back to the chin with up to 300 N, balance unchanged | 3 |
| bow-pull-hold | 2.5 s loop | both feet | slow | ok | no | yes | Hold that pull | 2 |
| bow-release | 1.0 s loop | both feet | slow | ok | no | yes | Let go: arm and chest must not jump forward | 2 |
| grenade-throw | 1.9 s loop | left foot 88%, right foot | hand 11 at 0.9 s, foot 2 at 0.7 s | soles would slip (needs grip 2.5, ours have 1.1); balance point more than 1 m outside the soles; waist needs 2.4 x the strength we have. Shift the weight first, slowing alone does not help | no | yes | Step, hips, chest, arm, hand lets go upwards ahead at 0.9 s with 11 m/s | 4 |
| knife-throw | 1.2 s loop | both feet | hand 7 at 0.2 s | soles would slip (needs grip 1.7, ours have 1.1); balance point more than 1 m outside the soles; waist needs 2.3 x the strength we have. Shift the weight first, slowing alone does not help | no | yes | Hand from the ear to the target in 0.2 s, let go at 7 m/s | 3 |
| overhandthrow | 1.3 s loop | both feet | hand 23 at 0.4 s, foot 3 at 0.1 s | floor would have to pull him down (0.05 s); soles would slip (needs grip 6.5, ours have 1.1); balance point more than 1 m outside the soles. Fine at 3.5 x the time | no | yes | Hard throw: long step, chest from 18 back to 69 forward, hand at 23 m/s | 5 |
| pistol-idle | 2.0 s loop | both feet | slow | ok | yes | yes | Stand with the gun up | 1 |
| pistol-idle-aim | 1.9 s loop | both feet | slow | ok | yes | yes | Gun on the line from eye to target | 1 |
| pistol-aim-neutral | 0.1 s loop | both feet | slow | ok | yes | yes | Hold the gun level | 1 |
| pistol-aim-up | 0.1 s loop | both feet | slow | ok | yes | yes | Hold the gun 40 degrees up | 1 |
| pistol-aim-down | 0.1 s loop | both feet | slow | ok | yes | yes | Hold the gun 40 degrees down | 1 |
| pistol-fire | 1.0 s loop | both feet | hand 1 at 0.8 s | balance point up to 16 cm outside the soles. Fine at 1.3 x the time | yes | yes | Shot: the kick of about 5 N s goes into the wrist, elbows give, back on target in 0.3 s | 1 |
| pistol-shoot | 0.8 s loop | both feet | slow | ok | yes | yes | Same | 1 |
| pistol-reload | 2.5 s loop | both feet | hand 3 at 0.3 s | ok | no | yes | Left hand to the belt and back to the gun in 1.5 s, gun stays up | 2 |
| pistol-reload-2 | 2.0 s loop | both feet | hand 3 at 0.8 s | ok | no | yes | Same, other hand path | 2 |
| pistol-walk | 1.3 s loop | left foot 76%, right foot 76% | foot 3 at 1.1 s | a foot that carries him glides up to 72 cm; balance point up to 12 cm outside the soles. Shift the weight first, slowing alone does not help | yes | yes | 1.1 m/s while the gun stays on the target | 2 |
| pistol-prone | 2.5 s loop | both knees, both forearms, seat and more | slow | ok | no | yes | Lie on the belly, elbows carry the chest, gun level | 3 |
| rifle-idle | 1.9 s loop | both feet | slow | ok | part | yes | Both hands on a long gun | 1 |
| rifle-fire | 1.2 s loop | both feet | slow | balance point up to 18 cm outside the soles. Fine at 1.4 x the time | part | yes | Shot: the kick goes into the shoulder and turns the chest | 1 |
| rifle-reload | 2.7 s loop | both feet | hand 3 at 0.7 s | ok | no | yes | Left hand to the belt and back in 1.5 s | 2 |
| rifle-walk | 1.3 s loop | left foot 76%, right foot 76% | foot 3 at 1.1 s | a foot that carries him glides up to 72 cm; balance point up to 12 cm outside the soles. Shift the weight first, slowing alone does not help | part | yes | 1.1 m/s, gun still | 2 |
| rifle-run | 0.8 s loop | left foot 54%, right foot 52% | foot 4 at 0.4 s | floor would have to pull him down (0.03 s); soles would slip (needs grip 2.7, ours have 1.1); a foot that carries him glides more than 1 m. Shift the weight first, slowing alone does not help | part | yes | 2.7 m/s with both hands on the gun | 3 |
| spell-simple-enter | 0.6 s once | both feet | hand 11 at 0.6 s | ok | no | yes | One palm out to the target within 0.6 s | 1 |
| spell-simple-idle | 2.6 s loop | both feet | slow | ok | no | yes | Hold the palm out | 1 |
| spell-simple-shoot | 0.6 s loop | both feet | slow | ok | no | yes | The palm kicks back a little | 1 |
| spell-simple-exit | 0.5 s once | both feet | hand 3 at 0.3 s | ok | no | yes | Hand down again | 1 |
| two-hand-blast | 0.4 s loop | both feet | slow | ok | no | yes | Both palms ahead, crouched, lean against a steady push back | 2 |

## Carrying and using things

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| pick-up | 2.3 s once | both feet | hand 2 at 0.5 s | balance point up to 13 cm outside the soles. Fine at 1.2 x the time | yes | yes | Both hands to a thing on the floor ahead at about 1 s, hips go down to 0.5 m, rise with it by 2 s | 3 |
| pickup-table | 1.0 s loop | both feet | hand 3 at 0.9 s | balance point up to 14 cm outside the soles. Fine at 1.3 x the time | no | yes | One hand to a thing at hip height ahead, back to the body, feet stay | 2 |
| throw-ball | 1.8 s once | left foot, right foot 23% | hand 10 at 0.4 s, foot 2 at 0.5 s | balance point up to 75 cm outside the soles; waist needs 1.4 x the strength we have. Shift the weight first, slowing alone does not help | part | yes | Wind up over the rear foot, then weight onto the front foot, hips, chest (125 degrees round), arm; hand 9 m/s at 0.6 s, let go | 4 |
| interact | 2.5 s loop | both feet | hand 2 at 0.5 s | ok | no | yes | One hand to a switch at chest height and back | 1 |
| consume | 1.3 s loop | both feet | hand 3 at 1.1 s | ok | no | yes | Hand to the mouth at 3 m/s, head meets it | 1 |
| knock | 2.9 s loop | something not shown, both feet | hand 2 at 2.2 s | balance not judged | no | yes | Knuckles against a door at 1.5 m, three times | 1 |
| open-door | 4.5 s loop | something not shown, both feet | hand 1 at 3.6 s | balance not judged | no | yes | Take a handle at 1.1 m, pull or push, walk on while the hand lets go | 3 |
| push | 3.3 s loop | something not shown, feet in turn, 79% each | goes 0.2, foot 2 | balance not judged | part | yes | Both hands on a box, body 45 degrees forward, small steps push it at 0.2 m/s. The lean is held by the box | 3 |
| rope-pull | 1.3 s loop | something not shown, both feet | slow | balance not judged | no | yes | Both hands pull, body leans against it with a straight back, feet dig in | 3 |
| hammering | 1.0 s loop | both feet | hand 7 at 0.2 s | ok | no | yes | Hammer from 1.7 m to a nail at hip height once a second, hand at 7 m/s | 2 |
| chop-tree | 0.9 s loop | both feet | hand 15 at 0.1 s | soles would slip (needs grip 2.8, ours have 1.1); balance point more than 1 m outside the soles; waist needs 2.0 x the strength we have. Fine at 3.5 x the time | no | yes | Axe sideways into a point at chest height at 15 m/s; knees and hips turn first | 4 |
| chop-wood | 1.6 s loop | both feet | hand 4 at 0.3 s | balance point up to 12 cm outside the soles. Fine at 1.2 x the time | no | yes | Axe from over the head to a block on the floor | 3 |
| mining | 1.5 s loop | both feet | hand 11 at 0.5 s | floor would have to pull him down (0.07 s); soles would slip (needs grip 1.1, ours have 1.1); balance point more than 1 m outside the soles. Fine at 3 x the time | no | yes | Pick from over the head (1.9 m) to a point low ahead, hand at 11 m/s, hips drop 20 cm with it | 3 |
| shovel-dig | 4.1 s loop | both feet | hand 1 at 1.6 s | balance point up to 12 cm outside the soles. Fine at 1.6 x the time | no | yes | Blade into the ground with the weight, lever up, throw aside | 3 |
| farm-harvest | 2.3 s loop | both feet, right forearm 5% | hand 3 at 1.3 s | balance point up to 15 cm outside the soles; waist needs 1.1 x the strength we have. Fine at 1.3 x the time | no | yes | One hand to a plant on the floor, pull it up, hips 0.7 m | 3 |
| farm-plantseed | 2.8 s loop | left foot, right foot 89%, right knee 51% | hand 2 at 1.3 s, foot 1 at 0.3 s | balance point up to 12 cm outside the soles. Fine at 1.3 x the time | no | yes | Down on one knee, hand to the ground, up again, in 2.8 s | 3 |
| farm-watering | 3.8 s loop | both feet | hand 1 at 3.3 s | ok | no | yes | Hold a can ahead and tip it | 1 |
| fixing-kneeling | 6.5 s loop | left foot, right foot 19%, right knee 76% | hand 2 at 5.5 s, foot 1 at 5.7 s | a foot that carries him glides up to 21 cm; balance point up to 13 cm outside the soles. Shift the weight first, slowing alone does not help | no | yes | Kneel on one knee for 5 s, both hands at work on the floor, get up | 3 |
| fishing-cast | 2.9 s once | both feet | hand 4 at 1.4 s | ok | no | yes | Rod back over the shoulder and forward at 1.4 s, feet stay | 2 |
| fishing-reel | 1.4 s loop | both feet | hand 1 at 0.5 s | ok | no | yes | One hand turns a small circle, the other holds the rod, lean back 12 degrees | 2 |
| fishing-catch | 2.3 s once | both feet | hand 4 at 0.6 s | balance point up to 66 cm outside the soles. Fine at 2.2 x the time | no | yes | Pull the rod up hard, lean from 22 forward to 32 back; the fish's pull must be there or he falls | 3 |
| golf-idle | 3.6 s loop | both feet | slow | ok | no | yes | Stand bent 28 degrees, both hands low ahead | 1 |
| golf-drive | 3.3 s once | both feet | hand 13 at 1.5 s | soles would slip (needs grip 1.3, ours have 1.1); balance point more than 1 m outside the soles; waist needs 1.2 x the strength we have. Shift the weight first, slowing alone does not help | no | yes | Weight to the right foot, then left; hips, chest, arms, club in that order; hands at 13 m/s at 1.5 s | 4 |
| guitar-playing | 4.0 s loop | both feet | slow | ok | no | yes | One hand strums at the belly, the other on the neck of the guitar | 1 |
| drumming | 4.0 s loop | something not shown, right foot 5% | hand 4 at 3.9 s | balance not judged | no | yes | Sit on a stool, both hands and one foot hit their own points on the beat | 3 |
| driving | 2.0 s loop | something not shown, both feet | slow | balance not judged | no | yes | Sit, both hands on a wheel, one foot on a pedal | 1 |

## Floor moves

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| roll | 1.8 s once | left foot 54%, left hand 7%, right foot 52% and more | hand 13 at 0.1 s, foot 7 at 1.0 s | see roll-rm | no | yes | As roll-rm, without the travel | 5 |
| roll-rm | 1.8 s once | left foot 54%, left hand 7%, right foot 52% and more | hand 17 at 0.1 s, foot 10 at 0.9 s | falls with 15 instead of 9.8 m/s² for 0.3 s; floor would have to pull him down (0.05 s); floor pushes with 6 x his weight | no | yes | Dive 1.5 m, hands, shoulder, back and seat meet the floor one after the other, spin carries him onto the feet | 5 |
| backflip | 2.5 s once | left foot 55%, right foot 53%, air 44% | hand 7 at 1.0 s, foot 18 at 0.7 s | spin changes in the air; floor pushes with 4 x his weight; a foot that carries him glides up to 22 cm | no | yes | Jump straight up (the clip rises over 1.5 m, a person about 0.5 m), once round in the air with the spin taken from the floor, land on both feet | 5 |
| tumbling | 1.5 s loop | nothing | hand 4 at 0.7 s, foot 7 at 0.8 s | nothing carries him | no | yes | Spin freely in the air: just let go | 1 |
| pushup | 1.5 s loop | both feet, both hands, both forearms and more | slow | ok | no | yes | On hands and toes, chest to the floor and up in 1.5 s, body straight | 3 |
| crawl | 1.7 s loop | both knees, both forearms, left hand 72% and more | hand 2 at 1.2 s, foot 2 at 0.6 s | see crawl-rm | no | yes | As crawl-rm, without the travel | 4 |
| crawl-rm | 1.7 s once | both knees, both forearms, left hand 72% and more | hand 4 at 1.3 s, foot 4 at 1.4 s | ok | no | yes | On the belly at 0.8 m/s: opposite elbow and knee carry, the others reach | 4 |
| slide-start | 0.8 s once | left foot 75%, left hand 53%, right foot 77% and more | hand 7 at 0.8 s, foot 21 at 0.8 s | falls with 0 instead of 9.8 m/s² for 0.1 s; spin changes in the air; foot up to 26 cm deep in the floor | no | yes | From a sprint drop onto thigh and hand, feet first, spin stopped by the hand | 4 |
| slide | 2.0 s loop | both feet, left hand, seat and more | slow | travel left out | no | yes | Glide on thigh, seat and one hand, chest up. Speed goes down by rubbing (needs a smooth floor) | 3 |
| slide-exit | 0.5 s once | left foot 80%, left hand 52%, right foot 86% and more | hand 6 at 0.2 s, foot 9 at 0.4 s | travel left out | no | yes | From the slide onto the feet within 0.5 s, only with enough speed left | 5 |
| death-a | 4.6 s once | left foot 75%, left hand 20%, right foot 52% and more | hand 5 at 0.1 s, foot 1 at 3.9 s | balance point up to 44 cm outside the soles | part | yes | Knees give, onto the knees, then forward: muscles go soft from the bottom up | 2 |
| death-b | 2.0 s once | left foot 16%, left hand 44%, right foot 32% and more | hand 4 at 0.4 s, foot 4 at 0.4 s | falls with 6 instead of 9.8 m/s² for 0.6 s; spin changes in the air; balance point up to 56 cm outside the soles | part | yes | Thrown over by a hit, limp | 2 |
| death-c | 2.5 s once | left foot 32%, left hand 29%, right foot 32% and more | hand 9 at 0.1 s, foot 5 at 1.6 s | falls with 7 instead of 9.8 m/s² for 0.6 s; spin changes in the air; floor would have to pull him down (0.03 s) | part | yes | Thrown backwards onto the back, limp | 2 |
| death-d | 2.2 s once | left foot 78%, right foot 65%, right hand 19% and more | hand 6 at 1.4 s, foot 5 at 1.2 s | floor would have to pull him down (0.11 s); floor pushes with 5 x his weight; balance point up to 35 cm outside the soles | part | yes | Hit from the front, sits down, falls back | 2 |
| death-spin-rm | 4.9 s once | left foot 74%, left hand 32%, right foot 57% and more | hand 4 at 1.9 s, foot 4 at 2.0 s | falls with 0 instead of 9.8 m/s² for 0.5 s; spin changes in the air; balance point up to 32 cm outside the soles | part | yes | Hit at the side, turns round while the legs give way | 2 |
| laytoidle | 1.5 s once | both feet, left hand 56%, right hand 31% and more | hand 5 at 0.6 s, foot 2 at 0.2 s | balance point up to 18 cm outside the soles; foot up to 7 cm deep in the floor. Fine at 1.3 x the time | part | yes | From the back onto the feet in 1.5 s with a hand behind | 4 |
| zombie-rise | 3.8 s once | both feet, left hand 33%, right hand 61% and more | hand 3 at 0.2 s, foot 2 at 1.4 s | foot up to 68 cm deep in the floor | part | yes | Out of the ground: hands, knees, one foot, up | 4 |
| land-three-point | 1.5 s once | left foot 64%, right foot 50%, right hand 58% and more | hand 12 at 0.3 s, foot 12 at 0.3 s | falls with 15 instead of 9.8 m/s² for 0.5 s; spin changes in the air; floor pushes with 6 x his weight | no | smaller | Drop from 4.5 m onto one foot, one knee and one hand. From more than about 2 m a person must roll | 4 |

## Sitting and kneeling

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| kneel | 2.9 s once | both feet, right knee 43% | foot 1 at 1.4 s | a foot that carries him glides up to 57 cm | yes | yes | Left foot 0.3 m forward, right foot back until they are 1.1 m apart, right knee to the floor softly at about 1.8 s, chest upright | 3 |
| meditate | 1.4 s loop | both feet, seat | slow | ok | no | yes | Sit cross-legged, back straight | 2 |
| sit-ground-idle | 3.0 s loop | both feet, both hands, both forearms and more | slow | ok | no | yes | Sit on the floor, hands behind carry the chest | 2 |
| sit-ground-crying | 2.5 s loop | both feet, seat | slow | ok | no | yes | Sit on the floor, arms round the knees | 2 |
| sleeping | 1.6 s loop | both feet, seat, chest or back and more | slow | ok | no | yes | Lie on the side, soft muscles | 1 |
| sitting-enter | 1.6 s once | something not shown, left foot, right foot 93% | hand 1 at 0.1 s, foot 1 at 0.3 s | balance not judged | no | yes | Seat back and down onto a chair of 0.5 m, chest 37 degrees forward until the chair carries, touch down below 0.5 m/s | 3 |
| sitting-exit | 1.3 s once | something not shown, left foot, right foot 93% | hand 2 at 1.1 s, foot 2 at 1.0 s | balance not judged | no | yes | Chest forward until the balance point is over the feet, then stretch the legs, 1.3 s | 3 |
| sitting-idle | 2.0 s loop | something not shown, both feet | slow | balance not judged | no | yes | Sit on a chair, feet on the floor | 1 |
| sitting-talking | 3.6 s loop | something not shown, both feet | slow | balance not judged | no | yes | Sit and talk with the hands | 1 |
| sitting-writing | 4.0 s loop | something not shown, both feet | slow | balance not judged | no | yes | Sit at a table, one hand writes | 2 |
| mount-idle | 3.7 s loop | something not shown | slow | balance not judged | no | yes | Sit on a horse, legs round it | 2 |

## Climbing and hanging

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| climb-ladder | 3.6 s loop | something not shown, left foot 11%, right foot 11% | hand 2 at 1.6 s, foot 2 at 1.6 s | travel left out | no | yes | Always three of hands and feet on the ladder, one moves up a rung (0.3 m) every 0.6 s | 4 |
| ladder-idle | 2.5 s loop | something not shown, left foot | slow | balance not judged | no | yes | Hang on a ladder with one hand and one foot | 3 |
| climb-pipe | 1.8 s loop | something not shown, left foot 29% | hand 2 at 1.6 s, foot 2 at 0.2 s | travel left out | no | yes | Arms pull, feet press against the pipe: grip comes only from pressing | 5 |
| climb-wall | 2.0 s loop | something not shown, left foot 11%, right foot 13% | hand 2 at 0.4 s, foot 1 at 1.4 s | travel left out | no | yes | Hands and feet to the next holds, one at a time | 4 |
| climbup-1m-rm | 0.6 s once | something not shown | hand 7 at 0.6 s, foot 15 at 0.1 s | waist needs 1.3 x the strength we have | part | yes | Onto a 1 m box: hands on the edge, hips up, one foot, stand. Our vault is near. The clip's 0.6 s is about half of what a person needs | 4 |
| ledge-hang | 1.8 s loop | something not shown, both feet | slow | foot up to 15 cm deep in the floor | no | yes | Hang by both hands, body still | 2 |
| ledge-climb-up | 3.5 s once | something not shown, left foot 6%, right foot 5% | hand 2 at 1.2 s, foot 2 at 1.4 s | foot up to 15 cm deep in the floor | no | yes | Pull up 2.1 m, elbows over the edge, one foot, stand, in 3.5 s | 5 |
| rope-hang | 3.0 s loop | something not shown | slow | balance not judged | no | yes | Hang on a rope by both hands | 2 |
| rope-swing | 2.0 s loop | something not shown | foot 4 at 0.9 s | balance not judged | no | yes | Swing: pull the legs up at the lowest point, stretch them at the ends | 3 |

## Swimming and flying

| Clip | Length | Carried by | Speed | Laws of physics | Got it | Physics | Objective | Hard |
|---|---|---|---|---|---|---|---|---|
| swim-fwd | 1.6 s loop | nothing | hand 4 at 1.1 s, foot 3 at 0.1 s | nothing carries him | no | smaller | Arms and legs push water back. Needs a water force in the game first | 4 |
| swim-2 | 2.0 s loop | nothing | hand 4 at 0.6 s, foot 3 at 1.9 s | nothing carries him | no | smaller | Same, other stroke | 4 |
| swim-idle | 4.1 s loop | nothing | slow | nothing carries him | no | smaller | Tread water, head stays above | 3 |
| freefall | 1.5 s loop | nothing | hand 2 at 0.9 s | nothing carries him | no | yes | Fall with arms and legs out, air holds him | 1 |
| glide | 0.8 s loop | nothing | slow | nothing carries him | no | smaller | Hang under a glider by both hands | 2 |
| flying-forward | 0.4 s loop | nothing | slow | nothing carries him | no | no | Nothing carries him: only with a pretended force | 1 |
| flying-forward-super | 0.4 s loop | nothing | slow | nothing carries him | no | no | Same, one fist ahead | 1 |
| levitate-entrance | 1.9 s loop | nothing | slow | nothing carries him | no | no | Same, upright | 1 |
| levitate-idle | 1.9 s loop | nothing | slow | nothing carries him | no | no | Same, upright | 1 |
