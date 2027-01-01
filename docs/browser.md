# Ridgeline in a web page

Every command also runs in a browser. The package in [wasm/](../wasm) builds a WebAssembly library, and [web/ridgeline.js](../web/ridgeline.js) loads it:

```sh
mise run wasm
```

This writes `build/ridgeline.wasm`. Put it next to `ridgeline.js` and serve both.

```js
import { openDesk } from "./ridgeline.js"

const desk = await openDesk(fetch("ridgeline.wasm"))
desk.put("island.asc", desk.run("island grid bed").bytes)
const answer = desk.run("travel crossing island.asc 51,38 112,49")
JSON.parse(answer.text).firstBlocked
```

The last line gives 112.9.

## The desk

A desk holds files in memory and runs commands on them. It has no access to the disk or the network.

- `openDesk(source)` takes a response, a promise of one, the bytes of the library or a compiled `WebAssembly.Module`.
- `desk.put(name, content)` stores a file. The content is a string or a `Uint8Array`.
- `desk.run(words)` takes the words after `ridgeline` as one string or, when a file name may contain spaces, as an array. Nothing is written to disk, and the answer comes back in memory. Add `-o NAME.tif` when a command writes a grid that may be geographic: that selects GeoTIFF output and keeps the coordinate reference; without a `.tif` output name the command returns ESRI ASCII grid, and a geographic grid is refused because ASCII cannot carry its reference. Store the returned bytes with `desk.put` before reading them in another command.
- `desk.close()` releases the files.

An answer has four fields.

| Field | Contents |
| --- | --- |
| `outcome` | `done`, `help` when the words asked for help, or `refused` |
| `format` | `grid`, `json`, `csv`, `svg`, `html`, `obj`, `tiff`, `png`, `pgm`, `ppm`, `glb` or `stl`, and `text` for help and refusals |
| `bytes` | The answer as a `Uint8Array` |
| `text` | The same decoded as UTF-8 |

A refusal explains itself in `text`, for example `nowhere.asc: no such file`.

## Speed

The answers have the same bytes as those of the program, which `mise run test-page` compares for 25 commands. Most take a few milliseconds on a grid of 160 by 120 cells. There is no limit on the work, so a viewshed over a large grid can take seconds. Run the desk in a worker, as [the website](../site/worker.js) does. If a request runs out of memory the library stops, and a new desk is needed.
