import math
from pathlib import Path
from random import Random
from statistics import fmean, pstdev
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, query


def compare(path):
    rng = Random(435)
    for k in range(24):
        w, h = rng.randrange(1, 13), rng.randrange(1, 14)
        west, south, size = rng.randrange(-50, 50), rng.randrange(-50, 50), rng.choice([0.25, 2, 10.5])
        numbers = [None if k == 0 or rng.random() < 0.3 else rng.randrange(-1200, 900) / 8 for _ in range(w * h)]
        rows = [numbers[i:i + w] for i in range(0, len(numbers), w)]
        data = grid_text(rows, west, south, size, -12001, bool(k % 2)).splitlines()
        header = data[:6]
        rng.shuffle(header)
        path.write_bytes(("\r\n".join([s.upper() for s in header] + data[6:]) + "\n").encode())
        stats = query("info", path)
        assert [stats[f] for f in ("cols", "rows", "west", "south", "cell")] == [w, h, west, south, size]
        assert [stats["east"], stats["north"]] == [west + w * size, south + h * size]
        kept = [v for v in numbers if v is not None]
        assert stats["valid"] == len(kept) and stats["missing"] == w * h - len(kept)

        def sample(i):
            row, col = divmod(i, w)
            return dict(row=row, col=col, x=west + (col + 0.5) * size, y=south + (h - row - 0.5) * size, z=numbers[i])

        i = rng.randrange(w * h)
        assert query("cell", path, i % w, i // w) == sample(i)
        if kept:
            assert stats["min"] == sample(numbers.index(min(kept)))
            assert stats["max"] == sample(numbers.index(max(kept)))
            assert math.isclose(stats["mean"], fmean(kept), abs_tol=1e-10)
            assert math.isclose(stats["deviation"], pstdev(kept), abs_tol=1e-10)
        else:
            assert all(stats[field] is None for field in ("min", "max", "mean", "deviation"))


def errors(path):
    raw = grid_text([[1, 2], [3, None]]).encode()
    for data in [b"", raw[:-6], raw + b"5\n", raw + b"\x00", raw + b"\xff",
                 raw.replace(b" 2\n", b" 18446744073709551616\n", 1), raw.replace(b"cellsize 1", b"cellsize -1"),
                 raw.replace(b"yllcorner", b"yllcenter"), raw.replace(b"3 -9999", b"1e500 -9999"),
                 raw.replace(b"1 2", b"0" * 65 + b" 2")]:
        path.write_bytes(data)
        invoke("info", path, expected=2)
    path.write_bytes(raw)
    for pos in [(2, 1), (-1, 1), (0, 2), (0, 0.5)]:
        invoke("cell", path, *pos, expected=2)
    invoke("info", path.parent, expected=2)
    invoke("info", path.parent / "missing", expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        path = Path(folder) / "survey.asc"
        compare(path)
        errors(path)
    print("24 grids matched independent registration, extrema, mean and population deviation. Bad grids failed cleanly.")
