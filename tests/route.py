from math import hypot, isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from flood import cells
from support import ROOT, grid_text, invoke, query


def graph(rows, step=4, flat=False, grade=None, friction=None):
    points = cells(rows)
    scale = {point: 1 for point in points} if friction is None else cells(friction)
    allowed = {p: z for p, z in points.items() if scale.get(p, 0) > 0}
    edges = {}
    for here, z in allowed.items():
        x, y = here
        for other, height in allowed.items():
            a, b = other
            if max(abs(x - a), abs(y - b)) != 1 or (a, y) not in allowed or (x, b) not in allowed:
                continue
            run = step * hypot(x - a, y - b)
            rise = height - z
            if grade is not None and 100 * abs(rise) / run > grade:
                continue
            slope = rise / run
            gain = 4 * slope + 8 * slope ** 2 if slope > 0 else -slope + 3 * slope ** 2
            cost = run * (1 if flat else 1 + gain)
            edges[here, other] = cost * (scale[here] + scale[other]) / 2
    return allowed, edges


def absolute_costs(edges, start):
    distance = {start: 0}
    for _ in range(len(edges)):
        changed = False
        for (u, v), price in edges.items():
            if u in distance and distance[u] + price < distance.get(v, float("inf")):
                distance[v] = distance[u] + price
                changed = True
        if not changed:
            break
    return distance


def verify(feature, points, edges, start, end, expected, step=4):
    path = feature["geometry"]["coordinates"]
    if start == end:
        assert feature["geometry"]["type"] == "Point"
        path = [path]
    else:
        assert feature["geometry"]["type"] == "LineString"
    props = feature["properties"]
    assert props["cells"] == len(path) and len(path) <= props["expanded"] <= len(points)
    sequence = [(x / step - 0.5, (max(y for _, y in points) + 1) - 0.5 - y / step) for x, y, _ in path]
    assert sequence[0] == start and sequence[-1] == end and len(sequence) == len(set(sequence))
    for pos, (_, _, z) in zip(sequence, path):
        assert points[pos] == z
    assert isclose(sum(edges[a, b] for a, b in zip(sequence, sequence[1:])), expected)
    assert isclose(props["cost"], expected)
    metrics = [(hypot(x - u, y - v), w - z) for (x, y, z), (u, v, w) in zip(path, path[1:])]
    assert isclose(props["length"], sum(d for d, _ in metrics))
    assert isclose(props["ground"], sum(hypot(d, h) for d, h in metrics))
    assert isclose(props["ascent"], sum(max(h, 0) for _, h in metrics))
    assert isclose(props["descent"], -sum(min(h, 0) for _, h in metrics))
    assert isclose(props["maxGrade"], max((100 * abs(h) / d for d, h in metrics), default=0))


def compare(path):
    rng = Random(197)
    for k in range(12):
        rows = [[rng.randrange(-5, 6) if rng.random() > 0.14 else None for _ in range(6)] for _ in range(5)]
        rows[0][0], rows[-1][-1] = -3, 5
        path.write_text(grid_text(rows, step=4))
        for flat, grade in [(False, None), (True, None), (False, 75), (True, 100)]:
            points, edges = graph(rows, flat=flat, grade=grade)
            start, end = ((0, 0), (5, 4)) if k % 2 else ((5, 4), (0, 0))
            distance = absolute_costs(edges, start)
            args = ["route", path, *start, *end]
            if flat:
                args.append("--distance")
            if grade is not None:
                args += ["--grade", grade]
            if end not in distance:
                invoke(*args, expected=2)
            else:
                feature, = query(*args)["features"]
                verify(feature, points, edges, start, end, distance[end])
    for extra in [("--grade",), ("--distance", "--distance"), ("--grade", -1), ("--grade", "NaN"),
                  ("--grade", 30, "--grade", 20), ("--unknown",)]:
        invoke("route", path, 0, 0, 5, 4, *extra, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        compare(Path(folder) / "survey.asc")
    print("48 A* cost and reachability results matched exhaustive directed edge relaxation and path geometry.")
