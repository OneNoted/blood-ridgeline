from fractions import Fraction as F
from math import fsum, hypot, isclose, sqrt
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
import csv
import io

from points import write_points
from support import ROOT, grid_text, invoke, parse_grid, query


def solve(rows):
    for col in range(3):
        choice = next((i for i in range(col, 3) if rows[i][col]), None)
        if choice is None:
            return None
        rows[col], rows[choice] = rows[choice], rows[col]
        rows[col] = [v / rows[col][col] for v in rows[col]]
        for k in range(3):
            if k != col:
                rows[k] = [a - rows[k][col] * b for a, b in zip(rows[k], rows[col])]
    return rows[2][-1]


def estimates(points, x, y, limit, radius, skip=None):
    distances = [((a - x) ** 2 + (b - y) ** 2, i, (a, b, F(1), z))
                 for i, (a, b, z) in enumerate(points) if i != skip]
    use = sorted(d for d in distances if d[0] <= radius ** 2)[:limit]
    result = dict(count=len(use), distance=None, nearest=None, idw=None, plane=None)
    if not use:
        return result
    result.update(distance=sqrt(use[0][0]), nearest=use[0][2][-1])
    if not use[0][0]:
        result.update(idw=result["nearest"], plane=result["nearest"])
        return result
    result["idw"] = sum(row[3] / d for d, _, row in use) / sum(F(1, d) for d, _, _ in use)
    system = [[sum(row[i] * row[j] / d for d, _, row in use) for j in range(4)] for i in range(3)]
    for j in range(4):
        system[0][j] -= system[2][j] * x
        system[1][j] -= system[2][j] * y
    for i in range(3):
        system[i][0] -= system[i][2] * x
        system[i][1] -= system[i][2] * y
    value = solve(system)
    if value is not None and abs(value) <= 1e6:
        result["plane"] = value
    return result


def compare(actual, reference):
    if actual is None or reference is None:
        assert actual is reference, (actual, reference)
    else:
        assert isclose(actual, reference, abs_tol=1e-10, rel_tol=1e-10), (actual, reference)


def check_validation(file, points, k, radius):
    held = list(csv.DictReader(io.StringIO(invoke("holdouts", file, k, radius).stdout.decode())))
    report = query("assess", file, k, radius)
    assert report["observations"] == len(held) == len(points)
    errors = {method: [] for method in ("nearest", "idw", "plane")}
    for i, ((x, y, z), record) in enumerate(zip(points, held, strict=True)):
        assert int(record["id"]) == i and [F(record[v]) for v in "xyz"] == [x, y, z]
        values = estimates(points, x, y, k, radius, i)
        for key, value in values.items():
            compare(float(record[key]) if record[key] else None, value)
            if value is not None and key in errors:
                errors[key].append(value - z)
    for method, v in errors.items():
        result = report[method]
        n = len(v)
        assert result["predicted"] == n and result["unknown"] == len(points) - n
        if n == 0:
            assert result["errors"] is None
            continue
        mid = median(v)
        for key, reference in [("bias", fsum(v) / n), ("mae", fsum(map(abs, v)) / n), ("rmse", hypot(*v) / sqrt(n)),
                               ("median", mid), ("mad", median(abs(d - mid) for d in v)), ("maxAbs", max(map(abs, v)))]:
            compare(result["errors"][key], reference)


def check(root):
    source, template = root / "observations.csv", root / "template.asc"
    template.write_text(grid_text([[None] * 8 for _ in range(7)], west=-2, south=-1, step=2))
    stations = [(0, 0, 7), (0, 4, 12), (4, 3, 5), (9, 0, 1), (12, 4, 7), (5, 6, 8),
                (5, 2, 1), (9, 10, 4), (6, 7, 9), (0, 12, 3), (3, 4, 2), (60, 39, 3)]
    write_points(source, stations)
    points = [tuple(map(F, p)) for p in stations]
    for k, radius in [(1, 0), (3, 3), (8, 24), (16, 200)]:
        check_validation(source, points, k, radius)
        grids = {method: parse_grid(invoke("interpolate", source, template, method, k, radius).stdout)[1]
                 for method in ["nearest", "idw", "plane", "distance", "count"]}
        for r in range(7):
            for c in range(8):
                for key, v in estimates(points, F(2 * c - 1), F(12 - 2 * r), k, radius).items():
                    compare(grids[key][r][c], v)
    line = [(300000000 + i, 500000000, i * 2) for i in range(9)]
    write_points(source, line)
    check_validation(source, [tuple(map(F, p)) for p in line], 4, 6)
    source.write_bytes(invoke("xyz", "examples/notch.asc").stdout)
    actual = invoke("interpolate", source, "examples/notch.asc", "plane", 1, 0).stdout
    assert actual == invoke("ascii", "examples/notch.asc").stdout
    for args in [("other", 2, 3), ("plane", 0, 2), ("idw", 3, -1)]:
        invoke("interpolate", source, template, *args, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("Five gridding methods and withheld predictions matched exact rational elimination and exhaustive search.")
