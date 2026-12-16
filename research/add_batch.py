"""Append a batch-NN-results.md (tool outputs) to research/observations.json as source 'tool'.
Usage: python3 -I research/add_batch.py 01"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
n = sys.argv[1] if len(sys.argv) > 1 else '01'
obs = json.load(open(os.path.join(HERE, 'observations.json')))
origin = f'batch-{n}'
obs = [o for o in obs if o.get('origin') != origin]
added = 0
for line in open(os.path.join(HERE, f'batch-{n}-results.md'), encoding='utf-8'):
    m = re.match(r'^(\w+) \+ (\w+): ([^|(]+?)(?:\s*\|\s*([^(]+?))?\s*(\(.*)?$', line.strip())
    if not m: continue
    p1, p2 = m.group(1), m.group(2)
    ranked = [x.strip().rstrip('?').replace('(?)', '') for x in m.group(3).split(',')]
    head = line.split('|')[0].split(':', 1)[1]
    uncertain = [i for i, x in enumerate(head.split(',')) if '?' in x]
    obs.append({'p1': p1, 'p2': p2, 'results': ranked, 'source': 'tool', 'at': 1797292800000, 'origin': origin,
                'ordered': True, 'complete': True, 'ranked5': True, 'uncertain': uncertain, 'weight': 5})
    added += 1
json.dump(obs, open(os.path.join(HERE, 'observations.json'), 'w'), indent=1)
print('added', added)
