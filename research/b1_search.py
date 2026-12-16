"""Batch-1 driven search: mixing rule x distance metric.
Score = observed 5 vs predicted top-5 overlap (60 slots), top-3 set hits (36), in-top-8, Kendall tau, exact 5-lists.
Distinct parents are left out of the predicted list (the tool shows them separately); identical parents are kept (rank 1)."""
import json, os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from score import RGB, idx, names, N
from colorspaces import rgb_to_lab, rgb_to_oklab, rgb_to_hsv, linear_to_srgb
X = np.maximum(RGB, .5)
OBS = json.load(open(os.path.join(HERE, 'observations.json')))
B1 = [o for o in OBS if str(o.get('origin', '')).startswith('batch-')]   # all in-game tool batches
HSV = rgb_to_hsv(X); OK = rgb_to_oklab(X); LAB = rgb_to_lab(X)

def hsv2rgb(h, s, v):
    i = int(h * 6) % 6; f = h * 6 - int(h * 6)
    p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    return 255 * np.array([(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)][i])
def rgb2hsl(c):
    c = np.asarray(c, float); mx, mn = c.max(-1) / 255, c.min(-1) / 255; l = (mx + mn) / 2; d = mx - mn
    s = np.where(d == 0, 0, d / np.maximum(1e-9, 1 - np.abs(2 * l - 1)))
    return np.stack([rgb_to_hsv(c)[..., 0], s, l], -1)
def hsl2rgb(h, s, l):
    c = (1 - abs(2 * l - 1)) * s; v = l + c / 2; sv = 0 if v == 0 else 2 * (1 - l / v)
    return hsv2rgb(h, sv, v)
HSL = rgb2hsl(X)
def oklab_to_rgb(L):
    l_, m_, s_ = np.array([[1, 0.3963377774, 0.2158037573], [1, -0.1055613458, -0.0638541728], [1, -0.0894841775, -1.2914855480]]) @ L
    lin = np.array([[4.0767416621, -3.3077115913, 0.2309699292], [-1.2684380046, 2.6097574011, -0.3413193965], [-0.0041960863, -0.7034186147, 1.7076147010]]) @ np.array([l_ ** 3, m_ ** 3, s_ ** 3])
    return linear_to_srgb(lin)
def lab_to_rgb(L):
    fy = (L[0] + 16) / 116; fx = fy + L[1] / 500; fz = fy - L[2] / 200
    finv = lambda t: np.where(t > 6 / 29, t ** 3, 3 * (6 / 29) ** 2 * (t - 4 / 29))
    xyz = np.array([finv(fx), finv(fy), finv(fz)]) * np.array([0.95047, 1.0, 1.08883])
    M = np.array([[3.2404542, -1.5371385, -0.4985314], [-0.9692660, 1.8760108, 0.0415560], [0.0556434, -0.2040259, 1.0572252]])
    return linear_to_srgb(M @ xyz)

# ---- mixing rules -> RGB point
def mix_pow(p):
    return lambda a, b: ((X[a] ** p + X[b] ** p) / 2) ** (1 / p)
def mix_hsv(mode):
    def f(a, b):
        (h1, s1, v1), (h2, s2, v2) = HSV[a], HSV[b]
        if mode == 'S-weighted':   # vector average of (S, hue) -> S collapses for opposite hues
            z = (s1 * np.exp(2j * np.pi * h1) + s2 * np.exp(2j * np.pi * h2)) / 2; s = abs(z)
        elif mode == 'shortarc':   # circular hue mean, plain S mean
            z = np.exp(2j * np.pi * h1) + np.exp(2j * np.pi * h2); s = (s1 + s2) / 2
        else:                      # unit vectors, S = |mean unit| * mean S
            z = (np.exp(2j * np.pi * h1) + np.exp(2j * np.pi * h2)) / 2; s = abs(z) * (s1 + s2) / 2
        return hsv2rgb(np.angle(z) / (2 * np.pi) % 1, min(s, 1), (v1 + v2) / 2)
    return f
def mix_hsl(a, b):
    (h1, s1, l1), (h2, s2, l2) = HSL[a], HSL[b]
    z = (s1 * np.exp(2j * np.pi * h1) + s2 * np.exp(2j * np.pi * h2)) / 2
    return hsl2rgb(np.angle(z) / (2 * np.pi) % 1, min(abs(z), 1), (l1 + l2) / 2)
MIX = {'rgb': mix_pow(1), 'pow.45': mix_pow(.45), 'hsv S-weighted vec': mix_hsv('S-weighted'), 'hsv shortarc': mix_hsv('shortarc'),
       'hsv unit-vec x meanS': mix_hsv('unit'), 'hsl S-weighted vec': mix_hsl,
       'oklab mean (=OKLCh vec)': lambda a, b: oklab_to_rgb((OK[a] + OK[b]) / 2), 'lab mean': lambda a, b: lab_to_rgb((LAB[a] + LAB[b]) / 2)}

# ---- metrics: target rgb -> distances to palette
def metric(name, w=(1, 1, 1)):
    w = np.array(w, float)
    if name == 'rgb': P, f = X, (lambda t: t)
    elif name == 'pow.7': P, f = X ** .7, (lambda t: t ** .7)
    elif name == 'oklab': P, f = OK, rgb_to_oklab
    elif name == 'lab': P, f = LAB, rgb_to_lab
    elif name in ('hsvcyl', 'hsvcone'):
        cone = name == 'hsvcone'
        def pts(H):
            c = H[..., 1] * (H[..., 2] if cone else 1)
            return np.stack([c * np.cos(2 * np.pi * H[..., 0]), c * np.sin(2 * np.pi * H[..., 0]), H[..., 2]], -1)
        P, f = pts(HSV), (lambda t: pts(rgb_to_hsv(t)))
        w = np.array([w[0], w[0], w[2]])
    elif name == 'hsvraw':
        def D(t):
            h = rgb_to_hsv(t); dh = np.abs(HSV[:, 0] - h[0]); dh = np.minimum(dh, 1 - dh)
            return w[0] * dh ** 2 + w[1] * (HSV[:, 1] - h[1]) ** 2 + w[2] * (HSV[:, 2] - h[2]) ** 2
        return D
    return lambda t: (((P - f(np.asarray(t, float))) ** 2) * w).sum(-1)

def ranked(mix, D, a, b, excl=()):
    d = D(np.clip(mix(a, b), 0.5, 255)).astype(float)
    for e in excl:
        if e not in (a, b): d[e] = np.inf
    r = np.argsort(d, kind='stable')
    return [i for i in r if a == b or i not in (a, b)]

def kendall(obs, ppos):
    p = [ppos[i] for i in obs]; c = d = 0
    for i in range(len(p)):
        for j in range(i + 1, len(p)): c += p[i] < p[j]; d += p[i] > p[j]
    return (c - d) / max(1, c + d)

def score_b1(mix, D, excl=(), verbose=False, rows=None):
    s5 = s3 = in8 = exact = 0; taus = []
    for o in rows or B1:
        a, b = idx[o['p1']], idx[o['p2']]
        r = ranked(mix, D, a, b, excl); ppos = {i: k for k, i in enumerate(r)}
        obs5 = [idx[x] for x in o['results']]
        s5 += len(set(obs5) & set(r[:5])); s3 += len(set(obs5[:3]) & set(r[:3])); in8 += len(set(obs5) & set(r[:8]))
        taus.append(kendall(obs5, ppos)); exact += obs5 == r[:5]
        if verbose: print(f"   {o['p1']}+{o['p2']}: obs {o['results']}\n{'':20s}pred {[names[i] for i in r[:5]]}")
    return dict(top5=s5, top3=s3, in8=in8, tau=round(float(np.mean(taus)), 2), exact=exact)

GRID = [('rgb', [(1, 1, 1), (1, 3, 1), (2, 4, 3)]), ('pow.7', [(1, 3, 1), (1, 1, 1)]), ('oklab', [(1, 1, 1), (2, 1, 1), (1, 2, 2), (0.5, 1, 1)]),
        ('lab', [(1, 1, 1), (2, 1, 1)]), ('hsvcyl', [(1, 0, 1), (2, 0, 1), (1, 0, 2)]), ('hsvcone', [(1, 0, 1), (2, 0, 1), (1, 0, 2)]),
        ('hsvraw', [(4, 1, 1), (8, 1, 1), (8, 1, 2), (16, 1, 2)])]
if __name__ == '__main__':
    res = []
    for mn, mix in MIX.items():
        for dn, ws in GRID:
            for w in ws:
                s = score_b1(mix, metric(dn, w)); res.append((s['top5'], s['top3'], mn, dn, w, s))
    res.sort(key=lambda x: (-x[0], -x[1]))
    for r in res[:25]: print(r[2:])
    print('--- identical parents only, metrics')
    same = [o for o in B1 if o['p1'] == o['p2']]
    for dn, ws in GRID:
        for w in ws: print(dn, w, score_b1(MIX['rgb'], metric(dn, w), rows=same))

# ---- hybrids: lightness from a dark-biased power mean, chroma/hue from a vector (a,b) average
def mix_hybrid(space='oklab', p=0.45, cscale=1.0, lp=None):
    to, back = (rgb_to_oklab, oklab_to_rgb) if space == 'oklab' else (rgb_to_lab, lab_to_rgb)
    def f(a, b):
        pm = ((X[a] ** p + X[b] ** p) / 2) ** (1 / p)
        L = to(pm)[0] if lp is None else (to(X[a])[0] + to(X[b])[0]) / 2
        ab = (to(X[a])[1:] + to(X[b])[1:]) / 2 * cscale
        return np.clip(back(np.array([L, ab[0], ab[1]])), 0.5, 255)
    return f
def mix_hsv_hybrid(p=0.45):
    def f(a, b):
        pm = ((X[a] ** p + X[b] ** p) / 2) ** (1 / p); v = rgb_to_hsv(pm)[2]
        (h1, s1, _), (h2, s2, _) = HSV[a], HSV[b]
        z = (s1 * np.exp(2j * np.pi * h1) + s2 * np.exp(2j * np.pi * h2)) / 2
        return hsv2rgb(np.angle(z) / (2 * np.pi) % 1, min(abs(z), 1), v)
    return f
HYB = {f'{sp} L(pow{p}) + mean ab x{cs}': mix_hybrid(sp, p, cs) for sp in ('oklab', 'lab') for p in (0.35, 0.45, 0.6) for cs in (0.7, 1.0)}
HYB['hsv V(pow.45) + S-weighted hue vec'] = mix_hsv_hybrid()
def run_hybrids():
    res = []
    for mn, mix in HYB.items():
        for dn, ws in GRID:
            for w in ws:
                s = score_b1(mix, metric(dn, w)); res.append((s['top5'], s['top3'], mn, dn, w, s))
    res.sort(key=lambda x: (-x[0], -x[1]))
    for r in res[:15]: print(r[2:])
