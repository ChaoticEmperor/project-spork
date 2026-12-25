"""Measures one baked clip on our own body: who carries him, how fast hands and feet get, and whether physics could do it.
Only events, ranges and peaks come out of here. No poses, no curves."""
import numpy as np
from clipbody import Clip, I, MASS, INERTIA, MOST

FPS, G = 120, 9.81
SMOOTH = 0.020      # s. The clips have a key every 1/24 s and straight lines between: without smoothing every key would look like a hammer blow
LOW = 0.035         # m. A point nearer to the floor than this may be carrying him
LOOPS = ('drunk-walk', 'run-anime')      # loops whose last picture does not quite fit the first
SIDES = 'LR'
OTHER = ('pelvis', 'chest', 'head', 'shinL', 'shinR', 'forearmL', 'forearmR')     # what else can lie on the floor (their boxes)

ARMS = [(a + s, p, (f + s, 'forearm' + s)) for s in SIDES for a, p, f in (('upperArm', ('upperArm' + s, 'forearm' + s), 'hand'), ('forearm', ('forearm' + s,), 'hand'))] \
    + [('thigh' + s, ('thigh' + s, 'shin' + s, 'foot' + s), ('foot' + s, 'shin' + s)) for s in SIDES] + [('head', ('head',), ('head',))] \
    + [('abdomen', ('abdomen', 'chest', 'head', 'upperArmL', 'forearmL', 'upperArmR', 'forearmR'), ('handL', 'handR', 'forearmL', 'forearmR', 'chest', 'head'))]


def smooth(x, loop, sig=SMOOTH * FPS):
    k = int(4 * sig) + 1; w = np.exp(-.5 * (np.arange(-k, k + 1) / sig) ** 2); w /= w.sum(); x = np.asarray(x, float); s = x.shape; x = x.reshape(len(x), -1); n = len(x)
    if loop: a = np.concatenate([x[(np.arange(-k, 0)) % (n - 1)] + 0, x, x[(np.arange(1, k + 1)) % (n - 1)]])
    else:      # past the ends he goes on as he was going
        e = min(3, n - 1); u = np.arange(1, k + 1)[:, None] / e; a = np.concatenate([(x[0] - (x[e] - x[0]) * u)[::-1], x, x[-1] + (x[-1] - x[-1 - e]) * u])
    return np.stack([np.convolve(a[:, i], w, 'valid') for i in range(a.shape[1])], 1).reshape(s)


def rate(x, loop):
    if loop: y = np.concatenate([x[-2:-1], x, x[1:2]]); return (y[2:] - y[:-2]) * FPS / 2
    return np.gradient(x, 1 / FPS, axis=0)


def spans(on, least=.04):
    """[from, to] in frames where `on` holds; gaps and blips shorter than `least` s are ignored"""
    on = np.array(on, bool); k = int(least * FPS)
    for want in (False, True):
        i = 0
        while i < len(on):
            e = i
            while e < len(on) and on[e] == on[i]: e += 1
            if on[i] == want and e - i < k and i > 0 and e < len(on): on[i:e] = not want
            i = e
    d = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]]))); return [(int(a), int(b)) for a, b in zip(d[::2], d[1::2])]


def outside(P, Q):
    """how far point P lies outside the patch spanned by the points Q (0 = inside)"""
    Q = np.unique(np.round(Q, 4), axis=0)
    if len(Q) < 3: return np.min(np.linalg.norm(Q - P, axis=1))
    Q = Q[np.lexsort((Q[:, 1], Q[:, 0]))]; cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    def half(S):
        h = []
        for q in S:
            while len(h) > 1 and cr(h[-2], h[-1], q) <= 0: h.pop()
            h.append(q)
        return h[:-1]
    H = np.array(half(Q) + half(Q[::-1])); A, B = H, np.roll(H, -1, 0); d = B - A
    if np.all(d[:, 0] * (P[1] - A[:, 1]) - d[:, 1] * (P[0] - A[:, 0]) >= 0): return 0.
    t = np.clip(((P - A) * d).sum(1) / np.maximum(1e-12, (d * d).sum(1)), 0, 1); return np.min(np.linalg.norm(A + t[:, None] * d - P, axis=1))


def floor_speed(c, loop):
    """Clips are played on the spot. Whoever stands on a moving floor has soles that all glide back at the same speed: that is his walking speed, reversed"""
    V = []
    for s in SIDES:
        m = c.mark['foot' + s]; v = rate(smooth(m, loop, 1.2), loop); V.append(v[m[:, :, 1] < .02][:, [0, 2]])
    V = np.concatenate(V)
    if not loop or len(V) < 20: return np.zeros(2), 0.
    # the speed that most low sole points share
    best = max(V[::max(1, len(V) // 150)], key=lambda v: (np.linalg.norm(V - v, axis=1) < .15 + .15 * np.linalg.norm(v)).sum())
    for _ in range(5):
        near = np.linalg.norm(V - best, axis=1) < .15 + .15 * np.linalg.norm(best); best = np.median(V[near], 0)
    return (best, near.mean()) if np.linalg.norm(best) > .12 else (np.zeros(2), (np.linalg.norm(V, axis=1) < .15).mean())


def measure(name, c=None, travels=True):      # c = anything else that looks like a Clip, for instance a recording of our own man
    c = c or Clip(name, FPS); gap = np.linalg.norm(c.p[0] - c.p[-1], axis=1); k = max(1, FPS // 24)
    if len(c.t) <= 12: loop = True      # a held pose
    else:
        speed = max(np.linalg.norm(c.p[k] - c.p[0], axis=1).max(), np.linalg.norm(c.p[-1] - c.p[-1 - k], axis=1).max())      # per 1/24 s
        loop = name in LOOPS or bool(gap.max() < .03 or gap.max() < min(.3, 1.4 * speed))
        if loop and gap.max() > .012: c.close()
    t, n = c.t, len(c.t); Rp = c.R[:, 0]
    out = dict(name=name, length=round(float(c.end), 2), loop=loop)
    vf = floor_speed(c, loop)[0] if travels else np.zeros(2); out['walks'] = [round(float(-x), 2) for x in vf]      # + = to his left, + = forwards

    # ── who touches ──
    low = 0.; touch, pts, stand = {}, [[] for _ in range(n)], {}
    for s in SIDES:
        m = c.mark['foot' + s]; v = rate(smooth(m, loop, 1.2), loop)[:, :, [0, 2]] - vf; near = m[:, :, 1] < low + LOW; touch['foot' + s] = near.any(1)
        stand[s] = (near & (np.linalg.norm(v, axis=2) < max(.35, .3 * np.linalg.norm(vf)))).any(1); side = c.R[:, I['foot' + s], :, 0][:, [0, 2]]
        for i, k in zip(*np.nonzero(near)): pts[i] += [m[i, k, [0, 2]] + .04 * side[i], m[i, k, [0, 2]] - .04 * side[i]]
        h = c.mark['hand' + s]; near = h[:, :, 1] < .05; touch['hand' + s] = near.any(1)
        for i, k in zip(*np.nonzero(near)): pts[i].append(h[i, k, [0, 2]])
    for part in OTHER:
        q = c.corners(part)
        if 'shin' in part: q = q[:, [2, 3, 6, 7]]      # the knee end only: the other end is the ankle, which is always low
        near = q[:, :, 1] < .045 + (.02 if part in ('pelvis', 'chest') else 0); touch[part] = near.any(1)
        for i, k in zip(*np.nonzero(near)): pts[i].append(q[i, k][[0, 2]])
    name_of = {'shinL': 'left knee', 'shinR': 'right knee', 'pelvis': 'seat', 'chest': 'chest or back', 'footL': 'left foot', 'footR': 'right foot', 'handL': 'left hand', 'handR': 'right hand', 'forearmL': 'left forearm', 'forearmR': 'right forearm'}
    sp = {k: spans(v) for k, v in touch.items()}
    if np.linalg.norm(vf) > 0: sp.update({'foot' + s: spans(stand[s]) for s in SIDES})      # walking: a low foot that swings through does not carry
    out['carries'] = {name_of.get(k, k): [[round(a / FPS, 2), round(b / FPS, 2)] for a, b in S] for k, S in sp.items() if S and sum(b - a for a, b in S) > .03 * n}
    out['stands'] = {s: round(float(stand[s].mean()), 2) for s in SIDES}
    any_ = np.any(list(touch.values()), 0); air = [(a, b) for a, b in spans(~any_, .06) if b - a >= .06 * FPS]
    out['air'] = [[round(a / FPS, 2), round(b / FPS, 2)] for a, b in air]
    out['steps'] = {s: max(0, len(spans(stand[s], .08)) - (0 if loop and not stand[s][0] else 1)) for s in SIDES}

    out['sinks'] = round(float(max(0, -min(c.mark['foot' + s][:, :, 1].min() for s in SIDES))), 2)      # how deep a foot goes into the floor

    # ── speed and reach ──
    face = np.stack([Rp[:, 0, 2], Rp[:, 2, 2]], 1); ground = np.array([vf[0], 0, vf[1]])
    def fast(x):
        v = rate(smooth(x, loop, 1.2), loop) - ground; q = np.linalg.norm(v, axis=1); k = int(q.argmax()); return [round(float(q[k]), 1), round(float(t[k]), 2)]
    out['peak'] = {}      # fastest: m/s, when
    for s in SIDES: out['peak']['hand' + s] = fast(c.hand[s]); out['peak']['foot' + s] = fast(c.p[:, I['foot' + s]])
    for k in ('pelvis', 'chest', 'head'): out['peak'][k] = fast(c.p[:, I[k]])
    out['hips'] = [round(float(x), 2) for x in (c.p[:, 0, 1].min(), c.p[:, 0, 1].max())]
    out['path'] = {k: [round(float(x), 2) for x in np.ptp(v, 0)] for k, v in (('handL', c.hand['L']), ('handR', c.hand['R']), ('footL', c.p[:, I['footL']]), ('footR', c.p[:, I['footR']]), ('hips', c.p[:, 0]), ('chest', c.p[:, 2]), ('head', c.p[:, 3]))}
    out['hand top'] = {s: round(float(c.hand[s][:, 1].max()), 2) for s in SIDES}; out['foot top'] = {s: round(float(c.p[:, I['foot' + s], 1].max()), 2) for s in SIDES}
    out['reach'] = {s: round(float(np.linalg.norm(c.hand[s] - c.j[:, I['upperArm' + s]], axis=1).max()), 2) for s in SIDES}      # shoulder to grip, a straight arm is 0.565
    yaw = lambda R: np.degrees(np.unwrap(np.arctan2(R[:, 0, 2], R[:, 2, 2])))
    up = c.j[:, 3] - c.p[:, 0]; up /= np.linalg.norm(up, axis=1, keepdims=True); flat = up[:, 1] < 0
    y = yaw(Rp); y2 = yaw(c.R[:, 2]); ok = (Rp[:, 1, 1] > .3).all(); out['turn'] = round(float(y[-1] - y[0])) if ok else None; out['twist'] = round(float(np.ptp(y2 - y))) if ok and (c.R[:, 2, 1, 1] > .3).all() else None
    fwd = face / np.maximum(1e-6, np.linalg.norm(face, axis=1, keepdims=True)); lean = np.degrees(np.arctan2((up[:, [0, 2]] * fwd).sum(1), up[:, 1])); out['lean'] = [round(float(lean.min())), round(float(lean.max()))] if not flat.any() else None

    # ── the laws of physics ──
    C = smooth(c.com, loop); V = rate(C, loop); A = rate(V, loop); m = MASS.sum()
    w = np.zeros((n, 14, 3)); D = rate(smooth(c.R, loop), loop); W = np.einsum('nkij,nklj->nkil', D, c.R); w[..., 0], w[..., 1], w[..., 2] = [(W[..., a, b] - W[..., b, a]) / 2 for a, b in ((2, 1), (0, 2), (1, 0))]
    r = smooth(c.p, loop) - C[:, None]; vr = rate(smooth(c.p, loop), loop) - V[:, None]
    H = np.einsum('k,nki->ni', MASS, np.cross(r, vr)) + np.einsum('nkij,kj,nklj,nkl->ni', c.R, INERTIA, c.R, w); dH = rate(H, loop)
    push = 1 + A[:, 1] / G; edge = np.ones(n, bool)
    if not loop: k = int(3 * SMOOTH * FPS); edge[:k] = edge[-k:] = False
    held = any_ & edge
    out['push'] = [round(float(np.percentile(push[held], q)), 2) for q in (1, 99)] if held.any() else None      # x his weight, while something touches
    out['pulled down'] = round(float((push[held] < -.1).sum() / FPS), 2); out['too hard'] = round(float((push[held] > 3.5).sum() / FPS), 2)
    out['flight'] = []      # [from, to, acceleration he shows, what the hop would need: speed at take-off, spin kept?]
    for a, b in air:
        if b - a < .08 * FPS: continue
        u = t[a:b] - t[a]; q = np.polyfit(u, c.com[a:b], 2); s = H[a:b]; big = np.linalg.norm(s, axis=1).max()
        out['flight'].append([round(a / FPS, 2), round(b / FPS, 2), round(float(2 * q[0, 1]), 1), round(float(np.hypot(2 * q[0, 0], 2 * q[0, 2])), 1), round(float(np.linalg.norm(np.ptp(s, 0)))), round(float(big))])
    # where the floor must push (a point, all of the twisting counted in). It has to lie inside what touches
    Fy = np.maximum(.2, push) * m * G; P = np.stack([C[:, 0] - (C[:, 1] * A[:, 0] * m - dH[:, 2]) / Fy, C[:, 2] - (C[:, 1] * A[:, 2] * m + dH[:, 0]) / Fy], 1)
    d = np.array([outside(P[i], np.array(pts[i])) if pts[i] and push[i] > .3 else np.nan for i in range(n)]); d[~edge] = np.nan; ds = np.array([outside(C[i, [0, 2]], np.array(pts[i])) if pts[i] else np.nan for i in range(n)])
    good = ~np.isnan(d); out['balance'] = [round(float((d[good] > .05).mean()), 2), round(float(np.percentile(d[good], 95)), 2)] if good.sum() > 5 else None      # share of the time more than 5 cm outside, and how far
    out['weight outside'] = round(float(np.nanmax(ds)), 2) if (~np.isnan(ds)).any() else None      # centre of mass over the floor, no speed counted
    # a foot that glides over the floor although it carries more than half of him
    F = {s: c.mark['foot' + s][:, 1][:, [0, 2]] for s in SIDES}; ax = F['R'] - F['L']; share = np.clip(((P - F['L']) * ax).sum(1) / np.maximum(1e-6, (ax * ax).sum(1)), 0, 1)
    flat_ = {s: c.mark['foot' + s][:, :, 1].min(1) < .01 for s in SIDES}; share = np.where(flat_['L'] & flat_['R'], share, np.where(flat_['L'], 0, 1)); other = np.any([touch[k] for k in touch if 'foot' not in k], 0); glide = {}
    for s in SIDES:
        q = np.linalg.norm(rate(smooth(F[s], loop, 1.2), loop) - vf, axis=1); on = flat_[s] & edge & ~other & ((share if s == 'R' else 1 - share) > .5) & (q > .15); glide[s] = q[on].sum() / FPS
    out['drags'] = round(float(max(glide.values())), 2)
    out['grip'] = round(float(np.percentile(np.hypot(A[held, 0], A[held, 2]) / np.maximum(.3, push[held]) / G, 95)), 2) if held.any() else None      # sideways push / push: our soles hold 1.1

    # ── how much slower would he have to be? ──
    # The same path in k times the time needs 1/k² of the pushes. Find the smallest k at which the floor and OUR muscles could do it.
    # Joints that carry the weight of the body need the floor's push as well, so only arms, neck, waist and swinging legs are checked
    acc = rate(vr + V[:, None], loop); spin = np.einsum('nkij,kj,nklj,nkl->nki', c.R, INERTIA, c.R, w); spin = rate(spin, loop); down = np.array([0, G, 0]); T = {}
    for joint, parts, free in ARMS:
        i = I[joint]; o = [I[x] for x in parts]; f = edge & ~np.any([touch[x] for x in free], 0)
        if f.sum() < 5: continue
        rr = c.p[:, o] - c.j[:, i, None]; T[joint] = (np.cross(rr, MASS[o][:, None] * down).sum(1)[f], (np.cross(rr, MASS[o][:, None] * acc[:, o]) + spin[:, o]).sum(1)[f], MOST[i])
    effort = lambda k: {j: float(np.percentile(np.linalg.norm(a + b / k ** 2, axis=1), 99) / most) for j, (a, b, most) in T.items()}
    e = effort(1); out['effort'] = {j: round(x, 2) for j, x in e.items()}      # share of the strongest pull his muscles have
    idx = np.flatnonzero(edge & np.array([len(p) > 0 for p in pts])); idx = idx[::max(1, len(idx) // 150)]
    def possible(k):
        ay = push[idx] - 1; q = 1 + ay / k ** 2
        if (q < 0).mean() > .02 or (q > 3.5).mean() > .02 or max(effort(k).values(), default=0) > 1: return False
        if (np.hypot(A[idx, 0], A[idx, 2]) / k ** 2 / np.maximum(.1, q) / G > 1.1).mean() > .02: return False
        F = np.maximum(.1, q) * m * G; Z = np.stack([C[idx, 0] - (C[idx, 1] * A[idx, 0] * m - dH[idx, 2]) / k ** 2 / F, C[idx, 2] - (C[idx, 1] * A[idx, 2] * m + dH[idx, 0]) / k ** 2 / F], 1)
        return np.mean([outside(Z[a], np.array(pts[i])) > .05 for a, i in enumerate(idx)]) < .05
    out['slower'] = None if any_.mean() < .97 or not len(idx) else next((round(float(k), 1) for k in (1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2, 2.2, 2.5, 3, 3.5, 4) if possible(k)), 9)      # 9 = no speed helps: his weight is not over what carries him
    return out, c, dict(C=C, V=V, A=A, P=P, d=d, push=push, air=air, stand=stand, touch=touch, loop=loop, vf=vf)
