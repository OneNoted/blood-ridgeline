from math import isclose, prod
from pathlib import Path
from statistics import fmean
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, parse_grid, query


def interpolate(rows, x, y):
    x = min(max(x, 0), len(rows[0]) - 1)
    y = min(max(y, 0), len(rows) - 1)
    contributions = []
    for r, row in enumerate(rows):
        for c, value in enumerate(row):
            weight = prod(max(0, 1 - abs(a - b)) for a, b in [(r, y), (c, x)])
            if weight:
                if value is None:
                    return None
                contributions.append(value * weight)
    return sum(contributions)


def compare(a, b):
    if a is None or b is None:
        assert a is b, (a, b)
    else:
        assert isclose(a, b, abs_tol=1e-10), (a, b)


def check(path):
    rows = [[-9999, 2, None, 7], [5, 6, 8, 11], [4, 3, None, None], [100, 8, None, None]]
    path.write_text(grid_text(rows, -8, 10, 4, missing=7777, centered=True))
    fields, values = parse_grid(invoke("ascii", path).stdout)
    assert rows == values and fields["xllcorner"] == -8 and fields["yllcorner"] == 10
    for i, j in [(0, 0), (0.25, 0.3), (2, 0.1), (2.1, 1), (-0.5, 3.5), (3.5, -0.5), (1, 3)]:
        x = -6 + 4 * i
        y = 24 - 4 * j
        compare(query("sample", path, x, y)["z"], interpolate(rows, i, j))
    assert query("sample", path, -4, 22, "nearest")["z"] == rows[1][1]
    for factor in [1, 2, 3, 5]:
        fields, fine = parse_grid(invoke("refine", path, factor).stdout)
        assert fields["cellsize"] * factor == 4 and len(fine) == 4 * factor
        for r, row in enumerate(fine):
            for c, z in enumerate(row):
                compare(z, interpolate(rows, (c + 0.5) / factor - 0.5, (r + 0.5) / factor - 0.5))
    for factor in [1, 2, 4]:
        fields, coarse = parse_grid(invoke("coarsen", path, factor).stdout)
        assert fields["cellsize"] == 4 * factor
        for r, row in enumerate(coarse):
            for c, z in enumerate(row):
                block = [v for strip in rows[r * factor:(r + 1) * factor]
                         for v in strip[c * factor:(c + 1) * factor] if v is not None]
                compare(z, fmean(block) if block else None)
    for x, y, w, h in [(0, 0, 1, 4), (0, 1, 4, 3), (1, 1, 2, 2), (3, 3, 1, 1)]:
        fields, crop = parse_grid(invoke("crop", path, x, y, w, h).stdout)
        assert fields["xllcorner"] == -8 + x * 4 and fields["yllcorner"] == 26 - (y + h) * 4
        assert crop == [row[x:x + w] for row in rows[y:y + h]]
    for cmd, *args in [("sample", 0, 26.1), ("sample", 0, 20, "bad"), ("crop", 2, 1, 3, 2),
                       ("refine", "18446744073709551615"), ("coarsen", 3), ("coarsen", 0)]:
        invoke(cmd, path, *args, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Bilinear weights, open and missing samples, block means and crop footprints matched.")
