# Route model

Use a planar survey with matching horizontal and vertical units. Each measured cell represents a node at its center. Orthogonal links have length `cellsize`. Diagonal links have length `cellsize × √2` and require both orthogonal side cells to be traversable. Missing terrain cannot be crossed. The optional maximum absolute grade applies to the actual link, including the longer diagonal run.

## Price of a move

Let `d` be horizontal length, `h` the signed rise and `m` the arithmetic mean of the friction multipliers at the endpoints. With no friction raster, `m` equals one. Ridgeline minimizes the sum of these link costs.

| Mode | Cost |
| --- | --- |
| Terrain, ascending | `m × (d + 4h + 8h²/d)` |
| Terrain, level or descending | `m × (d - h + 3h²/d)` |
| `--distance` | `m × d` |

The coefficients define a comparison model. They penalize steep links in either direction and favor a gentler ascent. There is no calibration to a vehicle or person. A route uses only observations at cell centers. It has no information about conditions between samples.

A friction multiplier of one is neutral. Larger values increase the cost. Zero and missing cells act as barriers. Dimensions and cell sizes must match exactly. Lower-left coordinates must agree within one hundred-millionth of a cell. Conflicting known coordinate codes are rejected. An unlabelled ASCII layer is assumed to use the terrain coordinates.

## Searching the grid

A* uses the shortest possible combination of diagonal and straight runs on an open flat grid as a lower bound. In terrain mode it adds the linear cost of the net rise or descent to the goal. The quadratic penalties are nonnegative and traversable multipliers are at least one. An indexed priority queue holds at most one live entry per cell. Equal priorities favor the smaller north-first row-major index.

`cost` uses Dijkstra's algorithm to find minimum cost to every destination. A missing output means blocked or unreachable. A reachable cost above the one-million raster limit stops the export. For large costs use `reach` with a budget. A reachability mask uses one for included cells, zero for traversable cells outside the budget and missing for barriers. `--reverse` prices every move in the opposite direction.

`corridor` includes a cell when the sum of the least cost from the start to that cell and from that cell to the goal is at most the optimum plus the requested allowance. The allowance is absolute. A positive allowance may include out-and-back detours. Budget comparisons allow a relative tolerance of one part in a trillion.

## Several checkpoints

```sh
mise run run -- matrix examples/spur.asc 0 0 5 1 4 3 8 6 --friction examples/cover.asc
mise run run -- tour examples/spur.asc open 0 0 5 1 4 3 8 6 --friction examples/cover.asc > tour.json
```

Each pair of column and row numbers identifies one checkpoint. Enter the travel options after the last row. Use between two and twelve distinct measured, traversable cells. The product of raster size and stop count is capped at 262,144. The matrix runs Dijkstra's algorithm once per supplied stop, retaining one predecessor per cell and search. Null matrix entries indicate that the corresponding pair is disconnected. A tour needs all stops connected.

Use `fixed` for a prescribed sequence. Use `open` to hold the first and last stops and minimize the cost of visiting all the others. Use `loop` to choose a visit order starting and finishing at the first stop. The optimizer stores the cheapest prefix ending at each stop for every subset of intermediate stops. Each transition adds one previously unscheduled visit at the directed price in the matrix. The final addition takes the tour to the requested endpoint. Equal prices retain the first predecessor in ascending input order.

The route has a single line geometry, with one shared vertex where two legs meet. A path can revisit terrain or pass through a future stop before its scheduled visit. Each entry in `properties.visits` includes the zero-based input `stop`, its zero-based `vertex` in that path and the cumulative horizontal length, cost and ascent. The expansion count includes all matrix searches.

## When water cuts a crossing

```sh
mise run run -- island bed > sound.asc
mise run run -- island cover > land-cover.asc
mise run run -- crossing sound.asc 51 38 112 49 --friction land-cover.asc > saddle.json
mise run run -- dry sound.asc 112.8 > exposed.asc
mise run run -- route exposed.asc 51 38 112 49 --friction land-cover.asc > remaining.json
```

Begin with the bed so water can enter from the survey boundary. The cover layer excludes the ocean from travel. The ridge between Needle Fell and East Crag disconnects at a stage of 112.9 m. The route in `saddle.json` depends on the cell at (90, 68). A different initial water source can be specified with `--from COLUMN ROW` on `crossing` or `dry`.

The first search maximizes the lowest water threshold on any route. A diagonal move depends on the dry state of both support cells, even when the path does not visit their centers. Cover barriers and grade limits apply throughout. A second search takes the cheapest available route just before that threshold. `limiting` lists every traversed cell and support cell of that particular route reached by water at the threshold. Alternative paths can have other limiting cells.

The `firstBlocked` stage is null when no water can reach a required cell of the surviving route. A crossing already disconnected on the original terrain gives a command error. The simpler `dry` command masks the connected pool, including zero-depth contacts, and keeps untouched terrain at its original height. These are geometric comparisons on a fixed raster.
