"""Our actions next to their clips, in numbers: reach, time, peak speed, order of the joints, distance between the two paths.
  node compare/tools/unpack.mjs <folder with the packed clips> out/clips      (once)
  node compare/tools/actions.mjs out/actions.json
  CLIPS=out/clips BASE=<mesh2motion>/static/assets/human/variations/base.glb python3 compare/tools/actions.py out/actions.json
Both sides are measured the same way, on our own 14 body parts. Hands are seen from the middle between the shoulders, feet from the hip joint. Where he uses the other side than the clip, ours is mirrored."""
import json, sys
import numpy as np
from clipbody import Clip, I, rot
from measure import FPS, smooth, rate
HAND = np.array([0, -.12, 0])
# ours: clip, which limb (r = rear, f = front, or its side), from … to in our action, from … to in the clip
PAIR = {'wave': ('greeting', 'handR', (0, 3.4), (.1, 3.6)), 'clap': ('clapping', 'handR', (.55, 3.3), (0, 1.46)), 'cheer': ('cheer-two-arms', 'handR', (.55, 2.7), (0, 1.57)),
        'jab': ('punch-jab', 'handF', (.4, .72), (.1, .46)), 'cross': ('punch-cross', 'handr', (.42, .8), (.12, .6)), 'throw': ('throw-ball', 'handr', (.66, 1.15), (.38, .87)),
        'pickup': ('pick-up', 'handR', (.2, 1.7), (.05, 1.78)), 'kneel': ('kneel', 'footr', (.6, 2.6), (.95, 2.6)), 'kick': ('kick-front', 'footr', (.55, 1.75), (.1, 1.0))}
MAIN = {'greeting': 'R', 'clapping': 'R', 'cheer-two-arms': 'R', 'punch-jab': 'L', 'punch-cross': 'R', 'throw-ball': 'R', 'pick-up': 'R', 'kneel': 'R', 'kick-front': 'L'}
yaw = lambda R: np.unwrap(np.arctan2(R[:, 0, 2], R[:, 2, 2]))


def facts(p, R, j, side, foot, w, h=0.):
    """p, R, j = middle, rotation and joint of the parts (n, 14, …), w = the pictures that count"""
    s = 1 if side == 'L' else -1; at = lambda x: rate(smooth(x, False, 1.2), False)
    mid = (j[:, I['upperArmL']] + j[:, I['upperArmR']]) / 2
    if foot: tip = p[:, I['foot' + side]]; seen = tip - j[:, I['thigh' + side]]
    else: a = I['forearm' + side]; tip = p[:, a] + R[:, a] @ HAND; seen = tip - mid
    c, z = np.cos(-h), np.sin(-h); seen = np.stack([(c * seen[:, 0] + z * seen[:, 2]) * s, seen[:, 1], -z * seen[:, 0] + c * seen[:, 2]], 1)      # out to that side, up, ahead
    v = np.linalg.norm(at(tip), axis=1); k = w[np.argmax(v[w])]; a = b = k
    while a > w[0] and v[a] > .2 * v[k]: a -= 1
    while b < w[-1] and v[b] > .2 * v[k]: b += 1
    up, lo = ('thigh', 'shin') if foot else ('upperArm', 'forearm'); root = 0 if foot else I['chest']
    U = R[:, root].transpose(0, 2, 1) @ -R[:, I[up + side], :, 1][:, :, None]; bend = np.arccos(np.clip((R[:, I[up + side], :, 1] * R[:, I[lo + side], :, 1]).sum(1), -1, 1))
    fast = {'hips': np.abs(at(yaw(R[:, 0]))), 'chest': np.abs(at(yaw(R[:, I['chest']]))), ('hip joint' if foot else 'shoulder'): np.linalg.norm(at(U[:, :, 0]), axis=1), ('knee' if foot else 'elbow'): np.abs(at(bend))}
    near = np.arange(max(w[0], k - int(.18 * FPS)), min(w[-1], k + int(.12 * FPS)) + 1)
    return dict(path=seen[w], peak=v[k], time=(b - a) / FPS, ahead=seen[w, 2].max(), high=seen[w, 1].max(), low=tip[w, 1].min(), top=tip[w, 1].max(), order={n: (near[np.argmax(x[near])] - k) / FPS for n, x in fast.items()})


gap = lambda A, B: 100 * np.mean([np.mean(np.linalg.norm(X[:, None] - Y[None], axis=2).min(1)) for X, Y in ((A, B), (B, A))])
from clipbody import JT, AT, PAR
ours = json.load(open(sys.argv[1])); table = {}
for name, (clip, limb, wo, wb) in PAIR.items():
    c = Clip(clip, FPS); w = np.flatnonzero((c.t >= wb[0]) & (c.t <= wb[1])); foot = limb.startswith('foot'); B = facts(c.p, c.R, c.j, MAIN[clip], foot, w); rows = []
    for r in ours[name]:
        if r['gave']: continue
        F = np.array(r['f']); p = F[:, :, :3]; R = rot(F[:, :, 3:]); j = np.stack([p[:, max(0, PAR[i])] + R[:, max(0, PAR[i])] @ (JT[i] - AT[max(0, PAR[i])]) if i else p[:, 0] for i in range(14)], 1); t = np.array(r['t'])
        k = limb[-1]; side = {'F': 'LR'[r['front']], 'r': 'RL'[r['front']]}.get(k, k)
        rows.append(facts(p, R, j, side, foot, np.flatnonzero((t >= wo[0]) & (t <= wo[1])), r['h']))
    m = lambda f: float(np.median([f(x) for x in rows])); q = 'foot' if foot else 'hand'
    table[name] = dict(clip=clip, runs=len(rows), peak=[m(lambda x: x['peak']), B['peak']], time=[m(lambda x: x['time']), B['time']], ahead=[m(lambda x: x['ahead']), B['ahead']], high=[m(lambda x: x['top' if foot else 'high']), B['top' if foot else 'high']], low=[m(lambda x: x['low']), B['low']], gap=m(lambda x: gap(x['path'], B['path'])), order=[{n: m(lambda x: x['order'][n]) for n in rows[0]['order']}, B['order']])
    T = table[name]; f = lambda x: f'{x[0]:.2f} / {x[1]:.2f}'
    if name in ('clap',): T['balls'] = 0
    print(f"{name:7s} {q} fastest {f(T['peak'])} m/s, moving fast for {f(T['time'])} s, ahead {f(T['ahead'])} m, {'highest' if foot else 'above shoulders'} {f(T['high'])} m, lowest {f(T['low'])} m, path gap {T['gap']:.1f} cm")
    for who, o in zip(('ours', 'clip'), T['order']): print(f"        {who} order (s from the fastest moment of the {q}): " + ', '.join(f'{n} {x:+.2f}' for n, x in sorted(o.items(), key=lambda a: a[1])))
b = [r['ball']['v'] for r in ours['throw'] if r.get('ball')]
if b: print('ball leaves the hand at %.1f m/s' % np.median(b))
