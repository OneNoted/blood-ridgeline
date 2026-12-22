from collections import Counter
from itertools import combinations
from math import dist, fsum, hypot, isclose
from pathlib import Path
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, query


def cross(a, b, c):
    x, y, z = (p - q for p, q in zip(b, a))
    u, v, w = (p - q for p, q in zip(c, a))
    return y * w - z * v, z * u - x * w, x * v - y * u


def expected(rows, step):
    points = {(c, r): (step * c, step * (len(rows) - 1 - r), z)
              for r, line in enumerate(rows) for c, z in enumerate(line) if z is not None}
    faces = set()
    for r in range(len(rows) - 1):
        for c in range(len(rows[0]) - 1):
            box = [(c, r), (c + 1, r), (c, r + 1), (c + 1, r + 1)]
            present = [v for v in box if v in points]
            diagonal = set()
            if len(present) == 4:
                pair = [(box[0], box[3]), (box[1], box[2])]
                diagonal = set(min(pair, key=lambda ends: abs(points[ends[0]][2] - points[ends[1]][2])))
            faces.update(frozenset(points[k] for k in group) for group in combinations(present, 3)
                         if diagonal.issubset(group))
    return faces


def decode_obj(data):
    vertices, faces = [], []
    for line in data.decode().splitlines():
        name, *fields = line.split()
        assert len(fields) == 3
        if name == "v":
            assert not faces
            vertices.append(tuple(map(float, fields)))
        else:
            assert name == "f"
            triangle = tuple(vertices[int(i) - 1] for i in fields)
            assert all(1 <= int(i) <= len(vertices) for i in fields)
            assert cross(*triangle)[2] > 0
            faces.append(triangle)
    assert len(vertices) == len(set(vertices)) and set(vertices) == {p for face in faces for p in face}
    return vertices, faces


def boundary(faces):
    edges = Counter((a, b) for a, b, c in faces for a, b in [(a, b), (b, c), (c, a)])
    assert all(n == 1 for n in edges.values())
    return [(v, w) for v, w in edges if (w, v) not in edges]


def verify(rows, step, path):
    path.write_text(grid_text(rows, west=31, south=-7, step=step))
    stats = query("mesh", path)
    assert stats["origin"] == [31 + step / 2, -7 + step / 2]
    shapes = expected(rows, step)
    if not shapes:
        assert stats["vertices"] == stats["boundaryEdges"] == stats["area"] == 0
        invoke("obj", path, expected=2)
        return
    vertices, faces = decode_obj(invoke("obj", path, "local").stdout)
    assert stats["vertices"] == len(vertices) and stats["faces"] == len(faces) == len(shapes)
    assert {frozenset(v) for v in faces} == shapes
    assert stats["orphaned"] == sum(x is not None for row in rows for x in row) - len(vertices)
    actual, _ = decode_obj(invoke("obj", path).stdout)
    assert actual == [(x + stats["origin"][0], y + stats["origin"][1], z) for x, y, z in vertices]
    border = boundary(faces)
    assert stats["boundaryEdges"] == len(border)
    incoming, outgoing = (Counter(edge[i] for edge in border) for i in [0, 1])
    assert incoming == outgoing
    assert stats["pinches"] == sum(count > 1 for count in outgoing.values())
    assert isclose(stats["perimeter"], fsum(dist(a[:2], b[:2]) for a, b in border))
    assert isclose(stats["area"], fsum(hypot(*cross(*t)) / 2 for t in faces))
    assert isclose(stats["planArea"], fsum(cross(*t)[2] / 2 for t in faces))
    assert isclose(stats["elevationIntegral"], fsum(sum(p[2] for p in t) * cross(*t)[2] / 6 for t in faces),
                   abs_tol=1e-10)


def masked_blocks():
    values = [[None] * 128 for _ in range(64)]
    for bits in range(512):
        y, x = divmod(bits, 32)
        for i in range(9):
            if bits & 1 << i:
                r, c = divmod(i, 3)
                values[4 * y + r][4 * x + c] = (bits * 3 + i * i) % 17 - 8
    return values


def check(path):
    for rows in [[[3, 5, 6]], [[1, 5], [2, 4]], [[1, 1], [1, 1]], masked_blocks()]:
        verify(rows, 1.5, path)
    invoke("obj", path, "unknown", expected=2)
    path.write_text(grid_text([[0] * 257] * 256))
    invoke("mesh", path, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "blocks.asc")
    print("Wavefront facets, winding, pinch topology, surface area and volume integrals matched all 512 small masks.")
