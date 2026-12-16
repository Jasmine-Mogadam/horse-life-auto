"""Infer non-breedable colors (covered by sheet, never a child, yet predicted in top-3 often), then re-score."""
import os, sys, json, collections, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fit2 import *
children = collections.Counter()
for o in obs:
    for r in o['results']:
        if r not in (o['p1'], o['p2']): children[r] += 1
def infer_excluded(p, q, w, min_pred=3):
    w = np.array(w, float)
    pairs = sorted({(idx[o['p1']], idx[o['p2']]) for o in sheet})
    A = np.array([x[0] for x in pairs]); B = np.array([x[1] for x in pairs])
    excl = np.zeros(N, bool)
    for _ in range(5):
        D = dists(A, B, p, q, w); D[:, excl] = np.inf
        Dm = np.where(covered[None], D, np.inf)
        top = np.argsort(Dm, 1)[:, :3]
        pc = collections.Counter(int(i) for row, a, b in zip(top, A, B) for i in row if i not in (a, b))
        new = [i for i in range(N) if covered[i] and not excl[i] and children[names[i]] == 0 and pc[i] >= min_pred]
        if not new: break
        excl[new] = True
    return excl, pc
if __name__ == '__main__':
    for p, q, w in [(0.5, 0.6, (2, 3, 1)), (0.4, 0.6, (1, 2, 1)), (0.5, 0.5, (1, 2, 1)), (1.0, 1.0, (1, 1, 1))]:
        excl, pc = infer_excluded(p, q, w)
        print(p, q, w, 'excluded', [names[i] for i in np.where(excl)[0]])
        print('   before', report(p, q, w), 'after', report(p, q, w, excl))
