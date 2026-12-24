# Survey interchange

```sh
ridgeline atlas island-data -o gannet.json
ridgeline atlas data examples/spur.asc 5 --cover examples/cover.asc -o spur.json
```

A survey combines a registered elevation raster, its derivatives, a filled drainage graph and a relief image in one JSON object. The first example includes the seabed and nine stations of Gannet Reach. For another area give a planar grid, a contour interval and optionally an aligned friction grid. Source filenames and raw TIFF tags are omitted. Each bundle holds at most 65,536 cells. Crop or coarsen larger inputs.

## Version 1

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
