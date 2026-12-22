from math import isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from route import absolute_costs, graph
from support import ROOT, grid_text, invoke, query


def cases(root):
    rng = Random(135303)
    terrain = root / "terrain.asc"
    cover = root / "cover.asc"
    for case in range(10):
        rows = [[rng.randrange(6) for _ in range(6)] for _ in range(5)]
        friction = [[rng.choice([0, 1, 1, 2, 4]) for _ in range(6)] for _ in range(5)] if case % 2 else None
        flat, grade = case % 3 == 0, (50 if case % 4 == 2 else None)
        terrain.write_text(grid_text(rows, step=4))
        options = ["--distance"] if flat else []
        if grade is not None:
            options += ["--grade", grade]
        if friction is not None:
            cover.write_text(grid_text(friction, step=4))
            options += ["--friction", cover]
        points, edges = graph(rows, flat=flat, grade=grade, friction=friction)
        stops = rng.sample(sorted(points), 2 + case % 6)
        args = [v for stop in stops for v in stop] + options
        costs = [absolute_costs(edges, p) for p in stops]
        yield terrain, args, points, edges, stops, costs


def check(root):
    checked = 0
    for terrain, args, points, edges, stops, costs in cases(root):
        result = query("matrix", terrain, *args)
        assert len(result["stops"]) == len(stops) == len(result["costs"])
        for i, p in enumerate(stops):
            cell = result["stops"][i]
            assert (cell["col"], cell["row"]) == p and cell["z"] == points[p]
            assert len(result["costs"][i]) == len(stops)
            for j, q in enumerate(stops):
                value = result["costs"][i][j]
                if q not in costs[i]:
                    assert value is None
                else:
                    assert isclose(value, costs[i][q])
                checked += 1
    for args in [[0, 1], [1, 0, 1, 0], [2, 1, 2], [0, 1, 1, 0, "--reverse"], [0, 1] * 13]:
        invoke("matrix", terrain, *args, expected=2)
    print(f"{checked} directed travel matrix entries matched repeated edge relaxation with grade and friction constraints.")


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
