"""Shared harness for the cloud research session (research/cloud-log.md).
Palette, tool rows, sheet rows, the x^q weighted metric, scoring and leave-one-batch-out CV."""
import os, json, csv, re, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
names, RGB = [], []
for row in csv.reader(open(os.path.join(ROOT, 'src/data/colors.csv'))):
    if not row: continue
    m = re.search(r'\((\d+),\s*(\d+),\s*(\d+)\)', row[0]); names.append(row[1].strip()); RGB.append([int(x) for x in m.groups()])
RGB = np.array(RGB, float); X = np.maximum(RGB, .5); N = len(names)
norm = lambda s: re.sub(r'[^a-z0-9]', '', str(s).lower())
idx = {norm(n): i for i, n in enumerate(names)}
I = lambda n: idx[norm(n)]
OBS = json.load(open(os.path.join(HERE, 'observations.json')))
TOOL = [o for o in OBS if o['source'] == 'tool' and len(o['results']) >= 5]
for o in TOOL:
    o['grp'] = o['origin'] if o['origin'].startswith('batch-') else 'wiki'
    o['a'], o['b'] = I(o['p1']), I(o['p2']); o['five'] = [I(x) for x in o['results'][:5]]
    o['key'] = f"{o['p1']}+{o['p2']}"
GROUPS = sorted(set(o['grp'] for o in TOOL))
SHEET = [o for o in OBS if o['source'] == 'foal' and not o.get('outdated') and str(o.get('origin', '')).endswith('/updated')]
SHEET = [o for o in SHEET if norm(o['p1']) in idx and norm(o['p2']) in idx and norm(o['results'][0]) in idx]
for o in SHEET: o['a'], o['b'], o['c'] = I(o['p1']), I(o['p2']), I(o['results'][0])
SHEET_OLD = [o for o in OBS if o['source'] == 'foal' and str(o.get('origin', '')).endswith('/outdated')]
SHEET_OLD = [o for o in SHEET_OLD if norm(o['p1']) in idx and norm(o['p2']) in idx and norm(o['results'][0]) in idx]
for o in SHEET_OLD: o['a'], o['b'], o['c'] = I(o['p1']), I(o['p2']), I(o['results'][0])


def sheet_pairs(rows):
    """Group sheet rows by unordered pair -> set of known (non-parent) children."""
    g = {}
    for o in rows:
        k = (min(o['a'], o['b']), max(o['a'], o['b']))
        if o['c'] not in k: g.setdefault(k, set()).add(o['c'])
    return g


def hsv(c):
    c = np.asarray(c, float) / 255; mx = c.max(-1); mn = c.min(-1); d = mx - mn
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    with np.errstate(divide='ignore', invalid='ignore'):
        h = np.where(d == 0, 0, np.where(mx == r, ((g - b) / np.where(d == 0, 1, d)) % 6,
                     np.where(mx == g, (b - r) / np.where(d == 0, 1, d) + 2, (r - g) / np.where(d == 0, 1, d) + 4))) / 6
        s = np.where(mx == 0, 0, d / np.where(mx == 0, 1, mx))
    return np.stack([h, s, mx], -1)


def hsv2rgb(h, s, v):
    h = (h % 1) * 6; i = int(h) % 6; f = h - int(h)
    p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    return 255 * np.array([(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)][i])


HSV = hsv(X)


class Metric:
    def __init__(self, q=.7, w=(1, 3, 1)):
        self.q, self.w = q, np.array(w, float); self.P = X ** q

    def d(self, t):
        return ((self.P - np.clip(np.asarray(t, float), .5, 255) ** self.q) ** 2 * self.w).sum(-1)

    def rank(self, t, k=5):
        d = self.d(t); return np.argsort(d, kind='stable')[:k]


M0 = Metric()


def score_rows(pred, rows=None):
    """pred(o) -> ranked palette indices (>=5). Slot counts vs the observed ranked 5."""
    rows = TOOL if rows is None else rows
    s5 = s3 = ex = 0
    for o in rows:
        r = list(pred(o))[:5]
        s5 += len(set(r) & set(o['five'])); s3 += len(set(r[:3]) & set(o['five'][:3]))
        ex += sum(x == y for x, y in zip(r, o['five']))
    n = len(rows)
    return dict(n=n, s5=s5, s3=s3, ex=ex, p5=s5 / (5 * n), p3=s3 / (3 * n))


def score_sheet(pred, rows=None, drop_parents=True):
    """Sheet protocol (coordinator, 2026-12-16): the sheet lists the top 3 and usually omits parents, so a child is a
    hit if it is in the model's first 3 AFTER removing p1 and p2 from the ranking. drop_parents=False = old protocol."""
    rows = SHEET if rows is None else rows; cache = {}; h = 0
    for o in rows:
        k = (min(o['a'], o['b']), max(o['a'], o['b']))
        if k not in cache:
            r = [i for i in pred(o, 8) if not (drop_parents and i in k)] if _takes_k(pred) else \
                [i for i in pred(o) if not (drop_parents and i in k)]
            cache[k] = set(r[:3])
        h += o['c'] in cache[k]
    return h / len(rows)


def _takes_k(pred):
    try: return pred.__code__.co_argcount >= 2
    except AttributeError: return False


def mixpred(mix, metric=M0):
    return lambda o, k=5: metric.rank(mix(o['a'], o['b']), k)


def fmt(s): return f"5:{s['s5']}/{5*s['n']} ({s['p5']:.1%}) top3:{s['s3']}/{3*s['n']} ({s['p3']:.1%}) exact:{s['ex']}"


def cv(fit_fn, make_pred):
    """Leave-one-batch-out. fit_fn(train_rows) -> params; make_pred(params) -> pred. Returns pooled held-out score."""
    tot = dict(n=0, s5=0, s3=0, ex=0)
    for g in GROUPS:
        tr = [o for o in TOOL if o['grp'] != g]; te = [o for o in TOOL if o['grp'] == g]
        s = score_rows(make_pred(fit_fn(tr)), te)
        for k in tot: tot[k] += s[k]
    tot['p5'] = tot['s5'] / (5 * tot['n']); tot['p3'] = tot['s3'] / (3 * tot['n'])
    return tot
