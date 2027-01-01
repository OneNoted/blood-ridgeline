# Slopes, summits and levels

## Measure slope and aspect

```sh
ridgeline surface at examples/notch.asc 2,1
ridgeline surface layer examples/notch.asc slope -o slope.asc
ridgeline surface layer examples/notch.asc aspect -o aspect.asc
```

Use planar coordinates and the same linear units for heights and cell spacing. The local fit weights a measured center by four, its orthogonal neighbors by two, and diagonal neighbors by one. It needs three noncollinear measurements including the center. Gradients are signed rises per unit east and north. Slope is in degrees above horizontal. Aspect measures the downhill bearing clockwise from north. Flat terrain has no aspect.

Other choices for `surface layer` are `tpi` (center minus neighbor mean), `ruggedness` (root mean square difference from neighbors) and `relief` (maximum minus minimum including the center). Each needs a measured center and at least one measured neighbor. Cells without enough information remain missing. Geographic GeoTIFFs require conversion to a planar grid before terrain analysis.

## Find summits and saddles

```sh
ridgeline surface summits examples/knoll.asc
ridgeline surface peaks examples/knoll.asc --least 3 -o summits.asc
ridgeline island grid -o island.asc
ridgeline surface summits island.asc --least 40
```

### What counts as a summit

Use paths on measured cell centers connected through shared sides. The highest point on each connected land mass is its principal summit. To rank equal heights, the smaller row index wins, then the smaller column index. A flat connected maximum has one representative. A plateau that reaches higher terrain without descending is part of the slope.

For any other summit, lower a horizontal plane from its height until the land at or above the plane connects it to a dominant summit. The rise above this joining height is the reported prominence. Equivalently, seek a path to any higher-ranked summit whose lowest point is as high as possible. On the example knoll, the eight-unit summit reaches the nine-unit summit through a five-unit saddle. It has a rise of three.

### Fields

The catalog sorts by descending height, with ties in row order. Each object has a `peak` cell, `rise`, a `saddle` cell at the joining height and a `parent` peak. Cell objects use the grid's original coordinates. The reported saddle is a witness to the join. A broad flat pass can contain many cells at that height. When multiple components meet on the same contour the parent is the highest-ranked summit after processing the entire contour.

A principal summit has null rise, saddle and parent because the observed terrain provides no higher connection. The optional minimum rise includes its endpoints and always retains principal summits. The mask uses one at a retained summit, zero at other measured cells and missing wherever the source is missing. A wholly missing survey gives an empty catalog.

These are values on the measured raster. Cropping or masking a ridge can turn a dependent peak into a principal one. A hole in a saddle can lower its apparent height. Angular coordinates are accepted because the calculation depends on connectivity and height alone. No horizontal distance or sea level is assumed.

### How it is found

A descending scan activates measured cells one height at a time. A disjoint set tracks the dominant summit of each active component. Joining two components records the losing summit's connecting cell. Zero-rise joins are omitted. After each full height band the final dominant summit is recorded for all joins at that level. This avoids repeating a connectivity search for every peak.

## Compare elevations

```sh
ridgeline surface levels examples/notch.asc 20 48 80
ridgeline surface bands examples/notch.asc 20 48 80 -o bands.asc
```

Supply 1 to 2048 strictly increasing reference heights. `levels` measures area below, at and above each plane. Fill and cut volumes integrate vertical differences over square cell footprints, regardless of connectivity. Unknown ground has a separate area and contributes no volume. A `bands` raster counts how many thresholds each sample reaches. At height 48 the code is two in this example.
