from math import isclose
from pathlib import Path
from tempfile import TemporaryDirectory
import struct

from export import directory
from support import ROOT, invoke, query


def sparse_tile(path, side, posts):
    with path.open("wb") as file:
        file.truncate(2 * side * side)
        for (c, r), z in posts.items():
            file.seek(2 * (r * side + c))
            file.write(struct.pack(">h", z))


def unpack(raw, side, west, south, x, y, w, h, stride):
    tags = directory(raw)
    assert tags[256] == (w,) and tags[257] == (h,)
    assert tags[34735][-4:] == (2048, 0, 1, 4326)
    spacing = stride / (side - 1)
    assert tags[33550] == (spacing, spacing, 0)
    _, line, _, left, bottom, _ = tags[33922]
    assert line == h
    assert isclose(left + spacing / 2, west + x / (side - 1), abs_tol=1e-12)
    assert isclose(bottom + (h - .5) * spacing, south + 1 - y / (side - 1), abs_tol=1e-12)
    strips = b"".join(raw[start:start + size] for start, size in zip(tags[273], tags[279], strict=True))
    return struct.unpack(f"<{w * h}d", strips)


def check(root):
    for side, west, south, name in [(1201, -8, 43, "n43w008.hgt"), (3601, 179, -67, "S67E179.HGT")]:
        end = side - 1
        path = root / name
        samples = {(0, 0): -32767, (end, 0): -1, (end, end): 32767, (0, end): -32768,
                   (end // 2, end // 2): 245, (1, 0): -500, (0, 1): 13, (1, 1): -9,
                   (end - 3, end): 1936, (end - 6, end - 3): -80, (end, end - 3): -32768}
        sparse_tile(path, side, samples)
        assert query("hgt-info", path) == dict(west=west, east=west + 1, south=south, north=south + 1,
                                             side=side, arcSeconds=3600 // end, overviewStride=end // 400)
        for window in [(), (0, 0, 2, 2), (end, end, 1, 1), (end - 6, end - 3, 3, 2, 3), (0, 0, 2, 2, end)]:
            raw = invoke("hgt", path, *window).stdout
            x, y, w, h, stride = ((window + (1,)) if len(window) == 4 else window) or (0, 0, 401, 401, end // 400)
            values = unpack(raw, side, west, south, x, y, w, h, stride)
            got = {(x + i % w * stride, y + i // w * stride): value for i, value in enumerate(values) if value != 0}
            expected = {p: -9999999 if z == -32768 else z for p, z in samples.items()
                        if p[0] in range(x, x + stride * w, stride) and p[1] in range(y, y + stride * h, stride)}
            assert got == expected
        for bad in [(0, 0, 0, 1), (0, end, 2, 2), (0, 0, 2, 2, 0), (0, 0, 513, 512),
                    (2**64 - 1, 0, 1, 1), (0, 0, 1, 2, 2**64 - 1), (1,), (1, 1, 1)]:
            invoke("hgt", path, *bad, expected=2)
        with path.open("r+b") as bad:
            bad.truncate(2 * side * side - 2)
        invoke("hgt-info", path, expected=2)
        invoke("hgt", path, 0, 0, 1, 1, expected=2)
    for name in ["N00E000.hgt.gz", "N00E180.hgt", "S91E000.hgt", "N0aE001.hgt", "N00é000.hgt"]:
        path = root / name
        sparse_tile(path, 1201, {})
        invoke("hgt-info", path, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder))
    print("Both HGT layouts retained post coordinates, signed samples, voids and distant row offsets in GeoTIFF.")
