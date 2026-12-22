from math import isclose
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory
import json
import os
import re
import subprocess

from drainage import upstream
from capacity import curve
from inundation import connected_at
from route import absolute_costs, graph, verify
from support import ROOT, grid_text, invoke, parse_grid, query


def check_model(node, root):
    terrain = root / "terrain.asc"
    rates = root / "rates.asc"
    heights = [[1, 3, 5, None, 6], [3, 0, 3, 4, 7], [5, 6, 8, 9, 3],
               [4, 2, 1, None, 2], [1, 3, 8, 2, 2]]
    cover = [[1, 1, 1, 1, 1], [1, 3, 2, 0, None], [1, 2, 4, 1, 1],
             [2, 0, 3, None, 1], [0, 1, 1, 1, 1]]
    terrain.write_text(grid_text(heights, step=4))
    rates.write_text(grid_text(cover, step=4))
    data = query("survey", terrain, 2, rates)
    cases, expected = [], []
    for mode in ["distance", "terrain", "cover"]:
        for grade in [None, 55]:
            points, edges = graph(heights, 4, mode == "distance", grade, cover if mode == "cover" else None)
            for a in range(0, 25, 4):
                start = a % 5, a // 5
                dist = absolute_costs(edges, start) if start in points else {}
                for b in range(25):
                    dest = b % 5, b // 5
                    cases.append([a, b, mode, grade])
                    expected.append((points, edges, start, dest, dist.get(dest)))
    script = (ROOT / "web/model.js").read_text() + (ROOT / "tests/atlas_model.js").read_text()
    stages = [-1, 0, 1, 1.25, 2, 5, 6, 9.5]
    raw = json.dumps(dict(data=data, cases=cases, points=list(range(25)), stages=stages))
    results = json.loads(subprocess.check_output([node, "-e", script], input=raw, text=True, timeout=15))
    assert len(results["routes"]) == len(cases)
    for result, (points, edges, start, dest, distance) in zip(results["routes"], expected):
        if distance is None:
            assert result is None
        else:
            feature, = result["features"]
            props = feature["properties"]
            assert isclose(props["cost"], distance)
            assert result["gridReference"] == data["frame"]["crs"]
            verify(feature, points, edges, start, dest, distance)
    flow = {(i % 5, i // 5): (j % 5, j // 5) for i, j in enumerate(data["to"]) if j is not None}
    visitors, outlets, _ = upstream(flow)
    for i, result in enumerate(results["masks"]):
        pos = i % 5, i // 5
        if pos not in visitors:
            assert result is None
            continue
        basin, mask = result
        ids = {x + y * 5 for x, y in visitors[pos]}
        assert set(basin["upstream"]) == ids and basin["area"] == len(ids) * 16
        assert basin["outlet"] == outlets[pos][0] + 5 * outlets[pos][1]
        assert basin["volume"] == 16 * sum(data["filled"][j] - data["z"][j] for j in ids)
        assert parse_grid(mask.encode())[1] == [
            [None if z is None else int((c, r) in visitors[pos]) for c, z in enumerate(line)]
            for r, line in enumerate(heights)]
    for level, (report, dry, journey) in zip(stages, results["stages"], strict=True):
        assert report == curve(heights, level, None, 16)
        flooded = connected_at(heights, level)
        expected = [[None if (c, r) in flooded else v for c, v in enumerate(row)] for r, row in enumerate(heights)]
        assert parse_grid(dry.encode())[1] == expected
        points, edges = graph(expected, 4)
        distance = absolute_costs(edges, (4, 2)).get((3, 4))
        if distance is None:
            assert journey is None
        else:
            props = journey["features"][0]["properties"]
            assert props["waterStage"] == level and isclose(distance, props["cost"])
    print(f"Checked {len(cases)} interactive routes, 25 catchment masks and eight dry-ground scenarios.")


def page_data(*args):
    page = invoke("view", *args).stdout.decode()
    match = re.search(r'<script id="survey" type="application/json">(.*?)</script>', page)
    assert match and "<" not in match[1]
    assert "default-src 'none'" in page and "<script src=" not in page and "<link " not in page
    assert all((ROOT / "web" / path).read_text() in page
               for path in ["panel.html", "field.css", "model.js", "atlas.js", "workbench.js"])
    values = json.loads(match[1])
    if args:
        assert values == query("survey", *args)
    else:
        assert values["frame"]["valid"] == 7845 and len(values["sites"]) == 9
        assert values["drainage"]["contributors"] == 708 and len(values["bed"]) == 19200
    return page


def browser_test(browser, root, page, w, h, checks_file="atlas_ui.js"):
    trap = """<script>window.addEventListener("error", e => {
        document.documentElement.dataset.failure = e.message + " on line " + e.lineno
    })</script>"""
    checks = (ROOT / "tests" / checks_file).read_text()
    file = root / "portable.html"
    file.write_text(page.replace("<body>", "<body>" + trap).replace("</body>", "<script>" + checks + "</script></body>"))
    command = [browser, "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
               "--disable-background-networking", "--disable-extensions", "--disable-component-update",
               "--disable-sync", "--host-resolver-rules=MAP * ~NOTFOUND", "--virtual-time-budget=2000",
               f"--user-data-dir={root / 'profile'}", f"--window-size={w},{h}", "--dump-dom", file.as_uri()]
    env = {**os.environ, "XDG_CACHE_HOME": str(root / "cache"), "XDG_CONFIG_HOME": str(root / "config")}
    result = subprocess.run(command, env=env, capture_output=True, timeout=18, text=True)
    assert result.returncode == 0, result.stderr[-400:]
    opening = result.stdout[:500]
    assert 'data-verified="ok"' in opening and "data-failure" not in opening, opening
    print(f"Offline HTML passed controls, downloads and canvas checks at {w} by {h}.")


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        root = Path(folder)
        island, spur = page_data(), page_data("examples/spur.asc", 5)
        invoke("view", "examples/spur.asc", 5, "examples/knoll.asc", expected=2)
        print("Viewer embeds the survey and local resources.")
        if node := which("node"):
            check_model(node, root)
        else:
            print("Node unavailable, interactive model checks skipped.")
        browser = which("chromium") or which("chromium-browser")
        if browser and (not hasattr(os, "geteuid") or os.geteuid() != 0):
            for page, w, h in [(island, 1280, 820), (island, 390, 844), (spur, 960, 720)]:
                browser_test(browser, root, page, w, h)
        else:
            print("No unprivileged Chromium available, browser checks skipped.")
