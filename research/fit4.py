"""Try other distance metrics (redmean, Lab, OKLab, CIEDE-like) with power-mean targets."""
import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from fit2 import *
from fit3 import infer_excluded
from colorspaces import rgb_to_lab, rgb_to_oklab
def make_dist(kind):
    if kind == 'redmean':
        def D(T):  # T: n x 3 targets (rgb)
            rbar = (X[None, :, 0] + T[:, None, 0]) / 2
            d = X[None] - T[:, None]
            return (2 + rbar / 256) * d[..., 0] ** 2 + 4 * d[..., 1] ** 2 + (2 + (255 - rbar) / 256) * d[..., 2] ** 2
    elif kind in ('lab', 'oklab'):
        f = rgb_to_lab if kind == 'lab' else rgb_to_oklab
        P = f(X)
        def D(T): return ((P[None] - f(T)[:, None]) ** 2).sum(-1)
    return D
def hit2(data, p, D, excl=None, cov=True):
    A, B, C = data
    M = D(target(X[A], X[B], p))
    if excl is not None: M[:, excl] = np.inf
    mask = np.ones_like(M, bool)
    if cov:
        mask = np.repeat(covered[None], len(A), 0); mask[np.arange(len(A)), A] = True; mask[np.arange(len(A)), B] = True
    dc = M[np.arange(len(C)), C]
    return (((M < dc[:, None]) & mask).sum(1) < 3).mean()
if __name__ == '__main__':
    for kind in ['redmean', 'lab', 'oklab']:
        D = make_dist(kind)
        for p in [0.3, 0.4, 0.5, 0.6, 0.75, 1.0]:
            print(kind, p, round(hit2(UPD, p, D), 3), round(hit2(OUT, p, D), 3), round(hit2(ORD, p, D, cov=False), 3))
