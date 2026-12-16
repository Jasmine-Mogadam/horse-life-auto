"""Batch-3 checks: out-of-sample score of the shipped model, plus the coordinator's hypotheses:
  (a) HSV with H (short arc or long arc), S, V averaged separately
  (b) lerp votes: rank by summed distance (or nearest-k votes) over lerp(p1,p2,t), t in a grid."""
import os, sys, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import b1_fit as F
from b1_fit import X, HSV, idx, names, N, score_batch, BATCH, B1, hsv2rgb_v, pmean
NEW = json.load(open(os.path.join(HERE, 'b1_fit_best.json')))['best']
b3 = BATCH(3)
print('shipped model on batch 3 (out of sample):', score_batch(b3, NEW))

def hsv_sep(A, B, arc='short'):
    h1, s1, v1 = HSV[A].T; h2, s2, v2 = HSV[B].T
    d = (h2 - h1) % 1
    short = np.where(d > 0.5, d - 1, d)
    long_ = np.where(d > 0.5, d, d - 1)
    dd = short if arc == 'short' else long_
    return np.maximum(hsv2rgb_v((h1 + dd / 2) % 1, (s1 + s2) / 2, (v1 + v2) / 2), .5)

def rows_score(rows, rankfn):
    s5 = s3 = io = 0
    for o in rows:
        r = rankfn(idx[o['p1']], idx[o['p2']]); obs = [idx[x] for x in o['results']]
        s5 += len(set(obs) & set(r[:5])); s3 += len(set(obs[:3]) & set(r[:3])); io += sum(int(x == y) for x, y in zip(obs, r[:5]))
    return dict(top5=s5, top3=s3, inorder=io, n=len(rows) * 5)

def metricD(T, q=0.7, w=(1, 3, 1)):
    return (((X[None] ** q - T[:, None] ** q) ** 2) * np.array(w)).sum(-1)

def point_rank(mixfn, q=0.7, w=(1, 3, 1)):
    return lambda a, b: list(np.argsort(metricD(mixfn(np.array([a]), np.array([b])), q, w)[0]))

def lerp_rank(ts, space_p=1.0, mode='sum', q=0.7, w=(1, 3, 1)):
    def f(a, b):
        xa, xb = X[a] ** space_p, X[b] ** space_p
        T = np.array([((1 - t) * xa + t * xb) ** (1 / space_p) for t in ts])
        D = metricD(T, q, w)
        if mode == 'sum': return list(np.argsort(D.sum(0)))
        votes = np.zeros(N)
        for row in D:
            o = np.argsort(row)[:5]; votes[o] += np.array([5, 4, 3, 2, 1])
        return list(np.lexsort((D.sum(0), -votes)))
    return f

allrows = B1
print('rows', len(allrows))
tests = {
    'HSV separate, short arc': point_rank(lambda A, B: hsv_sep(A, B, 'short')),
    'HSV separate, long arc': point_rank(lambda A, B: hsv_sep(A, B, 'long')),
    'HSV separate, short arc, RGB dist': point_rank(lambda A, B: hsv_sep(A, B, 'short'), 1.0, (1, 1, 1)),
    'lerp t={.25,.5,.75} sum-dist (RGB lerp)': lerp_rank([.25, .5, .75]),
    'lerp t={.25,.5,.75} votes (RGB lerp)': lerp_rank([.25, .5, .75], mode='votes'),
    'lerp t={.25,.5,.75} sum-dist (x^.45 lerp)': lerp_rank([.25, .5, .75], .45),
    'lerp t={.25,.5,.75} votes (x^.45 lerp)': lerp_rank([.25, .5, .75], .45, 'votes'),
    'lerp t=0..1 step .1 votes (x^.45 lerp)': lerp_rank(np.linspace(0, 1, 11), .45, 'votes'),
    'power mean p=.45 point': point_rank(lambda A, B: pmean(X[A], X[B], .45)),
}
for n, f in tests.items():
    print(f'{n:45s} all {rows_score(allrows, f)}  b3 {rows_score(b3, f)}')
def shipped(a, b):
    A, B, D = F.ranks_for([{'p1': names[a], 'p2': names[b]}], NEW); return list(np.argsort(D[0]))
print(f"{'shipped NEW':45s} all {rows_score(allrows, shipped)}  b3 {rows_score(b3, shipped)}")
