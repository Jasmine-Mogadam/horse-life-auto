# Cloud research log: the color-breeding mixing rule

Session 2026-12-16 (autonomous; no new data). Harness: `research/cloud_lib.py`.

## Protocol

- **Tool rows**: 46 ranked-5 rows (batch-01..04 + 3 wiki screenshots). Metrics:
  - **5-slot**: observed 5 found in the predicted 5 (of 230).
  - **top-3 set**: observed ranks 1-3 found in the predicted ranks 1-3 (of 138).
  - **exact**: same color in the same slot.
- **CV**: leave-one-batch-out over the 5 groups (batch-01, -02, -03, -04, wiki). Parameters are fitted on 4 groups and scored on the 5th, then the 5 held-out scores are pooled. This is the main metric.
- **Sheet**: rows from `community sheet/*/updated` (1,577 rows). The coordinator corrected the protocol: a child is a hit if it is in the model's first 3 **after p1 and p2 are removed** from the ranking. The old protocol (parents not removed) is given for comparison. Outdated rows (4,521) are a down-weighted extra check.
- **Inferred mix points t\***: `cloud_tstar.py` (tool) and `cloud_tstar_sheet.py` (sheet pairs with 3 known children). Under d = Σ w_c (x_c^q − t_c^q)² with q = 0.7 and w = (1, 3, 1), "i ranks before j" is linear in u = t^q. So the set of mix points that reproduces a ranked list is a polytope, and a linear program finds its max-margin point exactly. This replaces the random search used before.
  - Tool: 43 of 46 rows have a point that reproduces the ranked 5 **in order**. Nightshade+Serenity and Cyan+Cyan reproduce the set only. Ghost+Onyx, Cotton+Mint and Ghost+Pumpkin are infeasible (one slot off).
  - Sheet: 176 of 187 updated 3-child pairs are feasible, and 457 of 493 outdated ones.
  - So the metric is confirmed. The mixing rule is the unknown.

## Baseline (shipped model before this session)

0.8 × power mean (p = 0.35) + 0.2 × HSV vector point; q = 0.75; w = (1, 3, 1).

| set | 5-slot | top-3 set | exact |
|---|---|---|---|
| batches 1-3 + wiki (35 rows, in-sample) | 123/175 | 72/105 | 68 |
| **batch-04 (out of sample)** | 41/55 (74.5%) | 24/33 (72.7%) | 18 |
| all 46 | 165/230 (71.7%) | 96/138 (69.6%) | 86 |

Sheet updated: 76.2% (new protocol) / 73.0% (old). Outdated: 75.6%.

## Hypotheses

| # | family | params | tool 5-slot | tool top-3 | CV 5-slot | CV top-3 | sheet upd | notes |
|---|---|---|---|---|---|---|---|---|
| 0 | shipped blend (unchanged params) | p .35, α .2, pv .25 | 165/230 | 96/138 | n/a | n/a | 76.2% | batch-04 out of sample: 41/55, 24/33 |
| 1 | blend, refit (hinge loss) | p .47, α .16, pv −.25 | 167 | 97 | 168 (73.0%) | 97 (70.3%) | 76.3% | |
| 2 | per-channel power mean | p .48 | 153 | 82 | 153 (66.5%) | 83 (60.1%) | 74.6% | |
| 3 | power mean with offset ((x+c)^p) | p .45, c 2 | 152 | 85 | 153 | 81 | 75.4% | the offset adds nothing |
| 4 | luma power mean + linear chroma | | 131 | 66 | 133 | 69 | 67.8% | rejected |
| 5 | HSV: V power mean, normalized rgb/V linear | | 62 | 30 | 63 | 30 | 41.5% | rejected |
| 6 | power mean + saturation × hue opposition | | 152 | 79 | 152 | 83 | 75.1% | opposition term fits ≈0 |
| 7 | OKLab / Lab mean (vector, L power .5–1) | | ≤103 | ≤55 | | | ≤65% | rejected (cloud_spaces.py) |
| 8 | OKLCh / LCh polar, short-arc hue | | ≤97 | ≤55 | | | ≤63% | rejected |
| 9 | **naive (no wrap) hue lerp, the Lua bug**: HSV, LCh | many S/V variants | 66–97 | 40–55 | | | 49–61% | **rejected**: worse than short-arc everywhere |
| 10 | long-arc hue (HSV, LCh) | | ≤69 | ≤39 | | | ≈23% | rejected |
| 11 | HSV short-arc / vector, S mean/min, V mean/pow/RGB-pow | 32 variants | ≤134 | ≤71 | | | ≤69.5% | rejected |
| 12 | Monte Carlo: random lerp (one α) or per-channel box, α uniform/triangular, in x^1/.7/.5, noise σ 0/8/16, snap RGB or metric; rank by frequency | 108 variants | ≤106 (46%) | ≤61 | | | | **rejected**: rules out "big Voronoi cells" as the cause of the mauve attractor |
| 13 | stacking: pm.5 + one more basis point (mean, geo, max, min, HSV points, OKLab, OKLCh, grey) | | ≤161 | ≤90 | ≤158 (68.7%) | ≤88 | ≤73.9% | no single extra basis helps |
| 14 | regression on symmetric features in u = x^.7 (lsq to t*): mean only | | 135 | 76 | 133 | 73 | 63.5% | |
| 15 | … + \|d\| | | 155 | 79 | 155 | 81 | 64.4% | |
| 16 | … + d² (diagonal only, power-mean-like) | | 158 | 86 | 153 | 79 | 67.9% | |
| 17 | … + cross products dRdG, dGdB, dRdB | | 184 | 108 | 175 | 99 | 73.6% | **the cross-channel terms carry the signal** |
| 18 | … + \|d\| + dd | | 195 | 109 | 191 (83.0%) | 102 (73.9%) | 73.4% | |
| 19 | **quad: mean in u + d^T K_c d, no intercept; tool w5, sheet-upd w2, outdated w.5** | 18 coefs | **195 (84.8%)** | **111 (80.4%)** | **191 (83.0%)** | **109 (79.0%)** | 75.1% (old protocol 72.2%; outdated 75.2%) | **shipped** |
| 19b | quad, sheet weights 1/0 | | 197 | 111 | 186 | 108 | 75.8% | |
| 19c | quad with intercept | | 198 | 110 | 188 | 107 | 74.0% | |

Quad per batch (full fit): batch-01 49/60, 29/36 · batch-02 42/50, 26/30 · batch-03 45/50, 22/30 · batch-04 47/55, 26/33 · wiki 12/15, 8/9.

### Metric check (cloud_metric_lp.py; independent of the mix rule)

Count of tool rows (of 46) that have some mix point reproducing the ranked 5 in order, then as a set:
- x^0.7 with w = (1, 3, 1) is clearly best: 40 ordered, 43 as a set.
- Next best: x^0.85 (1, 3, 1) with 38 / 41, and x^0.55 (1, 3, 1) with 36 / 42.
- OKLab: 28 / 34. Lab: 7 / 15.

Identical-parent rows are a pure metric test (7 rows). x^0.7 (1, 3, 1) gets 31 of 35 slots there; the best of a 640-metric grid gets 32. **The metric is settled. Only the mixing rule was open.**

## Findings

1. **The mix is not per-channel.** Per-channel rules contradict each other within R alone:
   - (19, 226) → 149 for Cyan+Ruby, but (19, 255) → 87 for Ghost+Nightshade.
   - Sun+Navy needs B = 82, which is above both parents (68 and 73).
2. **The cross terms that matter** (in u-space differences d):
   - **dR·dG feeds R negatively.** When R and G differ in opposite directions (Cyan vs Ruby), R goes up.
   - **dG·dB feeds B negatively.** When G and B oppose each other (Sun or Butter vs Iris), B goes up.
   - **dG² lowers G** (a dark bias on G) and slightly raises R and B.
   - In color terms: when the parents disagree mostly on green, the child shifts toward magenta. When they disagree on overall lightness (Ghost/Onyx), the child is pulled dark, as with a power mean.
3. **Mauve vs grey.**
   - Cyan+Ruby, Sun+Iris and Butter+Iris all have G moving against R or B, so the magenta push applies. Their x^0.7 mean is also light (V ≈ 0.62–0.70), where the palette has mauves (Thistle, Heather, Violet).
   - **Iris+Lime:** dR ≈ 0, so there is no R push. The dG·dB term raises B (t* B = 96 against a power-mean 59), which cancels Lime's yellow and leaves a grey-green.
   - **Sun+Navy:** R and G move together (both higher in Sun), so dR·dG > 0 pulls R down, and dB ≈ 0. The result is a dark neutral grey (V ≈ 0.40).
   - The quad model reproduces these five rows at 5/5, 4/5, 4/5, 5/5 and 5/5.
4. **Rejected outright:**
   - Naive hue averaging (the Lua bug) and long-arc hue.
   - Any single perceptual space.
   - Frequency or Monte Carlo rankings.
   - Palette-index rules (see scoreboard H9).
5. **Ghost / Onyx** are fitted well: Ghost+Ruby 5/5, Ghost+Navy 5/5, Onyx+Ruby 5/5. Ghost+Ruby no longer needs R = 255 (the mix gives 247).

## Remaining failures (quad, full fit)

- **Order within near-ties.** Only 98 of 230 slots are exact (Pink/Tulip, Amber/Tomato, …).
- **Rows at 3/5:**
  - Ghost+Onyx: Slate and Bird are predicted instead of Wenge and Shadow. The metric LP is infeasible for this row too.
  - Worm+Evergreen.
  - Scarlet+Pumpkin: Fig and Pepper are missed.
  - Lime+Ruby: Apricot and Nougat are missed; the mix is too dark.
  - Cotton+Mint: also infeasible for the metric.
- **The sheet does not improve** (75.1% vs 76.2%). It is noisier. Its 3-child pairs were used as training points.
- **Extrapolation risk.** For strongly complementary pairs not yet observed, quad predicts browns and oranges, while blend and power mean predict greens, greys and teals. Examples: Cyan + Burn/Rhubarb/Tomato and Azure + Scarlet/Tomato. batch-05 targets exactly these pairs.

## Stop criterion

The target was CV ≥ 90% of tool slots in the predicted 5 and ≥ 85% of the top-3 set. It was **not reached**: 83.0% / 79.0%. The closed-form families above are exhausted.

The shipped model is an empirical second-order fit. Its structure is the finding: a mean in x^0.7 space plus cross-channel difference terms. The game's literal formula is still unknown. Next data: research/batch-05.md.
