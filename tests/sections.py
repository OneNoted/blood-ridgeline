from fractions import Fraction
from itertools import product
from math import hypot, isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, query


def crossings(start, end):
    return sorted({Fraction(0), Fraction(1)} | {
        Fraction(k, abs(b - a)) for a, b in zip(start, end) for k in range(1, abs(b - a))})


def at(start, end, t):
    return tuple(Fraction(a) + t * (b - a) for a, b in zip(start, end))


def interpolate(rows, start, end, t):
    x, y = at(start, end, t)
    z = Fraction(0)
    for i, j in product((int(x), int(x) + 1), (int(y), int(y) + 1)):
        weight = (1 - abs(x - i)) * (1 - abs(y - j))
        if not weight:
            continue
        if rows[j][i] is None:
            return None
        z += weight * rows[j][i]
    return z


def patches(rows, start, end):
    events = crossings(start, end)
    for s, t in zip(events, events[1:]):
        x, y = at(start, end, (s + t) / 2)
        col, row = int(x), int(y)
        c0, r0 = start
        dx, dy = end[0] - c0, end[1] - r0
        a = b = c = 0
        missing = False
        for i, j in product(range(2), range(2)):
            signx, signy = 2 * i - 1, 2 * j - 1
            u, v = 1 - i + signx * (c0 - col), 1 - j + signy * (r0 - row)
            du, dv = signx * dx, signy * dy
            if (u == 0 and du == 0) or (v == 0 and dv == 0):
                continue
            z = rows[row + j][col + i]
            if z is None:
                missing = True
                break
            a += z * du * dv
            b += z * (u * dv + v * du)
            c += z * u * v
        yield s, t, None if missing else (a, b, c)


def path_stats(rows, start, end):
    times = set(crossings(start, end))
    unknown = Fraction(0)
    for s, t, coefficients in patches(rows, start, end):
        times.add((s + t) / 2)
        if coefficients is None:
            unknown += t - s
            continue
        a, b, _ = coefficients
        if a and s < Fraction(-b, 2 * a) < t:
            times.add(Fraction(-b, 2 * a))
    samples = [(t, interpolate(rows, start, end, t)) for t in sorted(times)]
    changes = [v - u for (_, u), (_, v) in zip(samples, samples[1:]) if u is not None and v is not None]
    return samples, unknown, sum(max(0, d) for d in changes), -sum(min(0, d) for d in changes)


def test_cases():
    rng = Random(7834)
    for k in range(22):
        rows = [[rng.randrange(-5, 15) if k % 3 or rng.random() > 0.1 else None
                 for _ in range(9)] for _ in range(7)]
        start = (0, 0) if k % 2 else (8, 6)
        end = (k % 9, k % 7)
        if end == start:
            end = (1, 1)
        rows[start[1]][start[0]], rows[end[1]][end[0]] = 0, 2
        yield rows, start, end


def check(path):
    for rows, start, end in test_cases():
        path.write_text(grid_text(rows, step=5))
        stats = query("profile", path, *start, *end)
        samples, unknown, up, down = path_stats(rows, start, end)
        distance = 5 * hypot(start[0] - end[0], start[1] - end[1])
        for key, value in {"length": distance, "unknown": distance * unknown, "ascent": up, "descent": down}.items():
            assert isclose(stats[key], float(value), abs_tol=1e-9), (key, stats[key], value)
        assert len(samples) == len(stats["samples"]), (start, end, samples, stats["samples"])
        for item, (t, z) in zip(stats["samples"], samples):
            x, y = at(start, end, t)
            assert isclose(item["x"], (float(x) + 0.5) * 5) and isclose(item["y"], (6.5 - float(y)) * 5)
            assert isclose(item["d"], t * distance, abs_tol=1e-10)
            assert item["z"] is None if z is None else isclose(item["z"], float(z), abs_tol=1e-10)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Bilinear section stations, extrema, measured ascent and gaps matched exact polynomial coefficients.")
