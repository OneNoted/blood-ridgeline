# Drainage conventions

## Boundaries and ties

A sample on any exterior edge or touching a missing neighbor has a route to the exterior at its measured height. Missing samples carry no flow. The priority flood assigns each measured cell the smallest possible maximum height along an eight-neighbor route to one of these open cells. Diagonal connections count even across a corner between two missing samples.

The D8 receiver is the neighbor with greatest positive drop per horizontal distance on the filled surface. Ties use east, southeast, south, southwest, west, northwest, north, northeast, in that order. A cell on an open boundary becomes an outlet only when it has no lower neighbor.

The remaining flats receive directions by a breadth-first search. All cells with a drop or an outlet enter the queue in north-first row-major order. Each claims unassigned neighbors at its own filled height in the same clockwise order as above. These links reduce the number of steps to a drain at each move. On broad plateaus the tie rule affects the dividing lines between basins.

## Quantities and identifiers

- The `direction` code is 0 for an outlet. Successive powers of two from 1 to 128 follow the clockwise order above.
- A `basin` ID is one plus the outlet's row-major index. The ID is stable only within a fixed raster frame.
- The `accumulation` count is one plus the sum of incoming counts. Multiplying by the squared cell size gives the upstream plan area.
- For `order`, a source starts at one. A receiving cell inherits the largest incoming Strahler order, increasing it by one if two or more tributaries share that maximum. Orders use the full graph before the stream threshold is applied.
- `watershed` returns one for every contributor to the chosen cell including itself, zero for all other measured cells and the usual missing marker elsewhere.

## Feature coordinates

`streams` and `trace` write a JSON FeatureCollection with a `gridReference` member. The structure uses GeoJSON geometry names with native map coordinates. Projected and local coordinates are outside the longitude and latitude convention of RFC 7946. Use software that accepts the source coordinate system. Output is bounded to 16 MiB.

Each position is [east, north, filled elevation]. The `from` and `to` fields use one-based row-major cell IDs. `order` is the upstream end's Strahler order. `firstCount` and `lastCount` give endpoint accumulations. `area` is the downstream contributing area including all other reaches that arrive at that junction. `length` is horizontal distance in map units. `drop` is the difference of endpoint elevations on the filled surface.

A channel threshold applies to the start of each directed link. An outlet that meets the threshold on its own produces no artificial line. A trace starting at an outlet consists of one Point. No features is a valid result for a high threshold.
