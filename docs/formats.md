# Grids and file formats

Ridgeline works on elevation grids: rectangles of square cells with one height each, north at the top. It reads three kinds of files and recognizes them by content, except for SRTM tiles, whose name holds their position.

| File | Read | Written by |
| --- | --- | --- |
| ESRI ASCII Grid | every command that takes a grid | `grid ascii` and every command that makes a grid |
| GeoTIFF with one band | every command that takes a grid | `grid tiff`, `geo hgt` |
| SRTM tile, `.hgt` | `geo tile`, `geo hgt` | |

## Look at a grid

```sh
ridgeline grid info examples/notch.asc
ridgeline grid cell examples/notch.asc 2,3
```

The sample grid has 20 cells. Its lowest measured point is 6 at map coordinates (450, 110). Columns increase eastward from zero. Row zero lies on the north edge. JSON `x` and `y` are cell centers and the extent fields are cell edges. A missing elevation appears as `null`. The statistics exclude missing cells and use the population standard deviation.

Input can be either a GeoTIFF or an ESRI ASCII Grid with square cells. For ASCII grids, supply `ncols`, `nrows`, `cellsize` and either `xllcorner` and `yllcorner` or both lower-left center coordinates. Header names ignore case. Space, tab and line breaks separate values. The default `NODATA_value` is -9999. Each field fits in 64 bytes. A grid may have 4,096 cells per side, in a file of up to 256 MiB. Map coordinates may reach ±1 billion, cell sizes range from 0.00001 to one million, and valid elevations from -1 million to 1 million. Travel costs and drainage counts can be larger, and Ridgeline writes such a grid but does not read it back. No coordinate system is inferred.

Cells are written as COLUMN,ROW without a space. `-` instead of a file name reads the grid from standard input, so commands can be joined:

```sh
ridgeline water dry examples/lock.asc 4 | ridgeline grid info -
```

## Sample, crop and rescale

```sh
ridgeline grid sample examples/notch.asc 440,150
ridgeline grid sample examples/notch.asc 440,150 --by nearest
ridgeline grid crop examples/notch.asc 1,1 2 2 -o pass.asc
ridgeline grid refine pass.asc 3 -o fine.asc
ridgeline grid coarsen pass.asc 2 -o mean.asc
ridgeline grid ascii examples/notch.asc -o normalized.asc
```

The default bilinear sample at (440, 150) is 56.5. A missing neighbor with positive weight makes the result null. Values extend from the first and last centers out to the map edges. Nearest sampling on a boundary favors the eastern or southern cell.

Crops take a starting column, row, width and height. Refinement divides the cell size by the given integer and uses bilinear interpolation at new centers. Coarsening averages measured heights within each block. Its factor must divide both dimensions, or `--trim` leaves out the eastern columns and southern rows that do not fill a block. Output grids use lower-left corner registration and `-9999999` for gaps, leaving `-9999` available as a measured value. A `-o` name ending in `.tif` or `.tiff` writes a GeoTIFF and keeps the coordinate reference. ASCII output is refused for a geographic grid because it cannot carry the reference.

To put two surveys with different cells on one frame, see [repeated surveys](changes.md).

## GeoTIFF

```sh
ridgeline grid tiff examples/notch.asc -o notch.tif
ridgeline grid layout notch.tif
ridgeline grid info notch.tif
ridgeline grid ascii notch.tif -o heights.asc
```

The writer emits little-endian Float64 strips, explicit missing data and area registration. Optional `--projected CODE` or `--geographic CODE` arguments assign a known EPSG code to existing coordinates without transforming them. Existing codes survive a TIFF round trip. Conflicting assignments and known geographic or projected code mismatches fail.

Every grid command recognizes a single-band GeoTIFF by its signature. It may be stored in strips or tiles, plain or compressed with LZW, Deflate, Zstandard or PackBits, with either predictor. That covers the tiles of Copernicus DEM, USGS 3DEP at one arc second and swissALTI3D. Smaller overview images in the same file are skipped. A full-size internal mask must first be converted to nodata so that hidden samples are not read as heights.

Ridgeline reads 8-, 16- and 32-bit integer samples, signed or unsigned, and 32- or 64-bit floats. A GDAL_NODATA tag can declare a numeric marker. NaN is always a gap. Only finite heights count as measurements. The default ASCII missing marker does not apply to TIFF files.

The reader expects a square ModelPixelScale and one ModelTiepoint. It accounts for PixelIsPoint registration and reports the projected or geographic EPSG code when present. Matrix transforms, rotated rasters, vertical offsets and scale factors require prior normalization. ASCII exports preserve spacing and location but discard CRS metadata. For an unregistered TIFF, `grid place FILE.tif WEST,SOUTH CELL` writes an ASCII grid at the given lower-left corner.

### Check the layout of a TIFF

Use `grid layout FILE.tif` to inspect byte order, sample encoding, compression, the size of strips or tiles and the presence of map tags before interpreting elevations. It validates one classic single-band image with a top-left origin and disjoint ranges for its blocks and metadata. The diagnostic also works on rasters without coordinates.

BigTIFF, JPEG and LERC are refused.

Every command expects square cells. Copernicus tiles north of 50 degrees have cells that span more longitude than latitude. `grid square FILE.tif -o square.tif` resamples such a file at the finer of its two spacings with bilinear interpolation and keeps its coordinate reference.
