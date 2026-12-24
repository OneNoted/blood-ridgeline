# Patches, gaps and repairs

## Label contiguous patches

```sh
ridgeline region label examples/knoll.asc --from 6 --below 10 -o labels.asc
ridgeline region sieve examples/knoll.asc 2 --from 6 --below 10 -o tall.asc
```

Both commands select the lower elevation bound and exclude the upper bound. Omit the pair to use all measured cells. Only neighbors sharing a side connect. Each patch label is one plus the row-major index of its first cell. Labels are zero outside the selection and missing in gaps. `sieve` retains original heights of selected patches meeting the minimum size and masks everything else. The example keeps the two adjacent high cells and drops two isolated peaks.

## Outline patches as polygons

```sh
ridgeline region outline examples/lagoon.asc --from 1 --below 10 -o lagoon.json
ridgeline flow catchment examples/kettles.asc 5,1 -o drainage-area.json
```

`region outline` traces cell edges for the same selection as `region label`. `flow catchment` traces every contributing cell of a specified pour point. Since D8 flow includes diagonal links a catchment can occupy more than one polygon. Each feature carries the same one-based `target` index in that case.

Each Polygon uses a closed counterclockwise outer ring followed by clockwise holes. Vertices are horizontal map coordinates. Properties include patch ID, cell and hole counts, the centroid of the selected cell centers, minimum, maximum and mean heights. Area and perimeter include the effect of holes and are null on angular grids. The centroid can fall in a hole.

## Inspect and repair missing cells

### Start with the mask

```sh
ridgeline region gaps examples/gaps.asc 5
ridgeline region gaps examples/gaps.asc 5 --show mask -o classes.asc
ridgeline region gaps examples/gaps.asc 5 --show labels -o labels.asc
ridgeline region gaps examples/gaps.asc 5 --show distance -o radius.asc
```

A missing cell belongs to the same group as any missing neighbor sharing a side. Corner contacts do not join groups. The threshold is inclusive and measured in cells. The report gives counts of missing cells, groups touching the frame edge, enclosed groups and groups eligible for interpolation.

| Mask | Interpretation |
| --- | --- |
| 0 | Existing measurement |
| 1 | Enclosed gap at or below the threshold |
| 2 | Enclosed gap above the threshold |
| 3 | Gap touching the frame edge |

Labels use one plus the earliest row-major index of each gap. Distance is a step count to the nearest measurement on the four-neighbor grid. Distances are zero on measured terrain. A survey containing no measurements has no distances.

### Solve for missing heights

```sh
ridgeline region repair examples/gaps.asc 5 --show report
ridgeline region repair examples/gaps.asc 5 --show estimates -o estimates.asc
ridgeline region repair examples/gaps.asc 5 -o restored.asc
ridgeline region gaps restored.asc 5
```

The surface inside each selected gap is the discrete harmonic extension of its rim. Every new height should equal the average of its four neighbors. With one missing cell this is a direct average. With a cluster each unknown contributes to neighboring equations. The solver subtracts a common rim height for numerical stability and solves for the remaining variation using conjugate gradients. It holds every observation fixed. After adding back the common height it bounds each estimate by the rim extremes and checks the neighbor means again.

`maxDefect` is the largest absolute deviation from a four-neighbor mean after interpolation. It measures equation accuracy. The terrain itself may differ substantially from a smooth surface, especially near ridges, structures or an intentionally masked lake. Inspect the mask before repair and keep the original measurements alongside the estimates. Depression filling with `water fill` has different semantics and changes existing heights to model drainage.

### Limits

Inventory accepts any positive threshold. Interpolation requires planar terrain and a threshold from 1 through 4,096. Work is bounded by 768 iterations per gap. The command fails if the solve exceeds that limit or a checked deviation exceeds 10⁻⁷ height units. No partial raster is returned.
