from math import cos, floor, hypot, isclose, radians, sin, sqrt
from pathlib import Path
from tempfile import TemporaryDirectory

from geo import tags
from hgt import sparse_tile
from support import ROOT, invoke, parse_grid, query
from tiff_support import encode


A = 6378137
B = A * (1 - 1 / 298.257223563)


def ecef(lon, lat):
    u, v = radians(lon), radians(lat)
    den = hypot(A * cos(v), B * sin(v))
    return A**2 * cos(v) * cos(u) / den, A**2 * cos(v) * sin(u) / den, B**2 * sin(v) / den


def axes(lon, lat):
    base = ecef(lon, lat)
    u, v = radians(lon), radians(lat)
    axes = [(-sin(u), cos(u), 0), (-cos(u) * sin(v), -sin(u) * sin(v), cos(v))]

    def project(p, q):
        point = ecef(p, q)
        return tuple(sum((c - b) * a for a, b, c in zip(axis, base, point)) for axis in axes)

    def back(x, y):
        p, q = lon, lat
        for _ in range(10):
            e, n = project(p, q)
            if hypot(e - x, n - y) < 1e-7:
                return p, q
            delta = 1e-5
            e1, n1 = project(p + delta, q)
            e2, n2 = project(p, q + delta)
            det = (e1 - e) * (n2 - n) - (e2 - e) * (n1 - n)
            p += delta * ((x - e) * (n2 - n) - (y - n) * (e2 - e)) / det
            q += delta * ((y - n) * (e1 - e) - (x - e) * (n1 - n)) / det
        raise AssertionError("inverse did not converge")

    return project, back


def sample(rows, c, r):
    c = round(c * 2) / 2 if abs(c * 2 - round(c * 2)) < 2e-8 else c
    r = round(r * 2) / 2 if abs(r * 2 - round(r * 2)) < 2e-8 else r
    if not (0 <= c <= len(rows[0]) - 1 and 0 <= r <= len(rows) - 1):
        return None, None
    nearest = rows[floor(r + .5)][floor(c + .5)]
    total = 0
    for i in [floor(r), floor(r) + 1]:
        for j in [floor(c), floor(c) + 1]:
            weight = (1 - abs(i - r)) * (1 - abs(j - c))
            if weight:
                if rows[i][j] == -9999:
                    return None, None if nearest == -9999 else nearest
                total += rows[i][j] * weight
    return total, nearest


def fixture(path, west, north, step, rows):
    fields = tags(geographic=True, marker="-9999")
    fields[33550] = 12, [step, step, 0]
    fields[33922] = 12, [0, 0, 0, west - step / 2, north + step / 2, 0]
    path.write_bytes(encode(rows, "h", ">", 2, fields))


def check_grid(path, lon, lat, delta):
    rows = [[-9999 if (c + r * 2) % 13 == 0 else c * 3 - r * 6 + r * c for c in range(9)] for r in range(7)]
    west, north = lon - 4 * delta, lat + 3 * delta
    fixture(path, west, north, delta, rows)
    origin = query("local", path)
    assert isclose(origin["longitude"], lon, abs_tol=1e-12) and isclose(origin["latitude"], lat, abs_tol=1e-12)
    forward, inverse = axes(lon, lat)
    for u, v in [(lon, lat), (west, north), (lon + delta * 2.71, lat - delta * 2.93)]:
        xy = query("local", path, u, v)
        projected = forward(u, v)
        assert hypot(xy["x"] - projected[0], xy["y"] - projected[1]) < 1e-6
        geo = query("geographic", path, *projected)
        assert hypot(geo["longitude"] - u, geo["latitude"] - v) < 1e-10
    step = delta * 49000
    f, smooth = parse_grid(invoke("metric", path, step).stdout)
    other, snapped = parse_grid(invoke("metric", path, step, "nearest").stdout)
    assert f == other and f["cellsize"] == step
    x0 = f["xllcorner"] + step / 2
    y0 = f["yllcorner"] + step * (f["nrows"] - .5)
    assert isclose(-x0 / step, round(-x0 / step)) and isclose(y0 / step, round(y0 / step))
    for j in range(len(rows)):
        for i in range(len(rows[0])):
            x, y = forward(west + i * delta, north - j * delta)
            assert x0 - 1e-6 <= x <= -x0 + 1e-6
            assert y0 - (f["nrows"] - 1) * step - 1e-6 <= y <= y0 + 1e-6
    for r, line in enumerate(smooth):
        for c, value in enumerate(line):
            p, q = inverse(x0 + c * step, y0 - r * step)
            reference, nearest = sample(rows, (p - west) / delta, (north - q) / delta)
            if value is None or reference is None:
                assert value == reference, (c, r, value, reference)
            else:
                assert abs(value - reference) < 1e-6
            assert snapped[r][c] == nearest


def check(root):
    path = root / "coordinates.tif"
    for lon, lat, delta in [(12, 51.25, 1 / 3600), (-178, -62, .5), (0, 0, .75), (15, 86, .125)]:
        check_grid(path, lon, lat, delta)
    for spacing in [.001, 1 / 3600, .00001]:
        fixture(path, 12 - spacing / 2, 51.25 + spacing / 2, spacing, [[1, 2], [3, 4]])
        cells = parse_grid(invoke("metric", path, 5000, "nearest").stdout)[1]
        assert cells[1][1] == 4
    for args in [("metric", path, 0), ("metric", path, 3, "bad"), ("local", path, 55, 9),
                 ("geographic", path, 2e8, 0), ("metric", "examples/knoll.asc", 100)]:
        invoke(*args, expected=2)
    tile = root / "S03E047.hgt"
    sparse_tile(tile, 3601, {(1800, 1800): 91})
    path.write_bytes(invoke("hgt", tile, 1796, 1796, 9, 9).stdout)
    planar = root / "metric.asc"
    planar.write_bytes(invoke("metric", path, 30).stdout)
    info = query("info", planar)
    assert info["max"]["z"] == 91 and info["max"]["x"] == info["max"]["y"] == 0
    central = query("terrain", planar, 5, 5)
    _, z = parse_grid(planar.read_bytes())
    north = sum((z[4][x] - z[6][x]) * k for x, k in zip((4, 5, 6), (1, 2, 1))) / 240
    east = sum((z[y][6] - z[y][4]) * k for y, k in zip((4, 5, 6), (1, 2, 1))) / 240
    assert isclose(central["north"], north, abs_tol=1e-14)
    assert isclose(central["east"], east, abs_tol=1e-14)
    route = query("route", planar, 2, 5, 8, 5)["features"][0]
    assert isclose(route["properties"]["length"], (4 + 2 * sqrt(2)) * 30)
    assert max(pt[2] for pt in route["geometry"]["coordinates"]) < 3


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("SRTM-to-route and four latitudes matched Cartesian basis projections and numerical inverses.")
