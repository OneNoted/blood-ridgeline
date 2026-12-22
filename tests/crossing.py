from math import isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from flood import cells
from inundation import connected_at
from route import absolute_costs, graph
from support import ROOT, grid_text, invoke, parse_grid, query


def scenario(rows, cover, source, start, end, flat, grade):
    heights = cells(rows)
    previous = None
    for stage in [None] + sorted(set(heights.values())):
        flooded = connected_at(rows, stage, source) if stage is not None else set()
        dry = [[z if (x, y) not in flooded else None for x, z in enumerate(row)] for y, row in enumerate(rows)]
        points, edges = graph(dry, 4, flat, grade, cover)
        costs = absolute_costs(edges, start) if start in points else {}
        if end not in costs:
            return stage, previous, flooded
        previous = (edges, costs[end], dry)
    return None, previous, set()


def compare(folder):
    terrain, cover_path = folder / "test.asc", folder / "rates.asc"
    rng = Random(606)
    reached = 0
    for trial in range(28):
        rows = [[rng.randrange(-5, 6) if rng.random() > .13 else None for c in range(6)] for r in range(5)]
        cover = [[rng.randrange(4) for c in range(6)] for r in range(5)] if trial % 4 == 2 else None
        start, end = (0, 0), (5, 4)
        rows[0][0] = rows[4][5] = 5
        terrain.write_text(grid_text(rows, step=4))
        flat = trial % 2 == 0
        grade = [None, 125, 150][trial % 3]
        source = rng.choice(list(cells(rows))) if trial % 3 else None
        source_args = ["--from", *source] if source else []
        params = ["crossing", terrain, *start, *end, *source_args]
        if flat:
            params += ["--distance"]
        if grade:
            params += ["--grade", grade]
        if cover:
            cover_path.write_text(grid_text(cover, step=4))
            params += ["--friction", cover_path]
        stage, solution, flooded = scenario(rows, cover, source, start, end, flat, grade)
        if not solution:
            invoke(*params, expected=2)
            continue
        reached += 1
        edges, distance, dry = solution
        result = query(*params)
        assert result["firstBlocked"] == stage
        feature, = result["route"]["features"]
        assert isclose(feature["properties"]["cost"], distance)
        path = [(int(x / 4 - .5), len(rows) - 1 - int(y / 4 - .5))
                for x, y, z in feature["geometry"]["coordinates"]]
        support = set(path)
        assert path[0] == start and path[-1] == end
        assert isclose(sum(edges[a, b] for a, b in zip(path, path[1:])), distance)
        for (x, y), (a, b) in zip(path, path[1:]):
            support.update({(x, b), (a, y)})
        limits = {(cell["col"], cell["row"]) for cell in result["limiting"]}
        assert limits == support & flooded and len(limits) == len(result["limiting"])
        if stage is not None:
            assert limits
            assert parse_grid(invoke("dry", terrain, stage - .5, *source_args).stdout)[1] == dry
    assert reached > 10
    for extra in [("--from", 0), ("--from", 0, 0, "--from", 0, 0), ("--reverse",)]:
        invoke("crossing", terrain, 0, 0, 5, 4, *extra, expected=2)
    invoke("route", terrain, 0, 0, 5, 4, "--from", 1, 0, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        compare(Path(folder))
    print("Crossing closure, travel costs and supporting cells matched a fresh graph search at every water level.")
