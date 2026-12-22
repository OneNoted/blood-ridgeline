from math import isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from drainage import read_flow, upstream
from flood import cells
from island import connected
from patches import patches, samples
from support import ROOT, grid_text, invoke, query


def patterns():
    rows = [[0] * 128 for _ in range(64)]
    for bits in range(512):
        x, y = bits % 32 * 4, bits // 32 * 4
        for bit in range(9):
            rows[y + bit // 3][x + bit % 3] = bits >> bit & 1
    return rows


def grid_edges(group):
    edges = set()
    for x, y in group:
        corners = [(x, y), (x, y + 1), (x + 1, y + 1), (x + 1, y)]
        for a, b in zip(corners, corners[1:] + corners[:1]):
            if (b, a) in edges:
                edges.remove((b, a))
            else:
                edges.add((a, b))
    return edges


def rasterize(rings):
    edges = set()
    for i, ring in enumerate(rings):
        assert len(ring) >= 5 and ring[0] == ring[-1]
        assert len(set(ring)) == len(ring) - 1
        area2 = sum(a[1] * b[0] - a[0] * b[1] for a, b in zip(ring, ring[1:]))
        assert area2 > 0 if i == 0 else area2 < 0
        for (x, y), (a, b), (u, v) in zip(ring, ring[1:], ring[2:] + ring[1:2]):
            dx, dy = a - x, b - y
            assert bool(dx) != bool(dy) and dx * (u - a) + dy * (v - b) == 0
            length = abs(dx) + abs(dy)
            for _ in range(length):
                nxt = x + dx // length, y + dy // length
                edge = ((x, y), nxt)
                assert edge not in edges
                edges.add(edge)
                x, y = nxt
    return edges


def verify(collection, rows, regions, target=None, west=40, south=-10, step=2):
    ground = cells(rows)
    features = collection["features"]
    assert collection["type"] == "FeatureCollection"
    assert [f["properties"]["patch"] for f in features] == sorted(regions)
    for feature in features:
        props = feature["properties"]
        selected = regions[props["patch"]]
        assert feature["geometry"]["type"] == "Polygon"
        top = south + step * len(rows)
        rings = []
        for coords in feature["geometry"]["coordinates"]:
            ring = []
            for x, y in coords:
                c = round((x - west) / step)
                r = round((top - y) / step)
                assert abs(x - west - c * step) <= 2e-7 and abs(top - y - r * step) <= 2e-7
                ring.append((c, r))
            rings.append(ring)
        expected = grid_edges(selected)
        assert rasterize(rings) == expected
        assert props["cells"] == len(selected) and props["holes"] == len(rings) - 1
        assert isclose(props["area"], step**2 * len(selected))
        assert isclose(props["perimeter"], step * len(expected))
        cx, cy = props["centroid"]
        assert isclose(cx, west + step * (.5 + sum(x for x, y in selected) / len(selected)), abs_tol=1e-10)
        assert isclose(cy, top - step * (.5 + sum(y for x, y in selected) / len(selected)), abs_tol=1e-10)
        values = [ground[p] for p in selected]
        assert props["min"] == min(values) and props["max"] == max(values)
        assert isclose(props["mean"], sum(values) / len(values), abs_tol=1e-11)
        assert props.get("target") == target


def check(path):
    rng = Random(954)
    grids = [*samples(), (patterns(), (1, 2))]
    for chance in [.35, .55, .7, .85]:
        grids.append(([[int(rng.random() < chance) for x in range(42)] for y in range(31)], (1, 2)))
    grids.append(([[1] * 9, *([[1, 0, 0, 0, 0, 0, 0, 0, 1]] * 2),
                   [1, 0, 0, 1, 1, 1, 0, 0, 1], [1, 0, 0, 0, 0, 0, 0, 0, 1], [1] * 9], (1, 2)))
    for rows, band in grids:
        path.write_text(grid_text(rows, 40, -10, 2))
        regions = patches(rows, band)
        verify(query("outline", path, *band), rows, regions)
    path.write_text(grid_text(rows, 895000000, -201030000, .0001))
    verify(query("outline", path, *band), rows, regions, west=895000000, south=-201030000, step=.0001)
    for case in range(4):
        rows = [[rng.randrange(6) if rng.random() > .15 else None for _ in range(15)] for _ in range(13)]
        path.write_text(grid_text(rows, 40, -10, 2))
        flow, counts, _, _ = read_flow(path)
        visitors, _, _ = upstream(flow)
        for target in [max(counts, key=counts.get), min(counts, key=counts.get)]:
            parts = {1 + min(y * 15 + x for x, y in group): group for group in connected(visitors[target])}
            verify(query("catchment", path, *target), rows, parts, target[1] * 15 + target[0] + 1)
    path.write_text(grid_text([[1, None]]))
    invoke("catchment", path, 1, 0, expected=2)
    invoke("outline", path, 10, 9, expected=2)
    path.write_text(grid_text([[(c + r) % 2 for c in range(182)] for r in range(182)]))
    invoke("outline", path, 1, 2, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "blocks.asc")
    print("Every oriented polygon edge matched a cell side, including 512 small masks, nested islands and D8 traces.")
