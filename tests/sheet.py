from base64 import b64decode
from heapq import heappop, heappush
from math import hypot, isclose
from pathlib import Path
from re import findall
from shutil import which
from subprocess import run
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

from drainage import STEPS, read_flow
from flood import cells
from png import decode
from segments import edge, reference
from support import ROOT, grid_text, invoke, parse_grid, query


def vertices(path):
    return [(float(x), float(y)) for x, y in findall(r"[ML]([\d.]+) ([\d.]+)", path.attrib["d"])]


def paths(root, group):
    return root.findall(f".//*[@id='{group}']/*")


def frame(data):
    tree = ElementTree.fromstring(data)
    image, = tree.findall(".//{*}image")
    x, y, w, h = [float(image.attrib[k]) for k in ("x", "y", "width", "height")]
    cols, rows, rgba = decode(b64decode(image.attrib["href"].split(",")[1], validate=True))
    assert isclose(w / h, cols / rows) and x + w / 2 == 600 and y + h / 2 == 513
    assert b"<script" not in data and data.count(b"href=") == 1
    return tree, (x, y, w / cols), rgba


def verify_registration(path):
    rows = [[0, 0, 0, 0, 0, 0], [1, 4, 3, 5, 1, None], [3, 0, 1, 0, 3, 4], [2, 1, 2, 1, 0, 1]]
    path.write_text(grid_text(rows, 40, -10, 2))
    tree, box, pixels = frame(invoke("sheet", path, 1, 1).stdout)
    assert pixels[3::4] == bytes(255 if v is not None else 0 for row in rows for v in row)
    x0, y0, u = box
    assert (x0, y0, u) == (60, 153, 180)
    expected = reference(rows, range(1, 6))
    result = []
    for line in paths(tree, "contours"):
        points = [(40 + 2 * (x - x0) / u, -2 - 2 * (y - y0) / u, float(line.attrib["data-level"]))
                  for x, y in vertices(line)]
        result.extend(edge(a, b) for a, b in zip(points, points[1:]))
    assert len(result) == len(expected) and set(result) == expected
    receiver, _, _, _ = read_flow(path)
    water = []
    for line in paths(tree, "drainage"):
        points = [((x - x0) / u - 0.5, (y - y0) / u - 0.5) for x, y in vertices(line)]
        water.extend(zip(points, points[1:]))
    assert sorted(water) == sorted((a, b) for a, b in receiver.items() if a != b)
    for r, c in [(1, 8), (250, 1), (2, 2)]:
        path.write_text(grid_text([[1] * c] * r, step=0.00001))
        sheet = invoke("sheet", path, 20).stdout
        tree, _, _ = frame(sheet)
        assert not paths(tree, "contours") and not paths(tree, "drainage")
    path.write_text(grid_text([[None, None]]))
    invoke("sheet", path, 1, expected=2)


def crossing_cost(heights, cover, start, end):
    pending = [(0, start)]
    settled = {}

    def price(a, b):
        dz = heights[b] - heights[a]
        run = 30 * hypot(a[0] - b[0], a[1] - b[1])
        slope = dz / run
        gain = 4 * slope + 8 * slope ** 2 if dz > 0 else -slope + 3 * slope ** 2
        return run * (1 + gain) * (cover[a] + cover[b]) / 2

    while pending:
        cost, here = heappop(pending)
        if here in settled:
            continue
        if here == end:
            return cost, price
        settled[here] = cost
        x, y = here
        for dx, dy in STEPS:
            dest = (x + dx, y + dy)
            if dest not in settled and {(x, y + dy), (x + dx, y), dest} <= cover.keys():
                heappush(pending, (cost + price(here, dest), dest))
    raise AssertionError("disconnected landings")


def verify_island():
    raw = invoke("sheet").stdout
    tree, (x0, y0, u), pixels = frame(raw)
    assert (x0, y0, u) == (60, 108, 6.75) and set(pixels[3::4]) == {255}
    marks = query("sites")
    assert len(marks) == len({mark["name"] for mark in marks}) == 9
    land = cells(parse_grid(invoke("island").stdout)[1])
    cover = cells(parse_grid(invoke("island", "cover").stdout)[1])
    for mark in marks:
        data = mark["cell"]
        c, r = data["col"], data["row"]
        assert (data["x"], data["y"], data["z"]) == (10015 + 30 * c, 23585 - 30 * r, land[c, r])
        assert mark["name"].encode() in raw
    assert marks[2]["cell"]["z"] == max(land.values())
    start, end = [(m["cell"]["col"], m["cell"]["row"]) for m in marks if m["kind"] == "landing"]
    casing, trail = paths(tree, "crossing")
    assert vertices(casing) == vertices(trail)
    track = [(round((x - x0) / u - 0.5), round((y - y0) / u - 0.5)) for x, y in vertices(trail)]
    assert track[0] == start and track[-1] == end and len(set(track)) == len(track)
    assert all(max(abs(x - a), abs(y - b)) == 1 and (x, b) in land and (a, y) in land
               for (x, y), (a, b) in zip(track, track[1:]))
    cost, price = crossing_cost(land, cover, start, end)
    assert isclose(cost, sum(price(a, b) for a, b in zip(track, track[1:])))
    renderer = which("rsvg-convert")
    if renderer:
        rendered = run([renderer], input=raw, timeout=8, check=True, capture_output=True).stdout
        assert rendered.startswith(b"\x89PNG") and int.from_bytes(rendered[16:20], "big") == 1200


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        verify_registration(Path(folder) / "survey.asc")
    verify_island()
    print("SVG raster, contours, stream vertices and station positions agree. Dijkstra verified the island crossing.")
