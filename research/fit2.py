"""Evaluation that respects sheet coverage: the community sheet only has tabs for
Pink/Red/Orange/Yellow/Green/Blue/Purple/White/Black, so brown/grey/new colors never appear as children.
Sheet metric = observed child ranks in top 3 among (covered colors + parents).
Also infers 'non-breedable' colors among covered ones."""
import os, sys, json, collections, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from score import RGB, idx, names, obs, N
X = np.maximum(RGB, .5)
covered = np.zeros(N, bool); covered[[idx[n] for n in json.load(open(os.path.join(HERE, 'sheet_covered.json')))]] = True
sheet = [o for o in obs if not o.get('ordered')]
def arr(rows):
    return (np.array([idx[o['p1']] for o in rows]), np.array([idx[o['p2']] for o in rows]), np.array([idx[o['results'][0]] for o in rows]))
UPD = arr([o for o in sheet if not o.get('outdated')]); OUT = arr([o for o in sheet if o.get('outdated')])
ORD = []
for o in obs:
    if not o.get('ordered'): continue
    A, B = o['p1'], o['p2']; res = o['results']
    top = (res[:3] if res[0] in (A, B) else [x for x in res if x not in (A, B)]) if o['source'] == 'legacy' else res[:3]
    for x in top: ORD.append((idx[A], idx[B], idx[x]))
ORD = tuple(np.array(v) for v in zip(*ORD))
def target(a, b, p):
    return np.sqrt(a * b) if abs(p) < 1e-9 else ((a ** p + b ** p) / 2) ** (1 / p)
def dists(A, B, p, q, w):
    t = target(X[A], X[B], p) ** q
    return (((X[None] ** q - t[:, None]) ** 2) * w).sum(-1)
def hit(data, p, q, w, excl=None, cov=True):
    A, B, C = data
    D = dists(A, B, p, q, w)
    if excl is not None: D[:, excl] = np.inf
    mask = np.ones_like(D, bool)
    if cov:
        mask = np.repeat(covered[None], len(A), 0); mask[np.arange(len(A)), A] = True; mask[np.arange(len(A)), B] = True
    dc = D[np.arange(len(C)), C]
    rank = ((D < dc[:, None]) & mask).sum(1)
    return (rank < 3).mean()
def report(p, q, w, excl=None):
    w = np.array(w, float)
    return dict(upd=round(hit(UPD, p, q, w, excl), 3), out=round(hit(OUT, p, q, w, excl), 3), ordered=round(hit(ORD, p, q, w, excl, cov=False), 3))
if __name__ == '__main__':
    res = []
    for p in [0.3, 0.4, 0.5, 0.6, 0.75, 1.0]:
        for q in [0.4, 0.5, 0.6, 1.0]:
            for w in [(1, 1, 1), (1, 2, 1), (1, 1.5, 1), (2, 3, 1), (1, 2, 2)]:
                r = report(p, q, w); res.append((r['upd'], p, q, w, r))
    res.sort(key=lambda x: -x[0])
    for x in res[:12]: print(x[1:])
