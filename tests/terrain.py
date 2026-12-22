from fractions import Fraction
from math import atan, atan2, degrees, hypot, isclose, sqrt
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from geo import tags
from support import ROOT, grid_text, invoke, parse_grid, query
from tiff_support import encode


def solve(points):
    matrix = [[sum(p[i] * p[j] * w for p, w in points) for j in range(4)] for i in range(3)]
    for i in range(3):
        pivot = max(range(i, 3), key=lambda k: abs(matrix[k][i]))
        if matrix[pivot][i] == 0:
            return None
        matrix[i], matrix[pivot] = matrix[pivot], matrix[i]
        matrix[i] = [Fraction(v, matrix[i][i]) for v in matrix[i]]
        for k in range(3):
            if k != i:
                matrix[k] = [a - matrix[k][i] * b for a, b in zip(matrix[k], matrix[i])]
    return tuple(float(row[-1]) for row in matrix[:2])


def expected(rows, col, row, step):
    fields = dict.fromkeys(["east", "north", "slope", "aspect", "ruggedness", "tpi", "relief"])
    z = rows[row][col]
    if z is None:
        return fields | {"samples": 0}
    points = []
    differences = []
    for r in range(max(row - 1, 0), min(row + 2, len(rows))):
        for c in range(max(col - 1, 0), min(col + 2, len(rows[0]))):
            v = rows[r][c]
            if v is None:
                continue
            weight = 1 << (int(c == col) + int(r == row))
            points.append(((c * step, -r * step, 1, v), weight))
            if (r, c) != (row, col):
                differences.append(v - z)
    fields["samples"] = len(points)
    if differences:
        fields["tpi"] = -sum(differences) / len(differences)
        fields["ruggedness"] = sqrt(sum(d * d for d in differences) / len(differences))
        fields["relief"] = max([0] + differences) - min([0] + differences)
    gradient = solve(points)
    if gradient is not None:
        x, y = gradient
        fields.update(east=x, north=y, slope=degrees(atan(hypot(x, y))))
        if x or y:
            fields["aspect"] = degrees(atan2(-x, -y)) % 360
    return fields


def close(got, wanted):
    if got is None or wanted is None:
        assert got is wanted, (got, wanted)
    else:
        assert isclose(got, wanted, abs_tol=1e-8), (got, wanted)


def compare(path):
    rng = Random(87)
    for w, h, gaps in [(1, 4, 0), (7, 5, 0.1), (6, 8, 0.35), (5, 6, 0.6)]:
        rows = [[None if rng.random() < gaps else rng.randrange(-65, 87) for _ in range(w)] for _ in range(h)]
        path.write_text(grid_text(rows, step=6))
        fields = [[expected(rows, x, y, 6) for x in range(w)] for y in range(h)]
        for name in ("slope", "aspect", "ruggedness", "relief", "tpi"):
            f, layer = parse_grid(invoke("layer", path, name).stdout)
            assert f["cellsize"] == 6 and len(layer) == h
            for y in range(h):
                for x in range(w):
                    close(layer[y][x], fields[y][x][name])
        for x, y in [(0, 0), (w // 2, h // 2), (w - 1, h - 1)]:
            cell = query("terrain", path, x, y)
            for key, value in fields[y][x].items():
                close(cell[key], value)
    invoke("layer", path, "unknown", expected=2)
    path.write_bytes(encode([[2, 1], [1, 2]], tags=tags(geographic=True)))
    invoke("terrain", path, 0, 0, expected=2)
    invoke("layer", path, "slope", expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        compare(Path(folder) / "survey.asc")
    print("Five terrain layers matched exact rational plane fits and direct neighborhood statistics.")
