"""Stacking: t = sum_k beta_k * M_k(a, b) over candidate mix points (RGB means, HSV points, OKLab...), with a free
per-channel scalar beta per basis (shared across channels). Fitted with the hinge ranking loss. Greedy forward
selection by LOBO CV to see which bases matter."""
import sys, itertools
from cloud_fit import *
from cloud_spaces import polar, OK, from_ok, hsvmix


def pmean(p):
    return lambda a, b: ((X[a] ** p + X[b] ** p) / 2) ** (1 / p) if p else np.sqrt(X[a] * X[b])


def hsvpoint(hmode='vector', smode='vec', vp=.5):
    def f(a, b):
        (h1, s1, v1), (h2, s2, v2) = HSV[a], HSV[b]
        if s1 < 1e-3: h1 = h2
        if s2 < 1e-3: h2 = h1
        z = (s1 * np.exp(2j * np.pi * h1) + s2 * np.exp(2j * np.pi * h2)) / 2
        if hmode == 'vector': h = np.angle(z) / 2 / np.pi
        else:
            d = (h2 - h1 + .5) % 1 - .5; h = h1 + d / 2
        s = abs(z) if smode == 'vec' else (s1 + s2) / 2
        v = ((v1 ** vp + v2 ** vp) / 2) ** (1 / vp)
        return hsv2rgb(h, min(s, 1), v)
    return f


BASES = {
    'mean': pmean(1), 'pm.5': pmean(.5), 'geo': pmean(0), 'pm.25': pmean(.25),
    'max': lambda a, b: np.maximum(X[a], X[b]), 'min': lambda a, b: np.minimum(X[a], X[b]),
    'hsv_vec_v.5': hsvpoint('vector', 'vec', .5), 'hsv_short_meanS_v.5': hsvpoint('short', 'mean', .5),
    'hsv_vec_meanS_v.5': hsvpoint('vector', 'mean', .5),
    'oklab': polar(OK, from_ok, 'vector', 1), 'oklch_short': polar(OK, from_ok, 'short', 1),
    'grey_pm.5': lambda a, b: np.full(3, pmean(.5)(a, b).mean()),
}
CACHE = {}


def basis(k, a, b):
    key = (k, a, b)
    if key not in CACHE: CACHE[key] = np.clip(BASES[k](a, b), .5, 255)
    return CACHE[key]


class Stack(Family):
    def __init__(self, keys):
        self.keys = keys; self.name = '+'.join(keys); self.x0 = [1 / len(keys)] * len(keys)

    def mix(self, th):
        return lambda a, b: sum(t * basis(k, a, b) for t, k in zip(th, self.keys))


if __name__ == '__main__':
    chosen = sys.argv[1:] or []
    pool = [k for k in BASES if k not in chosen]
    results = []
    for k in pool:
        r = Stack(chosen + [k]).evaluate()
        results.append((r['cv']['s5'] + r['cv']['s3'], r)); show(r)
    print('==== best by CV')
    for _, r in sorted(results, key=lambda x: x[0])[-3:]: show(r)
