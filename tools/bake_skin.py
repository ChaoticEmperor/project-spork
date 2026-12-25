#!/usr/bin/env python3
"""Turns a mannequin model into the skin that is stretched over the physics body: src/skin-data.js.

  python3 tools/bake_skin.py <mannequin.glb>        (needs numpy and pillow)

Run once; the game only loads the result. The model is "base.glb" of Mesh2Motion (github.com/Mesh2Motion/mesh2motion-app,
static/assets/human/variations), released as CC0. Nothing here is an animation. The script only
  1. moves the model from its T-pose into the standing pose of the physics body (PARTS in src/config.js), joint on joint,
  2. curls the fingers into a loose fist (the physics hand is one piece, so they stay that way),
  3. swaps the model's 66 bones for the 14 physics parts, and
  4. packs what is left: position, normal, up to 4 parts per point, and which paint it gets.
"""
import base64, io, json, struct, sys
import numpy as np
from PIL import Image

PARTS = ['pelvis', 'abdomen', 'chest', 'head', 'upperArmL', 'forearmL', 'upperArmR', 'forearmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']  # order of PARTS in src/config.js
SHOULDER_X, HAND, FOREARM = 0.215, 0.86, 0.250   # where the shoulder ball sits (the physics joint is at 0.245), hand size, elbow to wrist (m)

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
wide = SHOULDER_X / at['upperarm_l'][0]
for s, k in (('l', 1), ('r', -1)):
    hip, knee, ankle = [k * .095, .940, 0], [k * .095, .510, 0], [k * .095, .090, 0]
    T['thigh_' + s] = segment(at['thigh_' + s], at['calf_' + s], hip, knee); T['calf_' + s] = segment(at['calf_' + s], at['foot_' + s], knee, ankle)
    F = np.eye(4); F[:3, :3] = np.diag([1, .97, .84]); F[:3, 3] = np.array(ankle) - F[:3, :3] @ at['foot_' + s]                    # the physics foot is a little shorter
    for b in ('foot_', 'ball_', 'ball_leaf_'): T[b + s] = F
    sh, el, wr = np.array([k * SHOULDER_X, 1.474, 0]), np.array([k * (SHOULDER_X + .012), 1.210, 0]), np.array([k * (SHOULDER_X + .012), 1.210 - FOREARM, .006])
    T['upperarm_' + s] = segment(at['upperarm_' + s], at['lowerarm_' + s], sh, el); T['lowerarm_' + s] = segment(at['lowerarm_' + s], at['hand_' + s], el, wr, .97)
    H = segment(at['hand_' + s], at['middle_01_' + s], wr, wr + np.array([0, -np.linalg.norm(at['middle_01_' + s] - at['hand_' + s]) * HAND, .0]), HAND)
    T['hand_' + s] = H; T['clavicle_' + s] = move([k * (SHOULDER_X - .174) * .75, .012, .02])
    for f, bend in (('index', .78), ('middle', .88), ('ring', .94), ('pinky', 1.0), ('thumb', .30)):   # a loose fist: right for running, and it closes round the gun
        C = np.eye(4)
        for i in ('01', '02', '03', '04_leaf'):
            b = f'{f}_{i}_{s}'
            if i != '04_leaf': C = C @ about(at[b], turn([0, 0, 1] if f != 'thumb' else [0, 1, -.4], -k * bend))
            T[b] = H @ C
M = np.array([T[nm] for nm in name]); W4 = np.einsum('vk,vkij->vij', WE, M[JO])
P = np.einsum('vij,vj->vi', W4[:, :3, :3], P) + W4[:, :3, 3]; N = np.einsum('vij,vj->vi', np.linalg.inv(W4[:, :3, :3]).transpose(0, 2, 1), N); N /= np.linalg.norm(N, axis=1, keepdims=True)

# ── 66 bones → 14 parts ──────────────────────────────────────────────────────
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
# a triangle takes one paint, so that borders are clean
tri = np.where((paint[I] == 3).sum(1) >= 2, 3, np.median(paint[I], axis=1).astype(int)); tri[P[I][:, :, 1].mean(1) < .108] = 3        # shoes are dark all round
leg = (P[I][:, :, 1].mean(1) >= .108) & (P[I][:, :, 1].max(1) < .5) & ~(dark[I].sum(1) >= 2) & np.isin(main[I], (9, 12)).any(1); tri[leg] = np.where(P[I[leg]][:, :, 0].mean(1) > 0, 1, 2)   # …and the shin above them is not

# ── weld what differs only in texture coordinates, then pack ─────────────────
def pack(points):
    o = np.argsort(-W[points], axis=1)[:, :4]; w = np.take_along_axis(W[points], o, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); q = np.floor(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); return o, q
keys, faces, seen = [], [[], [], [], []], {}
for f, c in zip(I, tri):
    out = []
    for v in f:
        k = (*np.round(P[v] * 20000).astype(int), *np.round(N[v] * 40).astype(int), int(c)); 
        if k not in seen: seen[k] = len(keys); keys.append(v)
        out.append(seen[k])
    if len(set(out)) == 3: faces[c].append(out)
keys = np.array(keys); o, q = pack(keys); lo, hi = P.min(0), P.max(0); scale = float((hi - lo).max())
blob = np.round((P[keys] - lo) / scale * 65535).astype('<u2').tobytes() + np.round(N[keys] * 127).astype('i1').tobytes() + o.astype('u1').tobytes() + q.astype('u1').tobytes() + np.concatenate([np.array(f).reshape(-1) for f in faces]).astype('<u2').tobytes()
# height of the chest and back under the number badges, so that they lie on the body: a grid of z values
def grid(sign, cx=0, cy=1.395, half=.082, k=13):
    g = []
    for y in np.linspace(half, -half, k):
        for x in np.linspace(-half, half, k):
            t = P[I[(W[I].argmax(2) == 2).any(1)]]; a, b, c = t[:, 0], t[:, 1], t[:, 2]; p = np.array([cx + x, cy + y])
            d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1]); d[np.abs(d) < 1e-12] = 1e-12
            u = ((b[:, 1] - c[:, 1]) * (p[0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (p[1] - c[:, 1])) / d; v = ((c[:, 1] - a[:, 1]) * (p[0] - c[:, 0]) + (a[:, 0] - c[:, 0]) * (p[1] - c[:, 1])) / d
            z = (u * a[:, 2] + v * b[:, 2] + (1 - u - v) * c[:, 2])[(u >= 0) & (v >= 0) & (u + v <= 1)]; g.append(round(float((z * sign).max() * sign), 4))
    return g
meta = dict(points=len(keys), counts=[len(f) * 3 for f in faces], low=[round(float(x), 5) for x in lo], scale=round(scale, 6), badge=dict(y=1.395, half=.082, k=13, front=grid(1), back=grid(-1)))
open('src/skin-data.js', 'w').write('// The smooth body, made by tools/bake_skin.py from the CC0 mannequin of Mesh2Motion. Shape only, no animation. Do not edit by hand.\nexport const SKIN = ' + json.dumps(meta) + ';\nSKIN.data = "' + base64.b64encode(blob).decode() + '";\n')
print('points', len(keys), 'triangles', sum(len(f) for f in faces), 'per paint', [len(f) for f in faces], 'bytes', len(blob)); print('box', lo.round(3), hi.round(3)); print('badge', meta['badge']['front'][::28], meta['badge']['back'][::28])
for s in range(14):
    m = main == s; print(PARTS[s].ljust(10), P[m].min(0).round(3), P[m].max(0).round(3))
