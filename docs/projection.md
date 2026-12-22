# From geographic postings to a local map

An HGT sample is a height at a longitude and latitude. Longitude spacing covers a shorter distance at high latitudes. A single scale factor in meters per degree would distort slopes, directions and travel costs. Ridgeline projects the source positions onto an east-north tangent plane and resamples at equal horizontal spacing.

## A reproducible example

The example uses a synthetic angular grid near the equator. Assign its coordinate system on export because ASCII Grid does not carry an EPSG code.

```sh
mise run run -- tiff examples/posts.asc geographic 4326 > source.tif
mise run run -- local source.tif
mise run run -- local source.tif 0.001 0.002
mise run run -- geographic source.tif 100 200
mise run run -- metric source.tif 100 > ground.asc
mise run run -- info ground.asc
mise run run -- route ground.asc 1 4 7 4 > traverse.json
mise run run -- view ground.asc 10 > atlas.html
```

The 9 × 9 result has a central post at (0, 0). Its 45 valid heights exclude the outside rim and samples that need a missing source corner. `metric source.tif 100 nearest` instead chooses a single post. On exact half-cell ties it prefers east and south. Values within 10⁻⁸ source cells of a center or halfway point are snapped to limit floating-point drift.

### Using a tile

1. Check a local tile with `hgt-info FILE.hgt`. Its name gives the latitude and longitude of the southwest post. Columns go east and rows go south from the northwest post.
2. Redirect `hgt FILE.hgt 120 360 201 201` to `source.tif` to extract a 201 × 201 window, or omit all four numbers for an overview. Add an integer stride after the window to skip intervening posts. The last selected column is `column + (width - 1) × stride` and rows follow the same rule.
3. Choose metric spacing appropriate to the source samples and desired output size. A 300 m step works for a nine-arc-second overview. Smaller steps do not add measurements. Keep the output below 262,144 cells, or 65,536 when exporting an atlas.
4. Save the original TIFF and the result of `local source.tif` with the metric grid. The ASCII output uses local coordinates in meters and has no permanent projection record. Pass coordinates from the new grid to `geographic source.tif EAST NORTH` to recover longitude and latitude.

## Geometry

The local origin is the center of the outermost source posts. Model the WGS 84 ellipsoid with semimajor axis 6,378,137 m and inverse flattening 298.257223563. For a longitude difference λ from the central meridian, latitude φ, axis ratio squared `k` and prime vertical radius `R`, the Cartesian coordinates in the rotated frame are

```text
R = a / sqrt(1 - (1 - k) sin² φ)
X = R cos φ cos λ
Y = R cos φ sin λ
Z = k R sin φ
```

Project the difference from the origin onto its east and north axes. To invert, intersect the line through a local plane point parallel to the origin normal with `X² + Y² + Z²/k = a²`. Use the nearer intersection. Elevation values play no role in this horizontal transformation. There is no vertical datum or unit conversion.

Source center spans may be up to six degrees per axis. The first and last posts must avoid the poles and stay between the 180° meridians. The local projection is orthographic. Distance and area scale vary with distance from the origin. Do not mix grids projected about different centers. The output envelope covers the projected sample rectangle. Centers outside that rectangle remain missing, even with nearest sampling.
