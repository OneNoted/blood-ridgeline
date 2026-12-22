from math import atan, cos, degrees, floor, isclose, radians, sin, sqrt
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, parse_grid, query


def ray(rows, c, r, azimuth, eye, cell, radius=3e9):
    width, nrows = len(rows[0]), len(rows)
    dx, dy = sin(radians(azimuth)), -cos(radians(azimuth))
    dx, dy = [v if abs(v) > 1e-12 else 0 for v in (dx, dy)]
    end = radius / cell
    cuts = {0}
    for base, size, velocity in [(c, width, dx), (r, nrows, dy)]:
        if velocity:
            bound = 0 if velocity < 0 else size - 1
            end = min(end, (bound - base) / velocity)
            cuts.update(round((j - base) / velocity, 11) for j in range(size))
    events = sorted({t for t in cuts if 1e-9 < t < end - 1e-9} | {0, end})
    observer = rows[r][c] + eye
    missing, matches = 0, []

    def terms(t):
        x, y = c + dx * t, r + dy * t
        for i in [floor(x), floor(x) + 1]:
            for j in [floor(y), floor(y) + 1]:
                if abs(x - i) >= 1 - 1e-9 or abs(y - j) >= 1 - 1e-9:
                    continue
                z = rows[j][i]
                if z is None:
                    return None
                yield i, j, z

    def height(t):
        value = 0
        for i, j, z in terms(t):
            value += z * (1 - abs(c + dx * t - i)) * (1 - abs(r + dy * t - j))
        return value

    def available(t):
        x, y = c + dx * t, r + dy * t
        return all(rows[j][i] is not None for i in [floor(x), floor(x) + 1]
                   for j in [floor(y), floor(y) + 1] if abs(x - i) < 1 - 1e-9 and abs(y - j) < 1 - 1e-9)

    for t in events[1:]:
        if available(t):
            z = height(t)
            matches.append(((z - observer) / t, t, z))
    for lo, hi in zip(events, events[1:]):
        mid = (lo + hi) / 2
        if not available(mid):
            missing += hi - lo
            continue
        a, b, d = 0, 0, -observer
        for i, j, z in terms(mid):
            sx = 1 if i >= c + dx * mid else -1
            sy = 1 if j >= r + dy * mid else -1
            px, py = 1 + sx * (c - i), 1 + sy * (r - j)
            vx, vy = dx * sx, dy * sy
            a += z * vx * vy
            b += z * (vx * py + vy * px)
            d += z * px * py
        if lo == 0 and eye == 0:
            matches.append((b, 0, observer))
        if a < -1e-12 and d < 0 and lo ** 2 < d / a < hi ** 2:
            t = sqrt(d / a)
            matches.append((a * t + b + d / t, t, height(t)))
    crest = None
    if matches:
        peak = max(v[0] for v in matches)
        slope, t, z = min((m for m in matches if m[0] >= peak - 1e-9), key=lambda m: m[1])
        crest = dict(angle=degrees(atan(slope / cell)), d=t * cell, z=z, x=(c + .5 + dx * t) * cell,
                     y=(nrows - r - .5 - dy * t) * cell)
    return dict(azimuth=azimuth, length=end * cell, unknown=missing * cell, crest=crest)


def compare(actual, expected):
    if isinstance(expected, dict):
        for key in expected:
            compare(actual[key], expected[key])
    elif expected is None:
        assert actual is None
    else:
        assert isclose(actual, expected, abs_tol=1e-6), (actual, expected)


def check(path):
    rng = Random(83981)
    tested = 0
    for k in range(6):
        rows = [[rng.randrange(-5, 28) if k % 2 == 0 or rng.random() > .15 else None
                 for _ in range(8)] for _ in range(7)]
        c, r = (0, 0) if k == 4 else (3, 3)
        rows[r][c] = 4
        eye = [0, 1.5, 4][k % 3]
        radius = 20 if k < 3 else 3.75
        path.write_text(grid_text(rows, step=2))
        skyline = query("skyline", path, c, r, eye, 64, radius)
        opening = []
        for i, item in enumerate(skyline["rays"]):
            result = ray(rows, c, r, 360 * i / 64, eye, 2, radius)
            compare(item, result)
            if result["crest"] and result["unknown"] == 0:
                opening.append(cos(radians(max(0, result["crest"]["angle"]))) ** 2)
            tested += 1
        compare(skyline["skyView"], sum(opening) / len(opening) if len(opening) == 64 else None)
        for azimuth in [0, 135, 308.27]:
            mask = parse_grid(invoke("shadow", path, azimuth, 25, radius).stdout)[1]
            for j, line in enumerate(rows):
                for i, z in enumerate(line):
                    expected = None
                    if z is not None:
                        result = ray(rows, i, j, azimuth, 0, 2, radius)
                        if result["crest"] and result["crest"]["angle"] > 25 + 1e-9:
                            expected = 0
                        elif not result["unknown"]:
                            expected = 1
                    assert mask[j][i] == expected, (j, i, azimuth, mask[j][i], expected)
    for cmd, *args in [("skyline", 3, 3, 0, 3), ("horizon", 3, 3, 1, 362), ("shadow", 20, -1), ("shadow", 20, 85, 0)]:
        invoke(cmd, path, *args, expected=2)
    return tested


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        count = check(Path(folder) / "hill.asc")
    print(f"Checked {count} horizon rays and 18 shadow grids against continuous bilinear coefficients in map space.")
