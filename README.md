# Ridgeline

Ridgeline is a terrain analysis tool for elevation grids: it plans walking routes, raises water levels, traces drainage, maps what can be seen and draws contours, map sheets and 3D models from GeoTIFF, ESRI ASCII and SRTM files.

**[Try it live](https://onenoted.github.io/blood-ridgeline/)** | [Guides](docs/README.md) | [Releases](https://github.com/OneNoted/blood-ridgeline/releases) | [![CI](https://github.com/OneNoted/blood-ridgeline/actions/workflows/ci.yml/badge.svg)](https://github.com/OneNoted/blood-ridgeline/actions/workflows/ci.yml)

[![A block of sea with a mountainous island in it. A red path runs along the last dry ridge between two summits, and a staff beside it shows the water at 100 meters.](docs/ridgeline.webp)](https://onenoted.github.io/blood-ridgeline/)

How high can the sea rise before the path is cut? [Raise it and see](https://onenoted.github.io/blood-ridgeline/), on this made-up island or on an elevation grid of your own. Tiles from Copernicus DEM, USGS 3DEP and swissALTI3D open as they come.

## What you can do with it

- **Raise the water.** It comes in from the edge, so a hollow behind a rim stays dry until the rim goes under. `ridgeline water` gives depths, shorelines, volumes and the level that cuts a crossing. [Water levels](docs/water.md)
- **Find a way.** `ridgeline travel` weighs climbing against distance, avoids slopes above a limit, visits up to 12 stops in the best order and marks everything within reach. [Routes](docs/routing.md)
- **Follow the rain.** `ridgeline flow` traces streams with their order, watersheds and the path from any cell to its outlet. [Streams](docs/drainage.md)
- **See what is in view, and what is in the sun.** `ridgeline sight` maps viewsheds and picks the best lookouts, `ridgeline sun` counts the hours of direct light. [Sight](docs/sight.md), [sun](docs/sun.md)
- **Clean up a survey.** Join tiles and level their seams, turn scattered points into a grid, fill gaps, compare two surveys of the same ground. [Guides](docs/README.md)
- **Take it further.** GeoJSON contours, an [SVG map sheet](docs/maps.md), [STL for 3D printing](docs/mesh.md), glTF, GeoTIFF, or [one HTML file](docs/atlas.md) with a map that works offline. [Open one](https://onenoted.github.io/blood-ridgeline/map/)

## Install

The [browser version](https://onenoted.github.io/blood-ridgeline/) needs nothing, and files you open there stay on your computer.

For the command line, take `ridgeline-linux-x86_64.tar.gz`, `ridgeline-linux-arm64.tar.gz` or `ridgeline-macos-arm64.tar.gz` from the [latest release](https://github.com/OneNoted/blood-ridgeline/releases/latest), unpack it and run `ridgeline/ridgeline --help`.

Or build it with Clang and [Blood](https://blood-lang.org). There are no packages to fetch:

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
git clone https://github.com/OneNoted/blood-ridgeline
cd blood-ridgeline
mkdir -p build && blood build -o build/ridgeline
export PATH="$PWD/build:$PATH"
```

## A first session

The island is built in. Write it to a file and ask when the two summits are cut off from each other:

```console
$ ridgeline island grid bed -o gannet.asc
$ ridgeline travel crossing gannet.asc 51,38 112,49
{"firstBlocked":112.9,"limiting":[{"col":90,"row":68,"x":12715.0,"y":21545.0,"z":112.9}],"route":{…
```

One cell decides it, at column 90 and row 68. Put the water a little higher, and there is no way left:

```console
$ ridgeline water dry gannet.asc 113 -o dry.asc
$ ridgeline travel route dry.asc 51,38 112,49
ridgeline: no route under these constraints
```

[spur.asc](examples/spur.asc) is a small valley with a ridge across it. The straight way climbs 51, the cheapest one goes around and climbs 15:

```console
$ ridgeline travel route examples/spur.asc 0,3 8,3 --distance
{"type":"FeatureCollection","gridReference":{"model":"local"},"features":[{"type":"Feature","properties":{"model":"distance","cost":160.0,"cells":9,"length":160.0,…
$ ridgeline travel route examples/spur.asc 0,3 8,3
{"type":"FeatureCollection","gridReference":{"model":"local"},"features":[{"type":"Feature","properties":{"model":"terrain","cost":320.5076656851997,"cells":9,"length":209.7056274847714,…
$ ridgeline sight line examples/spur.asc 0,3 8,3 --eye 2 --target 2
{"visible":false,"clearance":-51.0,"extraTarget":102.0,"length":160.0,"unknown":0.0,"d":80.0,"x":190.0,"y":170.0}
```

Then make a map of it that opens in any browser:

```sh
ridgeline atlas page examples/spur.asc 5 --cover examples/cover.asc -o spur.html
```

`ridgeline --help` lists 17 groups of commands, and `ridgeline travel --help` the commands in one of them.

## How it works

| Folder | What is in it |
| --- | --- |
| [terrain/](terrain) | The engine: grids, water, routes, sight, meshes, GeoTIFF, maps |
| [commands/](commands) | Every command as a type, with its options and help |
| [cli/](cli) | The program: reads the disk, writes the answer |
| [wasm/](wasm) | The same commands as a [library for browsers](docs/browser.md) |
| [web/](web), [site/](site) | The offline pages, and the website |

If you read Blood, start with these. A route asks a `Land` what a step costs, and tours, corridors and crossings share that one search ([terrain/travel](terrain/travel)). A missing height is an `Option`, never a magic number, and a refusal is one enum whose cases carry the line, cell or tag that caused it ([refusal.blood](terrain/refusal.blood)). The commands need a single service, `Files`, which reads a file by name. The program gives it the disk and the browser gives it a map in memory, so both print the same bytes ([files.blood](commands/files.blood)). No function in the engine touches files, the clock or the network: it would have to say so in its signature, and the compiler checks that.

The tests compare the clever algorithms with slow and obvious ones on random grids: routes against repeated relaxation, filled hollows, summits and nearest neighbors against brute force.

## Limits

- Water stands still. There are no waves, tides, currents or hours, so this is no flood forecast.
- Travel costs compare one way with another. They were not measured on walkers.
- A grid may have 4,096 cells per side. GeoTIFFs must have one band. BigTIFF and rotated rasters are refused.
- Slopes, routes, water and sight need a grid in meters or another length. [Project](docs/projection.md) a grid in degrees first.
- Blood is pre-alpha, and Ridgeline moves with it.

## More

[Guides](docs/README.md) for every group of commands, and the [changelog](CHANGELOG.md).

[Nightjar](https://github.com/OneNoted/blood-nightjar) plans trips too, by train and ferry with a timetable. [Rivet](https://github.com/OneNoted/blood-rivet) makes STL files from a text file instead of a mountain. All 24 projects are in [one collection](https://github.com/OneNoted/blood-transfusions-boogaloo).
