from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from island import connected
from support import ROOT, grid_text, invoke, parse_grid, query


def classify(rows, limit):
    width, height = len(rows[0]), len(rows)
    groups = list(connected({(x, y) for y, row in enumerate(rows) for x, v in enumerate(row) if v is None}))
    outside = [g for g in groups if any(x in (0, width - 1) or y in (0, height - 1) for x, y in g)]
    inside = [g for g in groups if g not in outside]
    small = [g for g in inside if len(g) <= limit]
    return outside, inside, small


def verify(path, rows, limit):
    path.write_text(grid_text(rows, 5, 6, 2))
    outside, inside, small = classify(rows, limit)
    stats = query("gaps", path, limit)
    assert stats == dict(missing=sum(map(len, inside + outside)), edgeGroups=len(outside), edgeCells=sum(map(len, outside)),
                         enclosedGroups=len(inside), largestEnclosed=max(map(len, inside), default=0),
                         eligibleGroups=len(small), eligibleCells=sum(map(len, small)))
    measured = {(x, y) for y, row in enumerate(rows) for x, value in enumerate(row) if value is not None}
    codes, ids = {}, {}
    for group in outside + inside:
        label = min(1 + x + len(rows[0]) * y for x, y in group)
        for p in group:
            ids[p] = label
            codes[p] = 3 if group in outside else 1 if group in small else 2
    for mode, lookup in [("mask", codes), ("labels", ids), ("distance", None)]:
        result = parse_grid(invoke("gaps", path, limit, mode).stdout)[1]
        for y, row in enumerate(result):
            for x, value in enumerate(row):
                if lookup is not None:
                    assert value == lookup.get((x, y), 0)
                else:
                    assert value == min((abs(x - c) + abs(y - r) for c, r in measured), default=None)


def check(path):
    rng = Random(672871)
    verify(path, [[None, None, None]], 2)
    verify(path, [[0], [1]], 1)
    for i in range(10):
        rows = [[rng.choice([0, None, 1, None, 4]) for _ in range(11)] for _ in range(8)]
        verify(path, rows, i + 1)
    for args in [(0,), (900000,), (2, "wrong")]:
        invoke("gaps", path, *args, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "gaps.asc")
    print("Gap statistics, class masks, labels and Manhattan distances matched direct checks on 12 survey masks.")
