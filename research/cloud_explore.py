"""Explore mixing families against inferred mix points (tool t* + sheet 3-child t*), then rank-score them."""
import sys
from cloud_lib import *
TS = json.load(open(os.path.join(HERE, 'cloud_tstar.json')))
SS = json.load(open(os.path.join(HERE, 'cloud_tstar_sheet.json')))
PTS = [(o['a'], o['b'], np.array(TS[o['key']]['t']), 'tool') for o in TOOL if o['a'] != o['b']]
PTS += [(v['a'], v['b'], np.array(v['t']), v['tag']) for v in SS.values() if v['margin'] > 0]


def err(mix, tag=None):
    e = []
    for a, b, t, g in PTS:
        if tag and g != tag: continue
        m = np.clip(mix(a, b), .5, 255)
        e.append(np.sqrt((((m ** .7 - t ** .7) ** 2) * [1, 3, 1]).sum()))
    return np.mean(e)


def report(name, mix):
    pred = mixpred(mix)
    s = score_rows(pred)
    print(f"{name:40s} err tool {err(mix,'tool'):5.2f} upd {err(mix,'updated'):5.2f} old {err(mix,'outdated'):5.2f} | {fmt(s)} "
          f"| sheet {score_sheet(pred):.1%}", flush=True)
    return s


def pm(p):
    def f(a, b):
        x, y = X[a], X[b]
        if abs(p) < 1e-9: return np.sqrt(x * y)
        return ((x ** p + y ** p) / 2) ** (1 / p)
    return f


if __name__ == '__main__':
    from cloud_baseline import mix_blend
    report('shipped blend', mix_blend)
    for p in (1, .7, .5, .35, .2):
        report(f'power mean p={p}', pm(p))
