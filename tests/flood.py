from collections import deque
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, parse_grid, query


def neighborhood(col, row):
    return {(col + dx, row + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy}


def cells(rows):
    return {(x, y): v for y, row in enumerate(rows) for x, v in enumerate(row) if v is not None}


def escape_levels(rows):
    surface = cells(rows)
    border = {xy for xy in surface if neighborhood(*xy) - surface.keys()}
    filled = {}
    for z in sorted(set(surface.values())):
        allowed = {xy for xy in surface if surface[xy] <= z}
        reached = border & allowed
        queue = deque(reached)
        while queue:
            for xy in (neighborhood(*queue.popleft()) & allowed) - reached:
                reached.add(xy)
                queue.append(xy)
        for xy in reached:
            filled.setdefault(xy, z)
    assert filled.keys() == surface.keys()
    return filled


def check(path):
    rng = Random(87)
    for k in range(18):
        w = rng.randrange(3, 10)
        h = rng.randrange(2, 10)
        rows = [[rng.randrange(-5, 6) if rng.random() > (k % 3) * 0.06 else None
                 for _ in range(w)] for _ in range(h)]
        if k == 0:
            rows = [[None]]
        path.write_text(grid_text(rows, step=2.5))
        raw = cells(rows)
        filled = escape_levels(rows)
        depth = {xy: z - raw[xy] for xy, z in filled.items()}
        for name, reference in [("height", filled), ("depth", depth)]:
            _, actual = parse_grid(invoke("fill", path, name).stdout)
            assert cells(actual) == reference
        report = query("fill", path)
        assert report["measured"] == len(raw) and report["volume"] == sum(depth.values()) * 6.25
        assert report["raised"] == sum(d > 0 for d in depth.values())
        assert report["area"] == report["raised"] * 6.25
        assert report["maxDepth"] == max(depth.values(), default=0)
        if report["raised"]:
            low = report["deepest"]
            assert depth[low["col"], low["row"]] == report["maxDepth"]
        else:
            assert report["deepest"] is None
    invoke("fill", path, "unknown", expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Every spill height and storage volume agreed with independent level-by-level reachability on 18 grids.")
