"""Identical parents (mix point = parent): grid over distance space x^q and channel weights; which give the exact 5 in order?"""
import os, sys, itertools, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from b1_search import B1, X, idx, names, kendall
same = [o for o in B1 if o['p1'] == o['p2']]
hits = []
for q in np.arange(0.3, 1.31, 0.05):
    Xq = X ** q
    for wr, wb in itertools.product(np.arange(0.25, 3.01, 0.25), repeat=2):
        w = np.array([wr, 3.0, wb]) / 3
        tot = 0; tau = 0; ex = 0
        for o in same:
            a = idx[o['p1']]; d = ((Xq - Xq[a]) ** 2 * w).sum(1); r = list(np.argsort(d, kind='stable'))
            obs = [idx[x] for x in o['results']]; tot += len(set(obs) & set(r[:5])); ex += obs == r[:5]
            tau += kendall(obs, {i: k for k, i in enumerate(r)})
        hits.append((tot, ex, round(tau / 2, 2), round(q, 2), round(wr / 3, 3), 1.0, round(wb / 3, 3)))
hits.sort(reverse=True)
for h in hits[:20]: print(h)
