"""Inferred mix points for community-sheet pairs with 3 known children (top-3 set, parents removed from the ranking).
LP in u = t^q space as in cloud_tstar.py. Saved to research/cloud_tstar_sheet.json."""
from scipy.optimize import linprog
from cloud_lib import *
from cloud_tstar import P, W, Q, lo, hi


def solve_set(members, parents):
    others = [j for j in range(N) if j not in members and j not in parents]
    A, bb = [], []
    for i in members:
        Pi = P[i]
        D = Pi - P[others]
        A.append(np.hstack([-2 * W * D, np.ones((len(others), 1))]))
        bb.append(-(W * (Pi ** 2 - P[others] ** 2)).sum(1))
    A, bb = np.vstack(A), np.concatenate(bb)
    r = linprog([0, 0, 0, -1], A_ub=A, b_ub=bb, bounds=[(lo, hi)] * 3 + [(None, 1e4)], method='highs')
    return r.x[:3] ** (1 / Q), r.x[3]


if __name__ == '__main__':
    out = {}
    for tag, rows in (('updated', SHEET), ('outdated', SHEET_OLD)):
        feas = 0
        for (a, b), ch in sheet_pairs(rows).items():
            if len(ch) < 3: continue
            t, m = solve_set(sorted(ch)[:3], {a, b})
            feas += m > 0
            out[f"{names[a]}+{names[b]}"] = dict(a=a, b=b, t=t.round(1).tolist(), margin=round(float(m), 2), tag=tag,
                                                  children=[names[i] for i in sorted(ch)])
        print(tag, 'feasible', feas, 'of', sum(1 for v in out.values() if v['tag'] == tag))
    json.dump(out, open(os.path.join(HERE, 'cloud_tstar_sheet.json'), 'w'), indent=0)
