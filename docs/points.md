# Terrain from irregular observations

## Inspect the stations

```sh
ridgeline points info examples/transects.csv
ridgeline points near examples/transects.csv 135,135 --neighbors 4 --radius 25
```

The 20 example sites lie along four rough traverses with one extra measurement in the hollow. At (135, 135) the observation numbered 19 sits exactly at the query. The next closest lies just over nine units away. Distances use the supplied planar coordinates. The index is a balanced k-d tree. Each branch splits through a median on the longer axis and stores its extent to prune searches. Equal distances favor the earlier input site, even when it lies across a split.

A reading has an east coordinate, a north coordinate and a measured height, in that order. Use unquoted comma-separated decimal numbers with an optional first line `x,y,z` in any case. Blank lines and outer whitespace are allowed. Every coordinate must be finite and within ±1 billion, every height within ±1 million. The parser accepts up to 1,048,576 distinct positions and 256 bytes per line in a 256 MiB UTF-8 file. Duplicate positions are errors even with equal heights. IDs start at zero and count observations alone. Remove all missing samples before import. A numeric `-9999` is a real measurement here.

To make such a file, run `points export GRID`. It emits all measured cell centers in row order. The export contains no projection definition. Use points, template and radius in the same planar units.

## Evaluate the sampling plan

```sh
ridgeline points assess examples/transects.csv --neighbors 6 --radius 36
ridgeline points holdouts examples/transects.csv --neighbors 6 --radius 36 -o checks.csv
```

K limits the number of selected neighbors to 1 through 32. The radius is inclusive and ranges from 0 to 3 billion map units. Each prediction here excludes the observation being checked. The search replaces it with the next eligible neighbor where possible. Each estimator reports its own predicted and unknown counts. The residual is prediction minus observation. `bias` is the mean residual, `mae` the mean absolute value, `rmse` the square root of the mean square and `mad` the unscaled median absolute deviation from the median. `maxAbs` is the largest miss. The CSV puts predictions alongside the original heights and leaves unavailable values empty.

Compare coverage as well as errors. A method that only works inside well-sampled areas can look unusually accurate. Nearby observations can share a bias. For a stronger independent check, reserve entire traverses and assess the resulting grid against separate measurements.

## Create a model and its support layers

```sh
ridgeline points grid examples/transects.csv examples/knoll.asc --by idw --neighbors 6 --radius 36 -o ground.asc
ridgeline points grid examples/transects.csv examples/knoll.asc --by distance --neighbors 6 --radius 36 -o nearest.asc
ridgeline points grid examples/transects.csv examples/knoll.asc --by count --neighbors 6 --radius 36 -o neighbors.asc
ridgeline atlas page ground.asc 1 -o transects.html
```

The template supplies its extent, dimensions and spacing. Estimates ignore its mask and values. All height methods return the observed value at an exact match.

| Output | Meaning elsewhere |
| --- | --- |
| `nearest` | Height of the closest reading |
| `idw` | Weighted mean with weights proportional to inverse squared distance |
| `plane` | Height on a local least-squares plane with the same weights |
| `distance` | Distance to the closest selected observation |
| `count` | Number of selected observations, capped at K |

A plane needs three or more sites with two-dimensional spread. It uses offsets from the nearest site, normalized by the farthest distance. The determinant of the weighted horizontal covariance must exceed one trillionth of its squared trace. Ill-conditioned fits and predictions outside the supported elevation range give gaps. A plane can extrapolate beyond its observations, especially near an edge. With no neighbors only the count layer has a value, zero.

A single interpolation or assessment has a budget of two million site visits. Reduce the template, K or radius if a dense survey reaches the limit.
