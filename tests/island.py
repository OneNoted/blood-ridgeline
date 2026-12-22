from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory

from flood import cells
from support import ROOT, invoke, parse_grid, query


def connected(ground):
    remaining = set(ground)
    while remaining:
        group = set()
        queue = [remaining.pop()]
        while queue:
            x, y = queue.pop()
            group.add((x, y))
            for p in [(x + 1, y), (x, y + 1), (x - 1, y), (x, y - 1)]:
                if p in remaining:
                    remaining.remove(p)
                    queue.append(p)
        yield group


def check(path):
    land = invoke("island").stdout
    path.write_bytes(land)
    fields, rows = parse_grid(land)
    assert (fields["cellsize"], fields["ncols"], fields["nrows"]) == (30, 160, 120)
    assert (fields["xllcorner"], fields["yllcorner"]) == (10000, 20000)
    ground = cells(rows)
    assert 0.35 < len(ground) / 19200 < 0.45
    assert min(ground.values()) > 0 and max(ground.values()) > 300
    islands = sorted(connected(ground), key=len, reverse=True)
    assert len(islands[0]) > 7000 and len(islands[1]) > 250 and len(islands[2]) > 80
    assert (20, 59) in islands[0] and (123, 65) in islands[0]
    assert (49, 84) in islands[1] and (28, 92) in islands[2]
    assert all(0 < x < 159 and 0 < y < 119 for x, y in ground)
    bed_fields, seabed = parse_grid(invoke("island", "bed", 30).stdout)
    assert bed_fields == fields and len(cells(seabed)) == 19200
    assert {k: v for k, v in cells(seabed).items() if v > 0} == ground
    _, cover = parse_grid(invoke("island", "cover", 30).stdout)
    rates = cells(cover)
    assert rates.keys() == ground.keys() and min(rates.values()) == 1
    assert len(Counter(rates.values())) >= 5
    report = query("fill", path)
    assert report["maxDepth"] > 40 and report["deepest"]["col"] > 90
    for coarse_step in [60, 120]:
        coarse = parse_grid(invoke("island", "bed", coarse_step).stdout)[1]
        fine = parse_grid(invoke("island", "bed", coarse_step // 3).stdout)[1]
        assert all(fine[y * 3 + 1][x * 3 + 1] == value for (x, y), value in cells(coarse).items())
    for bad in [0, 1, 13, 17, 90, 150]:
        invoke("island", "land", bad, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Gannet Reach's land and bed agree at common stations, with connected landing sites and separate skerries.")
