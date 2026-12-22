# Ridgeline

Ridgeline reads north-up digital elevation models in Blood. Inspect the map extent and elevation distribution or locate a sample in grid and map coordinates.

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

Use `mise run oracle` with Python 3 to compare registration and statistics against independent calculations.
