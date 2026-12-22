from pathlib import Path
import shutil
import struct
import subprocess

FIELD = {1: "B", 2: "s", 3: "H", 4: "I", 12: "d"}


def encode(rows, kind="h", order="<", strip_rows=1, tags=None, omit=()):
    width, height = len(rows[0]), len(rows)
    strips = []
    for r in range(0, height, strip_rows):
        block = []
        for row in rows[r:r + strip_rows]:
            assert len(row) == width
            block.extend(row)
        strips.append(struct.pack(order + kind * len(block), *block))
    data = bytearray(b"II" if order == "<" else b"MM")
    data.extend(struct.pack(order + "HI", 42, 0))
    offsets = []
    for raw in reversed(strips):
        offsets.insert(0, len(data))
        data.extend(raw)
        if len(data) % 2:
            data.append(0)
    directory = len(data)
    struct.pack_into(order + "I", data, 4, directory)
    fields = {
        256: (4, [width]), 257: (4, [height]), 258: (3, [8 * struct.calcsize(order + kind)]),
        259: (3, [1]), 262: (3, [1]), 273: (4, offsets), 277: (3, [1]), 278: (4, [strip_rows]),
        279: (4, list(map(len, strips))), 339: (3, [3 if kind in "fd" else 2 if kind.islower() else 1]),
    }
    fields.update(tags or {})
    for key in omit:
        fields.pop(key)
    data.extend(struct.pack(order + "H", len(fields)))
    table_end = directory + 6 + 12 * len(fields)
    extra = bytearray()
    for tag, (t, values) in sorted(fields.items()):
        raw = values if t == 2 else struct.pack(order + len(values) * FIELD[t], *values)
        data.extend(struct.pack(order + "HHI", tag, t, len(values)))
        if len(raw) > 4:
            data.extend(struct.pack(order + "I", table_end + len(extra)))
            extra.extend(raw)
            if len(extra) % 2:
                extra.append(0)
        else:
            data.extend(raw.ljust(4, b"\0"))
    data.extend(b"\0" * 4)
    data.extend(extra)
    return bytes(data)


def libtiff_check(path: Path):
    if not shutil.which("tiffinfo"):
        return False
    result = subprocess.run(["tiffinfo", "-D", path], capture_output=True, timeout=5)
    assert result.returncode == 0, (result.stdout, result.stderr)
    return True
