"""Families of mixing rules, fitted with the ranking hinge loss. Run: python3 cloud_families.py [name ...]"""
import sys
from cloud_fit import *
from cloud_baseline import mix_blend


class PowMean(Family):
    name = 'power mean'; x0 = [.5]
    def mix(self, th):
        p = th[0]
        return lambda a, b: ((X[a] ** p + X[b] ** p) / 2) ** (1 / p)


class PowOffset(Family):
    """per-channel generalized mean with an offset: ((x+c)^p + (y+c)^p)/2)^(1/p) - c"""
    name = 'power mean + offset'; x0 = [.3, 10.]
    def mix(self, th):
        p, c = th[0], abs(th[1])
        return lambda a, b: (((X[a] + c) ** p + (X[b] + c) ** p) / 2) ** (1 / p) - c


class Blend(Family):
    name = 'shipped blend (p, alpha, pv)'; x0 = [.35, .2, .25]
    def mix(self, th):
        return lambda a, b: mix_blend(a, b, th[0], th[1], th[2])


class LumaChroma(Family):
    """grey level g = k.rgb mixed with a power mean; chroma (rgb - g) mixed linearly, scaled by g_t / mean g."""
    name = 'luma pow + chroma lin'; x0 = [.4, 1., .3, .3]
    def mix(self, th):
        p, cs, wr, wb = th[0], th[1], abs(th[2]), abs(th[3])
        k = np.array([wr, 1 - wr - wb, wb]) if wr + wb < 1 else np.array([1, 1, 1]) / 3
        def f(a, b):
            x, y = X[a], X[b]; gx, gy = max(k @ x, .5), max(k @ y, .5)
            g = ((gx ** p + gy ** p) / 2) ** (1 / p)
            ch = ((x - gx) + (y - gy)) / 2 * cs * (g / ((gx + gy) / 2)) ** 1
            return g + ch
        return f


class MaxChroma(Family):
    """HSV-like: V mixed by power mean (pv), the normalized color rgb/V mixed linearly (vector cancellation), then the
    result's saturation optionally boosted by sb."""
    name = 'V pow + normalized lin'; x0 = [.4, 1.]
    def mix(self, th):
        pv, sb = th[0], th[1]
        def f(a, b):
            x, y = X[a], X[b]; vx, vy = x.max(), y.max()
            v = ((vx ** pv + vy ** pv) / 2) ** (1 / pv)
            n = (x / vx + y / vy) / 2
            n = n / n.max()
            n = 1 - (1 - n) * sb
            return np.clip(v * n, .5, 255)
        return f


class PowSat(Family):
    """power mean, then saturation change around the grey of the point: t = g + (pm - g)(1 + s1 + s2*opp) where
    opp = 1 - |cos| of the parents' chroma vectors (opposite hues)"""
    name = 'pow + sat(opposition)'; x0 = [.5, 0., 0.]
    def mix(self, th):
        p, s1, s2 = th
        def f(a, b):
            x, y = X[a], X[b]
            m = ((x ** p + y ** p) / 2) ** (1 / p); g = m.mean()
            cx, cy = x - x.mean(), y - y.mean()
            c = cx @ cy / (np.linalg.norm(cx) * np.linalg.norm(cy) + 1e-9)
            return g + (m - g) * (1 + s1 + s2 * (1 - c) / 2)
        return f


FAMS = {c.__name__: c for c in [PowMean, PowOffset, Blend, LumaChroma, MaxChroma, PowSat]}

if __name__ == '__main__':
    for nm in (sys.argv[1:] or FAMS):
        show(FAMS[nm]().evaluate())
