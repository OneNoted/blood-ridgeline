# Terrain meshes

A mesh connects measured cell centers. The footprint ends half a cell inside the grid extent on each side. The surface on each triangle is linear. Existing drainage, area and route commands use their own raster models. Expect differences, especially at shorelines or inside saddles.

## Check the surface

```sh
mise run run -- island land 30 > islands.asc
mise run run -- mesh islands.asc
mise run run -- obj islands.asc local > islands.obj
```

Each square of adjacent centers contributes two faces if all corners are present. Choose the diagonal with the smaller absolute change in height. Ties connect northwest to southeast. Where three samples are present they form one triangle. Fewer samples leave a gap. Face order is counterclockwise as seen from above, with x pointing east, y north and z up.

The index covers vertices used by at least one face. `orphaned` counts measured samples outside that index. The Wavefront file lists the vertices in row order followed by one-based triangular faces. The default coordinates are map coordinates. For `local`, add the reported origin back to the horizontal coordinates to recover the original position. A local export can improve display precision at large eastings or northings. Both modes keep the original elevations.

`planArea` sums the horizontal area of every triangle. `area` uses the inclined faces. `elevationIntegral` multiplies each projected triangle area by the mean of its three heights and adds the results. It is relative to elevation zero and may be negative. `perimeter` measures projected boundary length, including every hole.

## Open a colored model

```sh
mise run run -- glb islands.asc 1.5 > terrain.glb
```

Binary glTF includes local Float32 positions, indexed triangles, area-weighted vertex normals and normalized linear RGBA colors. The positions use a right-handed coordinate system with Y up. For a position (X, Y, Z), recover the map easting as `origin[0] + X` and northing as `origin[1] - Z`. Elevation is `origin[2] + Y / verticalScale`. Find these values, the grid dimensions, cell spacing and coordinate reference in the root `extras` object. The vertical origin is the lowest used height. Scale defaults to one. The coordinates retain the supplied map units, so use meter-based data in viewers that assume meters.

## Close the sides

```sh
mise run run -- solid-info islands.asc -5 1.5
mise run run -- stl islands.asc -5 1.5 > islands.stl
```

For the solid, each top height becomes `(height - base) × verticalScale` over a floor at zero. An unscaled floor five units below elevation zero would use base -5 and the default scale of one. Scale changes thickness and relief together. The base must be strictly below every used height. Its magnitude is limited to two million. Vertical scale ranges from 0.001 through 1,000. Horizontal coordinates always use the local mesh origin. Binary STL carries no unit or coordinate reference metadata.

The export reverses the winding of the floor triangles and closes each exposed edge with two wall facets. Separate patches remain separate shells. Gaps can produce through-holes. At a pinch two fans meet at only a single vertex. Extending both walls down would give four faces on one vertical edge. The mesh command reports these vertices. The solid commands reject a pinched surface.

The report uses the same Float32 coordinates as the file, checks for collapsed thickness, and computes exterior area and enclosed volume using those rounded positions. A mesh accepts up to 65,536 cells in a planar frame. A binary solid is capped at 16 MiB. Crop larger grids before export. A narrow or heavily masked grid can have zero faces. In that case the report from `mesh` remains available while geometry exports fail.
