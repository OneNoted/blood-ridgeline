# Ridgeline

Ridgeline is a terrain workbench written in Blood. Read north-up elevation grids, map catchments, trace contours, compare routes and check lines of sight. A fictional island survey exercises the whole toolkit.

[Release notes](docs/releases.md)

## Build

Install [Blood](https://blood-lang.org), then build the program and put it on your path.

```sh
mkdir -p build
blood build -o build/ridgeline
export PATH="$PWD/build:$PATH"
ridgeline --help
```

There are no other packages to fetch. `blood test` runs the tests, and [mise.toml](mise.toml) names the longer commands.

## Open an offline atlas

```sh
mise run demo
ridgeline atlas page examples/spur.asc 5 --cover examples/cover.asc -o spur.html
```

Open `build/gannet.html` for the island or `spur.html` for the small test valley. Both files work offline in a browser with JavaScript. Choose a pair of route endpoints, follow the elevation profile, inspect slopes and trace runoff to an outlet. Export the visible map, a route, a catchment mask or the complete survey. See the [atlas tour](docs/atlas.md) for keyboard controls and worked examples.

### Orbit the terrain

Open `build/relief.html` from the same demo for a [3D island scene](docs/scene.md). Orbit with a drag, adjust light and vertical scale, inspect the original seabed or mark a point on the route profile. The scene also exports a colored glTF model or a transparent PNG.

```sh
ridgeline atlas scene examples/notch.asc 0,0 4,3 -o pass.html
ridgeline mesh glb examples/notch.asc -o pass.glb
```

### Follow the seven-stop expedition

Open `build/expedition.html` for a 6.78 km traverse of the main island. Select a checkpoint to mark the same position in the terrain and elevation profile, inspect the incoming leg or download the full route. The [scene guide](docs/scene.md#follow-an-expedition) shows how to export a custom tour.

## Survey Gannet Reach

Gannet Reach is a fictional island built from warped landforms and local height variations. All three layers cover the same 4,800 by 3,600 meters. No external map data is used.

```sh
ridgeline draw island -o gannet.svg
ridgeline island places
ridgeline island info
ridgeline island grid -o gannet.asc
ridgeline island grid cover -o cover.asc
ridgeline island grid bed --cell 60 -o seabed.asc
ridgeline travel route gannet.asc 20,59 123,65 --friction cover.asc -o crossing.json
```

Open `gannet.svg` to see the crossing from Westhaven to Beacon Quay. The route gains 283.5 meters over about 3.92 kilometers of horizontal travel. `island places` lists nine stations with their grid addresses, map coordinates and heights.

The 30-meter land grid masks the sea. `bed` retains the negative elevations offshore and `cover` assigns travel multipliers for the shore, scrub, wet ground and exposed heights. A cell size between 15 and 120 meters must divide both map dimensions exactly. Cell addresses in the examples refer to the default 30-meter survey.

Use `atlas data` to export the land, relief image, contour lines and flow graph together. [Survey interchange](docs/survey.md) describes the JSON fields and bounds.

### Print your own map

```sh
ridgeline draw sheet examples/knoll.asc 1 -o knoll.svg
ridgeline draw sheet examples/kettles.asc 2 --channels 4 -o kettles.svg
```

Supply a planar grid, a contour interval and an optional channel threshold in contributing cells. Without `--channels` the sheet has none. Each SVG embeds a shaded raster and uses vector paths for contour and drainage lines. The scale bar uses native horizontal units (`u`). A sheet has no GIS registration tags. Keep the source grid for measurements.

## Inspect a grid

```sh
ridgeline grid info examples/notch.asc
ridgeline grid cell examples/notch.asc 2,3
```

The sample grid has 20 cells. Its lowest measured point is 6 at map coordinates (450, 110). Columns increase eastward from zero. Row zero lies on the north edge. JSON `x` and `y` are cell centers and the extent fields are cell edges. A missing elevation appears as `null`. The statistics exclude missing cells and use the population standard deviation.

Input can be either an uncompressed GeoTIFF or an ESRI ASCII Grid with square cells. For ASCII grids, supply `ncols`, `nrows`, `cellsize` and either `xllcorner` and `yllcorner` or both lower-left center coordinates. Header names ignore case. Space, tab and line breaks separate values. The default `NODATA_value` is -9999. Each field fits in 64 bytes. A grid may have 4,096 cells per side, in a file of up to 256 MiB. Map coordinates may reach ±1 billion, cell sizes range from 0.00001 to one million, and valid elevations from -1 million to 1 million. No coordinate system is inferred.

### Index irregular observations

```sh
ridgeline points export examples/notch.asc -o centers.csv
ridgeline points info centers.csv
ridgeline points near examples/transects.csv 135,135 --neighbors 4 --radius 25
```

`points export` writes one row per measured cell center in north-to-south order. `points info` summarizes an unquoted CSV of planar coordinates and measured heights. An initial `x,y,z` header is optional. Sites must be distinct. Supply up to 1,048,576 observations. The index returns up to 32 neighbors inside the inclusive search radius, ordered by distance and then by zero-based file order.

### Reconstruct a surface

```sh
ridgeline points assess examples/transects.csv --neighbors 6 --radius 36
ridgeline points grid examples/transects.csv examples/knoll.asc --by idw --neighbors 6 --radius 36 -o modeled.asc
ridgeline atlas page modeled.asc 1 -o modeled.html
```

The example uses up to six neighbors within 36 units of each new center. Compare nearest, inverse-square and weighted plane estimates with [leave-one-out validation](docs/points.md), and check sampling distances before interpreting a model.

## Sample and rescale

```sh
ridgeline grid sample examples/notch.asc 440,150
ridgeline grid sample examples/notch.asc 440,150 --by nearest
ridgeline grid crop examples/notch.asc 1,1 2 2 -o pass.asc
ridgeline grid refine pass.asc 3 -o fine.asc
ridgeline grid coarsen pass.asc 2 -o mean.asc
ridgeline grid ascii examples/notch.asc -o normalized.asc
```

The default bilinear sample at (440, 150) is 56.5. A missing neighbor with positive weight makes the result null. Values extend from the first and last centers out to the map edges. Nearest sampling on a boundary favors the eastern or southern cell.

Crops take a starting column, row, width and height. Refinement divides the cell size by the given integer and uses bilinear interpolation at new centers. Coarsening averages measured heights within each block. Its factor must divide both dimensions. Output grids use lower-left corner registration and `-9999999` for gaps, leaving `-9999` available as a measured value.

### Align two surveys

```sh
ridgeline grid align examples/knoll.asc examples/resurvey.asc --by area --least 1 -o baseline.asc
ridgeline grid align examples/resurvey.asc examples/knoll.asc --by coverage -o coverage.asc
```

The template supplies only the output frame. Choose `--by nearest` for codes or `linear` for a continuous surface at target centers. Use `area` to average heights weighted by the shared area of source and target cells. An optional minimum measured fraction filters partial footprints. With the default of zero, any positive measured overlap qualifies. `coverage` gives the measured fraction from zero to one. All four methods require common planar coordinates.

### Join neighboring tiles

```sh
ridgeline tiles merge --by count examples/west.asc examples/east.asc examples/north.asc -o overlap.asc
ridgeline tiles merge --by mean examples/west.asc examples/east.asc examples/north.asc -o merged.asc
```

Combine two to sixteen grids on the same cell lattice. Missing values never replace measurements. Pick `first`, `last`, `min`, `max` or `mean` for overlapping observations. `strict` rejects any disagreement and `count` records the number of measurements at each address, including zero in gaps. Each output spans the full rectangular union.

### Check vertical seams

```sh
ridgeline tiles seams examples/west.asc examples/east.asc examples/north.asc
ridgeline tiles merge --by level examples/west.asc examples/east.asc examples/north.asc -o leveled.asc
```

The three examples share fourteen pairs of measurements. Fixing the first tile and adjusting the others reduces the RMS difference from 3.21 to 0.34 height units. See the [tile guide](docs/mosaic.md) for limits and assumptions.

### Measure changes

```sh
ridgeline change report baseline.asc examples/resurvey.asc --deadband 0.5
ridgeline change grid baseline.asc examples/resurvey.asc --deadband 0.5 -o residuals.asc
ridgeline change picture baseline.asc examples/resurvey.asc 3 --deadband 0.5 -o changes.png
```

The repeat survey has 24 paired measurements. A half-unit deadband leaves 11 stable cells. The signed gain totals about 670 cubic units. See [repeated surveys](docs/changes.md) for alignment, uncertainty and cut-and-fill volumes.

## Measure terrain

```sh
ridgeline surface at examples/notch.asc 2,1
ridgeline surface layer examples/notch.asc slope -o slope.asc
ridgeline surface layer examples/notch.asc aspect -o aspect.asc
```

Use planar coordinates and the same linear units for heights and cell spacing. The local fit weights a measured center by four, its orthogonal neighbors by two, and diagonal neighbors by one. It needs three noncollinear measurements including the center. Gradients are signed rises per unit east and north. Slope is in degrees above horizontal. Aspect measures the downhill bearing clockwise from north. Flat terrain has no aspect.

Other choices for `surface layer` are `tpi` (center minus neighbor mean), `ruggedness` (root mean square difference from neighbors) and `relief` (maximum minus minimum including the center). Each needs a measured center and at least one measured neighbor. Cells without enough information remain missing. Geographic GeoTIFFs require conversion to a planar grid before terrain analysis.

### Find summits and saddles

```sh
ridgeline surface summits examples/knoll.asc
ridgeline surface peaks examples/knoll.asc --least 3 -o peaks.asc
```

A peak's rise is the drop to its highest connection with a dominant summit. Each disconnected land mass keeps one principal peak with unknown rise. See [summits and connecting passes](docs/prominence.md) for equal heights, flat passes and missing data.

## Compare elevations

```sh
ridgeline surface levels examples/notch.asc 20 48 80
ridgeline surface bands examples/notch.asc 20 48 80 -o bands.asc
```

Supply 1 to 256 strictly increasing reference heights. `levels` measures area below, at and above each plane. Fill and cut volumes integrate vertical differences over square cell footprints, regardless of connectivity. Unknown ground has a separate area and contributes no volume. A `bands` raster counts how many thresholds each sample reaches. At height 48 the code is two in this example.

## Separate contiguous patches

```sh
ridgeline region label examples/knoll.asc --from 6 --below 10 -o labels.asc
ridgeline region sieve examples/knoll.asc 2 --from 6 --below 10 -o tall.asc
```

Both commands select the lower elevation bound and exclude the upper bound. Omit the pair to use all measured cells. Only neighbors sharing a side connect. Each patch label is one plus the row-major index of its first cell. Labels are zero outside the selection and missing in gaps. `sieve` retains original heights of selected patches meeting the minimum size and masks everything else. The example keeps the two adjacent high cells and drops two isolated peaks.

### Inspect missing cells

```sh
ridgeline region gaps examples/gaps.asc 5
ridgeline region gaps examples/gaps.asc 5 --show mask -o gaps.asc
ridgeline region gaps examples/gaps.asc 5 --show distance -o steps.asc
```

Gaps connect through shared edges. A `mask` marks measured cells as zero, enclosed groups of up to five cells as one, larger enclosed groups as two and all groups touching the frame edge as three. `labels` gives each gap a one-based ID. `distance` counts the fewest horizontal and vertical steps to any measured cell, or stays missing when there are no observations.

### Estimate heights in enclosed gaps

```sh
ridgeline region repair examples/gaps.asc 5 --show report
ridgeline region repair examples/gaps.asc 5 --show estimates -o estimates.asc
ridgeline region repair examples/gaps.asc 5 -o restored.asc
```

The four eligible cells in the example are estimated from their measured rims. The [repair guide](docs/repair.md) explains the discrete harmonic model, accuracy checks and reasons to preserve the original mask.

### Export patch boundaries

```sh
ridgeline region outline examples/lagoon.asc --from 1 --below 10 -o lagoon.json
ridgeline flow catchment examples/kettles.asc 5,1 -o drainage-area.json
```

`region outline` traces cell edges for the same selection as `region label`. `flow catchment` traces every contributing cell of a specified pour point. Since D8 flow includes diagonal links a catchment can occupy more than one polygon. Each feature carries the same one-based `target` index in that case.

Each Polygon uses a closed counterclockwise outer ring followed by clockwise holes. Vertices are horizontal map coordinates. Properties include patch ID, cell and hole counts, the centroid of the selected cell centers, minimum, maximum and mean heights. Area and perimeter include the effect of holes and are null on angular grids. The centroid can fall in a hole. Export up to 16,384 polygons and 16 MiB at a time.

## Map connected water

```sh
ridgeline water spill examples/lock.asc -o thresholds.asc
ridgeline water pool examples/lock.asc 5 -o pool.asc
ridgeline water shore examples/lock.asc 4 --from 3,1 -o shoreline.json
```

Water reaches a cell at the lowest stage that connects it by a path of edge-sharing cells. Only measured cells participate. By default every measured exterior cell is a potential inlet. `--from COLUMN,ROW` limits flooding to a single source. Gaps block the path and diagonal contacts cannot transmit water. The terrain is static.

`spill` gives the first connecting stage. `pool` keeps depths on connected cells, including zero on the shoreline, and masks dry cells. `shore` outlines those cells as polygons and reports the original heights. The lock fixture's inner bowl connects from the west when the stage reaches five. From the bowl itself, stage four covers just that cell.

### Measure static storage

```sh
ridgeline water stages examples/lock.asc 0 2 4 5 6
ridgeline water capacity examples/lock.asc 40
ridgeline water capacity examples/lock.asc 49
```

`stages` accepts up to 256 increasing heights. It reports connected cells and area, storage volume, maximum depth and the count of measured cells at or below the stage that remain isolated. `reachable` counts all cells that could connect at some stage.

`capacity` takes a positive target volume. Between events the volume grows in proportion to the connected area. A result can be `interpolated` between events, a `threshold` hit or a `jump` when a new low area connects. The lock has a limiting volume of 32 just before stage five and holds 48 at that stage. A request for 40 returns the jump. A request for 49 returns stage 5.0625. Threshold volumes within a relative tolerance of 4 × 10⁻¹⁵ count as equal. An unresolvable interpolation or result above the supported stage range is rejected.

All water commands except `fill` accept `--from COLUMN,ROW`. Stages describe equilibrium with an unlimited source. They give no estimate of timing or flood risk.

## Fill closed depressions

```sh
ridgeline water fill examples/kettles.asc
ridgeline water fill examples/kettles.asc --show height -o filled.asc
ridgeline water fill examples/kettles.asc --show depth -o depth.asc
```

Each cell rises just enough to reach an open boundary over one of its eight neighbors. The grid edges and measured cells touching missing data are open. The example has two depressions that spill at heights 4 and 7. Twelve cells rise by a combined volume of 168 cubic units. This represents static storage under the boundary assumptions. It does not estimate rainfall, runoff rates or actual flooding.

## Trace a watershed

```sh
ridgeline flow report examples/kettles.asc
ridgeline flow layer examples/kettles.asc accumulation -o upstream.asc
ridgeline flow watershed examples/kettles.asc 2,1 -o catchment.asc
```

Flow follows the steepest drop on the filled surface, with orthogonal and diagonal distances distinguished. Flats take the fewest eight-neighbor steps to a descending cell or an open boundary. `accumulation` includes the cell itself. The example watershed at (2, 1) contains 17 cells, including the target, out of 35 measured cells.

Other choices for `flow layer` are `direction` (1 east, 2 southeast, 4 south and successive powers of two clockwise, with 0 for an outlet), `basin` (one plus the outlet’s row-major index) and `order` (Strahler order for the full graph). Missing cells stay missing.

### Export channel lines

```sh
ridgeline flow trace examples/kettles.asc 5,1 -o path.json
ridgeline flow streams examples/kettles.asc 10 -o streams.json
```

`trace` follows any measured cell to its outlet. Starting at the outlet returns a Point. `streams` includes links with at least the requested contributors at their upstream end. It splits LineStrings at junctions and changes of Strahler order. [Drainage conventions](docs/drainage.md) covers tie breaking and feature properties.

## Inspect a cross section

```sh
ridgeline sight profile examples/knoll.asc 2,2 4,4
ridgeline sight profile examples/spur.asc 3,6 6,6
```

Each profile joins two cell centers in a straight line. The JSON reports horizontal distances, map positions and interpolated heights at patch boundaries, midpoints and interior crests or troughs. On a bilinear surface each patch can introduce a quadratic height variation along this line. Patches with missing data leave a gap. Ascent and descent exclude those gaps and `unknown` gives their total length.

### Check visibility

```sh
ridgeline sight line examples/spur.asc 0,3 8,3 --eye 2 --target 2
ridgeline sight viewshed examples/knoll.asc 2,2 --eye 1.7 --target 0 --radius 35 -o visible.asc
```

The offsets above ground are the observer height and target height. The straight line across the spur is blocked by 51 units at its midpoint. Raising the target by 102 units makes it tangent to the ridge. The solver checks each quadratic section for its minimum clearance and the largest target correction required along the line. Tangencies count as visible, allowing a tolerance of 10⁻¹² times the larger absolute endpoint height or one unit, whichever is larger.

A known obstruction returns false even with a gap elsewhere. An unresolved sight line returns null. `viewshed` uses one for visible, zero for blocked, and missing for unknown or excluded targets. Its optional radius is in map units. Planar geometry excludes curvature, refraction and any obstacles absent from the input.

### Count sight lines from several positions

```sh
ridgeline sight coverage examples/spur.asc examples/lookouts.csv --target 1 --radius 95 -o visible-count.asc
ridgeline sight coverage examples/spur.asc examples/lookouts.csv --target 1 --radius 95 --count possible -o upper-count.asc
```

Each XYZ row supplies a cell center and an eye height above the measured ground. With a target one unit above ground, these examples count the confirmed links within 95 map units and then include unresolved links for an upper bound. Missing targets stay missing. A measured target out of reach has count zero.

### Choose a group of lookouts

```sh
ridgeline sight plan examples/spur.asc examples/lookouts.csv 4 --target 1 --radius 95
ridgeline sight plan examples/spur.asc examples/lookouts.csv 3 --target 1 --radius 95 --twice --weights examples/demand.asc --map -o lookouts.asc
```

Four of the eight candidates can see every measured target in the example. With a two-link requirement and unequal target weights the best group changes. See [planning observation sites](docs/coverage.md) for the exact selection rule.

### Trace a skyline

```sh
ridgeline sight horizon examples/spur.asc 0,3 90 --eye 2
ridgeline sight skyline examples/knoll.asc 3,3 --eye 1.7 --bearings 72 -o skyline.json
ridgeline sun shadow examples/knoll.asc 315 15 -o direct.asc
```

At two units above the western edge of the spur, the eastern skyline rises 31.49° above the horizontal. Bearings turn clockwise from north. A horizon follows a bilinear surface to the edge of measured centers or an optional maximum range. The shadow grid reports one for direct light, zero for an obstruction and a gap where unknown terrain prevents a decision.

### Chart direct sunlight

```sh
ridgeline sun day examples/knoll.asc 3,3 --eye 1.7 --latitude 55 --declination 0
ridgeline sun chart examples/knoll.asc 3,3 --eye 1.7 --latitude 55 --declination 0 -o sunlight.svg
```

Supply latitude and solar declination explicitly. The [sky guide](docs/sky.md) explains the polar diagram, terrain shadows, incomplete observations and the assumptions behind the local solar day.

### Find the last dry crossing

```sh
ridgeline water dry examples/lock.asc 4 -o exposed.asc
ridgeline travel crossing examples/lock.asc 3,1 4,1
```

`dry` preserves the heights of cells outside a connected pool. `crossing` reports the first water stage that disconnects a pair of cells and the cheapest crossing just before that stage. Try **Water → Water level** in the [offline atlas](docs/atlas.md) to compare the ridge crossing at 112.8 and 112.9 meters. See [route costs and closure](docs/routing.md#when-water-cuts-a-crossing).

## Compare checkpoint costs

```sh
ridgeline travel matrix examples/spur.asc 0,0 5,1 4,3 8,6 --friction examples/cover.asc
```

Enter two to twelve distinct column and row pairs before the travel options. The result gives stops in input order. Each row of `costs` holds minimum costs from one stop to every other, with null for unreachable pairs. Every stop costs one search over the whole grid.

### Visit every checkpoint

```sh
ridgeline travel tour examples/spur.asc 0,0 5,1 4,3 8,6 --order open --friction examples/cover.asc -o trip.json
ridgeline travel tour examples/spur.asc 0,0 5,1 4,3 8,6 --order loop -o circuit.json
```

`open` fixes both endpoints and chooses the cheapest order for the middle visits. `loop` returns to the first stop. `fixed` follows the supplied order. The route includes each scheduled stop's input index, path vertex, cumulative cost, distance and ascent.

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

An aligned friction grid provides multipliers of at least one. Zero or missing marks a barrier. Travel costs are directional. Use `--reverse` to measure the cost of reaching a destination. A corridor shows where a trip can pass within the specified extra cost. See the [route model](docs/routing.md) for formulas and limits.

## Trace contour lines

```sh
ridgeline contour at examples/knoll.asc 2.5 5.5 8.5 -o lines.json
ridgeline contour every examples/knoll.asc 2 -o regular.json
ridgeline contour segments examples/knoll.asc 2.5 5.5 8.5 -o crossings.json
```

`contour at` takes increasing heights and `contour every` selects multiples of a positive step from zero. The result is a FeatureCollection of connected lines in native coordinates, with planar lengths and areas for closed rings. Paths end at branches. Each closed ring repeats the first position. An interval can have up to six decimal places. Limit a request to 256 levels.

`contour segments` writes one two-point line per local crossing. Lines connect interpolated positions between sample centers. Squares with missing corners are skipped. At a saddle the bilinear surface determines connectivity, with the northwest and southeast corners connected on a tie. A sample exactly at the level is on the high side. Shared flat ridge segments appear only once.

## Build a terrain surface

```sh
ridgeline mesh info examples/notch.asc
ridgeline mesh obj examples/notch.asc -o notch.obj
ridgeline mesh obj examples/notch.asc --local -o small.obj
```

The surface joins measured cell centers. The notch has 23 triangles, a plan area of 4,600 and a sloping area of about 7,508 square units. A local Wavefront export subtracts the southwest center coordinate from each horizontal position, preserving elevations. `mesh info` reports the translation as `origin`.

### Close a relief model

```sh
ridgeline mesh solid examples/knoll.asc -2 --stretch 1.5
ridgeline mesh stl examples/knoll.asc -2 --stretch 1.5 -o knoll.stl
```

The binary solid extends each triangle down to the chosen base. Here the floor lies two units below the zero datum and vertical distances are multiplied by 1.5. See [terrain meshes](docs/mesh.md) for holes, disconnected parts, point contacts and coordinate precision.

## Render relief

```sh
ridgeline draw shade examples/notch.asc --azimuth 315 --altitude 45 -o notch.pgm
ridgeline draw ppm examples/notch.asc --low 0 --high 100 -o notch.ppm
ridgeline draw relief examples/notch.asc --low 0 --high 100 -o notch.png
```

Both binary Netpbm images use one pixel per cell with north at the top. `shade` takes a compass azimuth and altitude above the horizon, defaulting to 315° and 45°. Gray value zero marks an unknown gradient. A fully shaded surface has value one. Illumination is local, so a distant ridge will not cast a shadow.

`draw ppm` interpolates between forest, grass, moor, stone and snow colors with northwest illumination. The optional lower and upper heights hold the color scale fixed across images. By default it spans the measured minimum and maximum. Missing samples appear black. `draw relief` writes the same colors as a PNG with transparent gaps for overlays, one RGBA pixel per grid cell. The PNG has no map registration tags.

## Read SRTM HGT tiles

Use `geo tile FILE.hgt` to check a local uncompressed tile with a southwest-corner name such as `N00E000.hgt`. The file must contain 1,201 × 1,201 or 3,601 × 3,601 signed 16-bit big-endian postings. The minimum integer (−32,768) marks a void. Neighboring tiles share their outer posts.

`geo hgt FILE.hgt -o overview.tif` writes a 401 × 401 overview at nine arc seconds, including both borders. For full resolution add `--at COLUMN,ROW --size COLUMNS,ROWS`, up to the whole tile. Positions run from zero at the northwest post. `--stride N` selects every nth sample in each dimension. The size counts output samples. This is decimation without averaging.

Output coordinates are geographic (EPSG 4326). Exported pixel centers fall on the original posts, so nominal pixel edges extend half a spacing beyond the selected samples. Elevations retain their input vertical datum.

### Project geographic data

```sh
ridgeline grid tiff examples/posts.asc --geographic 4326 -o posts.tif
ridgeline geo origin posts.tif
ridgeline geo metric posts.tif 100 -o metric.asc
ridgeline geo position posts.tif 100,200
```

The [projection guide](docs/projection.md) shows how a geographic GeoTIFF becomes a local east-north grid with square cells in meters. The projection uses a tangent plane at the midpoint of the outer posts. Its origin changes with the source extent. Preserve the source TIFF and use `geo local` or `geo position` for point conversions.

## Exchange GeoTIFFs

```sh
ridgeline grid tiff examples/notch.asc -o notch.tif
ridgeline grid layout notch.tif
ridgeline grid info notch.tif
ridgeline grid ascii notch.tif -o heights.asc
```

The writer emits little-endian Float64 strips, explicit missing data and area registration. Optional `--projected CODE` or `--geographic CODE` arguments assign a known EPSG code to existing coordinates without transforming them. Existing codes survive a TIFF round trip. Conflicting assignments fail.

Every grid command accepts single-band uncompressed GeoTIFF by file signature. Ridgeline reads 8-, 16- and 32-bit integer samples, signed or unsigned, and 32- or 64-bit floats. A GDAL_NODATA tag can declare a numeric marker or floating-point NaN. Only finite heights count as measurements. The default ASCII missing marker does not apply to TIFF files.

The reader expects a positive square ModelPixelScale and one ModelTiepoint. It accounts for PixelIsPoint registration and reports the projected or geographic EPSG code when present. Matrix transforms, rotated rasters, vertical offsets and scale factors require prior normalization. ASCII exports preserve spacing and location but discard CRS metadata. For an unregistered TIFF, `grid place FILE.tif WEST,SOUTH CELL` writes an ASCII grid at the given lower-left corner.

### Check the layout

Use `grid layout FILE.tif` to inspect byte order, sample encoding, strip dimensions and the presence of map tags before interpreting elevations. It validates one classic, single-band, uncompressed image with a top-left origin and disjoint strip and metadata ranges. The diagnostic also works on rasters without coordinates.

Use `mise run oracle` to open exported files with libtiff, ImageMagick, libxml2 and librsvg. `mise run test-page` compares the scripts of the offline pages with the program and then uses every page in a headless Chromium. It needs Node.
