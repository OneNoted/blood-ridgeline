from collections import Counter
from math import fsum, hypot, isclose
from pathlib import Path
from tempfile import TemporaryDirectory
import struct

from mesh import cross, decode_obj
from support import ROOT, grid_text, invoke, query


def f32(n):
    return struct.unpack("<f", struct.pack("<f", n))[0]


def verify(grid, base, scale):
    stats = query("solid-info", grid, base, scale)
    data = invoke("stl", grid, base, scale).stdout
    count, = struct.unpack_from("<I", data, 80)
    assert count == stats["facets"] and len(data) == 84 + 50 * count == stats["bytes"]
    edges, normals, volumes, tops = Counter(), [], [], set()
    heights = []
    for record in struct.iter_unpack("<12fH", data[84:]):
        assert record[-1] == 0
        normal, a, b, c = (record[i:i + 3] for i in range(0, 12, 3))
        edge_normal = cross(a, b, c)
        length = hypot(*edge_normal)
        assert length > 0
        assert all(abs(n - v / length) < 1e-6 for n, v in zip(normal, edge_normal))
        normals.append(length / 2)
        volumes.append(fsum(v * w for v, w in zip(a, cross((0, 0, 0), b, c))) / 6)
        heights += [z for x, y, z in (a, b, c) if z > 0]
        if edge_normal[2] == 0:
            assert min(a[2], b[2], c[2]) == 0 < max(a[2], b[2], c[2])
        elif edge_normal[2] < 0:
            assert a[2] == b[2] == c[2] == 0
        else:
            assert min(a[2], b[2], c[2]) > 0
            tops.add(frozenset((a, b, c)))
        edges.update([(a, b), (b, c), (c, a)])
    assert all(n == 1 and edges[b, a] == 1 for (a, b), n in edges.items())
    assert stats["minThickness"] == min(heights) and stats["maxThickness"] == max(heights)
    assert stats["volume"] > 0 and isclose(stats["volume"], fsum(volumes), rel_tol=1e-12)
    assert isclose(stats["area"], fsum(normals), rel_tol=1e-12)
    vertices, faces = decode_obj(invoke("obj", grid, "local").stdout)
    assert len(heights) > len(vertices)
    expected = {frozenset((f32(x), f32(y), f32((z - base) * scale)) for x, y, z in f) for f in faces}
    assert tops == expected


def check(path):
    for rows in [[[2, 1], [1, 3]], [[0, 0], [1.71, None]],
                 [[5, 6, 8, None, 1, 2], [6, 2, 0, None, 7, 9]],
                 [[None if x == y == 2 else x * x - y for x in range(5)] for y in range(5)]]:
        path.write_text(grid_text(rows, 900000000, 850000000, .35))
        verify(path, -5, 1.37)
    path.write_text(grid_text([[3, 0, None], [None, 4, None], [None, 2, 2]]))
    assert b"touch" in invoke("stl", path, -10, expected=2).stderr
    path.write_text(grid_text([[1, 2], [1, 3]]))
    for base, factor in [(1, 1), (-2, 0), (0, 2000), (-1e12, 2), (0, "inf")]:
        invoke("stl", path, base, factor, expected=2)
    path.write_bytes(invoke("island", "land").stdout)
    verify(path, -5, 1.5)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "terrain.asc")
    print("STL normals, directed edge pairs and signed tetrahedral volumes matched patches, holes and Gannet Reach.")
