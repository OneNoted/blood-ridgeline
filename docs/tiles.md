# Join a set of survey tiles

## Check geometry

Use grids with identical cell size and consistent horizontal coordinates. Every origin must differ from the westernmost and southernmost cell edges by whole steps. Matching permits a 10⁻⁸ cell rounding tolerance plus error from the size of the map coordinates. Use [alignment](changes.md) first for different registrations.

Join two through sixteen grids. The enclosing grid has the usual limit of 4,096 cells per side. Files with conflicting known coordinate types or EPSG codes are rejected. An untagged tile assumes the same coordinates as the others. The output is ESRI ASCII Grid unless `-o` ends in `.tif` or `.tiff`, which writes a GeoTIFF and keeps the coordinate reference. ASCII output is refused for a geographic grid.

```sh
ridgeline tiles merge --by count examples/west.asc examples/east.asc examples/north.asc -o contributions.asc
ridgeline tiles merge --by first examples/west.asc examples/east.asc examples/north.asc -o priority.asc
ridgeline tiles merge --by mean examples/west.asc examples/east.asc examples/north.asc -o average.asc
```

Input order sets priority for `first` and `last`. A gap cannot overwrite a measurement, even when it has higher priority. Use `min` or `max` to take the extremes, `mean` to give equal weight to all measured samples and `strict` to fail on any unequal pair. The `count` output includes zeros both inside and outside tile footprints where no measurement exists. Other outputs leave those cells missing.

## Inspect vertical differences

```sh
ridgeline tiles seams examples/west.asc examples/east.asc examples/north.asc
ridgeline tiles merge --by level examples/west.asc examples/east.asc examples/north.asc -o leveled.asc
ridgeline change report average.asc leveled.asc
```

Files have zero-based IDs in command order. Each measured cell shared by two tiles contributes a height difference, second tile minus first. A shared cell in three tiles gives three pairs. `mean` is the average signed difference of a seam. `rawRms` measures disagreement over all pairs. Both overall RMS fields are null when there are no pairs.

Each connected group holds its first tile fixed and chooses additive corrections `add` for the rest. The fit minimizes the sum of squared differences after adjustment. Every shared sample gets equal weight. More shared samples give a seam greater influence on the fitted offsets. The small system of normal equations uses a weighted graph Laplacian with fixed rows removed from the coupling terms. Cholesky factorization gives the additive offsets. Each `correctedMean` and `residualRms` still includes the variation left by the fit.

Only one connected group can produce a leveled mosaic. Corrections apply to the whole tile, even far from any overlap. Each output cell takes the mean of the corrected observations. A correction that puts an observation outside the elevation bounds aborts the join. Keep the unadjusted grids for comparison. Sloping residuals, different sampling dates or a few extreme observations may make a constant correction misleading.
