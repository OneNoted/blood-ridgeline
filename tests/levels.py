from math import fsum, isclose
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

from support import ROOT, grid_text, invoke, parse_grid, query


def check(path):
    rng = Random(134)
    for shift in (-900000, 0, 900000):
        for step in (0.5, 10.25):
            rows = [[None if rng.random() < 0.15 else rng.randint(-80, 80) / 7 + shift
                     for _ in range(13)] for _ in range(11)]
            heights = [v for row in rows for v in row if v is not None]
            path.write_text(grid_text(rows, step=step))
            thresholds = sorted({n / 7 + shift for n in range(-96, 97, 3)} | {heights[0], heights[2]})
            result = query("levels", path, *thresholds)
            assert result["measuredArea"] == len(heights) * step ** 2
            assert result["unknownArea"] == (143 - len(heights)) * step ** 2
            for z, fields in zip(thresholds, result["levels"], strict=True):
                assert fields["height"] == z
                below = [z - height for height in heights if height < z]
                above = [height - z for height in heights if height > z]
                for key, n in {"below": len(below), "above": len(above), "equal": heights.count(z)}.items():
                    assert fields[key] == n and fields[key + "Area"] == n * step ** 2
                assert isclose(fields["fill"], fsum(below) * step ** 2, rel_tol=1e-14)
                assert isclose(fields["cut"], fsum(above) * step ** 2, rel_tol=1e-14)
            _, values = parse_grid(invoke("bands", path, *thresholds).stdout)
            assert values == [[None if v is None else sum(v >= z for z in thresholds) for v in row] for row in rows]
    for args in [[], [10, 10], [0, -1], [1, "nan"], list(range(257))]:
        for command in ["bands", "levels"]:
            invoke(command, path, *args, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Cumulative area, cut, fill and band codes matched direct sums at six survey scales and offsets.")
