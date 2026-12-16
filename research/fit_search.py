"""Random/coordinate search over a parametric family:
   target_c = power-mean_p(a_c, b_c);  dist = sum_c w_c * (x_c^q - t_c^q)^2   (all in 0..255 RGB)
Objective: top-3 membership on sheet 'updated' rows + ordered (legacy/wiki) top-3.
"""
import os, sys, numpy as np, itertools
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sweep import pairs_upd, pairs_out, ordered, RGB
X = np.maximum(RGB, 0.5)
def evaluate(p, q, w, data=pairs_upd):
    Pq = X ** q
    A = np.array([d[0] for d in data]); B = np.array([d[1] for d in data]); C = np.array([d[2] for d in data])
    a, b = X[A], X[B]
    t = np.sqrt(a * b) if abs(p) < 1e-9 else ((a ** p + b ** p) / 2) ** (1 / p)
    tq = t ** q
    D = (((Pq[None, :, :] - tq[:, None, :]) ** 2) * w).sum(-1)   # n x N
    dc = D[np.arange(len(C)), C]
    rank = (D < dc[:, None]).sum(1)
    return (rank < 3).mean()
def evaluate_ordered(p, q, w):
    flat = [(a, b, x) for a, b, xs in ordered for x in xs]
    return evaluate(p, q, w, flat)
if __name__ == '__main__':
    best = None
    for p in [0.3, 0.4, 0.5, 0.6]:
        for q in [0.4, 0.5, 0.6, 1.0]:
            for w in [(1, 1, 1), (0.3, 0.59, 0.11), (2, 4, 3), (3, 4, 2), (1, 2, 1), (1, 1.5, 1)]:
                s = evaluate(p, q, np.array(w, float))
                if best is None or s > best[0]: best = (s, p, q, w)
                print(f'p={p} q={q} w={w} upd={s:.3f}')
    s, p, q, w = best
    print('BEST', best, 'outdated', evaluate(p, q, np.array(w, float), pairs_out), 'ordered', evaluate_ordered(p, q, np.array(w, float)))
