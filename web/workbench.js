function fieldSurvey() {
  const by = id => document.getElementById(id)
  const set = (id, value) => { by(id).textContent = value }
  const listen = (id, event, action) => by(id).addEventListener(event, action)
  const click = (id, action) => listen(id, "click", action)
  const data = JSON.parse(by("survey").textContent)
  const { frame, z, friction } = data
  const demo = !!data.bed, unit = demo ? "m" : "u"
  const model = terrainModel(data)
  const { sites, offset, col, row, name, measured } = model
  const idAt = cell => offset(cell.col, cell.row)
  const high = idAt(frame.max), largest = idAt(data.drainage.largest)
  const defaults = demo ? Array.from(sites.keys()).slice(0, 2) : [idAt(frame.min), high]
  const state = {
    start: defaults[0], end: defaults[1], station: high, pour: largest,
    stage: null, applied: null, probe: -1,
    mode: demo ? "route" : "inspect", pick: null, highlight: -1,
    base: "relief", contours: true, labels: demo, streams: true, path: null,
    threshold: demo ? 70 : Math.max(1, Math.round(Math.sqrt(data.drainage.contributors))),
  }
  const title = demo ? "Gannet Reach" : "Terrain survey"
  const digits = (value, n = 1) => {
    if (value == null) return "Unknown"
    if (Math.abs(value) >= 1e11 || (value !== 0 && Math.abs(value) < .001)) return value.toExponential(2)
    return Number(value.toFixed(n)).toLocaleString("en-US", { maximumFractionDigits: n })
  }
  function units(value, detailed = false) {
    if (!value) return ["0", unit]
    if (demo && Math.abs(value) >= 1000) return [digits(value / 1000, 2), "km"]
    const precision = Math.abs(value) < 1 ? 3 : detailed ? 2 : Math.abs(value) < 10 ? 1 : 0
    return [digits(value, precision), unit]
  }
  const measure = (value, detail = false) => units(value, detail).join(" ")
  function metric(id, value, suffix) {
    const tag = document.createElement("small")
    tag.textContent = suffix
    by(id).replaceChildren(String(value), tag)
  }
  function facts(id, rows) {
    by(id).replaceChildren(...rows.map(([field, value]) => {
      const row = document.createElement("div")
      const key = document.createElement("dt"), val = document.createElement("dd")
      key.textContent = field
      val.textContent = value
      row.append(key, val)
      return row
    }))
  }
  document.title = title + " · Field atlas"
  set("area", title)
  set("subtitle", (demo ? "Fictional island" : "Elevation model") + " · " + measure(frame.cell, true) + " grid")
  set("measure", frame.cols + " × " + frame.rows + " cells")
  set("grid-ref", frame.crs.epsg ? "EPSG " + frame.crs.epsg : "Local coordinates")
  set("spacing", measure(data.interval, true))
  by("labels-control").hidden = !demo
  by("threshold").max = Math.max(2, data.drainage.contributors)
  by("threshold").value = state.threshold
  set("minimum", state.threshold)
  if (!friction.length) {
    for (const id of ["base", "cost"]) by(id).querySelector("option[value=cover]").remove()
  }

  let messageTimer
  function notify(message) {
    set("notice", message)
    by("notice").hidden = false
    clearTimeout(messageTimer)
    messageTimer = setTimeout(() => { by("notice").hidden = true }, 3400)
  }
  function choose(i) {
    if (state.mode === "level") {
      const first = data.spill[i]
      if (first == null) { notify("This cell has no measured path to the perimeter."); return }
      if (first < low) { notify("This cell is already connected at sea level."); return }
      by("notice").hidden = true
      state.probe = i
      setStage(first)
      return
    }
    if (!measured(i)) {
      notify(demo ? "Select a point on land." : "Select a measured cell.")
      return
    }
    by("notice").hidden = true
    if (state.mode === "route") {
      const key = state.pick || "start"
      state[key] = i
      state.pick = key === "start" ? "end" : null
      calculate()
    } else if (state.mode === "inspect") {
      state.station = i
      inspect()
    } else {
      state.pour = i
      watershed()
    }
    atlas.draw()
  }
  function read(i) {
    if (i < 0) { set("readout", ""); return }
    const coords = model.position(i)
    const value = state.mode === "level" ? data.spill[i] : z[i] ?? data.bed?.[i]
    const point = [digits(coords[0], 3), digits(coords[1], 3)].join("  /  ")
    const prefix = state.mode === "level" ? "Spill " : ""
    set("readout", point + "  ·  " + (value == null ? "No data" : prefix + measure(value, true)))
  }
  function scale(width, distance, zoom) {
    by("scale").style.width = width + "px"
    set("unit-bar", measure(distance, true))
    by("minus").disabled = zoom <= .7
    by("plus").disabled = zoom >= 25
  }
  const atlas = surveyAtlas(by("surface"), data, model, state, { choose, read, scale, error: notify })
  click("fit", atlas.fit)
  click("plus", () => atlas.magnify(1.4))
  click("minus", () => atlas.magnify(1 / 1.4))

  function closeMenus() {
    for (const id of ["layers", "export"]) {
      by(id).setAttribute("aria-expanded", "false")
      by(by(id).getAttribute("aria-controls")).hidden = true
    }
  }
  for (const id of ["layers", "export"]) {
    click(id, () => {
      const menu = by(by(id).getAttribute("aria-controls"))
      const open = menu.hidden
      closeMenus()
      if (open) {
        menu.hidden = false
        by(id).setAttribute("aria-expanded", "true")
      }
    })
  }
  document.addEventListener("pointerdown", e => { if (!e.target.closest(".pop")) closeMenus() })
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return
    const menu = document.querySelector("[aria-expanded=true]")
    closeMenus()
    if (menu) menu.focus()
    else if (state.pick) { state.pick = null; updatePick() }
  })
  for (const [id, key] of [["contour-check", "contours"], ["stream-check", "streams"], ["labels", "labels"]]) {
    listen(id, "change", () => {
      state[key] = by(id).checked
      by("threshold").disabled = !state.streams
      atlas.draw()
    })
  }
  listen("threshold", "input", () => {
    state.threshold = Number(by("threshold").value)
    set("minimum", state.threshold)
    atlas.draw()
  })
  listen("base", "change", () => {
    state.base = by("base").value
    const theme = atlas.themes[state.base]
    by("color-key").hidden = !theme
    if (theme) {
      const suffix = { slope: "°", height: " " + unit, cover: "×" }[state.base]
      set("low", digits(theme.low, 2) + suffix)
      set("high", digits(theme.high, 2) + suffix)
      by("ramp").style.background = "linear-gradient(to right," + theme.colors.join(",") + ")"
    }
    atlas.draw()
  })

  function inspect() {
    const i = state.station, a = data.aspect[i], slope = data.slope[i]
    const [x, y] = model.position(i)
    set("station", name(i))
    metric("altitude", digits(z[i], 3), unit)
    const fields = [
      ["Cell", col(i) + ", " + row(i)],
      ["Easting", digits(x, 6)], ["Northing", digits(y, 6)],
      ["Slope", slope == null ? "Unknown" : digits(slope) + "°"],
      ["Downslope", a == null ? "Undefined" : digits(a) + "°"],
    ]
    if (friction.length) fields.push(["Travel multiplier", friction[i] ? digits(friction[i], 3) + "×" : "Barrier"])
    fields.push(["Fill depth", measure(data.filled[i] - z[i], true)])
    facts("reading", fields)
    facts("extent", [["Minimum", measure(frame.min.z, true)], ["Maximum", measure(frame.max.z, true)],
      ["Measured cells", digits(frame.valid)], ["Missing cells", digits(frame.missing)]])
  }
  function watershed() {
    const i = state.pour
    const basin = model.catchment(i)
    state.basin = basin
    const border = new Path2D()
    const mask = new Set(basin.upstream)
    for (const index of mask) {
      const x = col(index), y = row(index)
      for (const [dx, dy, ax, ay, bx, by] of [[0, -1, 0, 0, 1, 0], [1, 0, 1, 0, 1, 1],
        [0, 1, 1, 1, 0, 1], [-1, 0, 0, 1, 0, 0]]) {
        if (mask.has(offset(x + dx, y + dy))) continue
        border.moveTo(x + ax, y + ay)
        border.lineTo(x + bx, y + by)
      }
    }
    state.border = border
    set("pour", name(i))
    if (demo && basin.area >= 10000) metric("area-size", digits(basin.area / 10000, 2), "ha")
    else metric("area-size", digits(basin.area, 3), unit + "²")
    facts("basin-data", [["Contributing cells", digits(basin.upstream.length)], ["Stream order", data.order[i]],
      ["Stored volume", digits(basin.volume, 2) + " " + unit + "³"], ["Drop to outlet", measure(basin.drop, true)],
      ["Channel length", measure(basin.length, true)], ["Outlet", name(basin.outlet)]])
    by("outlet").disabled = i === basin.outlet
  }

  let sample = -1
  const profile = by("profile")
  function drawProfile() {
    const path = state.path
    const w = profile.clientWidth, h = profile.clientHeight
    if (!path || !w || !h) return
    const ratio = Math.min(2, devicePixelRatio)
    profile.width = w * ratio
    profile.height = h * ratio
    const c = profile.getContext("2d")
    c.scale(ratio, ratio)
    const values = path.ids.map(id => z[id])
    const low = values.reduce((a, b) => Math.min(a, b)), high = values.reduce((a, b) => Math.max(a, b))
    const raw = (high - low || 1) / 3
    const step = 10 ** Math.floor(Math.log10(raw))
    const interval = step * (raw > 5 * step ? 10 : raw > 2 * step ? 5 : raw > step ? 2 : 1)
    const bottom = Math.floor(low / interval) * interval
    const top = Math.ceil(high / interval) * interval + (low === high ? interval : 0)
    const base = h - 24, left = 2, right = w - 3
    const y = v => base - (v - bottom) / (top - bottom) * (base - 16)
    const x = i => left + path.distance[i] / (path.length || 1) * (right - left)
    c.font = "11px Arial"
    c.lineWidth = 1
    c.fillStyle = "#5c7067"
    c.strokeStyle = "#cad5cb"
    c.setLineDash([3, 3])
    for (let k = 1; k <= 6 && bottom + k * interval <= top + interval * .001; k++) {
      const v = bottom + interval * k
      c.beginPath()
      c.moveTo(left, y(v))
      c.lineTo(right, y(v))
      c.stroke()
      c.fillText(digits(v, 3) + " " + unit, left, y(v) - 4)
    }
    c.setLineDash([])
    c.fillText("0", left, h - 4)
    c.textAlign = "right"
    c.fillText(measure(path.length), right, h - 4)
    c.strokeStyle = "#a3b6a7"
    c.beginPath()
    c.moveTo(left, base)
    c.lineTo(right, base)
    c.stroke()
    const fill = c.createLinearGradient(0, 0, 0, base)
    fill.addColorStop(0, "#db63395c")
    fill.addColorStop(1, "#db633911")
    c.beginPath()
    values.forEach((v, i) => c.lineTo(x(i), y(v)))
    c.strokeStyle = "#b84027"
    c.lineWidth = 2
    c.lineJoin = "round"
    c.stroke()
    c.lineTo(x(path.ids.length - 1), base)
    c.lineTo(left, base)
    c.closePath()
    c.fillStyle = fill
    c.fill()
    if (sample < 0 && values.length !== 1) { set("profile-info", ""); return }
    const k = Math.max(0, sample)
    set("profile-info", measure(path.distance[k]) + " · " + measure(values[k], true))
    c.beginPath()
    c.moveTo(x(k), 10)
    c.lineTo(x(k), base)
    c.lineWidth = 1
    c.stroke()
    c.beginPath()
    c.arc(x(k), y(values[k]), 4, 0, Math.PI * 2)
    c.fillStyle = "#fff"
    c.fill()
    c.lineWidth = 2.5
    c.stroke()
  }
  function highlight(k) {
    sample = k
    state.highlight = k < 0 ? -1 : state.path.ids[k]
    drawProfile()
    atlas.draw()
  }
  listen("profile", "pointermove", e => {
    if (!state.path) return
    const { distance, length } = state.path
    const d = (e.clientX - profile.getBoundingClientRect().left) * length / profile.clientWidth
    let a = 0, b = distance.length - 1
    while (a < b) {
      const k = (a + b) >> 1
      if (d < (distance[k] + distance[k + 1]) / 2) b = k
      else a = k + 1
    }
    highlight(a)
  })
  listen("profile", "keydown", e => {
    if (!state.path || !["ArrowLeft", "ArrowRight"].includes(e.key)) return
    e.preventDefault()
    highlight(Math.min(state.path.ids.length - 1, Math.max(0, sample + (e.key === "ArrowLeft" ? -1 : 1))))
    atlas.focus(state.highlight)
  })
  for (const event of ["pointerleave", "blur"]) listen("profile", event, () => highlight(-1))
  new ResizeObserver(drawProfile).observe(profile)

  function updatePick() {
    for (const key of ["start", "end"]) {
      const select = by(key)
      select.replaceChildren()
      const options = new Set([state[key], ...sites.keys(), high, idAt(frame.min), largest])
      for (const id of options) select.add(new Option(name(id), String(id)))
      select.add(new Option("Pick on map…", "map"))
      select.value = String(state[key])
      by("pick-" + key).setAttribute("aria-pressed", String(state.pick === key))
    }
    const text = demo ? "Choose a station or select two points on the map." : "Select two points on the map to set the route."
    set("pick-hint", state.pick ? "Pick " + (state.pick === "start" ? "A, the origin" : "B, the destination") + ", on the map." : text)
  }
  function calculate() {
    const limit = parseFloat(by("limit").value)
    state.limit = Number.isFinite(limit) ? limit : Infinity
    state.cost = by("cost").value
    const route = model.route(state.start, state.end, state.cost, state.limit, state.applied)
    by("route-level").hidden = state.applied == null
    if (state.applied != null) set("route-level", "Water at " + measure(state.applied, true) + " · Clear")
    state.path = route
    by("results").hidden = !route
    by("no-path").hidden = !!route
    by("save-route").disabled = !route
    if (route) {
      metric("length", ...units(route.length))
      metric("gain", ...units(route.ascent))
      metric("loss", ...units(route.descent))
      set("ground", measure(route.ground))
      set("grade", digits(route.grade) + "%")
      set("price", digits(route.cost))
    } else {
      set("no-path", state.applied == null ?
        "No connected route. Check the grade limit and cover barriers, or pick two cells on the same landform." :
        "No dry route under these constraints. Check the endpoints and water level.")
    }
    updatePick()
    highlight(-1)
  }
  function mode(name) {
    state.mode = name
    state.pick = null
    for (const id of ["route", "inspect", "water", "level"]) {
      if (id !== "level") by(id).setAttribute("aria-pressed", String(id === name || (name === "level" && id === "water")))
      by(id + "-panel").hidden = id !== name
    }
    by("water-switch").hidden = !data.storage || !["water", "level"].includes(name)
    by("catchments").setAttribute("aria-pressed", String(name === "water"))
    by("inundation").setAttribute("aria-pressed", String(name === "level"))
    by("save-dry").hidden = name !== "level"
    if (name === "level") drawCurve()
    by("notice").hidden = true
    by("save-route").hidden = name !== "route"
    by("save-basin").hidden = name !== "water"
    document.querySelector("aside").scrollTop = 0
    updatePick()
    highlight(-1)
  }
  for (const id of ["route", "inspect", "water"]) click(id, () => mode(id))
  for (const key of ["start", "end"]) {
    listen(key, "change", () => {
      const selection = by(key).value
      if (selection === "map") { state.pick = key; updatePick(); by("surface").focus(); return }
      state[key] = Number(selection)
      state.pick = null
      atlas.focus(state[key])
      calculate()
    })
    click("pick-" + key, () => {
      state.pick = state.pick === key ? null : key
      updatePick()
      if (state.pick) by("surface").focus({ preventScroll: true })
    })
  }
  for (const key of ["cost", "limit"]) listen(key, "change", calculate)
  click("swap", () => {
    const prev = state.start
    state.start = state.end
    state.end = prev
    state.pick = null
    calculate()
  })
  click("reset", () => {
    state.start = defaults[0]
    state.end = defaults[1]
    by("cost").selectedIndex = 0
    by("limit").selectedIndex = 0
    state.applied = null
    state.pick = null
    calculate()
    atlas.fit()
  })
  for (const [key, side] of [["from", "start"], ["via", "end"]]) click(key, () => {
    state[side] = state.station
    mode("route")
    calculate()
  })
  click("summit", () => { choose(high); atlas.focus(high) })
  click("drain", () => { mode("water"); choose(state.station) })
  click("largest", () => { choose(largest); atlas.focus(largest) })
  click("outlet", () => { const i = state.basin.outlet; choose(i); atlas.focus(i) })

  const curve = data.storage?.stages ?? []
  const low = curve[0]?.stage ?? 0, top = curve.at(-1)?.stage ?? 0
  const chart = by("curve")
  const initialStage = demo ? 100 : (low + top) / 2
  function drawCurve() {
    const w = chart.clientWidth, h = chart.clientHeight
    if (!curve.length || !w || !h) return
    const ratio = Math.min(2, devicePixelRatio)
    chart.width = w * ratio
    chart.height = h * ratio
    const ctx = chart.getContext("2d")
    ctx.scale(ratio, ratio)
    const x = value => 5 + (w - 10) * (value - low) / (top - low || 1)
    const y = area => h - 24 - (h - 36) * area / (curve.at(-1).area || 1)
    ctx.beginPath()
    for (const p of curve) ctx.lineTo(x(p.stage), y(p.area))
    ctx.strokeStyle = "#165b77"
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.lineTo(x(top), h - 24)
    ctx.lineTo(x(low), h - 24)
    ctx.closePath()
    ctx.fillStyle = "#79bacc4d"
    ctx.fill()
    ctx.fillStyle = "#526961"
    ctx.font = "11px Arial"
    ctx.fillText(measure(low, true), 1, h - 6)
    ctx.textAlign = "right"
    ctx.fillText(measure(top, true), w - 2, h - 6)
    ctx.beginPath()
    ctx.moveTo(x(state.stage), 6)
    ctx.lineTo(x(state.stage), h - 24)
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x(state.stage), y(state.wet.area), 4, 0, Math.PI * 2)
    ctx.fillStyle = "#fffffa"
    ctx.fill()
    ctx.stroke()
  }
  function setStage(value) {
    state.stage = Math.max(low, Math.min(top, value))
    const result = model.waterLevel(state.stage)
    state.wet = result
    by("level-range").value = Math.round(1000 * (state.stage - low) / (top - low || 1))
    by("level-range").setAttribute("aria-valuetext", measure(state.stage, true))
    by("level-value").value = state.stage
    const area = demo ? digits(result.area / 10000, 2) + " ha" : digits(result.area, 3) + " u²"
    facts("stage-data", [["Connected area", area], ["Water volume", digits(result.volume, 2) + " " + unit + "³"],
      ["Maximum depth", measure(result.maxDepth, true)], ["Connected cells", digits(result.cells)],
      ["Isolated cells", digits(result.isolated)]])
    drawCurve()
    atlas.draw()
  }
  if (curve.length) {
    set("level-unit", "(" + unit + ")")
    by("level-value").min = low
    by("level-value").max = top
    by("level-range").disabled = low === top
    by("test-ridge").hidden = !demo
    setStage(initialStage)
    new ResizeObserver(drawCurve).observe(chart)
    const adjust = fraction => {
      state.probe = -1
      setStage(Number((low + fraction * (top - low)).toPrecision(13)))
    }
    listen("level-range", "input", () => adjust(Number(by("level-range").value) / 1000))
    listen("level-value", "change", () => {
      state.probe = -1
      const value = by("level-value").valueAsNumber
      setStage(Number.isFinite(value) ? value : state.stage)
    })
    listen("curve", "pointerdown", e => {
      const box = chart.getBoundingClientRect()
      adjust((e.clientX - box.left - 5) / Math.max(1, box.width - 10))
    })
    click("inundation", () => mode("level"))
    click("catchments", () => mode("water"))
    click("reset-level", () => { state.probe = -1; setStage(initialStage) })
    click("apply-stage", () => {
      state.applied = state.stage
      mode("route")
      calculate()
    })
    click("test-ridge", () => {
      const summits = [...sites].filter(([i, site]) => site.kind === "summit")
      state.start = summits[0][0]
      state.end = summits[1][0]
      by("limit").selectedIndex = 0
      by("cost").selectedIndex = 0
      by("apply-stage").click()
      atlas.fit()
    })
    click("route-level", () => { state.applied = null; calculate() })
    click("save-dry", () => save(new Blob([model.dryFile(state.stage)], { type: "text/plain" }), "dry.asc"))
  }

  function save(blob, filename) {
    closeMenus()
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  }
  click("save-map", () => {
    atlas.render()
    by("surface").toBlob(blob => blob ? save(blob, "terrain.png") : notify("Unable to create map image."))
  })
  click("save-data", () => save(new Blob([by("survey").textContent], { type: "application/json" }), "survey.json"))
  click("save-basin", () => save(new Blob([model.maskFile(state.basin)], { type: "text/plain" }), "catchment.asc"))
  click("save-route", () => save(new Blob([model.routeFile(state.path, state.cost, state.limit)],
    { type: "application/json" }), "route.json"))
  inspect()
  watershed()
  calculate()
  mode(state.mode)
}
fieldSurvey()
