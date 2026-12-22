# Ridgeline

Ridgeline reads north-up digital elevation models in Blood. Inspect a survey, interpolate heights between samples and extract a smaller raster in the original map coordinates.

[Release notes](docs/releases.md)

## Build

Install [mise](https://mise.jdx.dev/) and review [mise.toml](mise.toml). Mise builds the pinned [Transfusion](https://github.com/AfkaraLP/transfusion) interpreter once and shares it between projects.

```sh
mise trust
mise install
mise run test
mise run run -- --help
```

## Inspect a grid

```sh
mise run run -- info examples/notch.asc
mise run run -- cell examples/notch.asc 2 3
```

The sample grid has 20 cells. Its lowest measured point is 6 at map coordinates (450, 110). Columns increase eastward from zero. Row zero lies on the north edge. JSON `x` and `y` are cell centers and the extent fields are cell edges. A missing elevation appears as `null`. The statistics exclude missing cells and use the population standard deviation.

Input follows the ESRI ASCII Grid convention with square cells. Supply `ncols`, `nrows`, `cellsize` and either `xllcorner` and `yllcorner` or both lower-left center coordinates. Header names ignore case. Space, tab and line breaks separate values. The default `NODATA_value` is -9999. Each field fits in 64 bytes. The grid holds up to 262,144 cells, 4,096 per side, in 16 MiB. Map coordinates may reach ±1 billion, cell sizes range from 0.00001 to one million, and valid elevations from -1 million to 1 million. No coordinate system is inferred.

## Sample and rescale

```sh
mise run run -- sample examples/notch.asc 440 150
mise run run -- sample examples/notch.asc 440 150 nearest
mise run run -- crop examples/notch.asc 1 1 2 2 > pass.asc
mise run run -- refine pass.asc 3 > fine.asc
mise run run -- coarsen pass.asc 2 > mean.asc
mise run run -- ascii examples/notch.asc > normalized.asc
```

The default bilinear sample at (440, 150) is 56.5. A missing neighbor with positive weight makes the result null. Values extend from the first and last centers out to the map edges. Nearest sampling on a boundary favors the eastern or southern cell.

Crops take a starting column, row, width and height. Refinement divides the cell size by the given integer and uses bilinear interpolation at new centers. Coarsening averages measured heights within each block. Its factor must divide both dimensions. Output grids use lower-left corner registration and `-9999999` for gaps, leaving `-9999` available as a measured value.

## Check a TIFF layout

Use `tiff-info FILE.tif` to inspect byte order, sample encoding, strip dimensions and the presence of map tags before interpreting elevations. It validates one classic, single-band, uncompressed image with a top-left origin and disjoint strip and metadata ranges. The diagnostic also works on rasters without coordinates.

Use `mise run oracle` with Python 3 to compare registration, statistics and raster operations against independent calculations. When available, `tiffinfo` from libtiff also decodes the test strips.
