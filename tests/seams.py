from collections import defaultdict
from fractions import Fraction
from itertools import combinations
from math import isclose, sqrt
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from mosaic import create_tiles, read_centers, verify_grid
from support import ROOT, grid_text, invoke, query


def solve(system):
    for p in range(len(system)):
        pivot = system[p][p]
        system[p] = [v / pivot for v in system[p]]
        for r, row in enumerate(system):
            if r != p:
                system[r] = [v - row[p] * w for v, w in zip(row, system[p])]
    return [row[-1] for row in system]


def verify(paths, step):
    data = read_centers(paths)
    seams = defaultdict(list)
    n = len(paths)
    equations = [[Fraction(0)] * n for _ in range(n - 1)]
    for values in data.values():
        for i, j in combinations(sorted(values), 2):
            diff = Fraction(values[j]) - Fraction(values[i])
            seams[i, j].append(diff)
            for a, b, d in [(i, j, diff), (j, i, -diff)]:
                if a:
                    equations[a - 1][a - 1] += 1
                    if b:
                        equations[a - 1][b - 1] -= 1
                    equations[a - 1][-1] += d
    expected = [0] + solve(equations)
    report = query("seams", *paths)
    assert report["groups"] == 1 and len(report["tiles"]) == n
    for i, tile in enumerate(report["tiles"]):
        assert tile["anchor"] == 0 and tile["id"] == i and isclose(tile["add"], expected[i], abs_tol=1e-10)
    assert len(report["seams"]) == len(seams)
    total, squares, adjusted = 0, 0, 0
    for edge in report["seams"]:
        i, j = edge["first"], edge["second"]
        pairs = seams.pop((i, j))
        residuals = [x + expected[j] - expected[i] for x in pairs]
        total += len(pairs)
        squares += sum(x * x for x in pairs)
        after = sum(v * v for v in residuals)
        adjusted += after
        assert edge["pairs"] == len(pairs)
        assert isclose(edge["mean"], sum(pairs) / len(pairs), abs_tol=1e-10)
        assert isclose(edge["correctedMean"], sum(residuals) / len(pairs), abs_tol=1e-10)
        assert isclose(edge["residualRms"], sqrt(after / len(pairs)), abs_tol=1e-10)
    assert not seams and total == report["pairs"]
    assert isclose(report["rawRms"], sqrt(squares / total), abs_tol=1e-10)
    assert isclose(report["residualRms"], sqrt(adjusted / total), abs_tol=1e-10)
    assert adjusted <= squares
    verify_grid(paths, "level", step, expected)


def check(root):
    rng = Random(458764)
    for count in [2, 4, 9, 16]:
        paths = create_tiles(root, rng, count, 10, connected=True)
        verify(paths, 10)
        verify(list(reversed(paths)), 10)
    verify([ROOT / "examples" / f"{name}.asc" for name in ("west", "east", "north")], 10)
    extra = root / "extra.asc"
    extra.write_text(grid_text([[0]], west=700, south=10, step=10))
    report = query("seams", paths[0], extra, paths[1])
    assert report["groups"] == 2 and [v["anchor"] for v in report["tiles"]] == [0, 1, 0]
    invoke("mosaic", "level", paths[0], extra, paths[1], expected=2)
    separated = query("seams", paths[0], extra)
    assert not separated["seams"] and separated["residualRms"] is None and separated["rawRms"] is None


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("Nine height networks matched exact rational elimination, paired residuals and adjusted mosaics. Checked separate groups.")
