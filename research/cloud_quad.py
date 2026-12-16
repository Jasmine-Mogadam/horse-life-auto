"""'Quadratic-form' mixing rule (the best family found, see cloud-log.md):
    u = x^Q, v = y^Q (Q = 0.7, the metric's own space), d = u - v
    t_c^Q = (u_c + v_c)/2 + k_c - d^T K_c d          (K_c symmetric 3x3, one per output channel)
i.e. mean in the metric space, then a second-order, cross-channel correction that depends only on how the parents
DIFFER. A per-channel power mean is the special case K_c = diag (only d_c^2 terms). Fitted by least squares to the
inferred mix points t* (tool rows weight 5 + sheet-updated 3-child pairs), optionally polished with the ranking hinge."""
import sys
from cloud_explore import *
from cloud_fit import Family, show, loss

Q = .7
IU = [(0, 0), (1, 1), (2, 2), (0, 1), (1, 2), (0, 2)]


def feats(a, b, intercept=True):
    u, v = X[a] ** Q, X[b] ** Q; d = u - v
    q = [d[i] * d[j] for i, j in IU]
    return (u + v) / 2, np.array(q + ([1.] if intercept else []))


def fit_lsq(train, intercept=True, sheet=True, ridge=1e-2):
    rows = [(o['a'], o['b'], np.array(TS[o['key']]['t']), 'tool') for o in train if o['a'] != o['b']]
    if sheet: rows += [p for p in PTS if p[3] == 'updated']
    F, Y, Wt = [], [], []
    for a, b, t, g in rows:
        s, f = feats(a, b, intercept); F.append(f); Y.append(t ** Q - s); Wt.append(5 if g == 'tool' else 1)
    F, Y, w = np.array(F), np.array(Y), np.sqrt(np.array(Wt))[:, None]
    A = (F * w).T @ (F * w) + ridge * np.eye(F.shape[1])
    return np.linalg.solve(A, (F * w).T @ (Y * w))  # (6 [+1], 3)


def mix_quad(B, intercept=True):
    def f(a, b):
        s, q = feats(a, b, intercept)
        return np.clip(s + q @ B, .5 ** Q, 255 ** Q) ** (1 / Q)
    return f


class QuadHinge(Family):
    name = 'quad form, hinge-polished'
    def __init__(self, B0): self.x0 = B0.ravel(); self.shape = B0.shape
    def mix(self, th): return mix_quad(th.reshape(self.shape))


if __name__ == '__main__':
    for intercept in (True, False):
        for sheet in (True, False):
            B = fit_lsq(TOOL, intercept, sheet); pred = mixpred(mix_quad(B, intercept))
            c = cv(lambda tr: fit_lsq(tr, intercept, sheet), lambda B: mixpred(mix_quad(B, intercept)))
            print(f"quad lsq intercept={intercept} sheet={sheet}: full {fmt(score_rows(pred))} | CV {fmt(c)} | "
                  f"sheet {score_sheet(pred):.1%} (old {score_sheet(pred, drop_parents=False):.1%}) outdated {score_sheet(pred, SHEET_OLD):.1%}")
    B = fit_lsq(TOOL, True, True)
    np.set_printoptions(precision=5, suppress=True)
    print('B (rows dR2 dG2 dB2 dRdG dGdB dRdB 1; cols out R G B):\n', B)
    np.save(os.path.join(HERE, 'cloud_quad_B.npy'), B)
