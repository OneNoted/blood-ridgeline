const displayChannels = Float64Array.from({ length: 256 }, (_, i) => {
  const linear = i / 255
  return 255 * (linear <= .0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - .055)
})

function colorTerrain(model, camera) {
  const { records, colors, origin } = model
  const lighting = new Float32Array(model.count * 4)
  const az = camera.sun * radians, alt = camera.light * radians
  const east = Math.sin(az) * Math.cos(alt)
  const south = -Math.cos(az) * Math.cos(alt)
  const up = Math.sin(alt)
  for (let k = 0, i = 0; k < records.length; k += 7, i += 4) {
    const z = records[k + 1] + origin[2]
    lighting[i + 3] = z
    if (camera.sea && z <= 0) {
      const t = Math.exp(z / 33)
      lighting[i] = 24 + 92 * t
      lighting[i + 1] = 91 + 99 * t
      lighting[i + 2] = 124 + 67 * t
      continue
    }
    const nx = records[k + 3] * camera.relief
    const ny = records[k + 4]
    const nz = records[k + 5] * camera.relief
    const length = Math.hypot(nx, ny, nz)
    const sun = Math.max(0, (east * nx + up * ny + south * nz) / length)
    const light = .44 + .65 * sun + .08 * ny / length
    let r, g, b
    if (camera.palette === "stone") {
      r = 225
      g = 223
      b = 209
    } else if (camera.palette === "slope") {
      const t = Math.acos(clamp(records[k + 4], 0, 1)) * 2 / Math.PI
      r = 75 + 165 * Math.min(1, t * 2)
      g = 161 + 40 * Math.sin(t * Math.PI) - 103 * t
      b = 148 - 109 * t
    } else {
      r = displayChannels[colors[k * 4 + 24]]
      g = displayChannels[colors[k * 4 + 25]]
      b = displayChannels[colors[k * 4 + 26]]
    }
    lighting[i] = r * light
    lighting[i + 1] = g * light + (1 - sun) * 5
    lighting[i + 2] = b * light + (1 - sun) * 12
  }
  return lighting
}

function rasterize(model, camera, w, h) {
  const projection = projectTerrain(model, camera, w, h)
  const { p } = projection
  const lit = colorTerrain(model, camera)
  const pixels = new Uint8ClampedArray(w * h * 4)
  const depths = new Float64Array(w * h).fill(-Infinity)
  const heights = new Float32Array(w * h)
  const faces = model.indices
  const interval = camera.contour
  for (let f = 0; f < faces.length; f += 3) {
    const a = faces[f] * 3, b = faces[f + 1] * 3, c = faces[f + 2] * 3
    const x0 = p[a], y0 = p[a + 1]
    const bx = p[b] - x0, by = p[b + 1] - y0
    const cx = p[c] - x0, cy = p[c + 1] - y0
    const det = bx * cy - by * cx
    if (Math.abs(det) < 1e-14) continue
    const xMin = Math.max(0, Math.ceil(Math.min(x0, p[b], p[c]) - .5))
    const yMin = Math.max(0, Math.ceil(Math.min(y0, p[b + 1], p[c + 1]) - .5))
    const xMax = Math.min(w - 1, Math.floor(Math.max(x0, p[b], p[c]) - .5))
    const yMax = Math.min(h - 1, Math.floor(Math.max(y0, p[b + 1], p[c + 1]) - .5))
    if (xMax < xMin || yMax < yMin) continue
    const l = faces[f] * 4, m = faces[f + 1] * 4, n = faces[f + 2] * 4
    const ub = cy / det, vb = -cx / det, uc = -by / det, vc = bx / det
    const ha = lit[l + 3], hb = lit[m + 3] - ha, hc = lit[n + 3] - ha
    const da = p[a + 2], db = p[b + 2] - da, dc = p[c + 2] - da
    const edge = camera.wire ? Math.max(.02, .65 / Math.sqrt(Math.abs(det))) : 0
    const step = interval ? Math.hypot(ub * hb + uc * hc, vb * hb + vc * hc) : 0
    for (let y = yMin; y <= yMax; y++) {
      const dy = y + .5 - y0
      let u = (xMin + .5 - x0) * ub + dy * vb
      let v = (xMin + .5 - x0) * uc + dy * vc
      let pos = y * w + xMin
      for (let x = xMin; x <= xMax; x++, u += ub, v += uc, pos++) {
        const t = 1 - u - v
        if (u < -1e-8 || v < -1e-8 || t < -1e-8) continue
        const d = da + u * db + v * dc
        if (d <= depths[pos]) continue
        depths[pos] = d
        const z = heights[pos] = ha + u * hb + v * hc
        let strength = edge && Math.min(t, u, v) < edge ? .64 : 1
        if (step > 0 && step < interval * .45 && (!camera.sea || z > 0)) {
          const offset = Math.abs(z - Math.round(z / interval) * interval)
          strength *= 1 - .42 * clamp(1.05 - offset / step, 0, 1)
        }
        const offset = pos * 4
        pixels[offset] = strength * (t * lit[l] + u * lit[m] + v * lit[n])
        pixels[offset + 1] = strength * (t * lit[l + 1] + u * lit[m + 1] + v * lit[n + 1])
        pixels[offset + 2] = strength * (t * lit[l + 2] + u * lit[m + 2] + v * lit[n + 2])
        pixels[offset + 3] = 255
      }
    }
  }
  function pick(px, py) {
    const x = Math.floor(px), y = Math.floor(py)
    if (x < 0 || y < 0 || x >= w || y >= h) return null
    const i = y * w + x
    if (!Number.isFinite(depths[i])) return null
    return projection.locate(x + .5, y + .5, depths[i], heights[i])
  }
  return { pixels, depths, heights, pick, project: projection.project, scale: projection.scale, w, h }
}
