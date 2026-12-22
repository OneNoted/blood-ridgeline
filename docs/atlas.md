# Offline field atlas

Run `mise run demo` in the project directory and open `build/gannet.html` in a modern browser. You can move the HTML file to another machine. The built-in survey data, styles and scripts travel with it. Viewing needs JavaScript and canvas support. No server, network connection or package installation is needed to open the result.

To use another survey, run `view` with the same arguments as [survey export](survey.md).

```sh
mise run run -- view examples/knoll.asc 1 > knoll.html
mise run run -- view examples/spur.asc 5 examples/cover.asc > spur.html
```

Blood reads the planar elevation grid, fits local slopes, fills depressions, follows drainage, traces contours and shades the base image. The browser reads the finished JSON once, renders the map and recalculates selections locally. The HTML includes all measurements, including ones hidden by the current display. Take that into account before sharing a file.

## A tour of Gannet Reach

1. The island opens on a route from Westhaven to Beacon Quay. Point along the profile to highlight a cell on the map. The high eastern crossing accounts for most of the ascent.
2. Switch from **Terrain + cover** to **Distance only**. All three models respect holes in the elevation grid. Only the first applies the friction layer, including its barriers. A grade limit applies to any model. Try 15% for a disconnected crossing, then reset.
3. Pick **Oak Holm** as the destination. The channel separating it from the main island has no walkable cells. To choose another destination press the round **B** button and select land. Two ordinary clicks replace both endpoints.
4. Choose **Inspect**. Needle Fell rises to 349.7 m. Select Rim Hollow at (105, 55) to inspect a depression 47.9 m below its escape level.
5. Choose **Trace drainage**. The shaded cells drain into the selection. The dark line continues to its outlet. Move to that outlet at (82, 51) to see all 708 upstream cells, including the outlet itself. They occupy 63.72 hectares.
6. In **Layers**, try slope, height and travel cover. Gray denotes an unavailable value or blocked cover. The stream slider sets the minimum count at the upstream end of a link. The shoreline remains visible when you hide elevation contours. Ocean color fades beyond the fictional survey for display. The coordinate readout stops at the data boundary.

## Controls

Drag the map to pan. Zoom at the pointer with the wheel or pinch with two fingers. The square-corner button fits the entire view. Focus the map for arrow-key movement, Enter to select a cell, plus and minus to zoom and Home to fit. Escape closes an open menu or cancels point selection. The profile also supports left and right arrows.

The browser uses Dijkstra's algorithm with the same [edge costs](routing.md) as the command line. Equal-cost alternatives may visit different cells. The horizontal profile follows the selected route from cell center to cell center. The separate `profile` command analyzes a straight bilinear section.

## Take measurements away

The export menu saves the visible canvas as a PNG, the complete survey as JSON, and a route or catchment when its panel is active. The PNG includes the painted overlays and excludes HTML controls, scale and coordinates. For a printable scale use `sheet`. Route coordinates stay in native map units. Catchments use ASCII Grid with one upstream, zero elsewhere and a missing marker for gaps. An ASCII export keeps the grid extent and loses its CRS code.

The viewer stores no state after closing. The island uses meters. Other datasets use `u` for the supplied linear unit. An export describes the input terrain model and its chosen assumptions.
