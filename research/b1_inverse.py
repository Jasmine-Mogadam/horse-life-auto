"""Inverse problem: for each batch-1 row and a candidate metric, search for the mix point t* whose 5 nearest colors
(distinct parents excluded) reproduce the observed 5 in order. If every row has such a point the metric is
consistent with 'exactly the 5 nearest'; then t* vs the parents shows the mixing rule."""
import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from b1_search import B1, X, idx, names, N, MIX
from colorspaces import rgb_to_oklab, rgb_to_lab

def make(metric, q=1.0, w=(1, 1, 1)):
    w = np.array(w, float)
    if metric == 'pow':
        P = X ** q; f = lambda t: np.clip(t, .5, 255) ** q
    elif metric == 'oklab':
        P = rgb_to_oklab(X) * 100; f = lambda t: rgb_to_oklab(np.clip(t, .5, 255)) * 100
    else:
        P = rgb_to_lab(X); f = lambda t: rgb_to_lab(np.clip(t, .5, 255))
    return lambda t: ((P - f(t)) ** 2 * w).sum(-1)

def objective(D, t, obs, a, b):
    d = D(t).astype(float)
    r = np.argsort(d)[:5]
    ov = len(set(r) & set(obs)); order = sum(int(x == y) for x, y in zip(r, obs))
    # soft margin: observed should be closer than the best non-observed
    non = np.delete(d, obs); margin = non.min() - d[obs].max()
    return ov * 10 + order * 3 + np.tanh(margin / (np.abs(non.min()) + 1e-9)), r

def solve(D, o, start, iters=1500, seed=0):
    rng = np.random.default_rng(seed)
    a, b = idx[o['p1']], idx[o['p2']]; obs = [idx[x] for x in o['results']]
    if a == b: obs = obs  # parent itself is rank 1
    best_t = np.array(start, float); best, r = objective(D, best_t, obs, a, b)
    step = 25.0
    for i in range(iters):
        t = np.clip(best_t + rng.standard_normal(3) * step, 0.5, 255)
        v, rr = objective(D, t, obs, a, b)
        if v > best: best, best_t, r = v, t, rr
        if i % 300 == 299: step *= 0.6
    return best_t, [names[i] for i in r], best

if __name__ == '__main__':
    for label, D in [('pow q=.7 w=(1,3,1)', make('pow', .7, (1, 3, 1))), ('rgb w=(1,3,1)', make('pow', 1, (1, 3, 1))),
                     ('rgb w=(1,1,1)', make('pow', 1)), ('oklab', make('oklab')), ('lab', make('lab'))]:
        tot_ov = tot_ord = 0
        print('==', label)
        for o in B1:
            a, b = idx[o['p1']], idx[o['p2']]
            starts = [MIX['pow.45'](a, b), MIX['rgb'](a, b), np.mean([X[idx[x]] for x in o['results']], 0)]
            sols = [solve(D, o, s, seed=k) for k, s in enumerate(starts)]
            t, pred, sc = max(sols, key=lambda x: x[2])
            ov = len(set(pred) & set(o['results'])); od = sum(x == y for x, y in zip(pred, o['results']))
            tot_ov += ov; tot_ord += od
            print(f"  {o['p1']}+{o['p2']}: t*={np.round(t).astype(int).tolist()} overlap {ov}/5 inorder {od}/5 pred {pred}")
        print('  TOTAL overlap', tot_ov, '/60  in-order', tot_ord, '/60')
