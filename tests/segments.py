from fractions import Fraction
from itertools import product
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, query


def edge(a, b):
    return tuple(sorted(tuple(round(float(v), 9) for v in point) for point in (a, b)))


def reference(rows, levels):
    output = set()
    for r in range(len(rows) - 1):
        for c in range(len(rows[0]) - 1):
            values = [rows[r][c], rows[r][c + 1], rows[r + 1][c + 1], rows[r + 1][c]]
            if None in values:
                continue
            x, y = 41 + 2 * c, -9 + (len(rows) - 1 - r) * 2
            corners = [(x, y), (x + 2, y), (x + 2, y - 2), (x, y - 2)]
            for level in levels:
                offsets = [Fraction(v) - Fraction(level) for v in values]
                hits = []
                for i, j in [(0, 1), (1, 2), (2, 3), (3, 0)]:
                    a, b = offsets[i], offsets[j]
                    if (a >= 0) == (b >= 0):
                        continue
                    u = a / (a - b)
                    hits.append((*[s * (1 - u) + t * u for s, t in zip(corners[i], corners[j])], level))
                if not hits:
                    continue
                pairs = [(0, 1)]
                if len(hits) == 4:
                    a, b, d, e = offsets
                    mixed = a - b + d - e
                    sx, sy = (a - e) / mixed, (a - b) / mixed
                    saddle = a + (b - a) * sx + (e - a) * sy + mixed * sx * sy
                    connected = saddle == 0 or (saddle > 0) == (a >= 0)
                    pairs = [(0, 1), (2, 3)] if connected else [(0, 3), (1, 2)]
                for i, j in pairs:
                    if hits[i] != hits[j]:
                        output.add(edge(hits[i], hits[j]))
    return output


def cases():
    for values in product([-1, 2], repeat=4):
        yield [values[:2], values[2:]], [0]
    rng = Random(534)
    yield [[0, 4, 0], [1, 4, 2], [1, 4, 0]], [4]
    yield [[1, -3], [-2, 6]], [0]
    yield [[3, -1], [-45, 15]], [0]
    yield [[1, None, 2], [2, 0, 1]], [1]
    for k in range(10):
        yield [[None if k % 2 and rng.random() < 0.1 else rng.randrange(-8, 8)
                for _ in range(8)] for _ in range(7)], [-3.5, 0, 2, 4.5]


def check(path):
    for rows, levels in cases():
        path.write_text(grid_text(rows, 40, -10, 2))
        data = query("segments", path, *levels)
        assert data["type"] == "FeatureCollection"
        expected = reference(rows, levels)
        actual = set()
        for feature in data["features"]:
            a, b = feature["geometry"]["coordinates"]
            assert a != b and a[2] == b[2] == feature["properties"]["level"]
            actual.add(edge(a, b))
        assert len(actual) == len(data["features"])
        assert actual == expected, (actual - expected, expected - actual)
    invoke("segments", path, 1, 1, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("All 16 sign patterns and masked multilevel grids matched exact rational crossings and saddle heights.")
