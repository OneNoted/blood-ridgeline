from math import nan, inf
from pathlib import Path
from tempfile import TemporaryDirectory
import struct

from support import ROOT, invoke, query, parse_grid
from tiff_support import encode


def tags(point=False, geographic=False, marker=None):
    anchor = 0.5 if point else 0
    fields = {
        33550: (12, [0.25, 0.25, 0.0]),
        33922: (12, [1, 2, 0, 7 + (1 + anchor) * 0.25, 35 - (2 + anchor) * 0.25, 0.0]),
        34735: (3, [1, 1, 1, 3, 1024, 0, 1, 2 if geographic else 1, 1025, 0, 1, 2 if point else 1,
                    2048 if geographic else 3072, 0, 1, 4326 if geographic else 32632]),
    }
    if marker is not None:
        fields[42113] = (2, marker.encode() + b"\0")
    return fields


def check_samples(path):
    for order in ["<", ">"]:
        for i, kind in enumerate("bBhHiIfd"):
            z = -51 if kind.islower() else 51
            if kind in "fd":
                z = -3.25
            rows = [[0, 1, 2], [3, z, 4], [5, 6, 12], [7, 8, 9], [10, 11, 12]]
            geographic = bool(i % 2)
            fields = tags(order == ">", geographic, "12")
            path.write_bytes(encode(rows, kind, order, 2, fields))
            info = query("info", path)
            assert info["valid"] == 13 and info["missing"] == 2
            assert info["west"] == 7 and info["north"] == 35 and info["south"] == 33.75
            assert info["crs"] == dict(model="geographic" if geographic else "projected", epsg=4326 if geographic else 32632)
            _, actual = parse_grid(invoke("ascii", path).stdout)
            assert actual == [[None if v == 12 else v for v in row] for row in rows]
            invoke("place", path, 0, 0, 10, expected=2)
    dense = [[r * 31 + c - 1000 for c in range(31)] for r in range(83)]
    metadata = tags() | {270: (2, b"survey " * 12000 + b"\0")}
    for kind, order in [("h", "<"), ("f", "<"), ("d", ">"), ("d", "<")]:
        path.write_bytes(encode(dense, kind, order, 3, metadata))
        assert parse_grid(invoke("ascii", path).stdout)[1] == dense
    path.write_bytes(encode([[-9999, 23]], "h"))
    invoke("info", path, expected=2)
    placed, values = parse_grid(invoke("place", path, -2, 6, 0.5).stdout)
    assert values == [[-9999, 23]] and placed["xllcorner"] == -2 and placed["cellsize"] == 0.5
    for marker, value in [("NaN", nan), ("-3.4028235e+38", -3.402823466e38), ("-0.1", -0.1)]:
        path.write_bytes(encode([[value, 9.125]], "f", tags=tags(marker=marker)))
        assert parse_grid(invoke("ascii", path).stdout)[1] == [[None, 9.125]]
    for kind, value in [("h", -32768), ("I", 4294967295), ("i", -2147483648), ("H", 65535)]:
        path.write_bytes(encode([[value, 0]], kind, ">", tags=tags(marker=str(value))))
        assert query("info", path)["missing"] == 1
    for kind in ["f", "d"]:
        value = struct.unpack(">" + kind, struct.pack(">" + kind, -14.33))[0]
        path.write_bytes(encode([[value]], kind, ">", tags=tags()))
        assert query("info", path)["mean"] == value


def check_invalid(path):
    for value in [nan, inf, -inf, 1000001, -9999999]:
        path.write_bytes(encode([[value, 1.0]], "d", tags=tags()))
        invoke("info", path, expected=2)
    bad = [
        {33550: (12, [1, 0.5, 0])}, {33550: (12, [1, 1, 2])}, {33550: (12, [1, 1, nan])},
        {33922: (12, [0] * 12)}, {33922: (12, [0, 0, 0, 0, 0, 12])}, {34264: (12, [1.0] * 16)},
        {34735: (3, [1, 1, 1, 1, 1025, 0, 1, 3])}, {34735: (3, [1, 1, 0, 2, 1024, 0, 1, 1])},
        {34735: (3, [1, 1, 1, 1, 1024, 0, 1, 3])}, {34735: (3, [1, 1, 1, 1, 1026, 34737, 5, 0])},
        {42113: (2, b"7")}, {42113: (2, b"inf\0")}, {42113: (2, b"0" * 67 + b"\0")},
    ]
    for override in bad:
        path.write_bytes(encode([[1, 2]], "h", tags=tags() | override))
        invoke("info", path, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        path = Path(folder) / "survey.bin"
        check_samples(path)
        check_invalid(path)
    print("Both endiannesses, 8 sample encodings, point/area registration, projection codes and GDAL markers matched.")
