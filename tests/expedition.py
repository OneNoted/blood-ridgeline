from heapq import heappop, heappush
from itertools import permutations
from math import hypot, isclose
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory
import json
import os
import re

from support import ROOT, invoke, parse_grid, query
from view import browser_test


def read_scene(*args):
    source = invoke("scene", *args).stdout.decode()
    match = re.search(r'<script id="survey" type="application/json">(.*?)</script>', source)
    assert match and "<" not in match[1]
    return source, json.loads(match[1])


def costs_from(grid, cover, start):
    distance, heap = {start: 0}, [(0, start)]
    while heap:
        cost, here = heappop(heap)
        if cost > distance[here]:
            continue
        x, y = here
        for c in range(x - 1, x + 2):
            for r in range(y - 1, y + 2):
                if (c, r) == here or not (0 <= r < len(grid) and 0 <= c < len(grid[0])):
                    continue
                if not cover[r][c] or not cover[y][c] or not cover[r][x]:
                    continue
                rise = grid[r][c] - grid[y][x]
                run = hypot(c - x, r - y) * 30
                v = rise / run
                price = 1 + (4 * v + 8 * v * v if v >= 0 else -v + 3 * v * v)
                next_cost = cost + run * price * (cover[y][x] + cover[r][c]) / 2
                if next_cost < distance.get((c, r), float("inf")):
                    distance[c, r] = next_cost
                    heappush(heap, (next_cost, (c, r)))
    return distance


def check_expedition():
    source, survey = read_scene("--expedition")
    feature, = survey["route"]["features"]
    props = feature["properties"]
    assert props["tour"] == "open" and len(props["visits"]) == 7
    planned = [(v["col"], v["row"]) for v in props["visits"]]
    cells = {s["name"]: (s["cell"]["col"], s["cell"]["row"]) for s in survey["sites"] if s["kind"] != "islet"}
    assert set(planned) == set(cells.values()) and planned[0] == cells["Westhaven"] and planned[-1] == cells["Beacon Quay"]
    grid = parse_grid(invoke("island").stdout)[1]
    cover = parse_grid(invoke("island", "cover").stdout)[1]
    all_costs = {start: costs_from(grid, cover, start) for start in planned[:-1]}
    def price(order):
        return sum(all_costs[p][q] for p, q in zip(order, order[1:]))
    best = min(price([planned[0], *order, planned[-1]]) for order in permutations(planned[1:-1]))
    assert isclose(price(planned), best) and isclose(props["cost"], best)
    assert isclose(props["length"], 6784.1125497) and isclose(props["ascent"], 676.9)
    for v in props["visits"]:
        x, y, z = feature["geometry"]["coordinates"][v["vertex"]]
        assert (x, y, z) == (10015 + 30 * v["col"], 23585 - 30 * v["row"], grid[v["row"]][v["col"]])
    return source


if __name__ == "__main__":
    island = check_expedition()
    custom = ["examples/spur.asc", "loop", 0, 0, 5, 1, 4, 3, 8, 6, "--friction", "examples/cover.asc"]
    source, data = read_scene(custom[0], "tour", *custom[1:])
    assert not data["sites"] and data["route"] == query("tour", *custom)
    invoke("scene", custom[0], "tour", "loop", 0, 0, expected=2)
    print("Gannet expedition follows the optimum over 120 orders and seven named stops. Custom scenes preserve the full tour.")
    browser = which("chromium") or which("chromium-browser")
    if browser and (not hasattr(os, "geteuid") or os.geteuid() != 0):
        with TemporaryDirectory(dir=ROOT) as folder:
            for page, w, h in [(island, 1280, 850), (island, 390, 844), (source, 970, 705)]:
                browser_test(browser, Path(folder), page, w, h, "expedition_ui.js")
