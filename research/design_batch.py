"""Pick parent pairs whose predicted top-3 differ most between the surviving hypotheses."""
import os, sys, json, collections, itertools, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fit2 import X, N, target
from score import names, idx, obs
from colorspaces import rgb_to_oklab
OK = rgb_to_oklab(X)
NB = {idx[n] for n in ['Silk', 'Merlot', 'Lion', 'Serpent', 'Earthroot']}
def pw(p, q, w):
    w = np.array(w, float)
    return lambda a, b: (((X ** q - target(X[a], X[b], p) ** q) ** 2) * w).sum(1)
HYP = {
    'RGB mean (H1)': pw(1, 1, (1, 1, 1)),
    'OKLab mean (H4)': lambda a, b: ((OK - (OK[a] + OK[b]) / 2) ** 2).sum(1),
    'sqrt space (H11)': pw(0.5, 0.5, (1, 1, 1)),
    'current (H12)': pw(0.45, 0.7, (1, 3, 1)),
}
def top(fn, a, b, k=5, nb=False):
    d = fn(a, b).astype(float)
    if nb:
        for i in NB:
            if i not in (a, b): d[i] = np.inf
    return [names[i] for i in np.argsort(d, kind='stable')[:k]]
def preds(a, b):
    out = {h: top(f, a, b) for h, f in HYP.items()}
    out['current (H12)'] = top(HYP['current (H12)'], a, b, nb=True)
    return out
if __name__ == '__main__':
    cnt = collections.Counter()
    for o in obs: cnt[o['p1']] += 1; cnt[o['p2']] += 1
    common = [idx[n] for n, c in cnt.items() if c >= 15]
    tested = {tuple(sorted((o['p1'], o['p2']))) for o in obs}
    scored = []
    for a, b in itertools.combinations(common, 2):
        if tuple(sorted((names[a], names[b]))) in tested: continue
        P = preds(a, b)
        sets = [frozenset(v[:3]) for v in P.values()]
        firsts = len({v[0] for v in P.values()})
        dis = len(set(sets)) + firsts
        scored.append((dis, names[a], names[b]))
    scored.sort(reverse=True)
    print(len(common), 'common colors;', len(scored), 'untested pairs')
    for s in scored[:40]: print(s)
