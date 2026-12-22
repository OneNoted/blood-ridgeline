from math import floor, hypot
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import struct

from mesh import cross, decode_obj
from solid import f32
from support import ROOT, grid_text, invoke


def decode_gltf(data):
    magic, version, size = struct.unpack_from("<4sII", data)
    assert magic == b"glTF" and version == 2 and size == len(data)
    chunks = []
    pos = 12
    while pos < size:
        length, name = struct.unpack_from("<I4s", data, pos)
        pos += 8
        assert length % 4 == 0
        chunks.append((name, data[pos:pos + length]))
        pos += length
    assert pos == size and [name for name, _ in chunks] == [b"JSON", b"BIN\0"]
    doc, binary = json.loads(chunks[0][1]), chunks[1][1]
    assert doc["asset"]["version"] == "2.0"
    assert doc["buffers"] == [{"byteLength": len(binary)}]
    return doc, binary


def access(doc, binary, index):
    field = doc["accessors"][index]
    view = doc["bufferViews"][field["bufferView"]]
    kind = {5126: "f", 5125: "I", 5121: "B"}[field["componentType"]]
    count = {"VEC3": 3, "VEC4": 4, "SCALAR": 1}[field["type"]]
    reader = struct.Struct("<" + kind * count)
    start = view.get("byteOffset", 0)
    stride = view.get("byteStride", reader.size)
    offset = start + field.get("byteOffset", 0)
    assert view["buffer"] == 0 and stride % 4 == 0 and offset % 4 == 0
    assert reader.size <= stride and offset + (field["count"] - 1) * stride + reader.size <= start + view["byteLength"]
    return [reader.unpack_from(binary, offset + i * stride) for i in range(field["count"])]


def linear_color(height):
    stops = [(43, 100, 88), (141, 173, 115), (224, 201, 132), (174, 124, 95), (253, 248, 232)]
    i = min(3, int(4 * height))
    t = 4 * height - i
    rgb = [(a + (b - a) * t) / 255 for a, b in zip(stops[i], stops[i + 1])]
    return tuple(floor(255 * ((v + .055) / 1.055) ** 2.4 + .5) for v in rgb) + (255,)


def verify(path, scale, origin):
    doc, binary = decode_gltf(invoke("glb", path, scale).stdout)
    node, = doc["scenes"][doc["scene"]]["nodes"]
    primitive, = doc["meshes"][doc["nodes"][node]["mesh"]]["primitives"]
    assert primitive.get("mode", 4) == 4 and doc["materials"][primitive["material"]]["doubleSided"]
    attributes = primitive["attributes"]
    positions, normals, colors = [access(doc, binary, attributes[k]) for k in ["POSITION", "NORMAL", "COLOR_0"]]
    assert doc["accessors"][attributes["COLOR_0"]]["normalized"]
    record = doc["accessors"][attributes["POSITION"]]
    assert record["min"] == list(map(min, zip(*positions))) and record["max"] == list(map(max, zip(*positions)))
    indices = [i for i, in access(doc, binary, primitive["indices"])]
    vertices, faces = decode_obj(invoke("obj", path, "local").stdout)
    base, high = min(p[2] for p in vertices), max(p[2] for p in vertices)
    assert doc["extras"]["origin"] == [*origin, base] and doc["extras"]["verticalScale"] == scale
    assert positions == [(f32(x), f32((z - base) * scale), f32(-y)) for x, y, z in vertices]
    assert colors == [linear_color((z - base) / (high - base) if high > base else .5) for x, y, z in vertices]
    assert len(indices) == 3 * len(faces) and max(indices) == len(vertices) - 1
    sums = [[0, 0, 0] for _ in vertices]
    for i, shape in enumerate(faces):
        ids = indices[3 * i:3 * i + 3]
        assert tuple(vertices[j] for j in ids) == shape
        normal = cross(*(positions[j] for j in ids))
        assert normal[1] > 0
        for j in ids:
            sums[j] = [a + b for a, b in zip(sums[j], normal)]
    for v, n in zip(sums, normals, strict=True):
        assert all(abs(q - p / hypot(*v)) <= 1e-6 for p, q in zip(v, n))


def check(path):
    for rows in [[[0, 0], [0, 0]], [[12, 9.02, 4], [None, 0.1, 23], [-2, 1, None]],
                 [[-999, None, 1, 3], [None, None, 0, 2]]]:
        path.write_text(grid_text(rows, 900000000, 300000000, 1.25))
        verify(path, 1.375, (900000000.625, 300000000.625))
    path.write_bytes(invoke("island", "land", 60).stdout)
    verify(path, 1, (10030, 20030))
    invoke("glb", path, 0, expected=2)
    path.write_text(grid_text([[0]]))
    invoke("glb", path, expected=2)


if __name__ == "__main__":
    with TemporaryDirectory(dir=ROOT) as folder:
        check(Path(folder) / "terrain.asc")
    print("Decoded binary glTF views, local positions, indices, color transfer and area-weighted normals matched.")
