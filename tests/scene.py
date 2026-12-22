from base64 import b64decode, b64encode
from math import cos, isclose, radians, sin
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory
import json
import os
import re
import subprocess

from glb import decode_gltf
from mesh import cross, decode_obj
from support import ROOT, grid_text, invoke, query
from view import browser_test


def page(*args):
    source = invoke("scene", *args).stdout.decode()
    assert "default-src 'none'" in source and "<script src=" not in source
    survey = json.loads(re.search(r'<script id="survey" type="application/json">(.*?)</script>', source)[1])
    for name in ["project.js", "renderer.js", "scene.js", "scene.css", "scene.html"]:
        assert (ROOT / "web" / name).read_text() in source
    binary = b64decode(survey["glb"], validate=True)
    spec, _ = decode_gltf(binary)
    if args:
        assert binary == invoke("glb", args[0]).stdout
        assert survey["route"] == (query("route", *args) if len(args) > 1 else None)
        assert not survey["sites"]
    else:
        assert spec["accessors"][0]["count"] == 19200
        assert len(survey["sites"]) == 9
        assert isclose(survey["route"]["features"][0]["properties"]["length"], 3916.1731573)
    return source


def dot(a, b):
    return sum(s * t for s, t in zip(a, b))


def shifted(a, b, d):
    return tuple(s + d * t for s, t in zip(a, b))


def hit(point, ray, face):
    a, b, c = face
    normal = cross(a, b, c)
    denom = dot(normal, ray)
    if abs(denom) < 1e-10:
        return None
    depth = dot(normal, shifted(a, point, -1)) / denom
    q = shifted(point, ray, depth)
    if min(cross(u, v, q)[2] for u, v in [(a, b), (b, c), (c, a)]) < -1e-7:
        return None
    return depth, q


def verify_view(shot, vertices, faces, w, h, picked):
    bearing, alt, scale = shot
    a, b = radians(bearing), radians(alt)
    right = (-cos(a), sin(a), 0)
    up = (-sin(a) * sin(b), -cos(a) * sin(b), cos(b))
    eye = (sin(a) * cos(b), cos(a) * cos(b), sin(b))
    elevated = {p: (p[0], p[1], p[2] * scale) for p in vertices}
    surfaces = [[elevated[p] for p in face] for face in faces]
    u = [dot(p, right) for p in elevated.values()]
    v = [dot(p, up) for p in elevated.values()]
    pitch = min(w * .92 / (max(u) - min(u)), h * .82 / (max(v) - min(v)))
    hides = 0
    for i, original in enumerate(picked):
        y, x = divmod(i, w)
        dx = (x + .5 - w / 2) / pitch + (max(u) + min(u)) / 2
        dy = (.51 * h - y - .5) / pitch + (max(v) + min(v)) / 2
        start = shifted(tuple(x * dx for x in right), up, dy)
        intersections = [q for face in surfaces if (q := hit(start, eye, face))]
        if not intersections:
            assert original is None, (i, shot, original)
            continue
        if len(intersections) > 1:
            hides += 1
        _, (east, north, z) = max(intersections)
        expected = [east + 11, north + 21, z / scale]
        assert original and all(abs(x - y) < 1e-5 for x, y in zip(expected, original)), (i, shot, original, expected)
    return hides


def check_model(root, node):
    script = root / "projection.js"
    script.write_text("\n".join((ROOT / s).read_text() for s in ["web/project.js", "web/renderer.js", "tests/scene_model.js"]))
    path = root / "tines.asc"
    path.write_text(grid_text([[1, 0, 3, 5], [12, 14, 11, 9], [4, 3, 1, 2], [6, 8, 6, 5]], 10, 20, 2))
    w, h = 37, 29
    shots = [(201, 22, 1.75), (114, 30, 1), (270, 58, 2.5), (180, 90, 1)]
    glb = b64encode(invoke("glb", path).stdout).decode()
    data = json.dumps(dict(glb=glb, w=w, h=h, shots=shots))
    views = json.loads(subprocess.check_output([node, script], input=data, text=True, timeout=10))
    vertices, faces = decode_obj(invoke("obj", path, "local").stdout)
    overlap = sum(verify_view(s, vertices, faces, w, h, v) for s, v in zip(shots, views, strict=True))
    assert overlap > 20
    print(f"Checked {w * h * len(shots)} orthographic rays with {overlap} overlapping ground projections.")


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        root = Path(folder)
        island, custom = page(), page("examples/notch.asc", 0, 0, 4, 3, "--distance")
        simple = page("examples/knoll.asc")
        invoke("scene", "examples/knoll.asc", 2, expected=2)
        print("Offline scenes include complete geometry, original route data and scripts.")
        if node := which("node"):
            check_model(root, node)
        browser = which("chromium") or which("chromium-browser")
        if browser and (not hasattr(os, "geteuid") or os.geteuid() != 0):
            for source, w, h in [(island, 1280, 850), (island, 390, 844), (custom, 970, 705), (simple, 760, 780)]:
                browser_test(browser, root, source, w, h, "scene_ui.js")
