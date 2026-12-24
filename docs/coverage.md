# Planning observation sites

## Place candidates

Use the [XYZ format](points.md) with one change in meaning. The last column is eye height **above the local ground**. Each pair of horizontal coordinates must match the center of a distinct measured cell. The match tolerates 10⁻⁸ cell in addition to rounding at the supplied map origin. Site IDs are the zero-based order of the observations in the file.

```sh
ridgeline sight coverage examples/spur.asc examples/lookouts.csv --target 1 --radius 95 -o links.asc
ridgeline sight coverage examples/spur.asc examples/lookouts.csv --target 1 --radius 95 --count possible -o upper.asc
```

These queries set a target height of one unit above each measured cell and a horizontal radius of 95 units around each site. A target exactly at the radius qualifies. The source cell is visible to itself even at radius zero.

The first raster counts confirmed links to each target. The second includes links interrupted by missing data unless a known obstruction already rules them out. Measured targets beyond every candidate radius have a count of zero in both rasters. Unmeasured targets have no count. Each link uses the [continuous visibility rules](../README.md#check-visibility) and the request has a shared budget of 500,000 row and column steps.

## Select a set

```sh
ridgeline sight plan examples/spur.asc examples/lookouts.csv 4 --target 1 --radius 95
ridgeline sight plan examples/spur.asc examples/lookouts.csv 3 --target 1 --radius 95 --twice --weights examples/demand.asc
ridgeline sight plan examples/spur.asc examples/lookouts.csv 3 --target 1 --radius 95 --twice --weights examples/demand.asc --map -o chosen.asc
```

Choose from one through 16 candidates. The last positional number is the maximum number to select. `choices` lists the optimum for each exact size, beginning at one. `candidates` resolves the IDs to map positions. A set can lose sites as well as gain them when the budget increases.

The default demand is one for each measured target. `--weights` accepts an aligned grid of whole numbers from zero to one million, with gaps worth zero. Missing terrain always gets zero demand. The score counts each target at most once regardless of how many links it has. With `--twice` a target needs two links to count.

Selections maximize confirmed demand. Ties maximize possible demand, including uncertain links. Further ties prefer the smaller integer bit mask, where site zero is the low bit. `possible` is an upper bound for that choice. Several uncertain links can cross the same unmeasured area and their actual visibility is unknown. `--map` writes the number of confirmed links for the final choice, including counts on zero-weight cells.

## How the search works

Each target has one mask of its confirmed observers and one mask of its possible observers. Demand is grouped by mask. A subset sum transform then supplies the total demand whose observers are all contained in any given mask.

For a proposed selection, targets outside its reach are exactly those with observer sets inside the complement. To find the demand seen by exactly one selected site, add that site back to the complement, take the difference in totals, then repeat for each selected site. The differences cover disjoint groups. Subtracting these and the unseen demand yields the double-coverage score. This checks every selection exactly while tracing each candidate-to-target profile only once.
