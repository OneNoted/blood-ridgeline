from collections import Counter
from math import hypot, isclose
from pathlib import Path
from tempfile import TemporaryDirectory

from segments import cases, edge, reference
from support import ROOT, grid_text, invoke, query


def check(path):
    for rows, levels in cases():
        path.write_text(grid_text(rows, 40, -10, 2))
        expected = reference(rows, levels)
        degree = Counter(p for link in expected for p in link)
        links = []
        output = query("contours", path, *levels)
        last = min(levels)
        for feature in output["features"]:
            points = feature["geometry"]["coordinates"]
            props = feature["properties"]
            assert feature["geometry"]["type"] == "LineString" and len(points) > 1
            assert last <= props["level"] and all(z == props["level"] for x, y, z in points)
            last = props["level"]
            chain = [edge(a, b) for a, b in zip(points, points[1:])]
            links.extend(chain)
            lengths = [hypot(a[0] - b[0], a[1] - b[1]) for a, b in zip(points, points[1:])]
            assert isclose(sum(lengths), props["length"], abs_tol=1e-8)
            ids = [tuple(round(x, 9) for x in point) for point in points]
            assert all(degree[p] == 2 for p in ids[1:-1])
            assert props["closed"] == (points[0] == points[-1])
            if props["closed"]:
                assert len(points) >= 4
                area = sum((x2 - x1) * (y2 + y1) / 2 for (x1, y1, _), (x2, y2, _) in zip(points, points[1:]))
                assert isclose(abs(area), props["area"], abs_tol=1e-8)
            else:
                assert props["area"] is None and degree[ids[0]] != 2 and degree[ids[-1]] != 2
        assert len(links) == len(expected) and set(links) == expected
    path.write_text(grid_text([[-0.3, 0.3], [0.2, -0.3]]))
    assert query("interval", path, 0.1) == query("contours", path, -0.2, -0.1, 0, 0.1, 0.2, 0.3)
    for step in (0, -0.1, 1e-7, 0.0001, 0.0012345):
        invoke("interval", path, step, expected=2)
    path.write_text(grid_text([[None, None]]))
    assert not query("interval", path, 10)["features"]


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Every contour edge appeared once. Branches, maximal chains, ring closure, lengths and areas matched.")
