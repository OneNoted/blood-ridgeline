# Changelog

## Unreleased

- Refuse a TIFF with a full-size internal mask instead of treating masked cells as heights.
- GeoJSON collections name the projected EPSG code, when known, so GIS readers can place the coordinates.
- Refuse a GeoTIFF with a GDAL vertical scale or offset instead of reading raw samples as heights.
- Reject `--projected` and `--geographic` EPSG codes that belong to the other coordinate type.
- Keep the coordinate reference when a grid output is written to a `.tif` name, and refuse ASCII output of a geographic grid instead of dropping it.

## 0.24.0

- Ridgeline builds with [Blood](https://blood-lang.org) itself. Programs for Linux and macOS are attached to each release.
- [A website](https://onenoted.github.io/blood-ridgeline/) with an island whose sea you can raise. It opens your own GeoTIFF, ASCII or SRTM files, answers questions about them and saves contours, models and maps.
- All commands have new names. They are in 17 groups such as `travel route`, `water pool` and `draw relief`, and each has `--help`.
- A cell is one argument, `COLUMN,ROW`. `-o FILE` writes to a file and `-` reads a grid from standard input.
- A library for browsers that runs every command on files in memory. [How to use it](docs/browser.md).
- Grids may have 4,096 cells per side and files 256 MiB. Before, a grid could hold 262,144 cells in all. The limits on the work of a command are gone.
- GeoTIFFs may be tiled and compressed with LZW, Deflate, Zstandard or PackBits, which most published elevation data is. NaN is a gap. `grid square` evens out cells that are not square.
- `geo hgt` reads whole SRTM tiles, and `geo metric` also takes degrees on NAD83, ETRS89, SWEREF99 and GDA2020.
- JSON prints whole numbers with a decimal point, `30.0` instead of `30`. A grid without a reference system has `{"model":"local"}` without an empty `epsg`.
- PNG files are compressed.
- Slopes, horizons, sun positions and projections can differ from 0.23.0 after about the tenth digit, because sine and its relatives come from Blood's library now.
- Calling the program without a command is an error with status 2.
- The guides are sorted by topic.

## Earlier versions

- 0.23.0: prominence of summits and the saddles that connect them.
- 0.22.0: tours through several stops, and the expedition across the island.
- 0.21.0: a report on gaps, and repair of enclosed ones.
- 0.20.0: joining tiles, and leveling their seams.
- 0.19.0: the best lookouts for one or two sight lines per target.
- 0.18.0: horizons, terrain shadows and a chart of the sun's day.
- 0.17.0: an offline 3D scene, and glTF export.
- 0.16.0: triangle meshes, OBJ, and closed STL solids.
- 0.15.0: grids from scattered points, with cross-validation.
- 0.14.0: alignment of repeated surveys, cut and fill.
- 0.13.0: the last dry crossing, and a water level in the offline map.
- 0.12.0: connected water, storage curves and capacity.
- 0.11.0: patches, and their outlines as polygons.
- 0.10.0: SRTM tiles, and projection to meters.
- 0.9.0: the offline map in one HTML file.
- 0.8.0: Gannet Reach, and map sheets as SVG.
- 0.7.0: profiles, sight lines and viewsheds.
- 0.6.0: routes, reach, barriers and corridors.
- 0.5.0: contour lines.
- 0.4.0: filled depressions, watersheds and streams.
- 0.3.0: slopes, shaded relief and elevation bands.
- 0.2.0: GeoTIFF.
- 0.1.0: ASCII grids, sampling, cropping and rescaling.
