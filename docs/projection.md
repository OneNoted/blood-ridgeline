# SRTM tiles and geographic grids

## Read a tile

Use `geo tile FILE.hgt` to check a local uncompressed tile with a southwest-corner name such as `N00E000.hgt`. The file must contain 1,201 × 1,201 or 3,601 × 3,601 signed 16-bit big-endian postings. The minimum integer (−32,768) marks a void. Neighboring tiles share their outer posts.

`geo hgt FILE.hgt -o overview.tif` writes a 401 × 401 overview at nine arc seconds, including both borders. For full resolution add `--at COLUMN,ROW --size COLUMNS,ROWS`, up to the whole tile. Positions run from zero at the northwest post. `--stride N` selects every nth sample in each dimension. The size counts output samples. This is decimation without averaging.

Output coordinates are geographic (EPSG 4326). Exported pixel centers fall on the original posts, so nominal pixel edges extend half a spacing beyond the selected samples. Elevations retain their input vertical datum.

## From degrees to meters

An HGT sample is a height at a longitude and latitude. Longitude spacing covers a shorter distance at high latitudes. A single scale factor in meters per degree would distort slopes, directions and travel costs. Ridgeline projects the source positions onto an east-north tangent plane and resamples at equal horizontal spacing.

### A reproducible example

The example uses a synthetic angular grid near the equator. Assign its coordinate system on export because ASCII Grid does not carry an EPSG code.

```sh
ridgeline grid tiff examples/posts.asc --geographic 4326 -o source.tif
ridgeline geo origin source.tif
ridgeline geo local source.tif 0.001,0.002
ridgeline geo position source.tif 100,200
ridgeline geo metric source.tif 100 -o ground.asc
ridgeline grid info ground.asc
ridgeline travel route ground.asc 1,4 7,4 -o traverse.json
ridgeline atlas page ground.asc 10 -o atlas.html
ridgeline grid crop ground.asc 1,1 7 7 -o inner.asc
ridgeline water stages inner.asc 60 80 100
```

The 9 × 9 result has a central post at (0, 0). Its 45 valid heights exclude the outside rim and samples that need a missing source corner. `geo metric source.tif 100 --by nearest` instead chooses a single post. On exact half-cell ties it prefers east and south. Values within 10⁻⁸ source cells of a center or halfway point are snapped to limit floating-point drift.

A projected grid has an empty rim. The water commands let water in through measured cells on the edge, so crop the rim away first, as in the last two lines.

### Using a tile

1. Check a local tile with `geo tile FILE.hgt`. Its name gives the latitude and longitude of the southwest post. Columns go east and rows go south from the northwest post.
2. Run `geo hgt FILE.hgt --at 120,360 --size 201,201 -o source.tif` to extract a 201 × 201 window, or leave out both options for an overview. Add `--stride N` to skip intervening posts. The last selected column is `column + (width - 1) × stride` and rows follow the same rule.
3. Choose metric spacing appropriate to the source samples and desired output size. A 300 m step works for a nine-arc-second overview. Smaller steps do not add measurements. The output may have 4,096 cells per side, or 65,536 cells in all for an atlas page.
4. Save the original TIFF and the result of `geo origin source.tif` with the metric grid. The ASCII output uses local coordinates in meters and has no permanent projection record. Pass coordinates from the new grid to `geo position source.tif EAST,NORTH` to recover longitude and latitude.

### Geometry

The local origin is the center of the outermost source posts. Model the WGS 84 ellipsoid with semimajor axis 6,378,137 m and inverse flattening 298.257223563. NAD83, ETRS89, SWEREF99 and GDA2020 use an ellipsoid that differs by a tenth of a millimeter, so GeoTIFFs in degrees on these references are accepted too. For a longitude difference λ from the central meridian, latitude φ, axis ratio squared `k` and prime vertical radius `R`, the Cartesian coordinates in the rotated frame are

```text
R = a / sqrt(1 - (1 - k) sin² φ)
X = R cos φ cos λ
Y = R cos φ sin λ
Z = k R sin φ
```

Project the difference from the origin onto its east and north axes. To invert, intersect the line through a local plane point parallel to the origin normal with `X² + Y² + Z²/k = a²`. Use the nearer intersection. Elevation values play no role in this horizontal transformation. There is no vertical datum or unit conversion.

Source center spans may be up to six degrees per axis. The first and last posts must avoid the poles and stay between the 180° meridians. The local projection is orthographic. Distance and area scale vary with distance from the origin. Do not mix grids projected about different centers. The output envelope covers the projected sample rectangle. Centers outside that rectangle remain missing, even with nearest sampling.
