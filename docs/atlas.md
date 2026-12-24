# The offline map

Run `mise run demo` in the project directory and open `build/gannet.html` in a modern browser. You can move the HTML file to another machine. The built-in survey data, styles and scripts travel with it. Viewing needs JavaScript and canvas support. No server, network connection or package installation is needed to open the result.

To use another survey, run `atlas page` with the same arguments as [the data export](#the-data-behind-the-map).

```sh
ridgeline atlas page examples/knoll.asc 1 -o knoll.html
ridgeline atlas page examples/spur.asc 5 --cover examples/cover.asc -o spur.html
```

Blood reads the planar elevation grid, fits local slopes, fills depressions, follows drainage, traces contours and shades the base image. The browser reads the finished JSON once, renders the map and recalculates selections locally. The HTML includes all measurements, including ones hidden by the current display. Take that into account before sharing a file.

## A tour of Gannet Reach

1. The island opens on a route from Westhaven to Beacon Quay. Point along the profile to highlight a cell on the map. The high eastern crossing accounts for most of the ascent.
2. Switch from **Terrain + cover** to **Distance only**. All three models respect holes in the elevation grid. Only the first applies the friction layer, including its barriers. A grade limit applies to any model. Try 15% for a disconnected crossing, then reset.
3. Pick **Oak Holm** as the destination. The channel separating it from the main island has no walkable cells. To choose another destination press the round **B** button and select land. Two ordinary clicks replace both endpoints.
4. Choose **Inspect**. Needle Fell rises to 349.7 m. Select Rim Hollow at (105, 55) to inspect a depression 47.9 m below its escape level.
5. Choose **Trace drainage**. The shaded cells drain into the selection. The dark line continues to its outlet. Move to that outlet at (82, 51) to see all 708 upstream cells, including the outlet itself. They occupy 63.72 hectares.
6. In **Layers**, try slope, height and travel cover. Gray denotes an unavailable value or blocked cover. The stream slider sets the minimum count at the upstream end of a link. The shoreline remains visible when you hide elevation contours. Ocean color fades beyond the fictional survey for display. The coordinate readout stops at the data boundary.

## Raise the water

Choose **Water → Water level**. Select a measured cell to read the first level at which water arrives from the edge. Gannet Reach begins at sea level for this experiment. A numeric input and slider adjust the stage. Blue marks connected water, amber marks isolated low cells, and the original land tint shows higher ground. The connected-area graph joins a sample of up to 101 stages. The exact readout and export use the full cell array.

Select **Try the ridge crossing** at a level of 112.8 m. Then return to Water level and try 112.9 m. The second stage disconnects the two summits. **Route on dry ground** instead applies the selected stage to your current endpoints. The route retains that specific stage until you apply a different one, clear the filter or reset the route. An exported route records an active stage as `waterStage`.

The **Dry terrain** export keeps original heights outside the pool and masks connected cells. For Gannet Reach this uses the continuous bed. The route planner also requires positive land heights on that survey. On other surveys a measured perimeter cell is necessary for the Water level panel. Gaps never admit water. The calculation uses an unlimited source at the edge, with no simulation of timing or tides.

## Controls

Drag the map to pan. Zoom at the pointer with the wheel or pinch with two fingers. The square-corner button fits the entire view. Focus the map for arrow-key movement, Enter to select a cell, plus and minus to zoom and Home to fit. Escape closes an open menu or cancels point selection. The profile also supports left and right arrows.

The browser uses Dijkstra's algorithm with the same [edge costs](routing.md) as the command line. Equal-cost alternatives may visit different cells. The horizontal profile follows the selected route from cell center to cell center. The separate `sight profile` command analyzes a straight bilinear section.

## Take measurements away

The export menu saves the visible canvas as a PNG, the complete survey as JSON, and a route or catchment when its panel is active. The PNG includes the painted overlays and excludes HTML controls, scale and coordinates. For a printable scale use `draw sheet`. Route coordinates stay in native map units. Catchments use ASCII Grid with one upstream, zero elsewhere and a missing marker for gaps. An ASCII export keeps the grid extent and loses its CRS code.

The viewer stores no state after closing. The island uses meters. Other datasets use `u` for the supplied linear unit. An export describes the input terrain model and its chosen assumptions.

## The data behind the map

```sh
ridgeline atlas island-data -o gannet.json
ridgeline atlas data examples/spur.asc 5 --cover examples/cover.asc -o spur.json
```

A survey combines a registered elevation raster, its derivatives, a filled drainage graph and a relief image in one JSON object. The first example includes the seabed and nine stations of Gannet Reach. For another area give a planar grid, a contour interval and optionally an aligned friction grid. Source filenames and raw TIFF tags are omitted. Each bundle holds at most 65,536 cells. Crop or coarsen larger inputs.

### Version 1

Use `frame.cols` and `frame.rows` to index the arrays. Cell `(c, r)` has offset `i = r * cols + c`. Rows start at the north edge. Its center lies at `west + (c + 0.5) * cell`, `north - (r + 0.5) * cell`. Heights and distances use the same linear units. Missing samples are JSON null. Integers used for cell references are zero-based, including outlets.

| Field | Contents |
| --- | --- |
| `version` | Schema number, currently 1 |
| `frame` | Extent, spacing, reference and height statistics from `grid info` |
| `z` | Sampled heights, with the sea masked for Gannet Reach |
| `friction` | Travel multipliers, or an empty array when absent. Null and zero block travel |
| `slope`, `aspect` | Degrees of inclination and downslope compass bearing. Undefined bearings and singular fits are null |
| `filled` | Escape heights after filling depressions |
| `to` | Index of the receiver. An outlet points to itself |
| `count`, `order` | Contributing cells including self and Strahler order |
| `drainage` | Summary from `flow report`, including the largest outlet |
| `relief` | PNG data URL, one RGBA sample per cell |
| `contours` | A FeatureCollection in grid coordinates. Each position includes height |
| `interval` | Spacing between contour levels |
| `spill` | Optional first connecting heights from the exterior. Null where unreachable |
| `storage` | Optional sampled storage curve with up to 101 stages |
| `sites` | Station names, kinds and measured cells. Empty for other surveys |
| `bed` | Gannet Reach only. Heights including offshore soundings |

The two optional storage fields are included when at least one exterior cell is measured. They use four side neighbors and the full `bed` when present. The island curve starts at sea level. Other curves cover the measured range. The D8 drainage graph remains independent of this experiment.

Contour lines for Gannet Reach follow `bed`. On all other surveys they follow `z`. Water always follows the D8 graph on the measured part of `z`. Friction barriers do not interrupt drainage. See [flow rules](drainage.md) and [travel costs](routing.md) for calculation details.
