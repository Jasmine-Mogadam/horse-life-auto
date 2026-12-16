"""Parse research/raw/wiki/Module_ColorIndex_data.txt (Lua data, treated as text) and compare with src/data/colors.csv."""
import re, json, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
txt = open(os.path.join(ROOT, 'research/raw/wiki/Module_ColorIndex_data.txt'), encoding='utf-8').read()
order_m = re.search(r"p\.order\s*=\s*\{(.*?)\}", txt, re.S)
order = re.findall(r"'([^']+)'", order_m.group(1))
data = {}
for name, hx in re.findall(r"\['([^']+)'\]\s*=\s*\{\s*hex\s*=\s*'([0-9A-Fa-f]*)'", txt):
    data[name] = hx.upper()
csv = []
for line in open(os.path.join(ROOT, 'src/data/colors.csv'), encoding='utf-8'):
    m = re.match(r'"#([0-9A-Fa-f]{6}) \((\d+), (\d+), (\d+)\)",(.+)', line.strip())
    if m: csv.append((m.group(5).strip(), m.group(1).upper()))
json.dump({'order': order, 'hex': data}, open(os.path.join(ROOT, 'research/raw/wiki/palette.json'), 'w'), indent=1)
print('wiki order', len(order), 'wiki data', len(data), 'csv', len(csv))
cn = [n for n, _ in csv]; ch = dict(csv)
print('dupes in order', [n for n in set(order) if order.count(n) > 1])
print('order w/o data', [n for n in order if n not in data])
print('data not in order', [n for n in data if n not in order])
print('in wiki not csv', [n for n in order if n not in ch])
print('in csv not wiki', [n for n in cn if n not in data])
print('hex diffs', [(n, ch[n], data[n]) for n in cn if n in data and ch[n] != data[n]])
common = [n for n in order if n in ch]
csvcommon = [n for n in cn if n in data]
print('same relative order', common == csvcommon)
if common != csvcommon:
    for i, (a, b) in enumerate(zip(common, csvcommon)):
        if a != b: print('first order diff at', i, a, b); break
