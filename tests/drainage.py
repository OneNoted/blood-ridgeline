from collections import Counter
from functools import lru_cache
from math import hypot
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from flood import cells, escape_levels, neighborhood
from support import ROOT, grid_text, invoke, parse_grid, query


STEPS = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]


def read_flow(path):
    def layer(name):
        return cells(parse_grid(invoke("flow", path, name).stdout)[1])
    direction = layer("direction")
    receiver = {}
    for here, v in direction.items():
        assert v in [0, 1, 2, 4, 8, 16, 32, 64, 128]
        dx, dy = STEPS[int(v).bit_length() - 1] if v else (0, 0)
        receiver[here] = here[0] + dx, here[1] + dy
    return receiver, layer("accumulation"), layer("basin"), layer("order")


def check_receivers(filled, receiver):
    distance = {}
    for here, z in filled.items():
        x, y = here
        options = [(x + dx, y + dy) for dx, dy in STEPS]
        drops = [(z - filled.get(other, z)) / hypot(dx, dy) for other, (dx, dy) in zip(options, STEPS)]
        if max(drops) > 0:
            assert receiver[here] == options[drops.index(max(drops))]
            distance[here] = 0
        elif any(other not in filled for other in options):
            assert receiver[here] == here
            distance[here] = 0
    for radius in range(1, len(filled) + 1):
        layer = {here for here in filled if here not in distance and any(
            other in distance and filled[here] == filled[other] for other in neighborhood(*here))}
        if not layer:
            break
        for here in layer:
            assert filled[receiver[here]] == filled[here] and distance[receiver[here]] == radius - 1
        distance.update(dict.fromkeys(layer, radius))
    assert distance.keys() == filled.keys()


def upstream(receiver):
    inputs = {pt: set() for pt in receiver}
    visitors = {pt: set() for pt in receiver}
    mouth = {}
    for here, dest in receiver.items():
        if here != dest:
            inputs[dest].add(here)
        pos = here
        visited = set()
        while pos not in visited:
            visitors[pos].add(here)
            visited.add(pos)
            pos = receiver[pos]
        assert receiver[pos] == pos
        mouth[here] = pos

    @lru_cache(None)
    def order(point):
        counts = Counter(order(other) for other in inputs[point])
        if not counts:
            return 1
        n = max(counts)
        return n + int(counts[n] > 1)
    return visitors, mouth, {p: order(p) for p in receiver}


def check(path):
    rng = Random(6471)
    for k in range(12):
        w, h = rng.randrange(3, 10), rng.randrange(2, 10)
        rows = [[None if k % 2 and rng.random() < 0.1 else rng.randrange(k + 1) for _ in range(w)] for _ in range(h)]
        path.write_text(grid_text(rows, step=3))
        filled = escape_levels(rows)
        receiver, count, basin, strahler = read_flow(path)
        assert receiver.keys() == filled.keys()
        check_receivers(filled, receiver)
        visitors, mouth, order = upstream(receiver)
        assert basin == {here: dest[1] * w + dest[0] + 1 for here, dest in mouth.items()}
        assert count == {here: len(ids) for here, ids in visitors.items()}
        assert strahler == order
        outlets = set(mouth.values())
        assert sum(count[i] for i in outlets) == len(filled)
        report = query("drain", path)
        assert report["outlets"] == len(outlets) and report["maxOrder"] == max(order.values())
        assert report["largestArea"] == max(count.values()) * 9
        target = rng.choice(list(filled))
        mask = cells(parse_grid(invoke("watershed", path, *target).stdout)[1])
        assert mask == {pt: int(pt in visitors[target]) for pt in filled}
    invoke("flow", path, "bad", expected=2)
    path.write_text(grid_text([[None, 42]]))
    invoke("watershed", path, 0, 0, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Flat distances, steepest drops, outlet conservation, catchments and Strahler orders matched independent walks.")
