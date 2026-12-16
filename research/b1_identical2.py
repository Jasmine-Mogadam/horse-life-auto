"""Random search for a metric that orders identical-parent rows exactly (mix point = parent)."""
import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from b1_search import B1, X, idx, names, HSV, OK, LAB
same = [o for o in B1 if o['p1'] == o['p2']]
rng = np.random.default_rng(1)
def feats(kind, q):
    if kind == 'pow': return X ** q
    if kind == 'oklab': return OK * 100
    if kind == 'lab': return LAB
    if kind == 'hsv': return HSV
def D(kind, F, a, w):
    d = F - F[a]
    if kind == 'hsv':
        dh = np.abs(d[:, 0]); dh = np.minimum(dh, 1 - dh); d = np.stack([dh, d[:, 1], d[:, 2]], 1)
    return (d ** 2 * w).sum(1)
best = {}
for kind in ['pow', 'oklab', 'lab', 'hsv']:
    res = []
    for _ in range(4000):
        q = rng.uniform(0.3, 1.5); w = np.exp(rng.uniform(-2.5, 2.5, 3))
        F = feats(kind, q); sc = 0; ex = 0
        for o in same:
            a = idx[o['p1']]; r = list(np.argsort(D(kind, F, a, w))[:5]); obs = [idx[x] for x in o['results']]
            sc += sum(int(x == y) for x, y in zip(r, obs)) + len(set(r) & set(obs)); ex += r == obs
        res.append((ex, sc, round(q, 2), np.round(w / w[1], 2).tolist()))
    res.sort(key=lambda x: (-x[0], -x[1]))
    print(kind, res[:4])
