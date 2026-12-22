function readTerrain(base64) {
  const raw = atob(base64)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
  const header = new DataView(bytes.buffer)
  const end = 20 + header.getUint32(12, true)
  const spec = JSON.parse(new TextDecoder().decode(bytes.subarray(20, end)))
  const data = end + 8
  const { extras, accessors, bufferViews } = spec
  const vertex = accessors[0]
  const records = new Float32Array(bytes.buffer, data, vertex.count * 7)
  const colors = new Uint8Array(bytes.buffer, data, vertex.count * 28)
  const indices = new Uint32Array(bytes.buffer, data + bufferViews[1].byteOffset, accessors[3].count)
  return { bytes, records, colors, indices, ...extras, ...vertex, top: vertex.max[1] + extras.origin[2] }
}

const radians = Math.PI / 180
const clamp = (x, low, high) => Math.min(high, Math.max(low, x))

function projectTerrain(model, camera, w, h) {
  const a = camera.azimuth * radians
  const b = camera.altitude * radians
  const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b)
  const { records, count, origin } = model
  const factor = camera.relief
  const p = new Float64Array(count * 3)
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity
  function map(x, y, z, result, k) {
    y = (camera.sea ? Math.max(-origin[2], y) : y) * factor
    const horizontal = sa * x - ca * z
    result[k] = -ca * x - sa * z
    result[k + 1] = sb * horizontal - cb * y
    result[k + 2] = cb * horizontal + sb * y
  }
  for (let i = 0, k = 0; i < records.length; i += 7, k += 3) {
    map(records[i], records[i + 1], records[i + 2], p, k)
    minU = Math.min(minU, p[k])
    minV = Math.min(minV, p[k + 1])
    maxU = Math.max(maxU, p[k])
    maxV = Math.max(maxV, p[k + 1])
  }
  const scale = Math.min(w * .92 / (maxU - minU), h * .82 / (maxV - minV)) * camera.zoom
  const ox = w * (.5 + camera.panX) - (minU + maxU) * .5 * scale
  const oy = h * (.51 + camera.panY) - (minV + maxV) * .5 * scale
  for (let k = 0; k < p.length; k += 3) {
    p[k] = p[k] * scale + ox
    p[k + 1] = p[k + 1] * scale + oy
  }
  function project([x, y, z]) {
    const v = []
    map(x - origin[0], z - origin[2], origin[1] - y, v, 0)
    return [ox + v[0] * scale, oy + v[1] * scale, v[2]]
  }
  function locate(x, y, depth, z) {
    const u = (x - ox) / scale
    const v = (y - oy) / scale
    const horizontal = v * sb + depth * cb
    return [origin[0] - ca * u + sa * horizontal, origin[1] + sa * u + ca * horizontal, z]
  }
  return { p, project, locate, scale }
}

function profileSamples(feature) {
  if (!feature) return []
  const geometry = feature.geometry
  const points = geometry.type === "Point" ? [geometry.coordinates] : geometry.coordinates
  let run = 0
  return points.map((point, i) => {
    if (i) run += Math.hypot(point[0] - points[i - 1][0], point[1] - points[i - 1][1])
    return { point, run }
  })
}
