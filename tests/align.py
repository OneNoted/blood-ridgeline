from fractions import Fraction
from math import floor
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, parse_grid
from transform import compare, interpolate


def squares(rows, frame):
    west, south, size = map(lambda x: Fraction(str(x)), frame)
    for r, line in enumerate(rows):
        for c, value in enumerate(line):
            x = west + c * size
            y = south + (len(rows) - 1 - r) * size
            yield c, r, value, (x, y, x + size, y + size)


def overlap(a, b):
    return max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))


def expected(rows, source, target):
    west, south, size = map(lambda x: Fraction(str(x)), source)
    contributions = [(overlap(target, rect), z) for _, _, z, rect in squares(rows, source) if z is not None]
    area = sum(weight for weight, _ in contributions)
    amount = sum(weight * z for weight, z in contributions)
    portion = area / (target[2] - target[0]) ** 2
    mean = float(amount / area) if area else None
    x = ((target[0] + target[2]) / 2 - west) / size
    y = len(rows) - ((target[1] + target[3]) / 2 - south) / size
    nearest, linear = None, None
    if 0 <= x <= len(rows[0]) and 0 <= y <= len(rows):
        nearest = rows[min(len(rows) - 1, floor(y))][min(len(rows[0]) - 1, floor(x))]
        linear = interpolate(rows, x - Fraction(1, 2), y - Fraction(1, 2))
    return float(portion), mean, mean if portion >= Fraction(1, 2) else None, nearest, linear


def check(root):
    source, target = root / "in.asc", root / "template.asc"
    rng = Random(72744)
    frames = [((-6, 8, 3), (-5, 6, 2)), ((0, 0, .1), (.05, -.05, .2)),
              ((300000, 5000000, 5), (300006.25, 5000001.25, 2.5)),
              ((0, 0, 1), (-5, 0, 5)), ((5, -2, 1), (6.25, -2.25, .5))]
    for base, dest in frames:
        rows = [[rng.choice([None, 5, 12, 0, -83, 242]) for _ in range(6)] for _ in range(4)]
        template = [[None if (c + r) % 2 else 1 for c in range(8)] for r in range(6)]
        source.write_text(grid_text(rows, *base))
        target.write_text(grid_text(template, *dest))
        fields = {}
        for method in [("coverage",), ("area",), ("area", 0.5), ("nearest",), ("linear",)]:
            header, result = parse_grid(invoke("align", source, target, *method).stdout)
            assert [header[k] for k in ("xllcorner", "yllcorner", "cellsize")] == list(dest)
            fields[method] = result
        for c, r, _, rect in squares(template, dest):
            for (method, result), value in zip(fields.items(), expected(rows, base, rect), strict=True):
                try:
                    compare(result[r][c], value)
                except AssertionError as error:
                    raise AssertionError((method, base, dest, c, r, error)) from error
    for args in [("area", -1), ("area", 1.01), ("coverage", 0), ("linear", 1), ("mode",)]:
        invoke("align", source, target, *args, expected=2)
    a, b = root / "first.tif", root / "second.tif"
    for path, code in [(a, 3006), (b, 32632)]:
        path.write_bytes(invoke("tiff", source, "projected", code).stdout)
    invoke("align", a, b, "area", expected=2)
    b.write_bytes(invoke("tiff", source, "geographic", 4326).stdout)
    invoke("align", b, b, "nearest", expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("Center estimates and weighted overlaps matched rational rectangles on five offset grids.")
