"""Which metrics admit a mix point for every row? LP feasibility (ordered ranked-5, then set-only) over a grid of
x^q / channel-weight metrics, plus OKLab/Lab (linear in their own coordinates). Mix-rule-free test of the metric."""
import sys
from scipy.optimize import linprog
from cloud_lib import *
from cloud_spaces import OK, LAB


def feas(Pm, W, five, ordered, lo, hi):
    pairs = [(five[i], five[i + 1]) for i in range(4)] if ordered else []
    others = [j for j in range(N) if j not in five]
    rows_i = ([five[-1]] * len(others)) if ordered else [i for i in five for _ in others]
    rows_j = others if ordered else others * len(five)
    pairs += list(zip(rows_i, rows_j))
    I_, J_ = np.array([p[0] for p in pairs]), np.array([p[1] for p in pairs])
    D = Pm[I_] - Pm[J_]
    A = np.hstack([-2 * W * D, np.ones((len(pairs), 1))]); bb = -(W * (Pm[I_] ** 2 - Pm[J_] ** 2)).sum(1)
    sc = np.abs(bb).max() + 1
    r = linprog([0, 0, 0, -1], A_ub=A / sc, b_ub=bb / sc, bounds=list(zip(lo, hi)) + [(None, 1)], method='highs')
    return r.x[3] > 1e-9


def count(Pm, W, lo, hi):
    o_ok = s_ok = 0
    for o in TOOL:
        if feas(Pm, W, o['five'], True, lo, hi): o_ok += 1; s_ok += 1
        elif feas(Pm, W, o['five'], False, lo, hi): s_ok += 1
    return o_ok, s_ok


if __name__ == '__main__':
    W = lambda *w: np.array(w, float)
    for q in (.4, .55, .7, .85, 1.0):
        for w in ((1, 1, 1), (1, 2, 1), (1, 3, 1), (2, 4, 1), (1, 4, 2), (1, 5, 1)):
            Pm = X ** q
            print(f"x^{q} w={w}: ordered {count(Pm, W(*w), [.5 ** q] * 3, [255 ** q] * 3)}", flush=True)
    for nm, S in (('oklab', OK * 100), ('lab', LAB)):
        lo, hi = S.min(0) - 5, S.max(0) + 5
        for w in ((1, 1, 1), (2, 1, 1), (1, 2, 2)):
            print(f"{nm} w={w}: {count(S, W(*w), lo, hi)}", flush=True)
