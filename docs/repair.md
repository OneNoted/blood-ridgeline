# Restore an enclosed part of a survey

## Start with the mask

```sh
mise run run -- gaps examples/gaps.asc 5
mise run run -- gaps examples/gaps.asc 5 mask > classes.asc
mise run run -- gaps examples/gaps.asc 5 labels > labels.asc
mise run run -- gaps examples/gaps.asc 5 distance > radius.asc
```

A missing cell belongs to the same group as any missing neighbor sharing a side. Corner contacts do not join groups. The threshold is inclusive and measured in cells. The report gives counts of missing cells, groups touching the frame edge, enclosed groups and groups eligible for interpolation.

| Mask | Interpretation |
| --- | --- |
| 0 | Existing measurement |
| 1 | Enclosed gap at or below the threshold |
| 2 | Enclosed gap above the threshold |
| 3 | Gap touching the frame edge |

Labels use one plus the earliest row-major index of each gap. Distance is a step count to the nearest measurement on the four-neighbor grid. Distances are zero on measured terrain. A survey containing no measurements has no distances.

## Solve for missing heights

```sh
mise run run -- repair examples/gaps.asc 5 report
mise run run -- repair examples/gaps.asc 5 estimates > estimates.asc
mise run run -- repair examples/gaps.asc 5 > restored.asc
mise run run -- gaps restored.asc 5
```

The surface inside each selected gap is the discrete harmonic extension of its rim. Every new height should equal the average of its four neighbors. With one missing cell this is a direct average. With a cluster each unknown contributes to neighboring equations. The solver subtracts a common rim height for numerical stability and solves for the remaining variation using conjugate gradients. It holds every observation fixed. After adding back the common height it bounds each estimate by the rim extremes and checks the neighbor means again.

`maxDefect` is the largest absolute deviation from a four-neighbor mean after interpolation. It measures equation accuracy. The terrain itself may differ substantially from a smooth surface, especially near ridges, structures or an intentionally masked lake. Inspect the mask before repair and keep the original measurements alongside the estimates. Depression filling with `fill` has different semantics and changes existing heights to model drainage.

## Limits

Inventory accepts any threshold from 1 through 262,144 cells. Interpolation requires planar terrain and a threshold from 1 through 4,096. A single run can estimate up to 32,768 cells. Work is bounded by 768 iterations per gap and two million total cell updates. The command fails if the solve exceeds a work limit or a checked deviation exceeds 10⁻⁷ height units. No partial raster is returned.
