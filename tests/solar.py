from collections import Counter
from math import asin, atan2, cos, degrees, fsum, isclose, radians, sin
from pathlib import Path
from shutil import which
from subprocess import check_output
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

from horizon import ray
from support import ROOT, grid_text, invoke, query


def orientation(latitude, declination, minute):
    angle = radians(latitude)
    dec = radians(declination)
    turn = radians(minute / 4 - 180)
    s = cos(dec) * cos(turn), -cos(dec) * sin(turn), sin(dec)
    local = [(0, 1, 0), (-sin(angle), 0, cos(angle)), (cos(angle), 0, sin(angle))]
    east, north, up = [fsum(a * b for a, b in zip(s, vector)) for vector in local]
    return degrees(atan2(east, north)) % 360, degrees(asin(min(1, max(-1, up))))


def check_day(rows, args):
    full = query("sunpath", *args)
    samples = full.pop("samples")
    assert full == query("daylight", *args)
    path, col, row, eye, lat, dec, step, radius = args
    minutes = Counter()
    upper, direct = [], []
    assert len(samples) * step == 1440
    for i, current in enumerate(samples):
        time = (i + .5) * step
        assert current["minute"] == time
        az, alt = orientation(lat, dec, time)
        assert abs(current["altitude"] - alt) < 1e-6
        if abs(alt) < 89.99999:
            assert abs((current["azimuth"] - az + 180) % 360 - 180) < 1e-7
        crest = None
        state = "night"
        if alt > 1e-9:
            state = "lit"
            if alt < 89.99999:
                result = ray(rows, col, row, az, eye, 2, radius)
                if result["crest"]:
                    crest = result["crest"]["angle"]
                if crest is not None and crest > alt + 1e-9:
                    state = "shade"
                elif result["unknown"]:
                    state = "unknown"
            weight = sin(radians(alt)) * step / 60
            if state == "lit":
                direct.append(weight)
            if state != "shade":
                upper.append(weight)
        if crest is None:
            assert current["crest"] is None
        else:
            assert isclose(current["crest"], crest, abs_tol=1e-7)
        assert current["state"] == state
        minutes[state] += step
    assert isclose(full["horizontalHours"], fsum(direct), abs_tol=1e-10)
    assert isclose(full["possibleHours"], fsum(upper), abs_tol=1e-10)
    for state in ("lit", "shade", "unknown", "night"):
        assert full[state + "Minutes"] == minutes[state]
    return samples


def check_plot(samples, args):
    svg = invoke("skyplot", *args).stdout
    root = ElementTree.fromstring(svg)
    assert root.attrib["viewBox"] == "0 0 1120 800"
    assert b"<script" not in svg and b"href=" not in svg
    times = root.findall(".//*[@id='timeline']/*")
    points = root.findall(".//*[@id='sunpath']/*")
    assert len(times) == len(samples)
    palette = dict(lit="#e68b24", shade="#41695c", unknown="#7298bc", night="#25384c")
    assert [item.attrib["fill"] for item in times] == [palette[s["state"]] for s in samples]
    visible = [s for s in samples if s["state"] != "night"]
    for s, mark in zip(visible, points, strict=True):
        assert float(mark.attrib["data-minute"]) == s["minute"] and mark.attrib["fill"] == palette[s["state"]]
        r = 238 * (1 - s["altitude"] / 90)
        theta = radians(s["azimuth"])
        assert abs(float(mark.attrib["cx"]) - 331 - r * sin(theta)) <= .00501
        assert abs(float(mark.attrib["cy"]) - 385 + r * cos(theta)) <= .00501
    if converter := which("rsvg-convert"):
        out = check_output([converter, "-w", "336"], input=svg, timeout=5)
        assert out.startswith(b"\x89PNG")


def check(path):
    rows = [[0, 0, 1, 4, 5], [2, 1, 5, 6, 8], [2, 2, 0, 1, 8], [0, 2, 0, 2, 4], [0, 1, 0, 4, 4]]
    for i, (lat, dec, step) in enumerate([(55, 0, 10), (90, 23.44, 60), (0, 0, 32),
                                            (-66, -22.5, 20), (76, -23.44, 15), (10, 23, 45)]):
        if i == 2:
            rows[1][2] = rows[2][3] = None
        path.write_text(grid_text(rows, step=2))
        args = path, 2, 2, 1.5, lat, dec, step, 6
        samples = check_day(rows, args)
        check_plot(samples, args)
    for tail in [(91, 20), (52, -25), (12, 0, 0), (12, 0, 17), (0, 0, 20, -1)]:
        invoke("daylight", path, 2, 2, 1, *tail, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "rim.asc")
    print("Solar angles, direct and unresolved intervals, integrated exposure and polar charts matched six days.")
