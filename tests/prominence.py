from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from island import connected
from support import ROOT, grid_text, invoke, parse_grid, query


def address(point):
    return point["col"], point["row"]


def enumerate_peaks(data, minimum):
    levels = sorted(set(data.values()), reverse=True)
    summits = {}
    for z in levels:
        for region in connected({p for p, h in data.items() if h >= z}):
            peak = min(region, key=lambda p: (-data[p], p[1], p[0]))
            if data[peak] == z:
                summits[peak] = None
            for other in region:
                if other != peak and other in summits and summits[other] is None:
                    summits[other] = peak, z, region
    return {p: v for p, v in summits.items() if v is None or data[p] - v[1] >= minimum}


def verify(path, rows, minimum):
    path.write_text(grid_text(rows, step=2))
    data = {(x, y): v for y, row in enumerate(rows) for x, v in enumerate(row) if v is not None}
    expected = enumerate_peaks(data, minimum)
    actual = query("prominence", path, minimum)
    assert [address(p["peak"]) for p in actual] == sorted(expected, key=lambda p: (-data[p], p[1], p[0]))
    for info in actual:
        p = address(info["peak"])
        assert data[p] == info["peak"]["z"]
        if expected[p] is None:
            assert info["rise"] is info["saddle"] is info["parent"] is None
            continue
        parent, saddle, area = expected[p]
        assert address(info["parent"]) == parent and address(info["saddle"]) in area
        assert data[address(info["saddle"])] == saddle and info["rise"] == data[p] - saddle
    mask = parse_grid(invoke("peaks", path, minimum).stdout)[1]
    for y, row in enumerate(mask):
        for x, z in enumerate(row):
            assert z == (int((x, y) in expected) if (x, y) in data else None)


def check(path):
    rng = Random(21338)
    for k in range(24):
        rows = [[rng.choice([-2, 0, 0, 1, 2, 3, 5, 6, 8, None]) for _ in range(8)] for _ in range(7)]
        verify(path, rows, k % 5)
    invoke("prominence", path, -2, expected=2)
    path.write_bytes(invoke("island").stdout)
    peaks = query("prominence", path, 40)
    assert len(peaks) == 8 and sum(p["rise"] is None for p in peaks) == 6
    assert peaks[0]["peak"]["z"] == 349.7 and address(peaks[0]["peak"]) == (51, 38)
    assert peaks[1]["rise"] == 112.6 and address(peaks[1]["saddle"]) == (90, 68)
    assert peaks[1]["saddle"]["z"] == 112.9


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "terrain.asc")
    print("All saddle heights, parents and peak masks matched 24 exhaustive level sweeps and the Gannet Reach saddle.")
