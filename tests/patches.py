from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from flood import cells
from island import connected
from support import ROOT, grid_text, invoke, parse_grid


def patches(rows, band=()):
    heights = cells(rows)
    selected = {p for p, z in heights.items() if not band or band[0] <= z < band[1]}
    cols = len(rows[0])
    return {1 + min(y * cols + x for x, y in group): group for group in connected(selected)}


def samples():
    yield [[0, None], [None, 0]], ()
    yield [[1, 1, 1], [1, None, 1], [1, 1, 1]], ()
    yield [[2, 1, None, 1, 0, 0]], (0, 1)
    yield [[None] for _ in range(10)], ()
    yield [[1000000, -1000000]], ()
    rng = Random(444)
    for n in range(8):
        rows = [[rng.randrange(-5, 6) if rng.random() < .81 else None for _ in range(n + 5)] for _ in range(9)]
        yield rows, (-1, 2) if n % 2 else (-5, 5)


def verify(path):
    for rows, band in samples():
        path.write_text(grid_text(rows, 40, -10, 2))
        regions = patches(rows, band)
        heights = cells(rows)
        expected = dict.fromkeys(heights, 0)
        for id, members in regions.items():
            expected.update(dict.fromkeys(members, id))
        fields, labels = parse_grid(invoke("patches", path, *band).stdout)
        assert cells(labels) == expected
        for minimum in [1, 2, 7]:
            output, result = parse_grid(invoke("sieve", path, minimum, *band).stdout)
            selected = {p: heights[p] for region in regions.values() if len(region) >= minimum for p in region}
            assert fields == output and cells(result) == selected
    for args in [("sieve", path, 0), ("patches", path, 4), ("sieve", path, 1, 1, 0), ("patches", path, 0, 0)]:
        invoke(*args, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        verify(Path(folder) / "patches.asc")
    print("Band selection, four-connected component IDs and size filtering matched independent set traversals.")
