#!/usr/bin/env python3
"""Turns a mannequin model into the skin that is stretched over the physics body: src/skin-data.js.

  python3 tools/bake_skin.py <mannequin.glb>        (needs numpy and pillow)

Run once; the game only loads the result. The model is "base.glb" of Mesh2Motion (github.com/Mesh2Motion/mesh2motion-app,
static/assets/human/variations), released as CC0. Nothing here is an animation. The script
  1. keeps the model as it was drawn, in its T-pose, with the model's own bone weights,
  2. works out one move per bone that takes it from the T-pose to the standing pose of the physics body (PARTS in
     src/config.js), joint on joint. The game does that move and the bending in ONE step. Bending the points here first and a
     second time in the game squeezed the shoulders to a thread,
  3. splits upper arm and forearm into short pieces, so that a turned palm twists the whole forearm and not just the wrist, and
  4. packs it: position, normal, up to 4 bones per point, which paint it gets, and the list of bones.
src/bones.js works out where the bones are while you play.
"""
import base64, io, json, re, struct, sys
import numpy as np
from PIL import Image

FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb']
PARTS = ['pelvis', 'abdomen', 'chest', 'head', 'upperArmL', 'forearmL', 'upperArmR', 'forearmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']  # order of PARTS in src/config.js
# The drawn shoulder ball stays exactly where the model has it. Moved to where the old physics joint was, the chest looked thick and hunched.
HAND = 1.0                                                                          # hand size
JOINT = {m[0]: [float(x) for x in m[1].split(',')] for m in re.findall(r"name: '(\w+)'[^\n]*?joint: \[([^\]]+)\]", open('src/config.js').read())}   # the physics joints
HOLE, SOFT = 0.45, 6                                                                 # the sleeve starts where the skin follows the arm by this much

raw = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; J = json.loads(raw[20:20 + n]); B = raw[28 + n:]
def read(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    t = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4', 5120: 'i1', 5122: '<i2'}[a['componentType']]; at = v.get('byteOffset', 0) + a.get('byteOffset', 0); size = np.dtype(t).itemsize * w; step = v.get('byteStride', size)
    d = np.frombuffer(B, 'u1', step * (a['count'] - 1) + size, at); d = np.lib.stride_tricks.as_strided(d, (a['count'], size), (step, 1)).copy().view(t)
    return d.astype(float) / np.iinfo(t).max if a.get('normalized') else d
pr = J['meshes'][0]['primitives'][0]; A = pr['attributes']
P, N, UV, JO, WE = (read(A[k]).astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')); I = read(pr['indices']).reshape(-1, 3).astype(int); JO = JO.astype(int)

# ── bones: where they are in the model ───────────────────────────────────────
nodes = J['nodes']; up = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}; joints = J['skins'][0]['joints']; name = [nodes[i]['name'] for i in joints]
def local(x):
    q = x.get('rotation', [0, 0, 0, 1]); a, b, c, d = q; M = np.eye(4)
    M[:3, :3] = np.array([[1 - 2 * (b * b + c * c), 2 * (a * b - c * d), 2 * (a * c + b * d)], [2 * (a * b + c * d), 1 - 2 * (a * a + c * c), 2 * (b * c - a * d)], [2 * (a * c - b * d), 2 * (b * c + a * d), 1 - 2 * (a * a + b * b)]]) * np.array(x.get('scale', [1, 1, 1]))
    M[:3, 3] = x.get('translation', [0, 0, 0]); return M
def world(i): return (world(up[i]) if i in up else np.eye(4)) @ local(nodes[i])
at = {nm: world(i)[:3, 3] for nm, i in zip(name, joints)}

# ── where every bone has to go: model joint a→b becomes physics joint A→B ────
def move(t): M = np.eye(4); M[:3, 3] = t; return M
def about(p, R): return move(p) @ np.block([[R, np.zeros((3, 1))], [np.zeros((1, 3)), np.ones((1, 1))]]) @ move(-np.asarray(p))
def turn(axis, ang):
    x, y, z = np.asarray(axis, float) / np.linalg.norm(axis); c, s = np.cos(ang), np.sin(ang); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def segment(a, b, A_, B_, thick=1.0):
    a, b, A_, B_ = map(np.asarray, (a, b, A_, B_)); u, w = b - a, B_ - A_; lu, lw = np.linalg.norm(u), np.linalg.norm(w); u, w = u / lu, w / lw
    ax = np.cross(u, w); s = np.linalg.norm(ax); R = turn(ax, np.arctan2(s, u @ w)) if s > 1e-6 else np.eye(3)
    S = np.eye(3) * thick + (lw / lu - thick) * np.outer(u, u); M = np.eye(4); M[:3, :3] = R @ S; M[:3, 3] = A_ - R @ S @ a; return M

T = {}
for nm in name: T[nm] = np.eye(4)
fore = np.linalg.norm(at['hand_l'] - at['lowerarm_l'])                              # elbow to wrist, as long as in the model
for s, k in (('l', 1), ('r', -1)):
    hip, knee, ankle = [k * .095, .940, 0], [k * .095, .510, 0], [k * .095, .090, 0]
    T['thigh_' + s] = segment(at['thigh_' + s], at['calf_' + s], hip, knee); T['calf_' + s] = segment(at['calf_' + s], at['foot_' + s], knee, ankle)
    F = np.eye(4); F[:3, :3] = np.diag([1, .97, .84]); F[:3, 3] = np.array(ankle) - F[:3, :3] @ at['foot_' + s]                    # the physics foot is a little shorter
    for b in ('foot_', 'ball_', 'ball_leaf_'): T[b + s] = F
    sh, el = at['upperarm_' + s], np.array(JOINT['forearm' + s.upper()]); wr = el + [0, -fore, 0]                                  # drawn shoulder → physics elbow, forearm straight down
    T['upperarm_' + s] = segment(at['upperarm_' + s], at['lowerarm_' + s], sh, el); T['lowerarm_' + s] = segment(at['lowerarm_' + s], at['hand_' + s], el, wr, .97)
    H = segment(at['hand_' + s], at['middle_01_' + s], wr, wr + np.array([0, -np.linalg.norm(at['middle_01_' + s] - at['hand_' + s]) * HAND, .0]), HAND)
    T['hand_' + s] = H
    for f in FINGERS:                                                     # fingers stay straight here, src/bones.js bends them
        for i in ('01', '02', '03', '04_leaf'): T[f'{f}_{i}_{s}'] = H
P0, N0 = P, N                                                             # the T-pose is what gets saved; the standing shape is only needed below, for the paint
M = np.array([T[nm] for nm in name]); W4 = np.einsum('vk,vkij->vij', WE, M[JO])
P = np.einsum('vij,vj->vi', W4[:, :3, :3], P) + W4[:, :3, 3]; N = np.einsum('vij,vj->vi', np.linalg.inv(W4[:, :3, :3]).transpose(0, 2, 1), N); N /= np.linalg.norm(N, axis=1, keepdims=True)

# ── the bones the game moves ─────────────────────────────────────────────────
# Tips of fingers, toes and head have no joint of their own. Arms get extra bones along their length, all starting from the same move.
PIECES = {'upperarm': 3, 'lowerarm': 4}
def keep(nm): return {'root': 'pelvis', 'head_leaf': 'head'}.get(nm, nm.replace('04_leaf', '03').replace('ball_leaf', 'ball'))
BONES = [b + (f'_{i}' if PIECES.get(b[:-2]) else '') for b in name if keep(b) == b for i in range(PIECES.get(b[:-2], 1))]
OWN = np.zeros((len(P), len(BONES)))                                      # weight of every point on every one of them
for j, nm in enumerate(name):
    w, b = np.where(JO == j, WE, 0).sum(1), keep(nm); n = PIECES.get(b[:-2])
    if not n: OWN[:, BONES.index(b)] += w; continue
    a, e = at[b], at[('lowerarm' if b[0] == 'u' else 'hand') + b[-2:]]; along = np.clip((P0 - a) @ (e - a) / ((e - a) @ (e - a)), 0, 1) * (n - 1)
    for i in range(n): OWN[:, BONES.index(f'{b}_{i}')] += w * np.clip(1 - abs(along - i), 0, 1)
def unit(v): return np.asarray(v) / np.linalg.norm(v)
def bone(b):
    nm = b[:-2] if b[:-2] in at else b; B_ = dict(name=b, move=[round(float(x), 5) for x in T[nm][:3].T.reshape(-1)], at=[round(float(x), 5) for x in (T[nm] @ np.append(at[nm], 1))[:3]])
    f, s = nm.split('_')[0], nm[-2:]
    if f in FINGERS:                                                      # the hinge of a finger joint, in the standing pose. In the T-pose the palm looks down
        n = nm.split('_')[1]; d = unit(at[f'{f}_02{s}'] - at[f'{f}_01{s}'] if n == '01' else at[f'{f}_03{s}'] - at[f'{f}_02{s}']); R_ = T[nm][:3, :3] / HAND; k = 1 if s == '_l' else -1
        to = [0, -1, 0] if f != 'thumb' else [0, -1, -.35] if n == '01' else [k * .1, -.45, -.9]   # which way it closes: fingers into the palm, the thumb across it
        B_['hinge'] = [round(float(x), 4) for x in R_ @ unit(np.cross(d, to))]
        if n == '01' and f != 'thumb': m = at['middle_02' + s] - at['middle_01' + s]; B_['splay'] = round(float(np.arctan2(d[2], abs(d[0])) - np.arctan2(m[2], abs(m[0]))), 3)   # how far it points away from the middle finger
    return B_

# ── 66 bones → 14 parts (only to choose the paint) ────────────────────────────────────────────────────────────────────────────────
def share(nm):
    s = 'L' if nm.endswith('_l') else 'R'
    if nm in ('root', 'pelvis'): return {'pelvis': 1}
    if nm == 'spine_01': return {'pelvis': .5, 'abdomen': .5}
    if nm == 'spine_02': return {'abdomen': .7, 'chest': .3}
    if nm == 'spine_03' or nm.startswith('clavicle'): return {'chest': 1}
    if nm == 'neck_01': return {'chest': .5, 'head': .5}
    if nm.startswith('head'): return {'head': 1}
    for a, b in (('thigh', 'thigh'), ('calf', 'shin'), ('foot', 'foot'), ('ball', 'foot'), ('upperarm', 'upperArm')):
        if nm.startswith(a): return {b + s: 1}
    return {'forearm' + s: 1}
R = np.zeros((len(name), 14))
for i, nm in enumerate(name):
    for p, w in share(nm).items(): R[i, PARTS.index(p)] = w
W = np.einsum('vk,vkp->vp', WE, R[JO])

# ── paint: 0 body, 1 left limbs, 2 right limbs, 3 the dark joints ────────────
img = np.asarray(Image.open(io.BytesIO(B[J['bufferViews'][J['images'][0]['bufferView']].get('byteOffset', 0):][:J['bufferViews'][J['images'][0]['bufferView']]['byteLength']])).convert('RGB')).astype(int)
px = img[np.clip((UV[:, 1] % 1 * img.shape[0]).astype(int), 0, img.shape[0] - 1), np.clip((UV[:, 0] % 1 * img.shape[1]).astype(int), 0, img.shape[1] - 1)]
dark = px[:, 2] > px[:, 0]                                                    # the model paints its joints blue
hand = np.isin(JO[np.arange(len(P)), WE.argmax(1)], [i for i, nm in enumerate(name) if nm.startswith('hand') or nm.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb')])
main = W.argmax(1); paint = np.where(main < 4, 0, np.where(np.char.endswith(np.array(PARTS)[main], 'L'), 1, 2)); paint[hand] = 0; paint[(main == 10) | (main == 13)] = 3; paint[dark] = 3
# the armhole: cut the triangles along one clean line around each shoulder, otherwise the border between shirt and sleeve is all spikes
line = OWN[:, [i for i, b in enumerate(BONES) if b.startswith('upperarm')]].sum(1)
_, same = np.unique(np.round(P0 * 1e4), axis=0, return_inverse=True); same = same.reshape(-1); line = np.bincount(same, line) / np.bincount(same); E = same[np.r_[I[:, :2], I[:, 1:], I[:, ::2]]]; E = np.r_[E, E[:, ::-1]]
for _ in range(SOFT): line = (line + np.bincount(E[:, 0], line[E[:, 1]], len(line)) / np.bincount(E[:, 0], minlength=len(line))) / 2      # smooth it, so that the seam runs in a curve
line = line[same] - HOLE + 1e-6; new, more, extra = {}, [], []
def between(a, b):                                                        # the point where the edge a-b crosses the line
    key = (min(a, b), max(a, b))
    if key not in new: new[key] = len(P) + len(extra); extra.append((*key, line[key[0]] / (line[key[0]] - line[key[1]])))
    return new[key]
def shoulder(): q = P0[I]; return (np.abs(q[:, :, 0]) < .30).all(1) & (q[:, :, 1] > 1.2).all(1)
near = shoulder() & ((line[I] > 0).any(1) & (line[I] <= 0).any(1))
for f in I[near]:
    while (line[f[0]] > 0) == (line[f[1]] > 0) or (line[f[0]] > 0) == (line[f[2]] > 0): f = np.roll(f, 1)      # the lonely corner first
    a, b, c = f; ab, ac = between(a, b), between(a, c); more += [(a, ab, ac), (ab, b, c), (ab, c, ac)]
I = np.r_[I[~near], np.array(more)]; ea, eb, et = (np.array(x) for x in zip(*extra))
def grow(A_): t = et.reshape(-1, *[1] * (A_.ndim - 1)); return np.r_[A_, (A_[ea] * (1 - t) + A_[eb] * t)] if A_.dtype.kind == 'f' else np.r_[A_, np.where(et < .5, A_[ea], A_[eb])]
line = grow(line); line[len(P):] = 0; P, P0, N0, OWN, W, paint, dark, main = map(grow, (P, P0, N0, OWN, W, paint, dark, main))
# a triangle takes one paint, so that borders are clean
tri = np.where((paint[I] == 3).sum(1) >= 2, 3, np.median(paint[I], axis=1).astype(int)); tri[P[I][:, :, 1].mean(1) < .108] = 3        # shoes are dark all round
leg = (P[I][:, :, 1].mean(1) >= .108) & (P[I][:, :, 1].max(1) < .5) & ~(dark[I].sum(1) >= 2) & np.isin(main[I], (9, 12)).any(1); tri[leg] = np.where(P[I[leg]][:, :, 0].mean(1) > 0, 1, 2)   # …and the shin above them is not

arm = shoulder() & (tri != 3); tri[arm] = np.where(line[I[arm]].sum(1) > 0, np.where(P0[I[arm]][:, :, 0].mean(1) > 0, 1, 2), 0)

# ── weld what differs only in texture coordinates, then pack ─────────────────
def pack(w):
    o = np.argsort(-w, axis=1)[:, :4]; w = np.take_along_axis(w, o, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); q = np.floor(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return o, q
keys, faces, seen = [], [[], [], [], []], {}
for f, c in zip(I, tri):
    out = []
    for v in f:
        k = (*np.round(P0[v] * 20000).astype(int), *np.round(N0[v] * 40).astype(int), int(c)); 
        if k not in seen: seen[k] = len(keys); keys.append(v)
        out.append(seen[k])
    if len(set(out)) == 3: faces[c].append(out)
keys = np.array(keys); o, q = pack(OWN[keys]); lo, hi = P0.min(0), P0.max(0); scale = float((hi - lo).max())
blob = np.round((P0[keys] - lo) / scale * 65535).astype('<u2').tobytes() + np.round(N0[keys] * 127).astype('i1').tobytes() + o.astype('u1').tobytes() + q.astype('u1').tobytes() + np.concatenate([np.array(f).reshape(-1) for f in faces]).astype('<u2').tobytes()
# the number badges: a grid of points lying on the chest and the back. Each takes over the bones of the skin under it, so it bends and breathes with it
def grid(sign, cy=1.395, half=.082, k=13):
    t = I[(W[I].argmax(2) == 2).any(1)]; a, b, c = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]; pos, own = [], []
    d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1]); d[np.abs(d) < 1e-12] = 1e-12
    for y in cy + np.linspace(half, -half, k):
        for x in np.linspace(-half, half, k):
            u = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / d; v = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / d; w = np.stack([u, v, 1 - u - v], 1)
            z = np.where((w >= 0).all(1), (u * a[:, 2] + v * b[:, 2] + w[:, 2] * c[:, 2]) * sign, -9); i = z.argmax()          # the outermost triangle at this spot
            pos.append(w[i] @ P0[t[i]] + [0, 0, sign * .005]); own.append(w[i] @ OWN[t[i]])
    o, q = pack(np.array(own)); return dict(at=[round(float(x), 4) for x in np.array(pos).reshape(-1)], bones=o.reshape(-1).tolist(), weights=q.reshape(-1).tolist())
meta = dict(points=len(keys), counts=[len(f) * 3 for f in faces], low=[round(float(x), 5) for x in lo], scale=round(scale, 6), bones=[bone(b) for b in BONES], badge=dict(half=.082, k=13, front=grid(1), back=grid(-1)))
open('src/skin-data.js', 'w').write('// The smooth body, made by tools/bake_skin.py from the CC0 mannequin of Mesh2Motion. Shape only, no animation. Do not edit by hand.\nexport const SKIN = ' + json.dumps(meta) + ';\nSKIN.data = "' + base64.b64encode(blob).decode() + '";\n')
print('points', len(keys), 'triangles', sum(len(f) for f in faces), 'per paint', [len(f) for f in faces], 'bytes', len(blob)); print('box', lo.round(3), hi.round(3)); print(len(BONES), 'bones, most per point', int((OWN > .02).sum(1).max()))
for s in range(14):
    m = main == s; print(PARTS[s].ljust(10), P[m].min(0).round(3), P[m].max(0).round(3))
