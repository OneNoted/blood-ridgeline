from fractions import Fraction
from math import hypot, isclose
from pathlib import Path
from tempfile import TemporaryDirectory

from sections import crossings, interpolate, patches, test_cases
from support import ROOT, grid_text, invoke, parse_grid, query


def reference(rows, start, end, eye, target, lift=True):
    base = rows[start[1]][start[0]] + eye
    top = rows[end[1]][end[0]] + target
    knots = [(t, v) for t in crossings(start, end)
             if (v := interpolate(rows, start, end, t)) is not None]
    pieces = list(patches(rows, start, end))
    unknown = sum(float(t - s) for s, t, coefficients in pieces if coefficients is None)

    def clearance(lift):
        rise = top + lift - base
        result = min(base + rise * t - z for t, z in knots)
        for start_t, end_t, coefficients in pieces:
            if coefficients is None:
                continue
            a, b, c = coefficients
            if a >= 0:
                continue
            time = Fraction(rise - b, 2 * a)
            if start_t < time < end_t:
                result = min(result, base - c + time * (rise - b - a * time))
        return result

    minimum = clearance(0)
    extra = None
    if lift and not unknown:
        extra = 0
        if minimum < -1e-10:
            low, high = Fraction(0), Fraction(1000000)
            for _ in range(64):
                mid = (low + high) / 2
                if clearance(mid) < 0:
                    low = mid
                else:
                    high = mid
            extra = high
    visible = False if minimum < -1e-10 else None if unknown else True
    return minimum, extra, visible, unknown


def check(path):
    for k, (rows, start, end) in enumerate(test_cases()):
        path.write_text(grid_text(rows, step=5))
        eye, target = k % 5, k % 3
        distance = 5 * hypot(start[0] - end[0], start[1] - end[1])
        result = query("sight", path, *start, *end, eye, target)
        minimum, extra, visible, unknown = reference(rows, start, end, eye, target)
        assert isclose(result["clearance"], minimum, abs_tol=1e-9)
        assert result["visible"] is visible and isclose(result["unknown"], unknown * distance, abs_tol=1e-9)
        if extra is None:
            assert result["extraTarget"] is None
        else:
            assert isclose(result["extraTarget"], extra, abs_tol=1e-8), (k, extra, result)
        reverse = query("sight", path, *end, *start, target, eye)
        assert reverse["visible"] is visible and isclose(reverse["clearance"], minimum, abs_tol=1e-9)
        if k % 5:
            continue
        radius = 30
        mask = parse_grid(invoke("viewshed", path, *start, eye, target, radius).stdout)[1]
        for y, row in enumerate(rows):
            for x, z in enumerate(row):
                if z is None or 5 * hypot(start[0] - x, start[1] - y) > radius:
                    expected = None
                else:
                    expected = reference(rows, start, (x, y), eye, target)[2]
                assert mask[y][x] == expected, (start, x, y, expected, mask[y][x])
    invoke("sight", path, *start, *end, -1, 0, expected=2)
    invoke("viewshed", path, *start, 1, 1, -3, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Continuous clearance, target lift and five viewsheds agreed with analytical minima and a binary search.")
