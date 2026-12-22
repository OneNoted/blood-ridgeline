from fractions import Fraction
from math import isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from gaps import classify
from seams import solve
from support import ROOT, grid_text, invoke, parse_grid, query


def reference(rows, limit):
    _, _, groups = classify(rows, limit)
    solution = {}
    for group in groups:
        keys = sorted(group)
        equations = [[Fraction(0)] * (len(keys) + 1) for _ in keys]
        for i, (x, y) in enumerate(keys):
            equations[i][i] = Fraction(4)
            for c, r in [(x + 1, y), (x, y + 1), (x - 1, y), (x, y - 1)]:
                if (c, r) in group:
                    equations[i][keys.index((c, r))] = Fraction(-1)
                else:
                    equations[i][-1] += rows[r][c]
        solution.update(zip(keys, solve(equations)))
    return solution, len(groups)


def verify(path, rows, limit):
    path.write_text(grid_text(rows, 50, -20, 2))
    filled, count = reference(rows, limit)
    report = query("repair", path, limit, "report")
    assert report["cells"] == len(filled) and report["groups"] == count
    output = parse_grid(invoke("repair", path, limit).stdout)[1]
    estimates = parse_grid(invoke("repair", path, limit, "estimates").stdout)[1]
    largest = 0
    for y, row in enumerate(rows):
        for x, z in enumerate(row):
            if (x, y) not in filled:
                assert output[y][x] == z and estimates[y][x] is None
            else:
                value = output[y][x]
                assert value == estimates[y][x] and isclose(value, filled[x, y], abs_tol=1e-7, rel_tol=0)
                average = (output[y][x - 1] + output[y][x + 1] + output[y - 1][x] + output[y + 1][x]) / 4
                largest = max(largest, abs(value - average))
    assert largest <= 1e-7 and isclose(report["maxDefect"], largest, abs_tol=1e-9)


def check(path):
    rng = Random(51942)
    for n in range(12):
        rows = [[rng.randrange(-999, 989) for _ in range(9)] for _ in range(8)]
        for y in range(1, 7):
            for x in range(1, 8):
                if rng.random() < .47:
                    rows[y][x] = None
        if n % 2:
            rows[2][0] = rows[2][1] = None
        verify(path, rows, n * 2 + 1)
    size = 21
    surface = [[999000 - x - 5 * y for x in range(size)] for y in range(size)]
    samples = [[v if x in (0, size - 1) or y in (0, size - 1) else None for x, v in enumerate(row)]
               for y, row in enumerate(surface)]
    path.write_text(grid_text(samples))
    output = parse_grid(invoke("repair", path, 361).stdout)[1]
    assert all(abs(output[y][x] - surface[y][x]) <= 1e-7 for y in range(size) for x in range(size))
    size = 66
    rough = [[rng.randrange(-999998, 999999) if x in (0, size - 1) or y in (0, size - 1) else None
              for x in range(size)] for y in range(size)]
    path.write_text(grid_text(rough))
    large = parse_grid(invoke("repair", path, 4096).stdout)[1]
    for y, row in enumerate(rough):
        for x, z in enumerate(row):
            if z is None:
                mean = (large[y - 1][x] + large[y + 1][x] + large[y][x - 1] + large[y][x + 1]) / 4
                assert abs(large[y][x] - mean) <= 1e-7
            else:
                assert large[y][x] == z
    for options in [(0,), (4097,), (2, "wrong")]:
        invoke("repair", path, *options, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Harmonic repairs matched 12 exact rational systems, preserved observations and restored a plane and verified all 4096 equations in a rough patch.")
