from math import hypot
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from points import write_points
from sight import reference
from support import ROOT, grid_text, invoke, parse_grid


def site_table(path, rows, sites, step):
    points = [((c + .5) * step, (len(rows) - r - .5) * step, eye) for (c, r), eye in sites]
    write_points(path, points)


def links(rows, sites, target, radius, step):
    rows_by_cell = {}
    for y, row in enumerate(rows):
        for x, z in enumerate(row):
            if z is None:
                continue
            states = []
            for start, eye in sites:
                if step * hypot(x - start[0], y - start[1]) > radius:
                    states.append(False)
                else:
                    states.append(reference(rows, start, (x, y), eye, target, lift=False)[2])
            rows_by_cell[(x, y)] = states
    return rows_by_cell


def check(root):
    rng = Random(485131)
    path, source = root / "terrain.asc", root / "locations.csv"
    for case in range(6):
        rows = [[rng.choice([0, 3, 5, 6, 9, None]) for _ in range(7)] for _ in range(5)]
        cells = [(x, y) for y, row in enumerate(rows) for x, z in enumerate(row) if z is not None]
        sites = [(p, rng.randrange(4)) for p in rng.sample(cells, case + 1)]
        step, radius, target = 2, 3 * case, case % 3
        path.write_text(grid_text(rows, step=step))
        site_table(source, rows, sites, step)
        flags = links(rows, sites, target, radius, step)
        for option in [[], ["possible"]]:
            _, counts = parse_grid(invoke("coverage", path, source, target, radius, *option).stdout)
            for y, row in enumerate(counts):
                for x, actual in enumerate(row):
                    if (x, y) in flags:
                        expected = sum(v is not False if option else v is True for v in flags[(x, y)])
                    else:
                        expected = None
                    assert expected == actual, (case, x, y, option, actual, expected)
    for csv in [[(3, 2, 0)], [(1, 0, 0)], [(1, 1, -3)], [(i, 1, 1) for i in range(17)]]:
        write_points(source, csv)
        invoke("coverage", path, source, 1, 12, expected=2)
    path.write_text(grid_text([[1] * 100] * 100))
    write_points(source, [(.5, .5, 0)])
    invoke("coverage", path, source, 0, 500, expected=2)
    invoke("coverage", path, source, 0, -1, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("Both coverage bounds matched individual analytical sight lines across six multi-site surveys.")
