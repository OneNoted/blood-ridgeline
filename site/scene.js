import * as shaders from "./shaders.js"

const sun = [Math.sin(5.41) * Math.cos(.68), Math.cos(5.41) * Math.cos(.68), Math.sin(.68)]
const AZIMUTH = 204
const FACING = [Math.abs(Math.sin(AZIMUTH * Math.PI / 180)), Math.abs(Math.cos(AZIMUTH * Math.PI / 180))]
const clamp = (x, low, high) => Math.min(high, Math.max(low, x))

export function niceStep(span, parts) {
  const raw = span / parts
  const ten = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].find(n => n * ten >= raw) * ten
}

function steepness({ cols, rows, cell, z }) {
  let sum = 0, count = 0
  for (let r = 0; r + 1 < rows; r++) {
    for (let i = r * cols; i + 1 < (r + 1) * cols; i++) {
      const size = Math.hypot(z[i + 1] - z[i], z[i + cols] - z[i]) / cell
      if (size === size) { sum += size; count++ }
    }
  }
  return sum / count || 1e-9
}

function compile(gl, [vertex, fragment]) {
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  const at = {}
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(program, i)
    at[name] = gl.getUniformLocation(program, name)
  }
  return { program, at }
}

function lights(grid, relief) {
  const { cols, rows, cell, z } = grid
  const out = new Float32Array(z.length * 4)
  const read = (c, r, own) => {
    const value = z[clamp(r, 0, rows - 1) * cols + clamp(c, 0, cols - 1)]
    return value === value ? value : own
  }
  const steps = Math.min(90, Math.max(cols, rows))
  const rise = sun[2] / Math.hypot(sun[0], sun[1]) * cell / relief
  const east = sun[0] / Math.hypot(sun[0], sun[1]), south = -sun[1] / Math.hypot(sun[0], sun[1])
  const wide = Math.max(2, Math.round(Math.max(cols, rows) / 50))
  for (let r = 0, i = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, i++) {
      const own = z[i]
      if (own !== own) continue
      out[i * 4] = -(read(c + 1, r, own) - read(c - 1, r, own)) / (2 * cell)
      out[i * 4 + 1] = (read(c, r + 1, own) - read(c, r - 1, own)) / (2 * cell)
      let clear = Infinity
      for (let s = 1.5; s < steps; s += s < 12 ? 1 : 2) {
        const x = c + east * s, y = r + south * s
        if (x < 0 || y < 0 || x > cols - 1 || y > rows - 1) break
        const x0 = Math.floor(x), y0 = Math.floor(y), u = x - x0, v = y - y0
        const height = (read(x0, y0, own) * (1 - u) + read(x0 + 1, y0, own) * u) * (1 - v) + (read(x0, y0 + 1, own) * (1 - u) + read(x0 + 1, y0 + 1, own) * u) * v
        clear = Math.min(clear, (own + rise * s - height) / (rise * s))
        if (clear < -.3) break
      }
      out[i * 4 + 2] = clamp(clear * 2.2 + .55, .12, 1)
      let around = 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) around += read(Math.round(c + dx * wide), Math.round(r + dy * wide), own)
      out[i * 4 + 3] = clamp(.62 + (own - around / 8) * relief / (cell * wide) * 1.1, 0, 1)
    }
  }
  return out
}

function mesh({ cols, rows, z }) {
  const faces = []
  const flat = new Uint8Array(cols * rows), steep = new Uint8Array(cols * rows), slant = new Uint8Array(cols * rows * 2)
  const known = i => z[i] === z[i]
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const nw = r * cols + c, ne = nw + 1, sw = nw + cols, se = sw + 1
      const [a, b, d, e] = [known(nw), known(ne), known(sw), known(se)]
      if (b && d) {
        if (a) { faces.push(nw, sw, ne); flat[nw]++; steep[nw]++; slant[nw * 2]++ }
        if (e) { faces.push(ne, sw, se); flat[sw]++; steep[ne]++; slant[nw * 2]++ }
      } else if (a && e) {
        if (b) { faces.push(nw, se, ne); flat[nw]++; steep[ne]++; slant[nw * 2 + 1]++ }
        if (d) { faces.push(nw, sw, se); flat[sw]++; steep[nw]++; slant[nw * 2 + 1]++ }
      }
    }
  }
  const rim = []
  for (let i = 0; i < flat.length; i++) {
    if (flat[i] === 1) rim.push([i, i + 1])
    if (steep[i] === 1) rim.push([i, i + cols])
    if (slant[i * 2] === 1) rim.push([i + 1, i + cols])
    if (slant[i * 2 + 1] === 1) rim.push([i, i + cols + 1])
  }
  return { faces: new Uint32Array(faces), rim }
}

export class Scene {
  constructor(canvas) {
    this.canvas = canvas
    const gl = this.gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: false })
    if (!gl) throw new Error("no WebGL")
    this.programs = Object.fromEntries(Object.entries(shaders).map(([name, source]) => [name, compile(gl, source)]))
    this.lines = new Map()
    this.azimuth = AZIMUTH
    this.altitude = 38
    this.stage = 0
    this.room = { left: 0, right: 0, top: 0, bottom: 0 }
    this.swell = 1
    this.shade = [.25, .20, .10]
    this.after = () => {}
    new ResizeObserver(() => this.request()).observe(canvas)
    canvas.addEventListener("webglcontextlost", event => event.preventDefault())
    canvas.addEventListener("webglcontextrestored", () => location.reload())
  }

  load(grid) {
    const gl = this.gl
    const { cols, rows, cell, z, low, high } = grid
    this.grid = grid
    this.half = [(cols - 1) * cell / 2, (rows - 1) * cell / 2]
    this.reach = Math.hypot(...this.half) * 2 || cell
    const span = high - low || 1
    this.relief = Math.min(.148 * this.reach / span, .9 / steepness(grid))
    this.interval = niceStep(span, 20)
    this.base = low - span * .06
    const places = new Float32Array(z.length * 3)
    for (let i = 0; i < z.length; i++) places.set(this.place(i % cols, Math.floor(i / cols), z[i]), i * 3)
    const { faces, rim } = mesh(grid)
    this.count = faces.length
    this.places = places
    this.rim = rim
    this.arrival = z
    this.buffers ??= Object.fromEntries(["place", "light", "drape", "arrival", "faces", "wall", "face"].map(name => [name, gl.createBuffer()]))
    this.fill("place", places)
    this.fill("light", lights(grid, this.relief))
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.faces)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW)
    const middle = rim.map(([a, b]) => {
      const [x, y] = [(places[a * 3] + places[b * 3]) / 2, (places[a * 3 + 1] + places[b * 3 + 1]) / 2]
      const across = [places[b * 3 + 1] - places[a * 3 + 1], places[a * 3] - places[b * 3]]
      const size = Math.hypot(...across) * Math.sign(across[0] * x + across[1] * y || 1)
      return across.map(n => n / size)
    })
    const face = new Float32Array(rim.length * 18)
    middle.forEach(([x, y], i) => [0, 1, 0, 0, 1, 1].forEach((end, k) => face.set([x, y, end], i * 18 + k * 3)))
    this.fill("face", face)
    this.setArrival(z)
    this.setDrape(null)
    this.lines.clear()
    this.request()
  }

  fill(name, data) {
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffers[name])
    this.gl.bufferData(this.gl.ARRAY_BUFFER, data, this.gl.DYNAMIC_DRAW)
  }

  place(col, row, z) {
    return [col * this.grid.cell - this.half[0], this.half[1] - row * this.grid.cell, z]
  }

  setArrival(arrival) {
    this.arrival = arrival
    this.fill("arrival", arrival)
    const data = new Float32Array(this.rim.length * 24)
    const { places } = this
    this.rim.forEach(([a, b], i) => [a, a, b, b, a, b].forEach((v, k) => data.set([places[v * 3], places[v * 3 + 1], places[v * 3 + 2], arrival[v]], i * 24 + k * 4)))
    this.fill("wall", data)
    this.request()
  }

  setDrape(drape) {
    this.fill("drape", drape ?? new Uint8Array(this.grid.z.length * 4))
    this.request()
  }

  setLines(name, paths, style) {
    if (!paths?.length) {
      this.lines.delete(name)
      this.request()
      return
    }
    const data = []
    for (const { points, width } of paths) {
      let run = 0
      for (let i = 1; i < points.length; i++) {
        const a = this.place(...points[i - 1]), b = this.place(...points[i])
        const next = run + Math.hypot(a[0] - b[0], a[1] - b[1])
        data.push(...a, ...b, width, run, next)
        run = next
      }
    }
    const buffer = this.lines.get(name)?.buffer ?? this.gl.createBuffer()
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buffer)
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(data), this.gl.DYNAMIC_DRAW)
    this.lines.set(name, { buffer, count: data.length / 9, ...style })
    this.request()
  }

  view() {
    const { canvas, room } = this
    const [w, h] = [canvas.clientWidth, canvas.clientHeight]
    const a = this.azimuth * Math.PI / 180, b = this.altitude * Math.PI / 180
    const turn = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)]
    const wide = w - room.left - room.right, tall = h - room.top - room.bottom
    const top = this.grid.high * this.relief, bottom = this.base * this.relief
    const [east, north] = this.half
    const across = 2 * (east * FACING[1] + north * FACING[0]), along = 2 * (east * FACING[0] + north * FACING[1])
    const scale = Math.min(wide / across, tall / (along * turn[2] + (top - bottom) * turn[3])) * this.swell
    const x = room.left + wide / 2
    const y = room.top + tall / 2 + (top + bottom) / 2 * turn[3] * scale
    return { w, h, turn, scale, x, y }
  }

  project(point, view = this.view()) {
    const { turn: [sa, ca, sb, cb], scale, x, y } = view
    const along = sa * point[0] + ca * point[1], up = point[2] * this.relief
    return [(-ca * point[0] + sa * point[1]) * scale + x, (sb * along - cb * up) * scale + y]
  }

  hidden([x, y, z]) {
    const { turn: [sa, ca, sb, cb] } = this.view()
    const { cell, cols, rows } = this.grid
    const rise = sb / cb / this.relief
    for (let s = cell * 1.5; s < this.reach; s += cell) {
      const c = Math.round((x + sa * s + this.half[0]) / cell), r = Math.round((this.half[1] - y - ca * s) / cell)
      if (c < 0 || r < 0 || c >= cols || r >= rows) return false
      if (this.grid.z[r * cols + c] > z + rise * s + 1e-6) return true
    }
    return false
  }

  pick(px, py) {
    const { turn: [sa, ca, sb, cb], scale, x, y } = this.view()
    const u = (px - x) / scale, v = (py - y) / scale
    const { cell, cols, rows, high, z } = this.grid
    const start = (v + cb * high * this.relief) / sb
    const drop = sb / cb / this.relief
    const steps = Math.ceil((high - this.base) / drop / cell * 2) + 2
    for (let i = 0; i < steps; i++) {
      const along = start - i * cell / 2
      const height = high - i * cell / 2 * drop
      const c = Math.round((-ca * u + sa * along + this.half[0]) / cell)
      const r = Math.round((this.half[1] - sa * u - ca * along) / cell)
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue
      if (z[r * cols + c] >= height) return [c, r]
    }
    return null
  }

  request() {
    this.queued ??= requestAnimationFrame(() => {
      this.queued = null
      this.draw()
    })
  }

  use(name, view, ratio) {
    const { gl } = this
    const { program, at } = this.programs[name]
    gl.useProgram(program)
    gl.uniform4f(at.turn, ...view.turn)
    gl.uniform3f(at.lens, view.x * ratio, view.y * ratio, view.scale * ratio)
    gl.uniform2f(at.size, view.w * ratio, view.h * ratio)
    gl.uniform1f(at.relief, this.relief)
    gl.uniform1f(at.reach, this.reach * 2)
    gl.uniform1f(at.stage, this.stage)
    gl.uniform1f(at.base, this.base)
    gl.uniform1f(at.interval, this.interval)
    for (let i = 0; i < 3; i++) gl.disableVertexAttribArray(i)
    return at
  }

  attribute(at, name, size, kind = this.gl.FLOAT) {
    const { gl } = this
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[name])
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, size, kind, kind !== gl.FLOAT, 0, 0)
    gl.vertexAttribDivisor(at, 0)
  }

  draw() {
    const { gl, canvas, grid } = this
    if (!grid || !canvas.clientWidth) return
    const ratio = Math.min(2, devicePixelRatio || 1)
    const view = this.view()
    const [w, h] = [Math.round(view.w * ratio), Math.round(view.h * ratio)]
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.enable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    let at = this.use("shadow", view, ratio)
    gl.uniform2f(at.half_size, ...this.half)
    gl.uniform3f(at.shade, ...this.shade)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    at = this.use("ground", view, ratio)
    gl.uniform3f(at.span, grid.low, grid.coast ?? grid.low, grid.high)
    gl.uniform3f(at.sun, ...sun)
    this.attribute(0, "place", 3)
    this.attribute(1, "light", 4)
    this.attribute(2, "drape", 4, gl.UNSIGNED_BYTE)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.faces)
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0)

    at = this.use("wall", view, ratio)
    this.attribute(0, "wall", 4)
    this.attribute(1, "face", 3)
    gl.uniform1i(at.water, 0)
    gl.drawArrays(gl.TRIANGLES, 0, this.rim.length * 6)

    for (const layer of this.lines.values()) if (!layer.above) this.stroke(layer, view, ratio)

    if (this.stage > grid.low) {
      at = this.use("wall", view, ratio)
      this.attribute(0, "wall", 4)
      this.attribute(1, "face", 3)
      gl.uniform1i(at.water, 1)
      gl.drawArrays(gl.TRIANGLES, 0, this.rim.length * 6)
      at = this.use("sea", view, ratio)
      gl.uniform1f(at.fathom, (grid.high - grid.low) / 14)
      this.attribute(0, "place", 3)
      this.attribute(1, "arrival", 1)
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0)
    }
    for (const layer of this.lines.values()) if (layer.above) this.stroke(layer, view, ratio)
    this.after(view)
  }

  stroke({ buffer, count, ink, casing, dash = 0, behind = 0 }, view, ratio) {
    const { gl } = this
    const at = this.use("line", view, ratio)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.uniform1f(at.ratio, ratio)
    gl.uniform1f(at.dash, dash)
    gl.uniform1f(at.lift, this.reach * .011)
    gl.depthMask(false)
    const pass = (grow, color, alpha) => {
      gl.uniform1f(at.grow, grow)
      gl.uniform4f(at.ink, ...color, alpha)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    }
    if (casing) pass(1.6, casing, 1)
    pass(0, ink, 1)
    if (behind) {
      gl.depthFunc(gl.GREATER)
      pass(0, ink, behind)
      gl.depthFunc(gl.LEQUAL)
    }
    gl.depthMask(true)
  }
}
