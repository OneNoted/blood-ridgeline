from pathlib import Path
import struct
from tempfile import TemporaryDirectory

from support import ROOT, invoke, query
from tiff_support import encode, libtiff_check


def check(path):
    rows = [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15]]
    checked = 0
    for order in ["<", ">"]:
        for i, kind in enumerate("bBhHiIfd"):
            step = [1, 2, 3, 5, 7][i % 5]
            path.write_bytes(encode(rows, kind, order, step))
            expected = dict(cols=3, rows=5, order="little" if order == "<" else "big", rowsPerStrip=min(5, step),
                            strips=(5 + step - 1) // step, bits=8 * struct.calcsize(order + kind),
                            format="float" if kind in "fd" else "signed" if kind.islower() else "unsigned",
                            scaleTag=False, tiepointTag=False)
            assert query("tiff-info", path) == expected
            checked += libtiff_check(path)
    for tag, value in [(256, 4097), (257, 0), (259, 8), (274, 4), (277, 3), (278, 0),
                       (284, 2), (317, 2), (339, 4), (262, 0), (266, 2), (324, 1)]:
        path.write_bytes(encode(rows, tags={tag: (3, [value])}))
        invoke("tiff-info", path, expected=2)
    for tag in [256, 257, 258, 273, 279]:
        path.write_bytes(encode(rows, omit=[tag]))
        invoke("tiff-info", path, expected=2)
    return checked


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        count = check(Path(folder) / "strips.tif")
    print(f"16 strip layouts matched, {count} decoded with tiffinfo. Bad encodings and strip counts rejected.")
