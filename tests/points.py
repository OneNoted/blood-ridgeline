from math import hypot, isclose
from pathlib import Path
from random import Random
from statistics import fmean, pstdev
from tempfile import TemporaryDirectory
import csv
import io

from support import ROOT, grid_text, invoke, query


def nearest(points, x, y, limit, radius, skip=None):
    distances = [(hypot(p[0] - x, p[1] - y), i) for i, p in enumerate(points) if i != skip]
    return sorted(item for item in distances if item[0] <= radius)[:limit]


def write_points(path, points):
    path.write_text("X,Y,Z\r\n" + "".join(f"{x}, {y}, {z}\r\n" for x, y, z in points))


def check_points(path):
    rng = Random(4855)
    groups = [
        [(3, 4, 12), (-3, 4, -9999), (0, -5, 5), (4, 3, 7), (5, 0, 3), (0, 5, 0)],
        [(0, i, 5 - i) for i in range(-50, 51)],
        [(v % 7, v // 7, v / 3) for v in range(128)],
        [(x / 8, y / 4, rng.randrange(-8, 24)) for x, y in rng.sample([(i, j) for i in range(-50, 50)
                                                                       for j in range(-4, 46)], 186)]
    ]
    tested = 0
    for group in groups:
        rng.shuffle(group)
        write_points(path, group)
        extent = query("points", path)
        xs, ys, zs = zip(*group)
        assert extent["count"] == len(group)
        assert [extent[k] for k in ("west", "east", "south", "north", "min", "max")] == [
            min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)]
        assert isclose(extent["mean"], fmean(zs), abs_tol=1e-12) and isclose(extent["stddev"], pstdev(zs))
        queries = [(0, 0, 1, 5), (0, 0, 3, 5), (0, 0, 6, 5), (2, 1, 32, 500), (*group[0][:2], 4, 0)]
        for _ in range(5):
            queries.append((rng.random() * 8, rng.random() * 10, rng.randrange(1, 33), rng.random() * 20))
        for args in queries:
            result = query("near", path, *args)["neighbors"]
            expected = nearest(group, *args)
            for hit, (distance, number) in zip(result, expected, strict=True):
                assert hit["id"] == number and isclose(hit["distance"], distance)
                assert [hit[k] for k in "xyz"] == list(group[number])
            tested += 1
    for args in [(0, 0, 0, 1), (0, 0, 33, 1), (0, 0, 5, -1), ("NaN", 1, 1, 1), (1e11, 0, 1, 1)]:
        invoke("near", path, *args, expected=2)
    for malformed in [b"1,2,\xff\n", b"1,2,3\n\n1,2,3", b"4,3,7\nx,y,z", b"5,3,7," + b"," * 255,
                      b"X,Y,Z\n", b"1,0,1e9", b"0,0,5\n1,0,9\n-0,0,2", b"0,1,1\n" * 32769]:
        path.write_bytes(malformed)
        invoke("points", path, expected=2)
    return tested


def check_export(path):
    rows = [[-9999, 0.000003, 5], [12.5, None, 999999], [None, None, None]]
    path.write_text(grid_text(rows, west=-2, south=4, step=.25, missing=-2000000, centered=True))
    data = list(csv.reader(io.StringIO(invoke("xyz", path).stdout.decode())))
    assert data[0] == ["x", "y", "z"]
    assert [tuple(map(float, s)) for s in data[1:]] == [
        (-2 + (c + .5) / 4, 4 + (2.5 - r) / 4, height)
        for r, line in enumerate(rows) for c, height in enumerate(line) if height is not None]


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        count = check_points(Path(folder) / "survey.csv")
        check_export(Path(folder) / "site.asc")
    print(f"XYZ export and {count} indexed neighbor searches matched exhaustive planar checks.")
