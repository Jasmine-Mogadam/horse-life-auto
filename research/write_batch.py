"""Write research/batch-NN.md with per-hypothesis predictions. Usage: python3 -I research/write_batch.py 01"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from design_batch import preds, idx
BATCH = {
 '01': [
  ('Ghost', 'Onyx', 'white x near-black: where does the mix land (RGB mean = mid grey, power space = darker grey)?'),
  ('Worm', 'Evergreen', 'complementary pink x dark green: browns (RGB mean) or greens (power space)?'),
  ('Cyan', 'Ruby', 'complementary saturated: grey-blue vs mauve vs dull blue'),
  ('Nightshade', 'Serenity', 'same hue, darkest x lightest'),
  ('Wisteria', 'Onyx', 'light purple x black'),
  ('Burn', 'Burn', 'identical parents; repeats the 2025 wiki screenshot (Burn, Amber, Tomato, Rosewood, Russet). Do Rhubarb, Cardinal or ReddishOrange show up?'),
  ('Cyan', 'Cyan', 'identical extreme color (old sheet data said Cyan+Cyan gave Sprout)'),
  ('Ruby', 'Bubblegum', 'are the new colors Carnation and BrightPink breedable?'),
  ('Scarlet', 'Pumpkin', 'is ReddishOrange breedable?'),
  ('Zest', 'Nightshade', 'yellow x deep violet: greens (RGB mean) or brown/mauve (power space)?'),
  ('Marigold', 'Navy', 'can browns be bred (Toad, Beaver, Truffle)? Is Earthroot ever a result?'),
  ('Lime', 'Amethyst', 'green x blue-violet: grey-teal (RGB mean) or yellow-green (power space)?'),
 ]}
def main(n):
    pairs = BATCH[n]
    L = [f'# Color test batch {n}', '',
         'Run each pair in the in-game **Color Predict** tool (Journal). For each one, write **every** color it shows,',
         'in the order shown (left to right, top to bottom), including the parent colors where they appear.',
         'If you can, mark the colors in the first 3 slots with `*`. A screenshot is just as good.', '',
         '## Fill in', '', '```']
    for a, b, _ in pairs: L.append(f'{a} + {b}: ')
    L += ['```', '', '## Why these pairs, and what each hypothesis predicts', '',
          'Columns = top 3 (ranks 4-5 in brackets). H12 is the model currently shipped in `src/core/color-model.js`.', '']
    for i, (a, b, why) in enumerate(pairs, 1):
        L.append(f'### {i}. {a} + {b}')
        L.append(f'_{why}_'); L.append('')
        L.append('| hypothesis | top 3 | ranks 4-5 |'); L.append('|---|---|---|')
        for h, v in preds(idx[a], idx[b]).items():
            L.append(f'| {h} | {", ".join(v[:3])} | ({", ".join(v[3:5])}) |')
        L.append('')
    open(os.path.join(HERE, f'batch-{n}.md'), 'w').write('\n'.join(L))
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else '01')
