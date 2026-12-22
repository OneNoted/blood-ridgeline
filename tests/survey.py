from base64 import b64decode
from pathlib import Path
from tempfile import TemporaryDirectory

from drainage import check_receivers, upstream
from capacity import curve
from inundation import activation
from flood import escape_levels
from png import decode
from segments import edge, reference
from support import ROOT, grid_text, invoke, query
from terrain import close, expected


def check(folder):
    terrain = folder / "test.asc"
    cover = folder / "cover.asc"
    heights = [[7, 7, 3, 5, 6, 9], [9, 0, 3, None, 6, 5], [6, 4, 9, 7, 8, 8],
               [2, 1, 4, 1, 2, 4], [3, 9, 2, 5, 0, 1]]
    rates = [[1, None, 1.5, 0, 3.125, 6]] * 5
    terrain.write_text(grid_text(heights, 40, -10, 2))
    cover.write_text(grid_text(rates, 40, -10, 2, centered=True))
    data = query("survey", terrain, 2, cover)
    assert data["version"] == 1 and data["frame"]["valid"] == 29 and "bed" not in data
    assert data["friction"] == sum(rates, []) and data["z"] == sum(heights, [])
    assert data["sites"] == [] and data["interval"] == 2
    w, h, rgba = decode(b64decode(data["relief"].split(",")[1], validate=True))
    assert (w, h) == (6, 5) and rgba[3::4] == bytes(255 if v is not None else 0 for v in data["z"])
    link = activation(heights, None)
    assert data["spill"] == [link.get((i % w, i // w)) for i in range(w * h)]
    table = data["storage"]["stages"]
    assert len(table) == 101 and table[0]["stage"] == 0 and table[-1]["stage"] == 9
    for result in table:
        reference_values = curve(heights, result["stage"], None, 4)
        for key, value in result.items():
            close(value, reference_values[key])
    flow = {}
    filled = escape_levels(heights)
    for i, z in enumerate(data["z"]):
        pt = i % w, i // w
        assert data["filled"][i] == filled.get(pt)
        if z is None:
            assert all(data[key][i] is None for key in ["slope", "aspect", "count", "to", "order"])
            continue
        local = expected(heights, *pt, 2)
        for key in ("slope", "aspect"):
            close(data[key][i], local[key])
        dest = data["to"][i]
        flow[pt] = dest % w, dest // w
    check_receivers(filled, flow)
    visits, outlets, orders = upstream(flow)
    for (x, y), ids in visits.items():
        assert data["count"][y * w + x] == len(ids)
        assert data["order"][y * w + x] == orders[x, y]
    assert data["drainage"]["outlets"] == len(set(outlets.values()))
    actual = []
    for line in data["contours"]["features"]:
        pts = line["geometry"]["coordinates"]
        actual.extend(edge(a, b) for a, b in zip(pts, pts[1:]))
    assert set(actual) == reference(heights, [2, 4, 6, 8]) and len(set(actual)) == len(actual)
    cover.write_text(grid_text(rates, 41, -10, 2))
    invoke("survey", terrain, 2, cover, expected=2)
    terrain.write_text(grid_text([[1.0000000000000002, -1.5e-108, 0], [999999.9999999999, 0, -0.003]]))
    tiny = query("survey", terrain, 500000)
    assert tiny["z"] == [1.0000000000000002, -1.5e-108, 0, 999999.9999999999, 0, -0.003]
    assert tiny["friction"] == []
    for args in [(terrain,), (terrain, -1), (terrain, 1), (terrain, 5000, cover, cover)]:
        invoke("survey", *args, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("Survey JSON retained precision, graph topology, contour registration and aligned cover with gaps.")
