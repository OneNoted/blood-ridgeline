# Routes, tours and reach

## Compare routes

```sh
ridgeline travel route examples/spur.asc 0,3 8,3 -o route.json
ridgeline travel route examples/spur.asc 0,3 8,3 --distance -o shortest.json
ridgeline travel route examples/spur.asc 0,3 8,3 --grade 25 -o limited.json
```

Specify start and end cells as column, row pairs. The shortest horizontal route crosses the spur and climbs 51 units. The terrain model takes the northern pass and climbs 15. It charges horizontal distance plus four units per unit climbed, one per unit descended, and a quadratic grade penalty. `--grade` sets the maximum absolute rise as a percentage of horizontal distance. A diagonal move needs both side cells to be measured. Results describe the raster model only.

```sh
ridgeline travel route examples/spur.asc 0,3 8,3 --friction examples/cover.asc -o detour.json
ridgeline travel cost examples/spur.asc 8,3 --reverse -o inbound.asc
ridgeline travel reach examples/spur.asc 0,3 175 -o reachable.asc
ridgeline travel corridor examples/spur.asc 0,3 8,3 30 -o corridor.asc
```

An aligned friction grid provides multipliers of at least one. Zero or missing marks a barrier. Travel costs are directional. Use `--reverse` to measure the cost of reaching a destination. A corridor shows where a trip can pass within the specified extra cost.

Use a planar survey with matching horizontal and vertical units. Each measured cell represents a node at its center. Orthogonal links have length `cellsize`. Diagonal links have length `cellsize × √2` and require both orthogonal side cells to be traversable. Missing terrain cannot be crossed. The optional maximum absolute grade applies to the actual link, including the longer diagonal run.

## What a move costs

Let `d` be horizontal length, `h` the signed rise and `m` the arithmetic mean of the friction multipliers at the endpoints. With no friction raster, `m` equals one. Ridgeline minimizes the sum of these link costs.

| Mode | Cost |
| --- | --- |
| Terrain, ascending | `m × (d + 4h + 8h²/d)` |
| Terrain, level or descending | `m × (d - h + 3h²/d)` |
| `--distance` | `m × d` |

The coefficients define a comparison model. They penalize steep links in either direction and favor a gentler ascent. There is no calibration to a vehicle or person. A route uses only observations at cell centers. It has no information about conditions between samples.

A friction multiplier of one is neutral. Larger values increase the cost. Zero and missing cells act as barriers. Dimensions and cell sizes must match exactly. Lower-left coordinates must agree within one hundred-millionth of a cell. Conflicting known coordinate codes are rejected. An unlabelled ASCII layer is assumed to use the terrain coordinates.

## Searching the grid

A* uses the shortest possible combination of diagonal and straight runs on an open flat grid as a lower bound. In terrain mode it adds the linear cost of the net rise or descent to the goal. The quadratic penalties are nonnegative and traversable multipliers are at least one. Equal priorities favor the smaller north-first row-major index.

`travel cost` uses Dijkstra's algorithm to find minimum cost to every destination. A missing output means blocked or unreachable. The mask from `travel reach` uses one for included cells, zero for traversable cells outside the budget and missing for barriers. `--reverse` prices every move in the opposite direction.

`travel corridor` includes a cell when the sum of the least cost from the start to that cell and from that cell to the goal is at most the optimum plus the requested allowance. The allowance is absolute. A positive allowance may include out-and-back detours. Budget comparisons allow a relative tolerance of one part in a trillion.

## Visit several places

```sh
ridgeline travel matrix examples/spur.asc 0,0 5,1 4,3 8,6 --friction examples/cover.asc
ridgeline travel tour examples/spur.asc 0,0 5,1 4,3 8,6 --order open --friction examples/cover.asc -o tour.json
ridgeline travel tour examples/spur.asc 0,0 5,1 4,3 8,6 --order loop -o circuit.json
```

Each COLUMN,ROW pair identifies one checkpoint. Use between two and twelve distinct measured, traversable cells. The matrix runs Dijkstra's algorithm once per supplied stop, retaining one predecessor per cell and search. Null matrix entries indicate that the corresponding pair is disconnected. A tour needs all stops connected.

Use `fixed` for a prescribed sequence. Use `open` to hold the first and last stops and minimize the cost of visiting all the others. Use `loop` to choose a visit order starting and finishing at the first stop. The optimizer stores the cheapest prefix ending at each stop for every subset of intermediate stops. Each transition adds one previously unscheduled visit at the directed price in the matrix. The final addition takes the tour to the requested endpoint. Equal prices retain the first predecessor in ascending input order.

The route has a single line geometry, with one shared vertex where two legs meet. A path can revisit terrain or pass through a future stop before its scheduled visit. Each entry in `properties.visits` includes the zero-based input `stop`, its zero-based `vertex` in that path and the cumulative horizontal length, cost and ascent. The expansion count includes all matrix searches.

## When water cuts a crossing

```sh
ridgeline island grid bed -o sound.asc
ridgeline island grid cover -o land-cover.asc
ridgeline travel crossing sound.asc 51,38 112,49 --friction land-cover.asc -o saddle.json
ridgeline water dry sound.asc 112.8 -o exposed.asc
ridgeline travel route exposed.asc 51,38 112,49 --friction land-cover.asc -o remaining.json
```

Begin with the bed so water can enter from the survey boundary. The cover layer excludes the ocean from travel. The ridge between Needle Fell and East Crag disconnects at a stage of 112.9 m. The route in `saddle.json` depends on the cell at (90, 68). A different initial water source can be specified with `--from COLUMN,ROW` on `travel crossing` or `water dry`.

The first search maximizes the lowest water threshold on any route. A diagonal move depends on the dry state of both support cells, even when the path does not visit their centers. Cover barriers and grade limits apply throughout. A second search takes the cheapest available route just before that threshold. `limiting` lists every traversed cell and support cell of that particular route reached by water at the threshold. Alternative paths can have other limiting cells.

The `firstBlocked` stage is null when no water can reach a required cell of the surviving route. A crossing already disconnected on the original terrain gives a command error. The simpler `water dry` command masks the connected pool, including zero-depth contacts, and keeps untouched terrain at its original height. These are geometric comparisons on a fixed raster.
