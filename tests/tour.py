from itertools import permutations
from math import hypot, isclose
from pathlib import Path
from tempfile import TemporaryDirectory

from matrix import cases
from support import ROOT, invoke, query


def orders(n, mode):
    if mode == "fixed":
        yield tuple(range(n))
    elif mode == "open":
        for middle in permutations(range(1, n - 1)):
            yield (0, *middle, n - 1)
    else:
        for middle in permutations(range(1, n)):
            yield (0, *middle, 0)


def verify(terrain, args, points, edges, stops, costs, mode):
    n = len(stops)
    if any(p not in costs[0] for p in stops):
        invoke("tour", terrain, mode, *args, expected=2)
        return
    def price(order):
        return sum(costs[a][stops[b]] for a, b in zip(order, order[1:]))
    expected = min(price(order) for order in orders(n, mode))
    feature, = query("tour", terrain, mode, *args)["features"]
    props = feature["properties"]
    assert props["tour"] == mode and isclose(props["cost"], expected)
    sequence = tuple(v["stop"] for v in props["visits"])
    assert sequence in orders(n, mode) and isclose(price(sequence), expected)
    path = feature["geometry"]["coordinates"]
    assert len(path) == props["cells"]
    cells = [(x / 4 - .5, 4.5 - y / 4) for x, y, z in path]
    for p, xyz in zip(cells, path):
        assert points[p] == xyz[2]
    visits = {v["vertex"]: v for v in props["visits"]}
    assert len(visits) == len(sequence) and 0 in visits and len(path) - 1 in visits
    cost, run, climb, drop, ground, steepest = 0, 0, 0, 0, 0, 0
    for i, p in enumerate(cells):
        if i:
            a = cells[i - 1]
            cost += edges[a, p]
            length = 4 * hypot(a[0] - p[0], a[1] - p[1])
            rise = points[p] - points[a]
            run += length
            climb += max(rise, 0)
            drop += max(-rise, 0)
            ground += hypot(length, rise)
            steepest = max(steepest, 100 * abs(rise) / length)
        if i in visits:
            v = visits[i]
            assert p == stops[v["stop"]] == (v["col"], v["row"])
            assert isclose(v["cost"], cost) and isclose(v["length"], run) and isclose(v["ascent"], climb)
    assert isclose(cost, expected)
    for k, v in dict(length=run, ground=ground, ascent=climb, descent=drop, maxGrade=steepest).items():
        assert isclose(props[k], v)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        for data in cases(Path(folder)):
            for mode in ["fixed", "open", "loop"]:
                verify(*data, mode)
    invoke("tour", "examples/spur.asc", "bad", 0, 0, 1, 0, expected=2)
    print("Thirty itinerary cases matched permutations, directed edge costs and checkpoint-by-checkpoint route geometry.")
