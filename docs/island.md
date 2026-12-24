# Gannet Reach

Gannet Reach is a made-up island to try everything on. It is computed from warped landforms and noise, 4,800 by 3,600 meters, with a seabed that goes down to −94.8 m and a summit at 349.7 m. No external map data is used.

```sh
ridgeline draw island -o gannet.svg
ridgeline island places
ridgeline island info
ridgeline island grid -o land.asc
ridgeline island grid bed -o gannet.asc
ridgeline island grid cover -o cover.asc
ridgeline island grid bed --cell 60 -o coarse.asc
ridgeline travel route land.asc 20,59 123,65 --friction cover.asc -o crossing.json
```

`land` masks the sea, `bed` keeps the depths offshore, and `cover` holds travel multipliers for the shore, scrub, wet ground and exposed heights. The cell size is 30 m unless you choose another one between 15 and 120 m that divides both sides of the map. Cell addresses in these guides refer to 30 m.

`island places` lists nine named cells with their map coordinates and heights. The route above goes from Westhaven to Beacon Quay. It climbs 283.5 m over 3.92 km.

`mise run demo` writes three pages about the island to `build/`: the [offline map](atlas.md), the [3D scene](scene.md) and the expedition with seven stops.
