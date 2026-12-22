from pathlib import Path
from tempfile import TemporaryDirectory
import re
import shutil
import struct
import subprocess

from geo import tags
from support import ROOT, grid_text, invoke, query
from tiff_support import encode


def directory(raw):
    assert raw[:4] == b"II*\x00"
    offset, = struct.unpack_from("<I", raw, 4)
    count, = struct.unpack_from("<H", raw, offset)
    assert len(raw) == offset + 2 + count * 12 + 4 and raw[-4:] == b"\0" * 4
    result = {}
    for i in range(count):
        start = offset + 2 + 12 * i
        tag, kind, n, pointer = struct.unpack_from("<HHII", raw, start)
        assert not result or tag > max(result)
        fmt = "<" + str(n) + {2: "s", 3: "H", 4: "I", 12: "d"}[kind]
        pos = pointer if struct.calcsize(fmt) > 4 else start + 8
        result[tag] = struct.unpack_from(fmt, raw, pos)
    return result


def compare(path, raw, rows):
    fields = directory(raw)
    width, height = len(rows[0]), len(rows)
    assert fields[256] == (width,) and fields[257] == (height,)
    assert fields[258] == (64,) and fields[339] == (3,) and fields[259] == (1,)
    assert fields[42113] == (b"-9999999\0",)
    assert fields[33550] == (7.5, 7.5, 0) and fields[33922] == (0, height, 0, -8, 39.125, 0)
    chunks = [raw[at:at + size] for at, size in zip(fields[273], fields[279], strict=True)]
    assert len(chunks) == (height - 1) // fields[278][0] + 1
    numbers = [z if z is not None else -9999999 for row in rows for z in row]
    assert b"".join(chunks) == struct.pack(f"<{width * height}d", *numbers)
    path.write_bytes(raw)
    if shutil.which("tiffinfo"):
        text = subprocess.check_output(["tiffinfo", "-d", path], text=True, timeout=5)
        decoded = bytes.fromhex("".join(line for line in text.splitlines() if re.fullmatch(r"(?:\s+[a-fA-F0-9]{2})+\s*", line)))
        assert decoded == struct.pack(f"={width * height}d", *numbers)
    return fields


def check(root):
    source, target = root / "input.asc", root / "output.tif"
    for width, height in [(1, 1), (17, 7), (129, 18), (1025, 2)]:
        rows = [[None if (i + j) % 17 == 0 else (i - 19 * j) / 7 for i in range(width)] for j in range(height)]
        source.write_text(grid_text(rows, -8, 39.125, 7.5))
        raw = invoke("tiff", source).stdout
        fields = compare(target, raw, rows)
        assert fields[34735] == (1, 1, 0, 1, 1025, 0, 1, 1)
        assert query("info", target) == query("info", source)
        assert invoke("tiff", target).stdout == raw
    for model, code, key in [("geographic", 4326, 2048), ("projected", 32632, 3072)]:
        raw = invoke("tiff", source, model, code).stdout
        fields = compare(target, raw, rows)
        assert fields[34735][-4:] == (key, 0, 1, code)
        assert query("info", target)["crs"] == dict(model=model, epsg=code)
        invoke("tiff", target, model, code + 1, expected=2)
        assert invoke("tiff", target).stdout == raw
    source.write_bytes(encode([[-2, 0, 12]], "f", ">", tags=tags(point=True, marker="-2")))
    normalized = invoke("tiff", source).stdout
    target.write_bytes(normalized)
    assert query("info", target) == query("info", source)
    assert directory(normalized)[34735][8:12] == (1025, 0, 1, 1)
    for model, code in [("local", 123), ("projected", 32767), ("geographic", 0)]:
        invoke("tiff", source, model, code, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    decoder = "struct and tiffinfo" if shutil.which("tiffinfo") else "struct"
    print(f"Float64 pixel bytes verified with {decoder}. CRS, missing data and strip boundaries round-trip.")
