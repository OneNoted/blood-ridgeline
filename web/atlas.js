function surveyAtlas(canvas, data, model, state, events) {
  const ctx = canvas.getContext("2d", { alpha: false })
  const { cols, rows, west, north, cell, min, max } = data.frame
  const demo = !!data.bed
  const { col, row, offset } = model
  const relief = new Image()
  const contours = new Map()
  const overlays = new Map()
  const gaps = new Path2D()
  if (!demo && data.frame.missing) data.z.forEach((value, i) => {
    if (value == null) gaps.rect(col(i), row(i), 1, 1)
  })
  let width, height, pitch, x0, y0, zoom = 1, frameRequest = 0
  let centerX = cols / 2, centerY = rows / 2
  let pointerCell = -1
  const cursor = new Map()
  const themes = {
    slope: { values: data.slope, low: 0, high: 90, colors: ["#e3f0d7", "#9dbe79", "#e7b658", "#c65c34", "#5a2941"] },
    height: { values: data.z, low: min.z, high: max.z, colors: ["#d9e3be", "#7aac80", "#3b8467", "#23564f", "#092e35"] },
    cover: { values: data.friction, low: 1, high: data.friction.reduce((a, b) => Math.max(a, b ?? 0), 1),
      colors: ["#e0e8c6", "#bfbf8b", "#d79959", "#bd6244", "#98364f"] },
  }
  for (const { properties, geometry } of data.contours.features) {
    const level = properties.level
    const type = demo && level === 0 ? "shore" : demo && level < 0 ? "depth" :
      Math.round(level / data.interval) % 4 === 0 ? "major" : "minor"
    if (!contours.has(type)) contours.set(type, new Path2D())
    const path = contours.get(type)
    geometry.coordinates.forEach(([x, y], i) => {
      const px = (x - west) / cell, py = (north - y) / cell
      if (i) path.lineTo(px, py)
      else path.moveTo(px, py)
    })
    if (properties.closed) path.closePath()
  }

  function paintLayer(key) {
    if (overlays.has(key)) return overlays.get(key)
    const { values, low, high, colors } = themes[key]
    const layer = document.createElement("canvas")
    layer.width = cols
    layer.height = rows
    const surface = layer.getContext("2d")
    const palette = colors.map(color => color.slice(1).match(/../g).map(s => parseInt(s, 16)))
    const image = surface.createImageData(cols, rows)
    data.z.forEach((v, i) => {
      if (v == null) return
      const value = values[i]
      const f = high === low ? 0 : (value - low) * (palette.length - 1) / (high - low)
      const k = Math.min(Math.max(0, Math.floor(f)), palette.length - 2)
      const undefinedValue = value == null || (key === "cover" && !value)
      for (let c = 0; c < 3; c++) {
        image.data[4 * i + c] = undefinedValue ? 100 : palette[k][c] * (1 - f + k) + palette[k + 1][c] * (f - k)
      }
      image.data[4 * i + 3] = 255
    })
    surface.putImageData(image, 0, 0)
    overlays.set(key, layer)
    return layer
  }

  function point(i) { return [x0 + (col(i) + .5) * pitch, y0 + (row(i) + .5) * pitch] }
  function locate(x, y) { return offset(Math.floor((x - x0) / pitch), Math.floor((y - y0) / pitch)) }
  function layout() {
    const base = demo ? Math.min(width / 150, height / 116) : Math.min((width - 48) / cols, (height - 72) / rows)
    pitch = Math.max(.001, base * zoom)
    const insetX = Math.min(cols / 2, width * .18 / pitch)
    const insetY = Math.min(rows / 2, height * .18 / pitch)
    centerX = Math.max(insetX, Math.min(cols - insetX, centerX))
    centerY = Math.max(insetY, Math.min(rows - insetY, centerY))
    x0 = width / 2 - centerX * pitch
    y0 = height / 2 - centerY * pitch
    const target = Math.min(width * .2, 118) * cell / pitch
    const baseUnit = 10 ** Math.floor(Math.log10(target))
    const units = baseUnit * (target / baseUnit < 2 ? 1 : target / baseUnit < 5 ? 2 : 5)
    events.scale(units * pitch / cell, units, zoom)
  }

  function drawSea(layer, tint) {
    const left = Math.max(0, x0 / pitch)
    const top = Math.max(0, y0 / pitch)
    const right = Math.max(0, (width - x0) / pitch - cols)
    const bottom = Math.max(0, (height - y0) / pitch - rows)
    const slicesX = [[0, 1, -left, left], [0, cols, 0, cols], [cols - 1, 1, cols, right]]
    const slicesY = [[0, 1, -top, top], [0, rows, 0, rows], [rows - 1, 1, rows, bottom]]
    for (const [sx, sw, x, w] of slicesX) for (const [sy, sh, y, h] of slicesY) {
      if (w && h) ctx.drawImage(layer, sx, sy, sw, sh, x, y, w, h)
    }
    const fade = 16
    for (const [extent, x, y, dx, dy] of [[left, 0, 0, -1, 0], [right, cols, 0, 1, 0],
      [top, 0, 0, 0, -1], [bottom, 0, rows, 0, 1]]) {
      if (extent <= 0) continue
      const gradient = ctx.createLinearGradient(x, y, x + dx * fade, y + dy * fade)
      gradient.addColorStop(0, tint + "00")
      gradient.addColorStop(.4, tint + "c9")
      gradient.addColorStop(1, tint)
      ctx.fillStyle = gradient
      if (dx) ctx.fillRect(x, -top, dx * extent, top + rows + bottom)
      else ctx.fillRect(-left, y, left + cols + right, dy * extent)
    }
  }

  function trace(ids, color, size) {
    ctx.beginPath()
    for (const i of ids) ctx.lineTo(col(i) + .5, row(i) + .5)
    ctx.strokeStyle = color
    ctx.lineWidth = size / pitch
    ctx.stroke()
  }

  let waterLayer, drawnStage
  function waterAt(stage) {
    if (waterLayer && drawnStage === stage) return waterLayer
    waterLayer = document.createElement("canvas")
    waterLayer.width = cols
    waterLayer.height = rows
    drawnStage = stage
    const surface = waterLayer.getContext("2d")
    const image = surface.createImageData(cols, rows)
    const heights = data.bed ?? data.z
    const scale = Math.max(.001, max.z - min.z)
    heights.forEach((value, i) => {
      if (value == null || value > stage) return
      if (!model.wet(i, stage)) {
        image.data.set([245, 183, 58, 210], 4 * i)
      } else {
        const t = Math.min(1, (stage - value) * 2.8 / scale)
        image.data.set([70 - t * 38, 182 - t * 80, 207 - t * 59, 201], 4 * i)
      }
    })
    surface.putImageData(image, 0, 0)
    return waterLayer
  }

  function terrain() {
    ctx.save()
    ctx.translate(x0, y0)
    ctx.scale(pitch, pitch)
    ctx.lineJoin = "round"
    ctx.lineCap = "round"
    if (relief.naturalWidth) {
      if (demo) drawSea(relief, "#7ab1c1")
      else ctx.drawImage(relief, 0, 0)
    }
    if (state.base !== "relief") {
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(paintLayer(state.base), 0, 0)
    }
    if (!demo && data.frame.missing) {
      ctx.fillStyle = "#e4e9e1"
      ctx.fill(gaps)
    }
    if (state.mode === "water") {
      ctx.fillStyle = "#71dcfa8c"
      for (const i of state.basin.upstream) ctx.fillRect(col(i), row(i), 1, 1)
      ctx.strokeStyle = "#09546d"
      ctx.lineWidth = 1.8 / pitch
      ctx.stroke(state.border)
    }
    const styles = {
      depth: ["#1d6b8d61", .8], minor: ["#39432977", .74],
      major: ["#484421a4", 1.2], shore: ["#204839db", 1.25],
    }
    for (const [key, path] of contours) {
      if (key !== "shore" && !state.contours) continue
      ctx.strokeStyle = styles[key][0]
      ctx.lineWidth = styles[key][1] / pitch
      if (key === "depth") ctx.setLineDash([3 / pitch, 4 / pitch])
      ctx.stroke(path)
      ctx.setLineDash([])
    }
    if (state.streams) {
      ctx.strokeStyle = "#10678bda"
      ctx.lineWidth = (width < 560 ? 1.05 : 1.45) / pitch
      ctx.beginPath()
      data.to.forEach((j, i) => {
        if (j == null || i === j || data.count[i] < state.threshold) return
        ctx.moveTo(col(i) + .5, row(i) + .5)
        ctx.lineTo(col(j) + .5, row(j) + .5)
      })
      ctx.stroke()
    }
    const stage = state.mode === "level" ? state.stage : state.mode === "route" ? state.applied : null
    if (stage != null) {
      ctx.imageSmoothingEnabled = false
      if (demo) drawSea(waterAt(stage), "#357fa4")
      else ctx.drawImage(waterAt(stage), 0, 0)
    }
    if (state.mode === "route" && state.path) {
      trace(state.path.ids, "#fff9e6", width < 560 ? 5 : 6.5)
      trace(state.path.ids, "#c13a22", width < 560 ? 2.8 : 3.8)
    } else if (state.mode === "water") {
      trace(state.basin.downstream, "#f5fcef", 6)
      trace(state.basin.downstream, "#004eaa", 3.3)
    }
    ctx.restore()
  }

  function dot(x, y, radius, fill, border, size) {
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.strokeStyle = border
    ctx.lineWidth = size
    ctx.stroke()
  }

  function captions() {
    const compact = width < 620
    const size = compact ? 11 : 13
    const taken = [[6, 8, 136, 64], [width - 66, 0, width, 87], [width - 65, height - 157, width, height]]
    const endpoints = state.start === state.end ? [[state.start, "AB"]] : [[state.start, "A"], [state.end, "B"]]
    const badges = state.mode === "route" ? endpoints : state.mode === "level" ?
      (state.probe === -1 ? [] : [[state.probe, ""]]) : [[state.mode === "water" ? state.pour : state.station, ""]]
    for (const [id] of badges) {
      const [x, y] = point(id)
      taken.push([x - 13, y - 13, x + 13, y + 13])
    }
    const textAt = (name, x, y, side) => {
      ctx.textAlign = side
      const w = ctx.measureText(name).width
      const left = side === "left" ? x : side === "center" ? x - w / 2 : x - w
      if (left < 4 || left + w >= width - 4 || y < size + 3 || y >= height - 5) return false
      if (taken.some(([a, b, c, d]) => left < c && left + w > a && y - size < d && y + 4 > b)) return false
      taken.push([left - 3, y - size - 2, left + w + 3, y + 7])
      ctx.strokeText(name, x, y)
      ctx.fillText(name, x, y)
      return true
    }
    ctx.save()
    if (state.labels && demo) {
      ctx.font = "600 " + size + "px Arial, sans-serif"
      ctx.lineJoin = "round"
      ctx.lineWidth = 3.8
      for (const [id, site] of model.sites) {
        const [x, y] = point(id)
        const isBadge = badges.some(([i]) => id === i)
        if (!isBadge) {
          if (site.kind === "summit") {
            ctx.beginPath()
            ctx.moveTo(x, y - 6)
            ctx.lineTo(x + 6, y + 4)
            ctx.lineTo(x - 6, y + 4)
            ctx.closePath()
            ctx.strokeStyle = "#fff8e6"
            ctx.lineWidth = 2.5
            ctx.stroke()
            ctx.fillStyle = "#253929"
            ctx.fill()
          } else dot(x, y, 3.3, "#233f32", "#fffbe9", 1.8)
        }
        ctx.fillStyle = "#1c342c"
        ctx.lineWidth = 3.7
        ctx.strokeStyle = "#fcf7e7"
        const r = isBadge ? 18 : 10
        const options = [[x + r, y + 4, "left"], [x - r, y + 4, "right"], [x, y + r + size, "center"], [x, y - r, "center"]]
        const preference = { landing: col(id) < 70 ? [1, 2, 3] : [0, 2, 1], pass: [3, 0],
          summit: [3, 0, 1], basin: [1, 2], islet: [2, 1] }
        for (const k of preference[site.kind] ?? [0, 2, 1]) if (textAt(site.name, ...options[k])) break
      }
      ctx.fillStyle = "#16465ada"
      ctx.strokeStyle = "#def2f04d"
      ctx.lineWidth = 2
      ctx.font = "italic " + (compact ? 13 : 19) + "px Georgia, serif"
      for (const [x, y, text] of [[80, 28, "North Sound"], [45, 71, "Eider Bay"], [132, 111, "The Banks"]]) {
        textAt(text, x0 + x * pitch, y0 + y * pitch, "center")
      }
    }
    for (const [id, name] of badges) {
      const [x, y] = point(id)
      if (name) {
        dot(x, y, name === "AB" ? 14 : 12, "#b94126", "#fffae9", 2.6)
        ctx.font = "bold 12px Arial"
        ctx.textAlign = "center"
        ctx.fillStyle = "white"
        ctx.fillText(name, x, y + 4)
      } else {
        const color = state.mode === "water" ? "#004eaa" : "#1c4639"
        dot(x, y, 9.5, "#ffffffe0", color, 2.5)
        dot(x, y, 4, color, color, 1)
      }
    }
    if (state.highlight !== -1) dot(...point(state.highlight), 6, "#fff6ce", "#a23720", 3)
    if (pointerCell !== -1 && document.activeElement === canvas) {
      ctx.strokeStyle = "#101e2c"
      ctx.lineWidth = 1.65
      const [x, y] = point(pointerCell)
      const r = Math.max(6, pitch * .5)
      ctx.strokeRect(x - r, y - r, r * 2, r * 2)
    }
    ctx.restore()
  }

  function render() {
    frameRequest = 0
    ctx.fillStyle = demo ? "#6096ac" : "#e4e9e1"
    ctx.fillRect(0, 0, width, height)
    terrain()
    captions()
  }
  function draw() {
    if (!frameRequest) frameRequest = requestAnimationFrame(render)
  }
  function fit() {
    centerX = demo ? 77 : cols / 2
    centerY = demo ? 58 : rows / 2
    zoom = 1
    layout()
    draw()
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    const ratio = Math.min(2, devicePixelRatio)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    layout()
    draw()
  }
  function focus(id) {
    const [x, y] = point(id)
    if (x >= 25 && x <= width - 25 && y >= 35 && y <= height - 35) return
    centerX = col(id) + .5
    centerY = row(id) + .5
    layout()
    draw()
  }
  function magnify(ratio, x = width / 2, y = height / 2) {
    const next = Math.max(.7, Math.min(25, zoom * ratio))
    const drift = (1 - zoom / next) / pitch
    centerX += (x - width / 2) * drift
    centerY += (y - height / 2) * drift
    zoom = next
    layout()
    draw()
  }
  function setTarget(id) {
    pointerCell = id
    events.read(id)
    draw()
  }
  function screen(event) {
    const bounds = canvas.getBoundingClientRect()
    return [event.clientX - bounds.left, event.clientY - bounds.top]
  }
  function touches() {
    const [[a, b], [c, d]] = cursor.values()
    return [(a + c) / 2, (b + d) / 2, Math.max(1, Math.hypot(a - c, b - d))]
  }
  let origin, moved
  canvas.addEventListener("pointerdown", e => {
    if (e.button !== 0 || cursor.size >= 2) return
    const point = screen(e)
    canvas.setPointerCapture(e.pointerId)
    cursor.set(e.pointerId, point)
    moved = cursor.size > 1
    origin = point
  })
  canvas.addEventListener("pointermove", e => {
    const [x, y] = screen(e)
    if (!cursor.has(e.pointerId)) {
      if (!cursor.size) setTarget(locate(x, y))
      return
    }
    if (!moved && Math.hypot(x - origin[0], y - origin[1]) < 4) return
    moved = true
    canvas.classList.add("moving")
    const [u, v, span] = cursor.size === 2 ? touches() : cursor.get(e.pointerId)
    cursor.set(e.pointerId, [x, y])
    const [nx, ny, length] = cursor.size === 2 ? touches() : [x, y]
    centerX -= (nx - u) / pitch
    centerY -= (ny - v) / pitch
    magnify(span ? length / span : 1, nx, ny)
    setTarget(-1)
  })
  function end(e) {
    if (!cursor.delete(e.pointerId)) return
    if (!cursor.size) canvas.classList.remove("moving")
    if (e.type === "pointerup" && !moved) {
      const i = locate(...screen(e))
      setTarget(i)
      events.choose(i)
    }
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(event, end)
  canvas.addEventListener("pointerleave", () => setTarget(-1))
  canvas.addEventListener("wheel", e => {
    e.preventDefault()
    const delta = e.deltaY * (e.deltaMode ? 22 : 1)
    magnify(Math.exp(-Math.max(-450, Math.min(450, delta)) * .002), ...screen(e))
  }, { passive: false })
  canvas.addEventListener("keydown", e => {
    const move = { ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowUp: [0, -1] }[e.key]
    if (move) {
      const i = pointerCell < 0 ? state.station : pointerCell
      const dest = offset(col(i) + move[0], row(i) + move[1])
      if (dest !== -1) { setTarget(dest); focus(dest) }
    } else if (e.key === "Enter" || e.key === " ") events.choose(pointerCell < 0 ? state.station : pointerCell)
    else if (e.key === "Home") fit()
    else if (e.key === "-" || e.key === "+" || e.key === "=") magnify(e.key === "-" ? 1 / 1.4 : 1.4)
    else return
    e.preventDefault()
  })
  canvas.addEventListener("blur", draw)
  relief.onload = draw
  relief.onerror = () => events.error("Unable to decode the shaded relief.")
  relief.src = data.relief
  resize()
  fit()
  new ResizeObserver(resize).observe(canvas)
  return { draw, fit, focus, magnify, point, themes, render }
}
