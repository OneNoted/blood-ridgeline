# Water levels, storage and crossings

## Let water in from the edge

```sh
ridgeline water spill examples/lock.asc -o thresholds.asc
ridgeline water pool examples/lock.asc 5 -o pool.asc
ridgeline water shore examples/lock.asc 4 --from 3,1 -o shoreline.json
```

Water reaches a cell at the lowest stage that connects it by a path of edge-sharing cells. Only measured cells participate. By default every measured exterior cell is a potential inlet. `--from COLUMN,ROW` limits flooding to a single source. Gaps block the path and diagonal contacts cannot transmit water. The terrain is static.

`spill` gives the first connecting stage. `pool` keeps depths on connected cells, including zero on the shoreline, and masks dry cells. `shore` outlines those cells as polygons and reports the original heights. The lock fixture's inner bowl connects from the west when the stage reaches five. From the bowl itself, stage four covers just that cell.

The page at <https://onenoted.github.io/blood-ridgeline/> shows this on an island: a crater 78.7 m above the sea stays dry behind its rim until the water stands at 126.6 m.

## Measure static storage

```sh
ridgeline water stages examples/lock.asc 0 2 4 5 6
ridgeline water capacity examples/lock.asc 40
ridgeline water capacity examples/lock.asc 49
```

`stages` accepts up to 2048 increasing heights. It reports connected cells and area, storage volume, maximum depth and the count of measured cells at or below the stage that remain isolated. `reachable` counts all cells that could connect at some stage.

`capacity` takes a positive target volume. Between events the volume grows in proportion to the connected area. A result can be `interpolated` between events, a `threshold` hit or a `jump` when a new low area connects. The lock has a limiting volume of 32 just before stage five and holds 48 at that stage. A request for 40 returns the jump. A request for 49 returns stage 5.0625. Threshold volumes within a relative tolerance of 4 × 10⁻¹⁵ count as equal. An unresolvable interpolation or result above the supported stage range is rejected.

All water commands except `fill` accept `--from COLUMN,ROW`. Stages describe equilibrium with an unlimited source. They give no estimate of timing or flood risk.

## Find the last dry crossing

```sh
ridgeline water dry examples/lock.asc 4 -o exposed.asc
ridgeline travel crossing examples/lock.asc 3,1 4,1
```

`dry` preserves the heights of cells outside a connected pool. `crossing` reports the first water stage that disconnects a pair of cells and the cheapest crossing just before that stage. Try **Water → Water level** in the [offline map](atlas.md) to compare the ridge crossing at 112.8 and 112.9 meters. See [route costs and closure](routing.md#when-water-cuts-a-crossing).

## Fill closed depressions

```sh
ridgeline water fill examples/kettles.asc
ridgeline water fill examples/kettles.asc --show height -o filled.asc
ridgeline water fill examples/kettles.asc --show depth -o depth.asc
```

Each cell rises just enough to reach an open boundary over one of its eight neighbors. The grid edges and measured cells touching missing data are open. The example has two depressions that spill at heights 4 and 7. Twelve cells rise by a combined volume of 168 cubic units. This represents static storage under the boundary assumptions. It does not estimate rainfall, runoff rates or actual flooding.
