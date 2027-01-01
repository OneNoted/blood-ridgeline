# Contours, relief pictures and map sheets

## Trace contour lines

```sh
ridgeline contour at examples/knoll.asc 2.5 5.5 8.5 -o lines.json
ridgeline contour every examples/knoll.asc 2 -o regular.json
ridgeline contour segments examples/knoll.asc 2.5 5.5 8.5 -o crossings.json
```

`contour at` takes increasing heights and `contour every` selects multiples of a positive step from zero. The result is a FeatureCollection of connected lines in native coordinates, with planar lengths and areas for closed rings. Paths end at branches. Each closed ring repeats the first position. An interval can have up to six decimal places. Limit a request to 2048 levels.

`contour segments` writes one two-point line per local crossing. Lines connect interpolated positions between sample centers. Squares with missing corners are skipped. At a saddle the bilinear surface determines connectivity, with the northwest and southeast corners connected on a tie. A sample exactly at the level is on the high side. Shared flat ridge segments appear only once.

## Render relief

```sh
ridgeline draw shade examples/notch.asc --azimuth 315 --altitude 45 -o notch.pgm
ridgeline draw ppm examples/notch.asc --low 0 --high 100 -o notch.ppm
ridgeline draw relief examples/notch.asc --low 0 --high 100 -o notch.png
```

Both binary Netpbm images use one pixel per cell with north at the top. `shade` takes a compass azimuth and altitude above the horizon, defaulting to 315° and 45°. Gray value zero marks an unknown gradient. A fully shaded surface has value one. Illumination is local, so a distant ridge will not cast a shadow.

`draw ppm` interpolates between forest, grass, moor, stone and snow colors with northwest illumination. The optional lower and upper heights hold the color scale fixed across images. By default it spans the measured minimum and maximum. Missing samples appear black. `draw relief` writes the same colors as a PNG with transparent gaps for overlays, one RGBA pixel per grid cell. The PNG has no map registration tags.

## Print a map sheet

```sh
ridgeline draw sheet examples/knoll.asc 1 -o knoll.svg
ridgeline draw sheet examples/kettles.asc 2 --channels 4 -o kettles.svg
```

Supply a planar grid, a contour interval and an optional channel threshold in contributing cells. Without `--channels` the sheet has none. Each SVG embeds a shaded raster and uses vector paths for contour and drainage lines. Every fourth contour is darker and carries its height in a gap along the line. The scale bar uses native horizontal units (`u`). A sheet has no GIS registration tags. Keep the source grid for measurements.

`ridgeline draw island -o island.svg` prints the sheet of Gannet Reach.
