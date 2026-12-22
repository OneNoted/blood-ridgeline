# Repeated surveys

A terrain difference measures what remains after two surveys have been placed on the same grid. Registration offsets, changed instruments, interpolation across steep steps or a different vertical datum can all contribute to this residual.

## Put both on the same frame

```sh
mise run run -- align examples/knoll.asc examples/resurvey.asc area 1 > old.asc
mise run run -- align examples/knoll.asc examples/resurvey.asc coverage > overlap.asc
mise run run -- info overlap.asc
```

The first grid has 10-unit cells. The repeat observation uses 12-unit cells and an origin shifted by five units on both axes. Both grids have the same midpoint. The template supplies dimensions, cell size and origin. Template gaps have no effect during alignment. The result uses corner registration and an ASCII missing marker.

- `nearest` takes the value under the new center, including gaps. Internal ties favor east and south. Exact outside edges belong to the outermost cell.
- `linear` samples at the new center with bilinear weights. The edge strip beyond the final row or column of centers keeps that row or column's values. A required missing sample makes the result unknown. Centers beyond the survey extent yield gaps.
- `area` treats each original cell as a square of constant elevation. Each measured cell contributes the product of its east and north overlap lengths. The result divides the weighted sum by the total measured overlap. Supply a minimum fraction between zero and one to suppress sparsely observed estimates. Comparisons tolerate relative rounding of one part in a trillion at a threshold. A zero denominator always gives a gap.
- `coverage` divides that same measured area by the full target footprint. Empty footprints report zero. If fractions are partial, weight height by coverage to conserve the source integral over the survey intersection.

All methods operate in a single plane. Conflicting reference codes or geographic coordinates on tagged rasters fail. Untagged data is assumed to share the other grid's coordinate system. ASCII output has no projection tag. Check the original references before conversion.

## Classify the differences

```sh
mise run run -- change old.asc examples/resurvey.asc 0.5
mise run run -- delta old.asc examples/resurvey.asc 0.5 > detected.asc
mise run run -- change-png old.asc examples/resurvey.asc 3 0.5 > changes.png
```

`change` requires equal dimensions and cell sizes, with at most a hundred-millionth of a cell between origins. `paired` counts measured cells on both dates. `beforeOnly`, `afterOnly` and `neither` account for every other cell. Rows run from north to south. Errors use the raw difference of after minus before.

| Field in `errors` | Quantity |
| --- | --- |
| `min`, `max` | First row-major cell attaining that signed extreme, with `z` equal to the difference |
| `mean`, `mae` | Mean signed and mean absolute residual |
| `rmse` | Root mean square residual |
| `median`, `mad` | Median and median absolute deviation from it, unscaled |

If there are no pairs, `errors` is null. A nonnegative deadband, default zero, marks differences of that magnitude or smaller as stable. Larger positive and negative differences contribute their full absolute magnitudes to fill and cut. Each volume sums height times cell area. Net volume is signed, positive for a net gain. All units must be compatible.

`delta` includes a zero at every stable cell and a gap where either height is missing. A residual may reach ±2 million even though input elevations are limited to ±1 million. Keep that input bound in mind when reading a difference as a new DEM. `change-png` maps stability to ivory, cuts to red and fills to blue. Its positive limit exceeds the deadband. Magnitudes at or above the limit share the same end color. Unpaired cells are transparent.
