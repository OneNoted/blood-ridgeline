from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from flood import cells
from island import connected
from outline import verify
from support import ROOT, grid_text, invoke, parse_grid, query


def connected_at(rows, level, source=None):
    cols, lines = len(rows[0]), len(rows)
    low = {p for p, height in cells(rows).items() if height <= level}
    selected = set()
    for group in connected(low):
        if source is not None:
            inside = source in group
        else:
            inside = any(col in (0, cols - 1) or row in (0, lines - 1) for col, row in group)
        if inside:
            selected.update(group)
    return selected


def activation(rows, source):
    reached = {}
    for value in sorted(set(cells(rows).values())):
        for p in connected_at(rows, value, source):
            reached.setdefault(p, value)
    return reached


def cases():
    yield [[0, 3, 1, None, 2]], (0, 0)
    yield [[0, None], [None, 0]], (0, 0)
    yield [[9] * 5, [0, 2, 5, 1, 7], [9] * 5], (3, 1)
    rng = Random(231)
    for trial in range(6):
        rows = [[rng.randrange(-5, 10) if rng.random() > .2 else None for _ in range(9)] for _ in range(7)]
        yield rows, rng.choice(list(cells(rows)))


def check(path):
    for rows, location in cases():
        path.write_text(grid_text(rows, 40, -10, 2))
        heights = cells(rows)
        for source in [None, location]:
            args = ["--from", *source] if source else []
            expected = activation(rows, source)
            spill = cells(parse_grid(invoke("spill", path, *args).stdout)[1])
            assert spill == expected
            for stage in [-2, 1.5, 5]:
                selected = connected_at(rows, stage, source)
                pool = cells(parse_grid(invoke("pool", path, stage, *args).stdout)[1])
                assert pool == {p: stage - heights[p] for p in selected}
            regions = {min(y * len(rows[0]) + x + 1 for x, y in group): group for group in connected(selected)}
            verify(query("shore", path, 5, *args), rows, regions)
    path.write_text(grid_text([[None] * 3, [None, 3, None], [None] * 3]))
    for args in [("spill",), ("spill", 1), ("shore", 4), ("pool", 4, "--from", 0, 1),
                 ("pool", 5, "--from"), ("pool", "--from", 1, 1), ("pool", 2, "--from", 1, 1, "--from", 1, 1)]:
        invoke(args[0], path, *args[1:], expected=2)
    assert cells(parse_grid(invoke("pool", path, 4, "--from", 1, 1).stdout)[1]) == {(1, 1): 1}


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "spill.asc")
    print("Minimum stages, zero-depth shoreline and connected volume cells matched independent component sweeps.")
