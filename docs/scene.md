# Explore terrain in 3D

Run `mise run demo` and open `build/relief.html` in a modern browser. This file contains the entire Gannet Reach model, its nine named sites and the crossing from Westhaven to Beacon Quay. No server, network connection or graphics library is required. The browser uses its ordinary 2D canvas and a software depth buffer. The separate [field atlas](atlas.md) supports interactive route planning, drainage and water-level experiments.

## Make another scene

```sh
mise run run -- scene examples/knoll.asc > knoll.html
mise run run -- scene examples/notch.asc 0 0 4 3 --distance > pass.html
mise run run -- scene examples/spur.asc 0 0 8 6 --friction examples/cover.asc > spur.html
```

Supply a planar grid. Four optional numbers select an origin and destination by column and row. With endpoints you can apply the [usual travel options](routing.md). The route is computed in Blood before writing the HTML. A disconnected pair fails the command. Change the endpoints at export time or plan a different route in the atlas.

## Move around

- Drag to orbit. Hold Shift while dragging to pan. On a touch screen use two fingers to pan and pinch. A wheel zooms about the pointer.
- Use the three presets for a general view, a low view from the east and a straight-down view with north up. The compass number is the camera's azimuth measured clockwise from north.
- Focus the terrain for arrow-key orbit controls, plus and minus to zoom and Home to fit. Select a point to keep a marker in place. Select the background or press Escape to release the marker.
- Move over the surface to read the easting, northing and interpolated height. A vertical line through a screen pixel can cross multiple triangles. The measurement belongs to the nearest visible face.
- Move along the profile or use its left and right arrow keys to mark a route sample. The distance is the plan length from the start. Sites, markers and the route are drawn over the scene for legibility and can remain visible across an intervening ridge.

## Change appearance

Vertical scale stretches the height axis for display. It changes the light on the surface. The slope palette uses the original area-weighted vertex normals. Change light direction and altitude to inspect shallow slopes. Illumination is local, with no cast shadows. Stone removes elevation colors. Contours follow the triangles with a 25 m interval on the island. Other grids use a power of ten derived from their range. The mesh layer displays the edges used for interpolation.

In the island scene, sea surface raises vertices below sea level to zero for display. Color still varies with bottom depth. The height readout over water gives the original bed elevation. Clear **Sea surface** to see the seabed. The overlay has no impact on the chosen route.

## Exports

**Model** saves the embedded [binary glTF](mesh.md#open-a-colored-model) at original scale. It contains terrain geometry, colors, normals and registration. The island model includes the seabed. **Save PNG** writes the rendered canvas with its visible route and markers on a transparent background. It omits controls, compass, legend and profile. Unseen terrain is present in every HTML file. Consider the underlying survey before sharing a scene.
