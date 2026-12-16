"""Monte-Carlo / frequency hypotheses: sample a child color from a distribution between the parents, snap to the nearest
palette color, rank colors by frequency. Deterministic stratified samples (fixed seed) so scores are reproducible."""
import sys, itertools
from cloud_lib import *

RNG = np.random.default_rng(12345)
K = 6000
U3 = RNG.random((K, 3)); U1 = RNG.random((K, 1)); G3 = RNG.standard_normal((K, 3))


def beta_ppf(u, k):
    """cheap symmetric 'beta-like' transform: average of k uniforms (k=1 uniform, k=2 triangular...)"""
    if k == 1: return u
    r = np.random.default_rng(7).random((u.shape[0], u.shape[1], k - 1))
    return (u + r.sum(-1)) / k


class Snap:
    def __init__(self, q=1.0, w=(1, 1, 1)):
        self.q, self.w = q, np.sqrt(np.array(w, float)); self.P = (X ** q) * self.w
        self.P2 = (self.P ** 2).sum(1)

    def nearest(self, S):
        Z = (np.clip(S, .5, 255) ** self.q) * self.w
        d = self.P2[None, :] - 2 * Z @ self.P.T
        return d.argmin(1)


def mc_pred(a, b, mode='box', space=1.0, k=1, sigma=0., snap=None, cache=None):
    x, y = X[a] ** space, X[b] ** space
    if mode == 'box': al = beta_ppf(U3, k)
    elif mode == 'lerp': al = np.repeat(beta_ppf(U1, k), 3, 1)
    else: al = np.full((K, 3), .5)
    S = x + (y - x) * al
    S = np.clip(S, 0, None) ** (1 / space)
    if sigma: S = S + sigma * G3
    near = snap.nearest(S)
    cnt = np.bincount(near, minlength=N).astype(float)
    cnt += 1e-6 * -np.arange(N)  # tie-break by palette order
    return np.argsort(-cnt, kind='stable')


def make(mode, space, k, sigma, snap):
    memo = {}
    def pred(o, kk=5):
        key = (o['a'], o['b'])
        if key not in memo: memo[key] = mc_pred(o['a'], o['b'], mode, space, k, sigma, snap)
        return memo[key][:kk]
    return pred


if __name__ == '__main__':
    snaps = {'rgb': Snap(1, (1, 1, 1)), 'x.7w131': Snap(.7, (1, 3, 1))}
    res = []
    for mode, space, k, sigma, sn in itertools.product(['box', 'lerp'], [1, .7, .5], [1, 2, 3], [0, 8, 16], snaps):
        pred = make(mode, space, k, sigma, snaps[sn])
        s = score_rows(pred)
        line = f"{mode:4s} space={space} k={k} sigma={sigma:2d} snap={sn:8s} {fmt(s)}"
        res.append((s['s5'], line)); print(line, flush=True)
    print('---- best')
    for s, l in sorted(res)[-10:]: print(l)
