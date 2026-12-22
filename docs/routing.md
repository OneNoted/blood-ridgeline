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
