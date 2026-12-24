# Summits and connecting passes

```sh
ridgeline surface summits examples/knoll.asc
ridgeline surface peaks examples/knoll.asc --least 3 -o summits.asc
ridgeline island grid -o island.asc
ridgeline surface summits island.asc --least 40
```

## Definition

Use paths on measured cell centers connected through shared sides. The highest point on each connected land mass is its principal summit. To rank equal heights, the smaller row index wins, then the smaller column index. A flat connected maximum has one representative. A plateau that reaches higher terrain without descending is part of the slope.

For any other summit, lower a horizontal plane from its height until the land at or above the plane connects it to a dominant summit. The rise above this joining height is the reported prominence. Equivalently, seek a path to any higher-ranked summit whose lowest point is as high as possible. On the example knoll, the eight-unit summit reaches the nine-unit summit through a five-unit saddle. It has a rise of three.

## Fields and limits

The catalog sorts by descending height, with ties in row order. Each object has a `peak` cell, `rise`, a `saddle` cell at the joining height and a `parent` peak. Cell objects use the grid's original coordinates. The reported saddle is a witness to the join. A broad flat pass can contain many cells at that height. When multiple components meet on the same contour the parent is the highest-ranked summit after processing the entire contour.

A principal summit has null rise, saddle and parent because the observed terrain provides no higher connection. The optional minimum rise includes its endpoints and always retains principal summits. The mask uses one at a retained summit, zero at other measured cells and missing wherever the source is missing. A wholly missing survey gives an empty catalog.

These are values on the measured raster. Cropping or masking a ridge can turn a dependent peak into a principal one. A hole in a saddle can lower its apparent height. Angular coordinates are accepted because the calculation depends on connectivity and height alone. No horizontal distance or sea level is assumed.

## Computation

A descending scan activates measured cells one height at a time. A disjoint set tracks the dominant summit of each active component. Joining two components records the losing summit's connecting cell. Zero-rise joins are omitted. After each full height band the final dominant summit is recorded for all joins at that level. This avoids repeating a connectivity search for every peak.
