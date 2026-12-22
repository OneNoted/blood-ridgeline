from fractions import Fraction
from math import isclose
from pathlib import Path
from tempfile import TemporaryDirectory

from flood import cells
from inundation import activation, cases, connected_at
from support import ROOT, grid_text, invoke, query


def curve(rows, stage, source, area):
    heights = cells(rows)
    reached = connected_at(rows, stage, source)
    depths = [stage - heights[p] for p in reached]
    low = sum(v <= stage for v in heights.values())
    return dict(stage=stage, area=len(reached) * area, cells=len(reached), volume=area * sum(depths),
                maxDepth=max(depths, default=0), isolated=low - len(reached))


def inverse(rows, source, amount, area):
    heights = cells(rows)
    first = activation(rows, source)
    for h in sorted(set(first.values())):
        previous = [heights[p] for p, stage in first.items() if stage < h]
        before = area * sum(h - v for v in previous)
        if before > amount:
            break
        now = curve(rows, h, source, area)
        if now["volume"] >= amount:
            return dict(stage=h, volume=now["volume"], cells=now["cells"], before=before,
                        status="jump" if now["volume"] > amount else "threshold")
    else:
        previous = [heights[p] for p in first]
    stage = (Fraction(amount, area) + sum(previous)) / len(previous)
    return dict(stage=float(stage), volume=amount, cells=len(previous), before=amount, status="interpolated")


def check(path):
    heights = [-7, -2.5, 0, .125, 1, 2, 4, 5, 6, 9, 15, 42]
    for index, (rows, chosen) in enumerate(cases()):
        step = 1 << (index % 4)
        area = step**2
        path.write_text(grid_text(rows, step=step))
        for source in [None, chosen]:
            args = ["--from", *source] if source else []
            observed = query("stages", path, *heights, *args)
            assert observed["reachable"] == len(activation(rows, source))
            assert observed["stages"] == [curve(rows, h, source, area) for h in heights]
            for amount in [1, 7 * area, 53 * area, 1197]:
                result = query("capacity", path, amount, *args)
                assert result.pop("requested") == amount
                expected = inverse(rows, source, amount, area)
                assert result.keys() == expected.keys()
                for key, value in result.items():
                    if key == "status":
                        assert value == expected[key]
                    else:
                        assert isclose(value, expected[key], abs_tol=1e-10), (result, expected)
    path.write_text(grid_text([[0, 2, 5, 1], [None] * 4], step=2))
    for volume in [31.999, 32, 32.001, 48, 48.001]:
        report = query("capacity", path, volume, "--from", 0, 0)
        if 32 <= volume < 48:
            assert report["status"] == "jump" and report["before"] == 32 and report["volume"] == 48
        else:
            assert report["status"] != "jump" and isclose(report["volume"], volume)
    for args in [("stages",), ("stages", 2, 2), ("stages", 0, -1), ("capacity", 0), ("capacity", 1e40)]:
        invoke(args[0], path, *args[1:], expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "levels.asc")
    print("Connected storage curves and inverse levels agreed with independent set counts and exact solutions.")
