from collections import defaultdict
from math import isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, parse_grid


def read_centers(paths):
    observations = defaultdict(dict)
    for i, path in enumerate(paths):
        fields, rows = parse_grid(path.read_bytes())
        step = fields["cellsize"]
        for y, row in enumerate(rows):
            for x, value in enumerate(row):
                east = fields["xllcorner"] + (x + .5) * step
                north = fields["yllcorner"] + (len(rows) - y - .5) * step
                cell = observations[east, north]
                if value is not None:
                    cell[i] = value
    return observations


def verify_grid(paths, mode, step, offsets=None):
    records = read_centers(paths)
    if offsets is None:
        offsets = [0] * len(paths)
    headers, values = parse_grid(invoke("mosaic", mode, *paths).stdout)
    cols, rows = zip(*records)
    assert headers["xllcorner"] == min(cols) - step / 2
    assert headers["yllcorner"] == min(rows) - step / 2
    assert headers["cellsize"] == step
    assert len(values[0]) == 1 + (max(cols) - min(cols)) / step
    assert len(values) == 1 + (max(rows) - min(rows)) / step
    for y, row in enumerate(values):
        for x, value in enumerate(row):
            samples = [v + offsets[i] for i, v in records[min(cols) + step * x, max(rows) - step * y].items()]
            if mode == "count":
                assert value == len(samples)
            elif not samples:
                assert value is None
            else:
                expected = dict(first=samples[0], last=samples[-1], min=min(samples), max=max(samples))
                target = expected.get(mode, sum(samples) / len(samples))
                assert isclose(value, target, rel_tol=1e-11, abs_tol=1e-10), (mode, x, y, value, target)


def create_tiles(root, rng, count, step, connected=False):
    paths = []
    for i in range(count):
        x, y = (rng.randrange(-9, 5) for _ in range(2))
        w, h = (rng.randrange(2, 8) for _ in range(2))
        if connected:
            x, y, w, h = i * 2, i % 2, 6, 4
        tile = [[rng.randrange(-300, 400) if rng.random() > .2 else None for _ in range(w)] for _ in range(h)]
        path = root / f"tile{i}.asc"
        path.write_text(grid_text(tile, x * step, y * step, step))
        paths.append(path)
    return paths


def check(root):
    rng = Random(16981)
    for n, step in [(2, 1), (3, 5), (7, .125), (16, 8)]:
        paths = create_tiles(root, rng, n, step)
        for mode in ["mean", "max", "min", "first", "last", "count"]:
            verify_grid(paths, mode, step)
        verify_grid([paths[0], paths[0]], "strict", step)
    odd = root / "odd.asc"
    odd.write_text(grid_text([[0]], west=1, south=1, step=8))
    for mode, files in [("mean", [paths[0], odd]), ("mean", paths + [odd]), ("min", [odd]),
                        ("guess", paths), ("strict", ["examples/west.asc", "examples/east.asc"])]:
        invoke("mosaic", mode, *files, expected=2)
    a, b = root / "a.tif", root / "b.tif"
    for file, code in [(a, 32630), (b, 32633)]:
        file.write_bytes(invoke("tiff", paths[0], "projected", code).stdout)
    invoke("mosaic", "first", paths[0], a, b, expected=2)
    assert parse_grid(invoke("mosaic", "strict", a, paths[0]).stdout)[1] == parse_grid(paths[0].read_bytes())[1]


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("All seven mosaic policies matched direct cell registration for sets of 2 to 16 grids. Checked mixed TIFF references.")
