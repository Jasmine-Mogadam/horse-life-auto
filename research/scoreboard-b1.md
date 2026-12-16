| hypothesis | top-3 set (36) | exact slot (60) | in top 5 (60) | in top 8 (60) | rows: all 5 in top 5 | rows: all 5 in top 8 | Kendall tau |
|---|---|---|---|---|---|---|---|
| RGB mean -> nearest rgb | 9 | 8 | 16 | 21 | 0/12 | 2/12 | 0.30 |
| RGB mean -> nearest oklab | 8 | 6 | 14 | 16 | 0/12 | 0/12 | 0.33 |
| OKLab mean (= OKLCh vector mean) -> nearest rgb | 7 | 5 | 13 | 17 | 0/12 | 1/12 | 0.25 |
| OKLab mean (= OKLCh vector mean) -> nearest oklab | 5 | 4 | 9 | 12 | 0/12 | 0/12 | 0.23 |
| Lab mean -> nearest rgb | 7 | 5 | 13 | 16 | 0/12 | 1/12 | 0.27 |
| Lab mean -> nearest oklab | 5 | 4 | 9 | 12 | 0/12 | 0/12 | 0.28 |
| HSV S-weighted hue vector -> nearest rgb | 11 | 10 | 16 | 20 | 0/12 | 2/12 | 0.25 |
| HSV S-weighted hue vector -> nearest oklab | 8 | 7 | 13 | 15 | 0/12 | 0/12 | 0.30 |
| HSV short-arc hue -> nearest rgb | 10 | 8 | 16 | 20 | 0/12 | 2/12 | 0.27 |
| HSV short-arc hue -> nearest oklab | 8 | 6 | 11 | 15 | 0/12 | 0/12 | 0.37 |
| HSL S-weighted vector -> nearest rgb | 9 | 6 | 18 | 25 | 0/12 | 2/12 | 0.23 |
| HSL S-weighted vector -> nearest oklab | 6 | 5 | 15 | 21 | 0/12 | 0/12 | 0.32 |
| OLD shipped: power mean p=.45, x^.7 dist w=(1,3,1) | 17 | 16 | 33 | 40 | 2/12 | 4/12 | 0.57 |
| **NEW: 0.5 x power mean(p=.35) + 0.5 x HSV vector mean, x^.7 dist w=(1,3,1)** | 24 | 23 | 41 | 44 | 4/12 | 4/12 | 0.63 |

Sheet (coverage-aware top 3, updated rows): OLD 0.817 NEW 0.816 | outdated rows: OLD 0.802 NEW 0.787
