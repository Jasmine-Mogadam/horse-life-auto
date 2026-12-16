"""Vectorised model family + fit on batch 1 (weighted) and the community sheet.

mix:  'pow'  -> per-channel power mean (exponent p)
      'hsv'  -> V = power mean of V (exponent p), hue/saturation = saturation-weighted vector average of hue,
                S = |mean vector| * sgain (clipped to 1)
      'blend'-> alpha * hsv + (1 - alpha) * pow   (RGB blend of the two points)
dist: weighted squared distance in x^q space, weights (wR, 1... ) -> w = (wR, wG, wB)
"""
import os, sys, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from score import RGB, idx, names, N
from colorspaces import rgb_to_hsv
X = np.maximum(RGB, .5)
HSV = rgb_to_hsv(X)
OBS = json.load(open(os.path.join(HERE, 'observations.json')))
B1 = [o for o in OBS if str(o.get('origin', '')).startswith('batch-')]   # all in-game tool batches
BATCH = lambda n: [o for o in OBS if o.get('origin') == f'batch-{n:02d}']
covered = np.zeros(N, bool); covered[[idx[n] for n in json.load(open(os.path.join(HERE, 'sheet_covered.json')))]] = True
SHEET = [o for o in OBS if not o.get('ordered') and not o.get('outdated')]
OUTD = [o for o in OBS if o.get('outdated')]
OLD_ORD = [o for o in OBS if o.get('ordered') and not str(o.get('origin', '')).startswith('batch-')]

def hsv2rgb_v(h, s, v):
    h6 = (h % 1) * 6; i = np.floor(h6).astype(int) % 6; f = h6 - np.floor(h6)
    p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    r = np.choose(i, [v, q, p, p, t, v]); g = np.choose(i, [t, v, v, q, p, p]); b = np.choose(i, [p, p, t, v, v, q])
    return 255 * np.stack([r, g, b], -1)

def pmean(x, y, p):
    return np.sqrt(x * y) if abs(p) < 1e-9 else ((x ** p + y ** p) / 2) ** (1 / p)

def mix(A, B, P):
    """A, B index arrays -> (n,3) RGB mix points; optional saturation boost 'sat' around the channel mean."""
    m = _mix(A, B, P)
    if P.get('sat'):
        g = m.mean(-1, keepdims=True); m = np.clip(g + (m - g) * (1 + P['sat']), 0.5, 255)
    return m

def _mix(A, B, P):
    pm = pmean(X[A], X[B], P['p'])
    if P['mix'] == 'pow': return pm
    h1, s1, v1 = HSV[A].T; h2, s2, v2 = HSV[B].T
    z = (s1 * np.exp(2j * np.pi * h1) + s2 * np.exp(2j * np.pi * h2)) / 2
    v = pm.max(-1) / 255 if P.get('vfrom') == 'pm' else pmean(np.maximum(v1, 1e-3), np.maximum(v2, 1e-3), P.get('pv', P['p']))
    if P.get('smode') == 'unit':
        zu = (np.exp(2j * np.pi * h1) + np.exp(2j * np.pi * h2)) / 2
        z = np.abs(zu) * (s1 + s2) / 2 * np.exp(1j * np.angle(z))
    hs = hsv2rgb_v(np.angle(z) / (2 * np.pi), np.clip(np.abs(z) * P.get('sgain', 1.0), 0, 1), v)
    if P['mix'] == 'hsv': return np.maximum(hs, .5)
    al = P.get('alpha', .5)
    return np.maximum(al * hs + (1 - al) * pm, .5)

def dist(T, P):
    q = P['q']; w = np.array(P['w'], float)
    return (((X[None] ** q - T[:, None] ** q) ** 2) * w).sum(-1)   # n x N

def ranks_for(rows, P):
    A = np.array([idx[o['p1']] for o in rows]); B = np.array([idx[o['p2']] for o in rows])
    D = dist(mix(A, B, P), P)
    ex = [idx[n] for n in P.get('nonBreedable', []) if n in idx]
    if ex: D[:, ex] = np.inf
    return A, B, D   # parents are ordinary ranking candidates (batch-02: Surf + Canopy)

def score_batch(rows, P):
    A, B, D = ranks_for(rows, P)
    order = np.argsort(D, 1)[:, :8]
    s5 = s3 = in8 = inord = 0; taus = []
    for k, o in enumerate(rows):
        obs = [idx[x] for x in o['results']]; r = list(order[k])
        s5 += len(set(obs) & set(r[:5])); s3 += len(set(obs[:3]) & set(r[:3])); in8 += len(set(obs) & set(r[:8]))
        inord += sum(int(x == y) for x, y in zip(obs, r[:5]))
        pos = np.argsort(np.argsort(D[k])); p = [pos[i] for i in obs]
        c = sum(p[i] < p[j] for i in range(5) for j in range(i + 1, 5)); taus.append((2 * c - 10) / 10)
    return dict(top5=s5, top3=s3, in8=in8, inorder=inord, tau=round(float(np.mean(taus)), 2))

def score_sheet(rows, P, chunk=400):
    """coverage-aware: observed child ranks < 3 among covered colors (+parents). Parents are part of the ranking here."""
    hits = 0
    for s in range(0, len(rows), chunk):
        R = rows[s:s + chunk]
        A = np.array([idx[o['p1']] for o in R]); B = np.array([idx[o['p2']] for o in R]); C = np.array([idx[o['results'][0]] for o in R])
        D = dist(mix(A, B, P), P)
        ex = [idx[n] for n in P.get('nonBreedable', []) if n in idx]
        if ex: D[:, ex] = np.inf
        n = np.arange(len(R))
        mask = np.repeat(covered[None], len(R), 0); mask[n, A] = True; mask[n, B] = True
        dc = D[n, C]
        hits += (((D < dc[:, None]) & mask).sum(1) < 3).sum()
    return hits / len(rows)

def score_old_ordered(P):
    """legacy + wiki screenshots: observed top-3 in predicted top 3 (parents in ranking)."""
    h = t = 0
    for o in OLD_ORD:
        a, b = idx[o['p1']], idx[o['p2']]
        D = dist(mix(np.array([a]), np.array([b]), P), P)[0]
        for e in P.get('nonBreedable', []):
            if idx.get(e) not in (a, b, None): D[idx[e]] = np.inf
        top = set(np.argsort(D)[:3]); res = o['results']
        obs = (res[:3] if res[0] in (o['p1'], o['p2']) else [x for x in res if x not in (o['p1'], o['p2'])]) if o['source'] == 'legacy' else res[:3]
        for x in obs: t += 1; h += idx[x] in top
    return h / t

def full(P):
    b = score_batch(B1, P)
    return dict(**b, sheetU=round(score_sheet(SHEET, P), 3), old=round(score_old_ordered(P), 3))

def objective(P):
    b = score_batch(B1, P)
    return b['top5'] + b['top3'] + 0.5 * b['inorder'] + SHEET_W * score_sheet(SHEET, P)

SHEET_W = 150
OLD = dict(mix='pow', p=0.45, q=0.7, w=(1, 3, 1), nonBreedable=['Silk', 'Merlot', 'Lion', 'Serpent', 'Earthroot'])

def coord_search(P, keys, iters=3):
    best = objective(P)
    for _ in range(iters):
        improved = False
        for k, step, lo, hi in keys:
            for s in (-2, -1, 1, 2):
                Q = dict(P)
                if k in ('wR', 'wB'):
                    w = list(Q['w']); w[0 if k == 'wR' else 2] = round(w[0 if k == 'wR' else 2] + s * step, 3)
                    if not lo <= w[0 if k == 'wR' else 2] <= hi: continue
                    Q['w'] = tuple(w)
                else:
                    Q[k] = round(Q.get(k, 0) + s * step, 3)
                    if not lo <= Q[k] <= hi: continue
                v = objective(Q)
                if v > best + 1e-9: best, P, improved = v, Q, True
        print('  iter', round(best, 2), P)
        if not improved: break
    return P

if __name__ == '__main__':
    print('OLD model', full(OLD))
    nb = []   # batch-02: Silk, Merlot, Lion are breedable
    starts = [dict(mix='pow', p=0.45, q=0.7, w=(1, 3, 1), nonBreedable=nb),
              dict(mix='hsv', p=0.45, q=1.0, w=(1, 3, 1), sgain=1.0, nonBreedable=nb),
              dict(mix='hsv', p=0.45, q=0.7, w=(1, 3, 1), sgain=1.0, vfrom='pm', nonBreedable=nb),
              dict(mix='hsv', p=0.45, q=0.7, w=(1, 3, 1), sgain=1.0, vfrom='pm', smode='unit', nonBreedable=nb),
              dict(mix='blend', p=0.45, q=0.7, w=(1, 3, 1), alpha=0.5, sgain=1.0, vfrom='pm', nonBreedable=nb),
              dict(mix='blend', p=0.45, q=0.85, w=(1, 3, 1), alpha=0.5, sgain=1.0, nonBreedable=nb)]
    keys = [('p', 0.05, 0.1, 1.2), ('q', 0.05, 0.3, 1.3), ('wR', 0.25, 0.25, 4), ('wB', 0.25, 0.25, 4), ('sgain', 0.1, 0.5, 2), ('alpha', 0.1, 0, 1), ('pv', 0.05, 0.1, 1.2)]
    prev = json.load(open(os.path.join(HERE, 'b1_fit_best.batch12.json')))['best']
    starts += [dict(prev, w=tuple(prev['w'])), dict(mix='pow', p=0.45, q=0.7, w=(1, 3, 1), sat=0.3, nonBreedable=[]),
               dict(mix='blend', p=0.35, q=0.7, w=(1, 3, 1), alpha=0.5, sgain=1.0, vfrom='pm', sat=0.2, nonBreedable=[])]
    keys.append(('sat', 0.1, -0.5, 1.5))
    out = []
    for P in starts:
        k = [x for x in keys if not (P['mix'] == 'pow' and x[0] in ('sgain', 'alpha', 'pv')) and not (P['mix'] == 'hsv' and x[0] == 'alpha') and not (x[0] == 'sat' and 'sat' not in P)]
        if P['mix'] != 'pow' and P.get('vfrom') != 'pm': P['pv'] = P['p']
        if P.get('vfrom') == 'pm': k = [x for x in k if x[0] != 'pv']
        Q = coord_search(P, k)
        out.append((objective(Q), Q, full(Q)))
        print(P['mix'], P.get('sat') is not None, '->', full(Q), 'b3', score_batch(BATCH(3), Q))
    out.sort(key=lambda x: -x[0])
    json.dump({'best': out[0][1], 'scores': out[0][2]}, open(os.path.join(HERE, 'b1_fit_best.json'), 'w'), indent=1, default=list)
