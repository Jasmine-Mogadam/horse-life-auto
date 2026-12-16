# Color rule: OKLab with no gamma decode

1. Divide RGB by 255. Skip the gamma decode. Convert to OKLab.
2. Average the two parents.
3. Nearest 5 palette colors (plain distance) = the tool's 5.

Run: `python3 research/oklab_check.py`

| | old blend | new rule |
|---|---|---|
| Tool: right colors in the 5 (batches 1-4) | 153/215 | 208/215 |
| Tool: right colors in top 3 | 88/129 | 125/129 |
| Tool: exact slot | 78/215 | 177/215 |
| Tool: whole row exact | 0/43 | 24/43 |
| Current foals in predicted 5 | 90.0% | 99.3% |
| Current foals in predicted top 3 | 73.0% | 89.9% |
| Outdated foals in predicted 5 | 88.8% | 97.7% |

## Why trust it
- No tuned numbers. Moving gamma, root or lightness weight does not improve the tool or current-foal scores.
- Foal rows were not used to pick the rule.
- White + black gives grey 88. The tool shows greys near 88.

## Still open
- 19 tool rows differ: near-ties swapped, or a color at rank 4 or 5 skipped. Cause unknown.
- Skipped in the tool: Slate, Nimbus, Obscura, Ferra, Obsidian, Corn, Dough. All but Dough have been bred, so do not ban them.
- Real odds per rank and the parent chance are still guesses.
