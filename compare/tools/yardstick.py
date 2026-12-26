"""One page of facts for each of nine moves: compare/tools/moves.json. Phases, reach, speeds, order of the joints, weight, feet.
Only times, ranges and peaks: no poses. Set-up as in catalogue.py. The phase borders are read off the measured speeds by hand (PHASES below)."""
import json, os
import numpy as np
from clipbody import HERE, I
from measure import FPS, SIDES, measure, rate, smooth
from catalogue_words import broken, by_name

# move: main hand or foot, then phases (name, from, to)
PHASES = {
    'greeting': ('handR', [('raise', .1, .85), ('wave', .85, 3.85), ('lower', 3.85, 4.75)]),
    'clapping': ('handL', [('one clap: open slowly', .30, .55), ('close fast', .58, .70)]),
    'cheer-two-arms': ('handR', [('pump', 0, 1.57)]),
    'punch-jab': ('handL', [('guard', 0, .15), ('out', .15, .26), ('hold', .26, .46), ('back', .46, .92)]),
    'punch-cross': ('handR', [('guard', 0, .20), ('out', .20, .34), ('hold', .34, .60), ('back', .60, 1.20)]),
    'kick-front': ('footL', [('weight onto the standing foot', 0, .16), ('knee up', .16, .29), ('shoot out', .29, .42), ('hold', .42, .50), ('pull back', .50, .72), ('put down', .72, 1.0)]),
    'throw-ball': ('handR', [('wind up', .05, .38), ('throw', .38, .67), ('follow through', .67, .87), ('stand on the front foot', .87, 1.83)]),
    'pick-up': ('handR', [('go down', .05, .70), ('take', .70, .95), ('rise', .95, 1.78), ('stand with it', 1.78, 2.33)]),
    'kneel': ('footR', [('left foot steps forward', .1, .85), ('go down, right foot back', .95, 1.8), ('knee on the floor', 1.8, 2.92)]),
}
GOAL = {
    'greeting': 'Right hand to a point 0.32 m ahead of the shoulder and level with it by 0.8 s, then 4 times to and fro sideways by 0.10 m, one round every 0.68 s. Feet still, balance point within 1 cm.',
    'clapping': 'Both palms to one point 0.4 m ahead of the chest and 0.2 m below the shoulders, every 0.37 s. Open slowly to about 0.29 m further apart, close fast.',
    'cheer-two-arms': 'Both fists 0.35 to 0.5 m above the shoulders, stretch the elbows again and again (every 0.4 to 0.6 s), knees stay bent. Slower than the clip: 1.5 x the time.',
    'punch-jab': 'Front fist to a point 0.56 m ahead of the shoulder at shoulder height, straight line, elbow stretched only at the end. Start the turn of hips and chest first: the clip has them in the same instant, which no floor allows.',
    'punch-cross': 'Rear fist to a point 0.56 m ahead of the shoulder. Rear heel comes up 14 cm and lets the hips turn, weight goes to the front foot, chest turns 57 degrees, arm last.',
    'kick-front': 'Weight fully over the right sole BEFORE the left foot leaves the floor, knee up, then foot to a point 1.2 to 1.35 m high and about 0.7 m ahead of the standing foot, chest back against it, pull back and put down behind.',
    'throw-ball': 'Wind up over the rear foot, then weight to the front foot, hips, chest, arm. Let go where the hand is fastest forwards. Then the rear foot must step through: the clip stays standing where nobody could.',
    'pick-up': 'Both hands to a point 0.2 m above the floor, 0.4 m ahead of the ankles, by 0.7 s. Hips go back and down so that the balance point stays in the middle of the soles. Stand by 1.8 s.',
    'kneel': 'Left foot 0.3 m forward, weight onto it, LIFT the right foot and set it 0.8 m back on its toes (the clip drags it under load), then lower the knee to the floor below 0.5 m/s.',
}
r2 = lambda x: round(float(x), 2)
span = lambda x: [r2(np.min(x)), r2(np.max(x))]
yaw = lambda R: np.degrees(np.unwrap(np.arctan2(R[:, 0, 2], R[:, 2, 2])))
OUT = {}
for name, (main, phases) in PHASES.items():
    d, c, k = measure(name, travels=False); L = k['loop']; t = c.t; at = lambda s: min(len(t) - 1, int(round(s * FPS)))
    along = lambda x: rate(smooth(x, L, 1.2), L)
    angle = lambda a, b: np.degrees(np.arccos(np.clip((c.R[:, I[a], :, 1] * c.R[:, I[b], :, 1]).sum(1), -1, 1)))
    arm = {s: c.hand[s] - c.j[:, I['upperArm' + s]] for s in SIDES}; v = {**{'hand' + s: np.linalg.norm(along(c.hand[s]), axis=1) for s in SIDES}, **{'foot' + s: np.linalg.norm(along(c.p[:, I['foot' + s]]), axis=1) for s in SIDES}}
    elbow = {s: angle('upperArm' + s, 'forearm' + s) for s in SIDES}; knee = {s: angle('thigh' + s, 'shin' + s) for s in SIDES}
    ball = {s: c.mark['foot' + s][:, 1] for s in SIDES}; axis = (ball['R'] - ball['L'])[:, [0, 2]]; right = ((c.com - ball['L'])[:, [0, 2]] * axis).sum(1) / (axis * axis).sum(1)
    up = c.j[:, I['head']] - c.p[:, 0]; lean = np.degrees(np.arctan2(up[:, 2], up[:, 1]))
    page = dict(clip=name, length=r2(c.end), objective=GOAL[name], main=main, phases=[])
    for title, a, b in phases:
        w = slice(at(a), at(b) + 1); q = v[main][w]
        page['phases'].append(dict(name=title, t=[a, b], fastest=[r2(q.max()), r2(t[at(a) + int(q.argmax())])], hips=span(c.p[w, 0, 1]), lean=[int(x) for x in np.round(span(lean[w]))], chestTurn=int(round(np.ptp(yaw(c.R[w, I['chest']])))), hipTurn=int(round(np.ptp(yaw(c.R[w, 0])))), weightOnRightFoot=span(np.clip(right[w], -.5, 1.5))))
    page['reach'] = {'hand' + s: dict(ahead=span(arm[s][:, 2]), up=span(arm[s][:, 1]), out=span(arm[s][:, 0] * (1 if s == 'L' else -1)), elbow=[int(x) for x in np.round(span(elbow[s]))]) for s in SIDES}
    if 'foot' in main:
        s = main[-1]; h = c.p[:, I['foot' + s]] - c.j[:, I['thigh' + s]]; page['reach'][main] = dict(ahead=span(h[:, 2]), up=span(h[:, 1]), out=span(h[:, 0] * (1 if s == 'L' else -1)), knee=[int(x) for x in np.round(span(knee[s]))])
    page['peak'] = {q: [r2(x.max()), r2(t[x.argmax()])] for q, x in v.items() if x.max() > .3}
    # who is fastest when, in the phase that does the work: degrees per second and time
    a, b = {'punch-jab': (.12, .30), 'punch-cross': (.15, .40), 'kick-front': (.1, .46), 'throw-ball': (.3, .67), 'greeting': (.1, .85), 'clapping': (.55, .72), 'cheer-two-arms': (0, 1.57), 'pick-up': (.95, 1.8), 'kneel': (.95, 1.9)}[name]; w = slice(at(a), at(b) + 1); s = main[-1]
    turn = lambda x: np.abs(along(x)); fast = {'hips turn': turn(yaw(c.R[:, 0])), 'chest turn': turn(yaw(c.R[:, I['chest']])), 'chest lean': turn(lean)}
    if 'hand' in main:
        u = c.R[:, I['chest']].transpose(0, 2, 1) @ -c.R[:, I['upperArm' + s], :, 1][:, :, None]; fast['shoulder'] = np.degrees(np.linalg.norm(along(u[:, :, 0]), axis=1)); fast['elbow'] = turn(elbow[s])
    if 'foot' in main or name == 'pick-up':
        u = c.R[:, 0].transpose(0, 2, 1) @ -c.R[:, I['thigh' + s], :, 1][:, :, None]; fast['hip joint'] = np.degrees(np.linalg.norm(along(u[:, :, 0]), axis=1)); fast['knee'] = turn(knee[s])
    page['order'] = sorted(([j, r2(t[at(a) + int(x[w].argmax())]), int(round(x[w].max(), -1))] for j, x in fast.items() if x[w].max() > 40), key=lambda x: x[1])
    page['feet'] = dict(apartSideways=span(np.abs(axis[:, 0])), apartLengthways=span(np.abs(axis[:, 1])), heelUp={s: span(c.mark['foot' + s][:, 0, 1]) for s in SIDES}, onFloor={s: r2(k['touch']['foot' + s].mean()) for s in SIDES}, slides={s: r2(np.linalg.norm(np.ptp(ball[s][ball[s][:, 1] < .01][:, [0, 2]], 0))) for s in SIDES})
    page['balance'] = dict(centreOfMassHeight=span(c.com[:, 1]), ahead=span(c.com[:, 2]), sideways=span(c.com[:, 0]), outsideSoles=dict(shareOfTime=d['balance'][0], upTo=d['balance'][1], withoutSpeed=d['weight outside']), push=d['push'], grip=d['grip'])
    page['strength'] = d['effort']; page['slower'] = d['slower']; page['breaks'] = broken(by_name[name], d)
    OUT[name] = page
note = 'Yardstick from the CC0 clips of Mesh2Motion, measured on our own body by yardstick.py. Never played in the game. Metres, seconds, m/s, degrees. ahead/up/out = from the shoulder (hands) or the hip joint (feet), out = away from the body. A straight arm is 0.565 long, elbow and knee 0 = straight. weightOnRightFoot: 0 = centre of mass over the left foot, 1 = over the right. order = [joint, time when fastest, degrees per second]; the clips have a picture every 0.042 s, so times closer than that are the same. hips = height. slower: the same path needs this many times the time before floor and muscles could do it, 9 = slowing alone does not help. strength = share of the strongest pull our muscles have.'
with open(os.path.join(HERE, 'moves.json'), 'w') as f:
    f.write('{\n"about": ' + json.dumps(note) + ',\n' + ',\n'.join(f'"{n}": {{\n' + ',\n'.join(f'  {json.dumps(k)}: ' + ('[\n' + ',\n'.join('    ' + json.dumps(x) for x in v) + ']' if k == 'phases' else json.dumps(v)) for k, v in p.items()) + '}' for n, p in OUT.items()) + '\n}\n')
