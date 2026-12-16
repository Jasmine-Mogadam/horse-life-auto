"""Batch-04 design: white x color and black x color series (how V and S mix), more opposite-hue pairs (the mauve attractor)."""
import os, sys, json, itertools, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import b1_fit as F
from b1_fit import idx, names
NEW = json.load(open(os.path.join(HERE, 'b1_fit_best.json')))['best']
VAR = {'NEW (shipped)': NEW, 'power mean only': {**NEW, 'alpha': 0.0, 'sat': 0.0}, 'HSV-vector heavy (alpha .8)': {**NEW, 'alpha': 0.8},
       'plain RGB mean': {**NEW, 'mix': 'pow', 'p': 1.0, 'sat': 0.0}}
def tool5(P, a, b):
    D = F.dist(F.mix(np.array([idx[a]]), np.array([idx[b]]), P), P)[0]
    return [names[i] for i in np.argsort(D)[:5]]
PAIRS = [
    ('Ghost', 'Lime', 'white x saturated green: does the hue stay and V stay high (Ghost + Ruby kept R = 255)?'),
    ('Ghost', 'Iris', 'white x saturated violet (compare Ghost + Nightshade / Ghost + Navy)'),
    ('Ghost', 'Pumpkin', 'white x orange'),
    ('Onyx', 'Ruby', 'black x saturated red: how dark, and does the saturation survive?'),
    ('Onyx', 'Cyan', 'black x the brightest color'),
    ('Lime', 'Iris', 'opposite hues, saturated: mauve attractor again?'),
    ('Cyan', 'Pumpkin', 'opposite hues, both bright (Azure + Pumpkin gave greens)'),
    ('Sun', 'Navy', 'opposite hues, light x dark'),
    ('Butter', 'Ruby', 'light yellow x red: orange, pink or brown?'),
    ('Lime', 'Lime', 'identical parents: another metric check'),
]
if __name__ == '__main__':
    L = ['# Color test batch 04', '', 'Same format as before: the 5 ranked colors in order, then `|` and any parent slots.', '', '## Fill in', '', '```']
    for a, b, _ in PAIRS: L.append(f'{a} + {b}: ')
    L += ['```', '', '## What each variant predicts (the 5 ranked outcomes)', '']
    for i, (a, b, why) in enumerate(PAIRS, 1):
        L += [f'### {i}. {a} + {b}', f'_{why}_', '', '| variant | predicted 5 |', '|---|---|']
        for n, P in VAR.items(): L.append(f'| {n} | {", ".join(tool5(P, a, b))} |')
        L.append('')
        print(a, b, tool5(NEW, a, b))
    open(os.path.join(HERE, 'batch-04.md'), 'w').write('\n'.join(L))
