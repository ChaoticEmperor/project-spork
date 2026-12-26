"""Plays a Mesh2Motion clip on OUR 14 body parts, for measuring only. The game never uses this.
CLIPS = folder with the plain clips (see unpack.mjs), BASE = base.glb of the same project (the skeleton at rest).
Units: metres, seconds. y is up, z is forwards, +x is his left."""
import json, os, re, struct
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
CLIPS = os.environ.get('CLIPS', os.path.join(ROOT, 'out', 'clips'))
BASE = os.environ.get('BASE', os.path.join(ROOT, 'out', 'base.glb'))


# ── our body, read from src/config.js so it can never go out of date ──
def _parts():
    src = open(os.path.join(ROOT, 'src', 'config.js')).read()
    vec = lambda s: [float(x) for x in s.split(',')]
    out = []
    for m in re.finditer(r"\{ name: '(\w+)',\s*parent: (null|'\w+'),\s*mass: ([\d.]+),\s*half: \[([^\]]+)\],\s*at: \[([^\]]+)\](?:, joint: \[([^\]]+)\])?", src):
        lim = re.search(r'max: (\d+)', src[m.end():m.end() + 200])
        out.append(dict(most=float(lim[1]) if m[2] != 'null' else 0., name=m[1], parent=m[2].strip("'"), mass=float(m[3]), half=vec(m[4]), at=vec(m[5]), joint=vec(m[6] or m[5])))
    assert len(out) == 14, 'PARTS in src/config.js looks different now'
    return out


PARTS = _parts()
NAME = [p['name'] for p in PARTS]
I = {n: i for i, n in enumerate(NAME)}
PAR = [I.get(p['parent'], -1) for p in PARTS]
MASS, HALF, AT, JT, MOST = (np.array([p[k] for p in PARTS]) for k in ('mass', 'half', 'at', 'joint', 'most'))      # MOST = strongest pull of the muscles at that joint, N m
INERTIA = MASS[:, None] / 3 * (np.sum(HALF ** 2, 1, keepdims=True) - HALF ** 2)      # solid boxes


# ── reading a clip ──
def _glb(f):
    r = open(f, 'rb').read(); n = struct.unpack('<I', r[12:16])[0]; J = json.loads(r[20:20 + n]); B = r[28 + n:]

    def read(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]
        w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5122: '<i2', 5121: 'u1', 5120: 'i1'}[a['componentType']])
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); step = v.get('byteStride') or w * t.itemsize
        d = np.stack([np.frombuffer(B, t, w, o + k * step) for k in range(a['count'])]).astype(float)
        return np.maximum(d / np.iinfo(t).max, -1) if a.get('normalized') else d
    return J, read


def rot(q):
    q = np.asarray(q, float); a, b, c, d = np.moveaxis(q / np.linalg.norm(q, axis=-1, keepdims=True), -1, 0)
    return np.stack([np.stack([1 - 2 * (b * b + c * c), 2 * (a * b - c * d), 2 * (a * c + b * d)], -1),
                     np.stack([2 * (a * b + c * d), 1 - 2 * (a * a + c * c), 2 * (b * c - a * d)], -1),
                     np.stack([2 * (a * c - b * d), 2 * (b * c + a * d), 1 - 2 * (a * a + b * b)], -1)], -2)


def _slerp(t, T, Q):
    Q = Q.copy()
    for i in range(1, len(Q)):
        if Q[i] @ Q[i - 1] < 0: Q[i] *= -1
    i = np.clip(np.searchsorted(T, t, side='right') - 1, 0, max(0, len(T) - 2)); j = np.minimum(i + 1, len(T) - 1)
    u = np.clip((t - T[i]) / np.maximum(1e-9, T[j] - T[i]), 0, 1)[:, None]; a, b = Q[i], Q[j]
    th = np.arccos(np.clip((a * b).sum(1, keepdims=True), -1, 1)); s = np.sin(th); near = s < 1e-5; s1 = np.where(near, 1, s)
    return np.where(near, a * (1 - u) + b * u, (np.sin((1 - u) * th) * a + np.sin(u * th) * b) / s1)


def bones(name, fps):
    """time and the 4x4 place of every bone, first to last key (both included)"""
    J, read = _glb(os.path.join(CLIPS, name + '.glb')); N = J['nodes']
    up = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; an = J['animations'][0]; ch = {}; end = 0
    for c in an['channels']:
        s = an['samplers'][c['sampler']]; T, V = read(s['input'])[:, 0], read(s['output']); end = max(end, T[-1])
        if s['interpolation'] == 'STEP' and len(T) > 1:      # a value that jumps: hold it until just before the next key
            T, V = np.stack([T[:-1], T[1:] - 1e-4], 1).ravel(), np.repeat(V[:-1], 2, 0)
            T, V = np.append(T, read(s['input'])[-1, 0]), np.vstack([V, read(s['output'])[-1:]])
        ch[(c['target']['node'], c['target']['path'])] = (T, V)
    t = np.linspace(0, end, max(2, int(round(end * fps)) + 1)); W = {}

    def world(i):
        if i in W: return W[i]
        x = N[i]; n = len(t); M = np.tile(np.eye(4), (n, 1, 1))
        q = np.tile(x.get('rotation', [0, 0, 0, 1]), (n, 1)).astype(float); p = np.tile(x.get('translation', [0, 0, 0]), (n, 1)).astype(float)
        if (i, 'rotation') in ch: q = _slerp(t, *ch[(i, 'rotation')])
        if (i, 'translation') in ch: T, V = ch[(i, 'translation')]; p = np.stack([np.interp(t, T, V[:, k]) for k in range(3)], 1)
        M[:, :3, :3] = rot(q) * np.array(x.get('scale', [1, 1, 1]), float); M[:, :3, 3] = p
        W[i] = world(up[i]) @ M if i in up else M
        return W[i]
    return t, {x['name']: world(i) for i, x in enumerate(N) if 'name' in x}


def _rest():
    J, _ = _glb(BASE); N = J['nodes']; up = {c: i for i, x in enumerate(N) for c in x.get('children', [])}

    def w(i):
        x = N[i]; M = np.eye(4); M[:3, :3] = rot(x.get('rotation', [0, 0, 0, 1])) * np.array(x.get('scale', [1, 1, 1])); M[:3, 3] = x.get('translation', [0, 0, 0])
        return w(up[i]) @ M if i in up else M
    return {x['name']: w(i) for i, x in enumerate(N) if 'name' in x}


REST = _rest()


# ── from their bones to our parts ──
def _ortho(M): U, _, V = np.linalg.svd(M); return U @ V


def _moves():      # how the mannequin's rest pose was turned to fit our body (made by tools/bake_skin.py)
    s = open(os.path.join(ROOT, 'src', 'skin-data.js')).read(); m = json.JSONDecoder().raw_decode(s[s.index('SKIN = ') + 7:])[0]
    return {b['name']: _ortho(np.array(b['move']).reshape(4, 3).T[:, :3]) for b in m['bones']}


_MOVE = _moves()
_SRC = {'pelvis': 'pelvis', 'chest': 'spine_03', 'head': 'head'}
for _S, _s in (('L', '_l'), ('R', '_r')):
    for _a, _b in (('upperArm', 'upperarm'), ('forearm', 'lowerarm'), ('thigh', 'thigh'), ('shin', 'calf'), ('foot', 'foot')): _SRC[_a + _S] = _b + _s


def _change(W, b): return W[b][:, :3, :3] @ REST[b][:3, :3].T @ _MOVE.get(b, _MOVE.get(b + '_0')).T


_NEXT = {'upperArm': 'lowerarm', 'forearm': 'hand', 'thigh': 'calf', 'shin': 'foot'}


def _swing(a, b):      # shortest rotation that turns the directions a into b
    v = np.cross(a, b); K = np.zeros((len(a), 3, 3)); K[:, 2, 1], K[:, 0, 2], K[:, 1, 0] = v.T; K = K - K.transpose(0, 2, 1)
    return np.eye(3) + K + K @ K / np.maximum(1e-6, 1 + (a * b).sum(1))[:, None, None]


class Clip:
    """p, R = middle and rotation of each of our parts. j = its joint. mark = points of the clip's own feet and hands"""
    def __init__(self, name, fps=120):
        self.name, self.fps = name, fps; self.t, W = bones(name, fps); self.end = self.t[-1]; n = len(self.t)
        R = np.zeros((n, 14, 3, 3))
        for i, part in enumerate(NAME):
            if part == 'abdomen':      # half-way between the two lower spine bones
                A = _change(W, 'spine_01') + _change(W, 'spine_02'); U, _, V = np.linalg.svd(A); R[:, i] = U @ V
            else: R[:, i] = _change(W, _SRC[part])
            if part[:-1] in _NEXT:     # our limb must point exactly along the clip's bone. The skin alone is not enough: its upper arm is drawn 22 degrees off
                a, b = _SRC[part], _NEXT[part[:-1]] + ('_l' if part[-1] == 'L' else '_r'); d = W[b][:, :3, 3] - W[a][:, :3, 3]
                R[:, i] = _swing(-R[:, i, :, 1], d / np.linalg.norm(d, axis=1, keepdims=True)) @ R[:, i]
        k = .85 / .839; hip = (W['thigh_l'][:, :3, 3] + W['thigh_r'][:, :3, 3]) / 2      # our legs are a little longer
        p = np.zeros((n, 14, 3)); j = np.zeros((n, 14, 3))
        p[:, 0] = np.stack([hip[:, 0] * k, .94 + (hip[:, 1] - .932) * k, hip[:, 2] * k], 1) + R[:, 0] @ (AT[0] - [0, .94, 0]); j[:, 0] = p[:, 0]
        for i in range(1, 14):
            q = PAR[i]; j[:, i] = p[:, q] + R[:, q] @ (JT[i] - AT[q]); p[:, i] = j[:, i] + R[:, i] @ (AT[i] - JT[i])
        self.p, self.R, self.j = p, R, j
        self.com = np.einsum('i,nik->nk', MASS / MASS.sum(), p)
        self.hand = {s: p[:, I['forearm' + s]] + R[:, I['forearm' + s]] @ np.array([0, -.12, 0]) for s in 'LR'}
        # points under the clip's own foot (heel, ball, tip of the toes) and hand (palm, finger tip)
        self.mark = {}
        for S, s in (('L', '_l'), ('R', '_r')):
            f, b = REST['foot' + s][:3, 3], REST['ball' + s][:3, 3]; way = np.array([b[0] - f[0], 0, b[2] - f[2]]); way /= np.linalg.norm(way)
            at = lambda bone, x: (W[bone] @ np.append(np.linalg.inv(REST[bone]) @ np.append(x, 1), [])[:, None])[:, :3, 0]
            g = lambda x: np.array([x[0], 0, x[2]])
            self.mark['foot' + S] = np.stack([at('foot' + s, g(f - .05 * way)), at('foot' + s, g(b)), at('ball' + s, g(b + .07 * way))], 1) * k
            self.mark['hand' + S] = np.stack([W['hand' + s][:, :3, 3], W['middle_01' + s][:, :3, 3], W['middle_04_leaf' + s][:, :3, 3]], 1) * k

    def close(self):
        """some loops leave out the last picture (it is the first one again). Put the missing 1/24 s back, or he jumps at the seam"""
        n = max(1, round(self.fps / 24)); u = np.arange(1, n + 1) / n; mix = lambda x: np.concatenate([x, x[-1] + (x[0] - x[-1]) * u.reshape(-1, *[1] * (x.ndim - 1))])
        for k in ('p', 'j', 'com'): setattr(self, k, mix(getattr(self, k)))
        self.hand, self.mark = ({k: mix(v) for k, v in d.items()} for d in (self.hand, self.mark))
        U, _, V = np.linalg.svd(mix(self.R)); self.R = U @ V; self.t = np.arange(len(self.p)) / self.fps

    def corners(self, part):
        i = I[part]; c = np.array([[a, b, d] for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]) * HALF[i]
        return self.p[:, i, None] + np.einsum('nij,kj->nki', self.R[:, i], c)
