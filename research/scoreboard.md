| hypothesis | ordered top-3 (38) | sheet updated (1575) | sheet outdated (4516, held out) |
|---|---|---|---|
| H1 RGB mean -> nearest RGB | 50% | 59% | 59% |
| H2 RGB mean -> nearest Lab | 47% | 50% | 53% |
| H3 Lab mean -> nearest Lab | 47% | 49% | 51% |
| H4 OKLab mean -> nearest OKLab | 50% | 63% | 56% |
| H5 linear-light mean -> nearest RGB | 39% | 45% | 38% |
| H6 HSV mean (circular hue) -> nearest RGB | 37% | 61% | 46% |
| H7 geometric mean -> nearest RGB | 61% | 62% | 53% |
| H8 random lerp (distance to parent segment) | 18% | 23% | 17% |
| H9 palette-index midpoint | 8% | 8% | 5% |
| H10 RGB mean -> nearest "redmean" | 55% | 62% | 62% |
| H11 sqrt-space mean+dist (p=q=0.5) | 71% | 74% | 67% |
| H12 power space p=.45 q=.7 w=(1,3,1) | 79% | 81% | 80% |
| **H12 + non-breedable filter (current model)** | 79% | 82% | 80% |
