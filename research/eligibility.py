"""Find palette colors that are never produced by breeding (absent as a child in all observations),
yet the geometric model predicts them often -> likely 'non-breedable' (event/shop/exclusive) colors."""
import os, sys, json, collections, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from score import RGB, idx, names, obs, N
X = np.maximum(RGB, .5)
def topk(a, b, p, q, w, excl, k=3):
    t = ((X[a] ** p + X[b] ** p) / 2) ** (1 / p)
    d = (((X ** q - t ** q) ** 2) * w).sum(1)
    d[excl] = np.inf
    return np.argsort(d)[:k]
def child_counts():
    c = collections.Counter(); par = collections.Counter()
    for o in obs:
        for r in o['results']:
            if r not in (o['p1'], o['p2']): c[r] += 1
        par[o['p1']] += 1; par[o['p2']] += 1
    return c, par
def find_excluded(p=.5, q=.5, w=np.array([1, 2, 1.]), rounds=4):
    c, par = child_counts()
    excl = np.zeros(N, bool)
    pairs = {(idx[o['p1']], idx[o['p2']]) for o in obs}
    for _ in range(rounds):
        pc = collections.Counter()
        for a, b in pairs:
            for i in topk(a, b, p, q, w, excl):
                if i not in (a, b): pc[i] += 1
        new = [i for i in range(N) if not excl[i] and c[names[i]] == 0 and pc[i] >= 3]
        if not new: break
        excl[new] = True
    return excl, c, par
if __name__ == '__main__':
    excl, c, par = find_excluded()
    ex = [names[i] for i in range(N) if excl[i]]
    print('excluded', len(ex), ex)
    never = [n for n in names if c[n] == 0]
    print('never observed as child', len(never), never)
    json.dump({'excluded_inferred': ex, 'never_child': never}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'eligibility.json'), 'w'), indent=1)
