function terrainModel(data) {
  const { frame, z, friction, to, count, filled } = data
  const { cols, rows, cell, west, north } = frame
  const offset = (x, y) => x < 0 || y < 0 || x >= cols || y >= rows ? -1 : y * cols + x
  const col = i => i % cols
  const row = i => Math.floor(i / cols)
  const measured = i => i >= 0 && i < z.length && z[i] != null
  const position = i => [west + (col(i) + .5) * cell, north - (row(i) + .5) * cell, z[i]]
  const run = (a, b) => col(a) === col(b) || row(a) === row(b) ? cell : cell * Math.SQRT2
  const sites = new Map(data.sites.map(s => [offset(s.cell.col, s.cell.row), s]))
  const name = i => sites.get(i)?.name ?? ("Cell " + col(i) + ", " + row(i))
  const incoming = new Int32Array(z.length).fill(-1)
  const sibling = new Int32Array(z.length).fill(-1)
  to.forEach((dest, i) => {
    if (dest != null && dest !== i) {
      sibling[i] = incoming[dest]
      incoming[dest] = i
    }
  })

  function catchment(target) {
    if (!measured(target)) return null
    const upstream = [target]
    let depth = 0
    for (let k = 0; k < upstream.length; k++) {
      const here = upstream[k]
      depth += filled[here] - z[here]
      for (let a = incoming[here]; a !== -1; a = sibling[a]) upstream.push(a)
    }
    const downstream = [target]
    let outlet = target
    let length = 0
    while (to[outlet] !== outlet) {
      length += run(outlet, to[outlet])
      outlet = to[outlet]
      downstream.push(outlet)
    }
    return { upstream, downstream, length, outlet, area: count[target] * cell ** 2,
      volume: depth * cell ** 2, drop: filled[target] - filled[outlet] }
  }

  function pathStats(ids, cost) {
    let length = 0, ground = 0, ascent = 0, descent = 0, grade = 0
    const distance = [0]
    for (let k = 1; k < ids.length; k++) {
      const a = ids[k - 1], b = ids[k]
      const dx = run(a, b), dz = z[b] - z[a]
      length += dx
      ground += Math.hypot(dx, dz)
      ascent += Math.max(0, dz)
      descent += Math.max(0, -dz)
      grade = Math.max(grade, 100 * Math.abs(dz) / dx)
      distance.push(length)
    }
    return { ids, distance, cost, length, ground, ascent, descent, grade }
  }

  const source = data.bed ?? z
  const wet = (i, stage) => stage != null && data.spill[i] != null && data.spill[i] <= stage
  function waterLevel(stage) {
    let n = 0, isolated = 0, volume = 0, maxDepth = 0
    source.forEach((value, i) => {
      if (value == null || value > stage) return
      if (wet(i, stage)) {
        const depth = stage - value
        n++
        volume += depth
        maxDepth = Math.max(depth, maxDepth)
      } else isolated++
    })
    return { stage, cells: n, isolated, area: n * cell ** 2, volume: volume * cell ** 2, maxDepth }
  }

  function route(start, goal, mode, limit = Infinity, stage = null) {
    const weighted = mode === "cover" && friction.length > 0
    const allowed = i => measured(i) && !wet(i, stage) && (!weighted || friction[i] >= 1)
    if (!allowed(start) || !allowed(goal)) return null
    const distance = new Float64Array(z.length).fill(Infinity)
    const previous = new Int32Array(z.length).fill(-1)
    const pending = []
    function add(i, price, parent) {
      if (price >= distance[i]) return
      previous[i] = parent
      distance[i] = price
      let k = pending.length
      while (k > 0) {
        const p = (k - 1) >> 1
        if (pending[p][0] <= price) break
        pending[k] = pending[p]
        k = p
      }
      pending[k] = [price, i]
    }
    function take() {
      const result = pending[0], last = pending.pop()
      if (!pending.length) return result
      let k = 0
      while (k * 2 + 1 < pending.length) {
        let c = k * 2 + 1
        if (c + 1 < pending.length && pending[c + 1][0] < pending[c][0]) c++
        if (pending[c][0] >= last[0]) break
        pending[k] = pending[c]
        k = c
      }
      pending[k] = last
      return result
    }
    let expanded = 0
    add(start, 0, start)
    while (pending.length) {
      const [price, i] = take()
      if (price !== distance[i]) continue
      expanded++
      if (i === goal) {
        const ids = [i]
        let cursor = i
        while (cursor !== start) {
          cursor = previous[cursor]
          ids.push(cursor)
        }
        return { ...pathStats(ids.reverse(), price), expanded, stage }
      }
      const c = col(i), r = row(i)
      for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) {
        for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) {
          const j = offset(x, y)
          if (price >= distance[j] || !allowed(j) || !allowed(offset(x, r)) || !allowed(offset(c, y))) continue
          const length = run(i, j), dz = z[j] - z[i]
          if (100 * Math.abs(dz) / length > limit) continue
          let cost = length
          if (mode !== "distance") {
            cost += (dz > 0 ? 4 * dz : -dz) + (dz > 0 ? 8 : 3) * dz * dz / length
          }
          if (weighted) cost *= (friction[i] + friction[j]) * .5
          add(j, price + cost, i)
        }
      }
    }
    return null
  }

  function routeFile(path, mode, limit) {
    const point = path.ids.length === 1
    const { cost, length, ground, ascent, descent, grade } = path
    const properties = { model: mode, cells: path.ids.length, expanded: path.expanded, cost, length, ground, ascent, descent, maxGrade: grade,
      gradeLimit: Number.isFinite(limit) ? limit : null }
    if (path.stage != null) properties.waterStage = path.stage
    const geometry = point ? { type: "Point", coordinates: position(path.ids[0]) } :
      { type: "LineString", coordinates: path.ids.map(position) }
    return JSON.stringify({ type: "FeatureCollection", gridReference: frame.crs,
      features: [{ type: "Feature", properties, geometry }] })
  }

  function gridFile(value) {
    const output = ["ncols " + cols, "nrows " + rows, "xllcorner " + west,
      "yllcorner " + frame.south, "cellsize " + cell, "NODATA_value -9999999"]
    for (let r = 0; r < rows; r++) {
      const line = []
      for (let c = 0; c < cols; c++) {
        const i = offset(c, r)
        line.push(value(i) ?? -9999999)
      }
      output.push(line.join(" "))
    }
    return output.join("\n") + "\n"
  }

  function maskFile(basin) {
    const on = new Set(basin.upstream)
    return gridFile(i => measured(i) ? Number(on.has(i)) : null)
  }

  const dryFile = stage => gridFile(i => wet(i, stage) ? null : source[i])
  return { col, row, offset, position, sites, name, measured, route, catchment, maskFile, routeFile, wet, waterLevel, dryFile }
}
