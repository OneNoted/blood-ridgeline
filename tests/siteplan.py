from itertools import combinations
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from coverage import links, site_table
from support import ROOT, grid_text, invoke, parse_grid, query


def best_choice(states, demand, count, n, required):
    results = []
    for selection in combinations(range(n), count):
        lower, upper = 0, 0
        for p, flags in states.items():
            if sum(flags[i] is True for i in selection) >= required:
                lower += demand[p]
            if sum(flags[i] is not False for i in selection) >= required:
                upper += demand[p]
        results.append((lower, upper, -sum(1 << i for i in selection), selection))
    lower, upper, _, chosen = max(results)
    return dict(confirmed=lower, possible=upper, sites=list(chosen))


def verify(root, rows, sites, weights, r, k, twice):
    grid, csv, layer = (root / s for s in ["terrain.asc", "sites.csv", "weight.asc"])
    grid.write_text(grid_text(rows, step=4))
    site_table(csv, rows, sites, 4)
    layer.write_text(grid_text(weights, step=4))
    states = links(rows, sites, 1, r, 4)
    demand = {(c, y): weights[y][c] or 0 for c, y in states}
    args = ["siteplan", grid, csv, 1, r, k, "--weights", layer]
    if twice:
        args.append("--twice")
    out = query(*args)
    assert out["required"] == 1 + twice and out["demand"] == sum(demand.values())
    assert out["candidates"] == [dict(id=i, col=c, row=y, x=(c + .5) * 4, y=(len(rows) - y - .5) * 4, eye=z)
                                 for i, ((c, y), z) in enumerate(sites)]
    expected = [best_choice(states, demand, i + 1, len(sites), 1 + twice) for i in range(k)]
    assert out["choices"] == expected
    chosen = expected[-1]["sites"]
    counts = parse_grid(invoke(*args, "--map").stdout)[1]
    for y, row in enumerate(counts):
        for c, v in enumerate(row):
            if (c, y) in states:
                assert v == sum(states[(c, y)][j] is True for j in chosen)
            else:
                assert v is None


def check(root):
    rng = Random(6472)
    for n in [2, 5, 8]:
        rows = [[rng.choice([0, 1, 2, 5, 6, None]) for _ in range(6)] for _ in range(5)]
        choices = [(c, r) for r, line in enumerate(rows) for c, z in enumerate(line) if z is not None]
        sites = [(p, rng.randrange(1, 4)) for p in rng.sample(choices, n)]
        weights = [[rng.choice([0, 1, 4, 20, None, 1000000]) for _ in range(6)] for _ in range(5)]
        for twice in (False, True):
            verify(root, rows, sites, weights, 3 * n, n, twice)
    args = ["siteplan", "examples/spur.asc", "examples/lookouts.csv", 1, 95]
    known = query(*args, 4, "--twice", "--weights", "examples/demand.asc")
    assert known["demand"] == 170 and known["choices"][2] == dict(confirmed=137, possible=146, sites=[2, 3, 4])
    for options in [[0], [9], [1, "--twice", "--twice"], [1, "--weights", "examples/notch.asc"],
                    [1, "--weights"], [1, "--map", "--map"]]:
        invoke(*args, *options, expected=2)
    cells = [[0] * 4 for _ in range(4)]
    grid, csv = root / "flat.asc", root / "all.csv"
    grid.write_text(grid_text(cells, step=1))
    site_table(csv, cells, [((i % 4, i // 4), 0) for i in range(16)], 1)
    maximum = query("siteplan", grid, csv, 0, 0, 16, "--twice")
    assert len(maximum["choices"]) == 16 and maximum["choices"][-1]["confirmed"] == 0


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("All 30 weighted choice sets and winning count rasters matched exhaustive site selection. Tested 16 sites.")
