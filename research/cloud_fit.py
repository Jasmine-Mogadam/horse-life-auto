"""Fit parametric mixing families with a hinge loss on the ranking polytope (cloud_tstar.py): for a predicted mix point,
sum how much each 'observed i must rank before j' constraint is violated (in metric units). Smooth enough for Powell /
Nelder-Mead, and directly tied to the ranks. Then: in-sample, leave-one-batch-out CV and sheet scores."""
import sys
from scipy.optimize import minimize
from cloud_lib import *
from cloud_tstar import constraints, Q, W

P7 = X ** Q
SHEET3 = [(a, b, sorted(ch)[:3]) for (a, b), ch in sheet_pairs(SHEET).items() if len(ch) >= 3]


def set_constraints(members, parents):
    others = np.array([j for j in range(N) if j not in members and j not in parents])
    A, bb = [], []
    for i in members:
        D = P7[i] - P7[others]
        A.append(-2 * W * D); bb.append(-(W * (P7[i] ** 2 - P7[others] ** 2)).sum(1))
    return np.vstack(A), np.concatenate(bb)


CON = {}
for o in TOOL:
    A, bb = constraints(o['five'], True); CON[o['key']] = (A[:, :3], bb)
SCON = [(a, b, *set_constraints(m, {a, b})) for a, b, m in SHEET3]


def hinge(u, A, bb):
    v = A @ u - bb
    return np.maximum(v, 0).sum() / 100.


def loss(mix, rows, sheet_w=0.2):
    L = 0.
    for o in rows:
        u = np.clip(mix(o['a'], o['b']), .5, 255) ** Q
        L += 5 * hinge(u, *CON[o['key']])
    if sheet_w:
        for a, b, A, bb in SCON:
            L += sheet_w * hinge(np.clip(mix(a, b), .5, 255) ** Q, A, bb)
    return L


class Family:
    """subclass: x0 (initial params), bounds, mix(theta) -> f(a, b)"""
    name = 'family'; x0 = []

    def fit(self, rows, sheet_w=0.2, starts=None):
        best = None
        for x0 in (starts or [self.x0]):
            r = minimize(lambda th: loss(self.mix(th), rows, sheet_w), x0, method='Powell',
                         options=dict(maxiter=4000, xtol=1e-3, ftol=1e-4))
            if best is None or r.fun < best.fun: best = r
        return best.x

    def evaluate(self, theta=None, sheet_w=0.2, do_cv=True):
        th = self.fit(TOOL, sheet_w) if theta is None else theta
        pred = mixpred(self.mix(th))
        s = score_rows(pred)
        out = dict(name=self.name, theta=np.round(th, 4).tolist(), full=s, sheet=score_sheet(pred),
                   sheet_old=score_sheet(pred, drop_parents=False))
        if do_cv:
            out['cv'] = cv(lambda tr: self.fit(tr, sheet_w), lambda t: mixpred(self.mix(t)))
        return out


def show(r):
    s = f"{r['name']:34s} full {fmt(r['full'])} | sheet {r['sheet']:.1%} (old {r['sheet_old']:.1%})"
    if 'cv' in r: s += f"\n{'':34s} CV   {fmt(r['cv'])}"
    s += f"\n{'':34s} theta {r['theta']}"
    print(s, flush=True)
