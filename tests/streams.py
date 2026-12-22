from collections import Counter
from math import hypot, isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from drainage import read_flow
from flood import escape_levels
from support import ROOT, grid_text, invoke, query


def check(path):
    rng = Random(231)
    for k in range(4):
        rows = [[rng.randrange(6) if rng.random() > k / 30 else None for _ in range(9)] for _ in range(7)]
        path.write_text(grid_text(rows, -9, 17, 3))
        receiver, counts, _, order = read_flow(path)
        filled = escape_levels(rows)

        def mapped(point):
            x, y, z = point
            col, row = (x + 9) / 3 - 0.5, (38 - y) / 3 - 0.5
            assert int(col) == col and int(row) == row
            assert filled[col, row] == z
            return int(col), int(row)

        def verify(feature):
            coords = feature["geometry"]["coordinates"]
            assert feature["geometry"]["type"] == "LineString"
            points = list(map(mapped, coords))
            assert len(points) >= 2
            start, end = points[0], points[-1]
            props = feature["properties"]
            assert props["from"] == start[1] * 9 + start[0] + 1 and props["to"] == end[1] * 9 + end[0] + 1
            assert props["order"] == order[start] and props["area"] == 9 * counts[end]
            assert props["firstCount"] == counts[start] and props["lastCount"] == counts[end]
            assert props["drop"] == filled[start] - filled[end]
            assert isclose(props["length"], 3 * sum(hypot(a - x, b - y) for (a, b), (x, y) in zip(points, points[1:])))
            assert all(receiver[a] == b for a, b in zip(points, points[1:]))
            return points

        for threshold in [1, 3, 5, 65]:
            collection = query("streams", path, threshold)
            assert collection["type"] == "FeatureCollection" and collection["gridReference"]["model"] == "local"
            expected = {p: d for p, d in receiver.items() if p != d and counts[p] >= threshold}
            incoming = Counter(expected.values())
            links = []
            for feature in collection["features"]:
                points = verify(feature)
                assert all(order[p] == order[points[0]] for p in points[:-1])
                assert all(incoming[p] == 1 for p in points[1:-1])
                links.extend(zip(points, points[1:]))
            assert len(links) == len(expected) and dict(links) == expected
        for here in [max(counts, key=counts.get), min(counts, key=counts.get)]:
            feature, = query("trace", path, *here)["features"]
            if receiver[here] == here:
                assert feature["geometry"]["type"] == "Point"
                assert mapped(feature["geometry"]["coordinates"]) == here
            else:
                points = verify(feature)
                assert points[0] == here and receiver[points[-1]] == points[-1]
    invoke("streams", path, 0, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Stream lines covered every qualifying directed edge once, with correct endpoint areas and lengths.")
