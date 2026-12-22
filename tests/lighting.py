from math import cos, floor, radians, sin
from pathlib import Path
from tempfile import TemporaryDirectory
import shutil
import subprocess

from support import ROOT, grid_text, invoke
from terrain import expected


def exposure(surface, azimuth, altitude):
    if surface["slope"] is None:
        return None
    slope = radians(surface["slope"])
    offset = radians((surface["aspect"] or 0) - azimuth)
    return max(0, sin(radians(altitude)) * cos(slope) + cos(radians(altitude)) * sin(slope) * cos(offset))


def pixels(raw, magic, w, h):
    signature, size, maximum, data = raw.split(b"\n", 3)
    assert signature == magic and size == f"{w} {h}".encode() and maximum == b"255"
    assert len(data) == w * h * (1 if magic == b"P5" else 3)
    if shutil.which("identify"):
        out = subprocess.check_output(["identify", "-format", "%w,%h", "-"], input=raw, timeout=5)
        assert out == f"{w},{h}".encode()
    return data


def tint(value, intensity, low, high):
    if value is None:
        return (0, 0, 0)
    palette = [(43, 100, 88), (141, 173, 115), (224, 201, 132), (174, 124, 95), (253, 248, 232)]
    x = 4 * min(1, max(0, (value - low) / (high - low)))
    left = min(3, int(x))
    ratio = x - left
    light = 1 if intensity is None else 0.56 + 0.57 * intensity
    return tuple(min(255, floor(0.5 + light * (a * (1 - ratio) + b * ratio)))
                 for a, b in zip(palette[left], palette[left + 1]))


def check(path):
    rows = [[2, 1, None, 4, 8], [2, 1, None, 4, 7], [None, 0, 9, 0, 1], [3, None, 1, 5, -2]]
    path.write_text(grid_text(rows, step=2))
    fields = [expected(rows, x, y, 2) for y in range(4) for x in range(5)]
    for azimuth, altitude in [(315, 45), (0, 90), (235, 0), (90, 12), (360, 15)]:
        raw = invoke("shade", path, azimuth, altitude).stdout
        if azimuth == 315:
            assert raw == invoke("shade", path).stdout
        data = pixels(raw, b"P5", 5, 4)
        for surface, actual in zip(fields, data):
            light = exposure(surface, azimuth, altitude)
            if light is None:
                assert actual == 0
            else:
                assert abs(actual - (1 + 254 * light)) <= 0.500000001
    for low, high in [(-2, 9), (0, 8), (-25, 50)]:
        raw = invoke("color", path, low, high).stdout
        if (low, high) == (-2, 9):
            assert raw == invoke("color", path).stdout
        data = pixels(raw, b"P6", 5, 4)
        for i, surface in enumerate(fields):
            target = tint(rows[i // 5][i % 5], exposure(surface, 315, 45), low, high)
            assert tuple(data[3 * i:3 * i + 3]) == target
    for command, args in [("shade", [-1, 12]), ("shade", [45, 93]), ("color", [10, 10]), ("color", [1])]:
        invoke(command, path, *args, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("Netpbm samples matched slope/bearing illumination and elevation tints over three ranges.")
