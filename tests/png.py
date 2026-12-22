from binascii import crc32
from pathlib import Path
from tempfile import TemporaryDirectory
import struct
import zlib

from support import ROOT, grid_text, invoke


def decode(raw):
    assert raw.startswith(b"\x89PNG\r\n\x1a\n")
    offset = 8
    chunks = []
    while offset < len(raw):
        n, kind = struct.unpack_from(">I4s", raw, offset)
        data = raw[offset + 8:offset + 8 + n]
        checksum, = struct.unpack_from(">I", raw, offset + 8 + n)
        assert checksum == crc32(kind + data)
        chunks.append((kind, data))
        offset += 12 + n
    assert offset == len(raw) and [s for s, d in chunks] == [b"IHDR", b"IDAT", b"IEND"]
    w, h, depth, mode, compression, filtering, interlace = struct.unpack(">IIBBBBB", chunks[0][1])
    assert (depth, mode, compression, filtering, interlace) == (8, 6, 0, 0, 0)
    assert chunks[-1][1] == b""
    data = zlib.decompress(chunks[1][1])
    pitch = 4 * w + 1
    assert len(data) == pitch * h and not any(data[::pitch])
    pixels = b"".join(data[start + 1:start + pitch] for start in range(0, len(data), pitch))
    return w, h, pixels


def check(path):
    for w, h in [(1, 1), (7, 5), (64, 255), (129, 128)]:
        rows = [[None if (i + j) % 17 == 0 else (i - 19 * j) % 91 for i in range(w)] for j in range(h)]
        path.write_text(grid_text(rows, step=4))
        raw = invoke("png", path, 0, 90).stdout
        cols, lines, rgba = decode(raw)
        assert (cols, lines) == (w, h)
        rgb = invoke("color", path, 0, 90).stdout.split(b"\n", 3)[-1]
        assert rgba[3::4] == bytes(255 if v is not None else 0 for row in rows for v in row)
        assert all(rgb[i::3] == rgba[i::4] for i in range(3))
    invoke("png", path, 100, 0, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "survey.asc")
    print("PNG framing, CRCs, zlib streams, alpha masks and Netpbm colors matched, including a 65,535-byte image.")
