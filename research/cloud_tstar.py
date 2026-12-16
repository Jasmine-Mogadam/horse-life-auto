"""Exact inverse via linear programming. Under d(t) = sum_c w_c (X_c^q - t_c^q)^2, "color i ranks before j" is LINEAR in
u = t^q, so the set of mix points that reproduce an observed ranked 5 is a polytope in u-space. For each tool row:
max-margin point (ordered, else set-only), and the per-channel feasible range. Saved to research/cloud_tstar.json."""
import sys
from scipy.optimize import linprog
from cloud_lib import *

Q, W = .7, np.array([1., 3., 1.])
P = X ** Q
lo, hi = .5 ** Q, 255 ** Q


def constraints(five, ordered=True):
    pairs = []
    if ordered: pairs += [(five[i], five[i + 1]) for i in range(4)]
    others = [j for j in range(N) if j not in five]
    last = five[-1] if ordered else None
    for j in others:
        if ordered: pairs.append((last, j))
        else: pairs += [(i, j) for i in five]
    A, bb = [], []
    for i, j in pairs:  # d_i + m <= d_j  ->  -2 w (P_i - P_j) . u + m <= -sum w (P_i^2 - P_j^2)
        A.append(list(-2 * W * (P[i] - P[j])) + [1.]); bb.append(-(W * (P[i] ** 2 - P[j] ** 2)).sum())
    return np.array(A), np.array(bb)


def solve(five, ordered=True):
    A, bb = constraints(five, ordered)
    r = linprog([0, 0, 0, -1], A_ub=A, b_ub=bb, bounds=[(lo, hi)] * 3 + [(None, 1e4)], method='highs')
    u, m = r.x[:3], r.x[3]
    rng = None
    if m > 0:
        rng = []
        for c in range(3):
            for s in (1, -1):
                cost = [0, 0, 0, 0]; cost[c] = s
                rr = linprog(cost, A_ub=A, b_ub=bb, bounds=[(lo, hi)] * 3 + [(0, 0)], method='highs')
                rng.append(rr.x[c] ** (1 / Q))
    return u ** (1 / Q), m, rng


if __name__ == '__main__':
    out = {}
    for o in TOOL:
        t, m, rng = solve(o['five'], True)
        mode = 'ordered'
        if m <= 0:
            t, m, rng = solve(o['five'], False); mode = 'set' if m > 0 else 'infeasible'
        h = hsv(t)
        out[o['key']] = dict(t=t.round(1).tolist(), margin=round(float(m), 2), mode=mode,
                             range=[round(x, 1) for x in rng] if rng else None, grp=o['grp'])
        pa, pb = RGB[o['a']].astype(int).tolist(), RGB[o['b']].astype(int).tolist()
        print(f"{o['key']:24s} {mode:10s} t*={np.round(t).astype(int).tolist()} hsv=({h[0]*360:.0f},{h[1]:.2f},{h[2]:.2f}) "
              f"parents {pa} {pb} range {[int(x) for x in rng] if rng else ''}")
    json.dump(out, open(os.path.join(HERE, 'cloud_tstar.json'), 'w'), indent=1)
