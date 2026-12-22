from math import floor, fsum, hypot, isclose, sqrt
from pathlib import Path
from random import Random
from statistics import median
from tempfile import TemporaryDirectory

from png import decode
from support import ROOT, grid_text, invoke, parse_grid, query


def color(d, level, limit):
    if d is None:
        return bytes(4)
    ramp = (181, 56, 30) if d < 0 else (24, 87, 148)
    w = max(0, min(1, (abs(d) - level) / (limit - level)))
    rgb = [floor(.5 + a + w * (b - a)) for a, b in zip([248, 245, 229], ramp)]
    return bytes([*rgb, 255])


def validate(first, last, level, limit, area):
    actual = query("change", first, last, level)
    header, delta = parse_grid(invoke("delta", first, last, level).stdout)
    cols, rows, rgba = decode(invoke("change-png", first, last, limit, level).stdout)
    pairs = [parse_grid(invoke("ascii", path).stdout)[1] for path in [first, last]]
    assert cols == header["ncols"] == len(pairs[0][0]) and rows == len(delta) == len(pairs[1])
    raw = {}
    counts = dict(beforeOnly=0, afterOnly=0, neither=0)
    for r in range(rows):
        for c in range(cols):
            a, b = [v[r][c] for v in pairs]
            d = None
            if a is None:
                counts["neither" if b is None else "afterOnly"] += 1
            elif b is None:
                counts["beforeOnly"] += 1
            else:
                d = b - a
                raw[(c, r)] = d
            assert delta[r][c] == (0 if d is not None and abs(d) <= level else d)
            at = 4 * (r * cols + c)
            assert rgba[at:at + 4] == color(d, level, limit)
    assert all(actual[k] == v for k, v in counts.items())
    assert actual["paired"] == len(raw) and actual["pairedArea"] == area * len(raw)
    assert actual["stable"] == sum(abs(d) <= level for d in raw.values())
    for name, sign in [("cut", -1), ("fill", 1)]:
        keep = [d * sign for d in raw.values() if d * sign > level]
        result = actual[name]
        assert result["cells"] == len(keep) and result["area"] == len(keep) * area
        assert isclose(result["volume"], fsum(keep) * area)
    assert isclose(actual["netVolume"], fsum(d * area for d in raw.values() if abs(d) > level), abs_tol=1e-8)
    errors = actual["errors"]
    if not raw:
        assert errors is None
        return
    v = list(raw.values())
    mid = median(v)
    for name, x in [("median", mid), ("mad", median(abs(d - mid) for d in v)), ("mean", fsum(v) / len(v)),
                    ("mae", fsum(map(abs, v)) / len(v)), ("rmse", hypot(*v) / sqrt(len(v)))]:
        assert isclose(errors[name], x, abs_tol=1e-12), (name, errors[name], x)
    for name, method in [("min", min), ("max", max)]:
        location = method(raw, key=raw.get)
        c, r = location
        item = errors[name]
        assert (item["col"], item["row"], item["z"]) == (c, r, raw[location])
        assert item["x"] == header["xllcorner"] + (c + .5) * sqrt(area)
        assert item["y"] == header["yllcorner"] + (rows - r - .5) * sqrt(area)


def check(root):
    first, last = root / "before.asc", root / "after.asc"
    rng = Random(774612)
    for data in [[None], [0], [1, 0, None, -1, 3, 10, 4], [-1e6, 1e6, 1.5, None]]:
        for path in [first, last]:
            path.write_text(grid_text([[rng.choice(data) for _ in range(9)] for _ in range(7)], 5, 6, 4))
        for band in [0, 1, 7]:
            validate(first, last, band, 16, 16)
    first.write_bytes(invoke("align", "examples/knoll.asc", "examples/resurvey.asc", "area", 1).stdout)
    validate(first, "examples/resurvey.asc", .5, 3, 144)
    report = query("change", first, "examples/resurvey.asc", .5)
    assert report["paired"] == 24 and isclose(report["netVolume"], 670)
    invoke("change", first, last, expected=2)
    for cmd, *args in [("delta", -0.5), ("change", "inf"), ("change-png", 0), ("change-png", 5, 5)]:
        invoke(cmd, first, first, *args, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("Paired errors, thresholded earthwork and diverging change pixels matched 13 survey comparisons.")
