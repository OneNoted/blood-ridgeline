from math import isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from flood import cells
from route import absolute_costs, graph, verify
from support import ROOT, grid_text, invoke, parse_grid, query


def compare(root):
    rng = Random(1977)
    path, cover = root / "survey.asc", root / "friction.asc"
    start, end = (0, 0), (5, 4)
    for k in range(9):
        rows = [[rng.randrange(10) for _ in range(6)] for _ in range(5)]
        friction = [[rng.choice([0, 1, 1, 1, 1.5, 2, 4]) for _ in range(6)] for _ in range(5)]
        friction[0][0], friction[-1][-1] = 1, 2
        path.write_text(grid_text(rows, step=4))
        cover.write_text(grid_text(friction, step=4))
        flat = k % 3 == 2
        grade = 90 if k % 3 == 0 else None
        opts = ["--friction", cover]
        if flat:
            opts += ["--distance"]
        if grade:
            opts += ["--grade", grade]
        points, edges = graph(rows, flat=flat, grade=grade, friction=friction)
        forward = absolute_costs(edges, start)
        reverse = absolute_costs({(y, x): v for (x, y), v in edges.items()}, end)
        for origin, flags, expected in [(start, [], forward), (end, ["--reverse"], reverse)]:
            distances = cells(parse_grid(invoke("cost", path, *origin, *opts, *flags).stdout)[1])
            assert distances.keys() == expected.keys()
            assert all(isclose(v, expected[p]) for p, v in distances.items())
            mask = cells(parse_grid(invoke("reach", path, *origin, 70, *flags, *opts).stdout)[1])
            assert mask == {p: int(expected.get(p, 71) <= 70) for p in points}
        if end not in forward:
            invoke("route", path, *start, *end, *opts, expected=2)
            invoke("corridor", path, *start, *end, 100, *opts, expected=2)
            continue
        assert isclose(forward[end], reverse[start])
        feature, = query("route", path, *start, *end, *opts)["features"]
        verify(feature, points, edges, start, end, forward[end])
        for slack in [0, 12.5]:
            corridor = cells(parse_grid(invoke("corridor", path, *start, *end, slack, *opts).stdout)[1])
            limit = forward[end] + slack
            assert corridor == {p: int(p in forward and p in reverse and forward[p] + reverse[p] <= limit + 1e-8)
                                for p in points}
    cover.write_text(grid_text(friction, step=4, south=-1))
    invoke("cost", path, *start, "--friction", cover, expected=2)
    for args in [("route", *start, *end, "--reverse"), ("cost", *start, "--reverse", "--reverse"),
                 ("reach", *start, -1), ("corridor", *start, *end, 0, "--reverse")]:
        invoke(args[0], path, *args[1:], expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        compare(Path(folder))
    print("Forward and reverse distances, budgets, friction and near-optimal corridors matched directed graph sums.")
