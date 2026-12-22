const element = id => document.getElementById(id)
const survey = JSON.parse(element("survey").textContent)
const model = readTerrain(survey.glb)
const route = survey.route?.features[0]
const trace = profileSamples(route)
const visits = route?.properties.visits || []
let stopIndex = -1
const island = survey.sites.length > 0
const unit = island ? "m" : "u"
const canvas = element("relief")
const ctx = canvas.getContext("2d")
const profile = element("path")
const chart = profile.getContext("2d")
const format = (v, places = 0) => v.toLocaleString("en-US", { maximumFractionDigits: places })
const distance = v => island && v >= 1000 ? format(v / 1000, 2) + " km" : format(v, 1) + " " + unit
const cameras = { overview: [204, 39], east: [90, 26], plan: [180, 90] }
const step = model.top - model.origin[2]
const contour = step ? 10 ** Math.floor(Math.log10(step / 6)) : 0
const defaults = { preset: "overview", azimuth: 204, altitude: 39, sun: 310, light: 37, relief: island ? 2 : 1,
  palette: "elevation", sea: island, wire: false, contour: 0, sites: island, trail: Boolean(route),
  zoom: 1, panX: 0, panY: 0 }
const camera = { ...defaults }
let frame, base, queued
let selected = -1
let pinned = null

element("area").textContent = island ? "Gannet Reach" : "Terrain survey"
element("subtitle").textContent = (island ? "Fictional island · " : "") + distance(model.cell) + " grid"
document.title = element("area").textContent + " · 3D terrain"
element("sites-row").hidden = element("sea-row").hidden = !island
element("path-card").hidden = !route
element("counts").textContent = format(model.count) + " vertices · " + format(model.indices.length / 3) + " faces"
element("contours").disabled = !contour
if (contour) element("contours").parentElement.title = "Height interval " + distance(island ? 25 : contour)
if (route) {
  element("endpoints").textContent = island ? "Westhaven to Beacon Quay" : "Start to destination"
  element("run").textContent = distance(route.properties.length)
  element("climb").textContent = distance(route.properties.ascent) + " ascent"
}

function visitName(v) {
  const match = survey.sites.find(s => s.cell.col === v.col && s.cell.row === v.row)
  return match?.name || "Cell " + v.col + ", " + v.row
}

function showVisit(i) {
  stopIndex = stopIndex === i ? -1 : i
  if (stopIndex >= 0 && !camera.trail) {
    camera.trail = true
    updatePanel()
  }
  selectTrace(stopIndex < 0 ? -1 : visits[stopIndex].vertex)
}

function updateVisits() {
  if (!visits.length) return
  const i = visits.findIndex(v => v.vertex === selected)
  Array.from(element("stops").children).forEach((item, index) => {
    item.setAttribute("aria-pressed", String(i === index))
  })
  let label = "Total cost " + format(route.properties.cost, 1) + " · Select a stop to inspect the trip."
  if (i === 0) label = "Start at " + visitName(visits[0]) + " · " + distance(trace[0].point[2]) + " elevation"
  if (i > 0) {
    const v = visits[i], from = visits[i - 1]
    label = "From " + visitName(from) + " · " + distance(v.length - from.length) +
      " · " + distance(v.ascent - from.ascent) + " ascent · Cost " + format(v.cost - from.cost, 1)
  }
  element("leg").textContent = label
}

if (visits.length) {
  element("itinerary").hidden = false
  element("path-card").parentElement.classList.add("tour")
  element("path-heading").textContent = island ? "Expedition" : "Tour"
  const title = { open: "Open tour", fixed: "Fixed order", loop: "Round trip" }
  element("endpoints").textContent = title[route.properties.tour] + " · " + (visits.length - 1) + (visits.length === 2 ? " leg" : " legs")
  for (const [i, v] of visits.entries()) {
    const button = document.createElement("button")
    const label = visitName(v)
    button.setAttribute("aria-label", "Visit " + (i + 1) + ", " + label + ", " + distance(v.length) + " from start")
    for (const text of [i + 1, label, distance(v.length)]) {
      const field = document.createElement("span")
      field.textContent = text
      button.appendChild(field)
    }
    button.onclick = () => showVisit(i)
    element("stops").appendChild(button)
  }
}

function updatePanel() {
  for (const id of Object.keys(cameras)) element(id).setAttribute("aria-pressed", String(camera.preset === id))
  for (const id of ["elevation", "slope", "stone"]) element(id).setAttribute("aria-pressed", String(camera.palette === id))
  for (const id of ["sites", "sea", "trail", "wire"]) element(id).checked = camera[id]
  element("contours").checked = Boolean(camera.contour)
  for (const [id, value] of [["sun", camera.sun], ["light", camera.light], ["scale", camera.relief]]) {
    element(id).value = value
    element(id + "-value").value = id === "scale" ? format(value, 2) + "×" : value + "°"
  }
  element("heading").value = Math.round(camera.azimuth) % 360 + "°"
  element("needle").style.transform = "rotate(" + (180 - camera.azimuth) + "deg)"
  element("key").hidden = camera.palette === "stone"
  const steep = camera.palette === "slope"
  element("key").classList.toggle("slope", steep)
  element("key").classList.toggle("ocean", !steep && camera.sea)
  element("key-name").textContent = steep ? "Ground slope" : "Elevation"
  element("low").textContent = steep ? "0°" : format(model.origin[2], 1) + " " + unit
  element("high").textContent = steep ? "90°" : format(model.top, 1) + " " + unit
}

function annotate() {
  if (!frame) return
  ctx.putImageData(base, 0, 0)
  const ratio = canvas.width / canvas.clientWidth
  const screen = point => frame.project(point).map(n => n / ratio)
  ctx.save()
  ctx.scale(ratio, ratio)
  ctx.lineJoin = ctx.lineCap = "round"
  function dot(point, color, size) {
    const [x, y] = screen(point)
    ctx.beginPath()
    ctx.arc(x, y, size, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.strokeStyle = "#fffdf1"
    ctx.lineWidth = 2
    ctx.fill()
    ctx.stroke()
  }
  if (camera.trail && route) {
    ctx.beginPath()
    for (const { point } of trace) {
      const [x, y] = screen(point)
      ctx.lineTo(x, y)
    }
    ctx.lineWidth = 5
    ctx.strokeStyle = "#fffcdd"
    ctx.stroke()
    ctx.lineWidth = 2.8
    ctx.strokeStyle = "#b83417"
    ctx.stroke()
    for (const v of visits) dot(trace[v.vertex].point, "#b83417", 4)
    dot(trace[0].point, "#b83417", 4)
    dot(trace.at(-1).point, "#b83417", 4)
  }
  if (camera.sites) {
    const labels = []
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const small = width < 600
    ctx.font = "600 " + (small ? 11 : 13) + "px system-ui"
    ctx.textAlign = "center"
    for (const site of survey.sites) {
      const p = site.cell
      const summit = site.kind === "summit"
      if (small && !summit && site.kind !== "landing") continue
      const [x, y] = screen([p.x, p.y, p.z])
      const half = ctx.measureText(site.name).width / 2 + 5
      const above = summit || site.kind === "pass"
      const ty = y + (above ? -21 : 29)
      if (x < half || x > width - half || ty < 14 || ty > height - 7) continue
      if (labels.some(item => Math.abs(x - item.x) < half + item.half && Math.abs(ty - item.ty) < 20)) continue
      labels.push({ x, ty, half })
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, above ? ty + 5 : ty - 14)
      ctx.lineWidth = 1.4
      ctx.strokeStyle = "#24483d"
      ctx.stroke()
      if (site.kind !== "landing" || !camera.trail) dot([p.x, p.y, p.z], "#224c43", 3)
      ctx.lineWidth = 3.5
      ctx.strokeStyle = "#f8f6e8ed"
      ctx.strokeText(site.name, x, ty)
      ctx.fillStyle = "#143931"
      ctx.fillText(site.name, x, ty)
    }
  }
  if (pinned) dot(pinned, "#1c4868", 5)
  if (camera.trail && selected >= 0) dot(trace[selected].point, "#d4401b", 7)
  ctx.restore()
}

function drawProfile() {
  if (!route) return
  const w = profile.clientWidth, h = profile.clientHeight
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  profile.width = w * ratio
  profile.height = h * ratio
  chart.scale(ratio, ratio)
  let lo = Infinity, hi = -Infinity
  for (const sample of trace) {
    lo = Math.min(lo, sample.point[2])
    hi = Math.max(hi, sample.point[2])
  }
  const point = sample => [3 + (w - 6) * sample.run / (trace.at(-1).run || 1),
    h - 6 - (h - 12) * (sample.point[2] - lo) / (hi - lo || 1)]
  chart.beginPath()
  for (const sample of trace) chart.lineTo(...point(sample))
  chart.lineWidth = 1.8
  chart.lineJoin = "round"
  chart.strokeStyle = "#b43d21"
  chart.stroke()
  chart.lineTo(w - 3, h)
  chart.lineTo(3, h)
  chart.fillStyle = "#b43d2124"
  chart.fill()
  for (const v of visits) {
    const [x, y] = point(trace[v.vertex])
    chart.beginPath()
    chart.arc(x, y, 3.2, 0, 2 * Math.PI)
    chart.fillStyle = "#b43d21"
    chart.fill()
    chart.strokeStyle = "#fffdf1"
    chart.lineWidth = 1.2
    chart.stroke()
  }
  updateVisits()
  if (selected >= 0 || trace.length === 1) {
    const sample = trace[Math.max(0, selected)]
    const [x, y] = point(sample)
    chart.fillStyle = "#b43d21"
    chart.fillRect(x, 0, 1, h)
    chart.beginPath()
    chart.arc(x, y, 4, 0, 2 * Math.PI)
    chart.fill()
  }
  element("run").textContent = distance(selected >= 0 ? trace[selected].run : route.properties.length)
  element("climb").textContent = selected >= 0 ? distance(trace[selected].point[2]) + " elevation" : distance(route.properties.ascent) + " ascent"
}

function draw(quick = false) {
  if (queued) cancelAnimationFrame(queued)
  queued = null
  const width = canvas.clientWidth, height = canvas.clientHeight
  if (width < 1 || height < 1) return
  const ratio = Math.min(quick ? .75 : 1.65, Math.sqrt((quick ? 400000 : 1800000) / (width * height)))
  canvas.width = Math.max(1, Math.round(width * ratio))
  canvas.height = Math.max(1, Math.round(height * ratio))
  frame = rasterize(model, camera, canvas.width, canvas.height)
  base = new ImageData(frame.pixels, canvas.width, canvas.height)
  annotate()
  updatePanel()
}

function schedule(quick = false) {
  if (queued) cancelAnimationFrame(queued)
  queued = requestAnimationFrame(() => draw(quick))
}

function shiftCamera(azimuth, altitude) {
  camera.preset = ""
  camera.azimuth = ((azimuth % 360) + 360) % 360
  camera.altitude = clamp(altitude, 8, 90)
}

function zoom(factor, x = .5, y = .5) {
  const scale = clamp(camera.zoom * factor, .5, 6)
  const k = scale / camera.zoom
  camera.panX = clamp(camera.panX * k + (x - .5) * (1 - k), -.5 * scale, .5 * scale)
  camera.panY = clamp(camera.panY * k + (y - .51) * (1 - k), -.5 * scale, .5 * scale)
  camera.zoom = scale
}

function centerView() {
  Object.assign(camera, { zoom: 1, panX: 0, panY: 0 })
}

function readout(sample) {
  element("pick").hidden = !sample
  if (sample) {
    const [x, y, z] = sample
    element("pick").textContent = "E " + format(x, 2) + "  N " + format(y, 2) + "\n" +
      (camera.sea && z < 0 ? "Bed " : "Height ") + format(z, 2) + " " + unit
  }
}

function localPoint(event) {
  const box = canvas.getBoundingClientRect()
  return [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height]
}

function probe(event) {
  const [x, y] = localPoint(event)
  return frame.pick(x * frame.w, y * frame.h)
}

for (const [id, [azimuth, altitude]] of Object.entries(cameras)) {
  element(id).onclick = () => { centerView(); Object.assign(camera, { preset: id, azimuth, altitude }); draw() }
}
for (const id of ["elevation", "slope", "stone"]) {
  element(id).onclick = () => { camera.palette = id; draw() }
}
for (const id of ["sites", "sea", "trail", "wire", "contours"]) {
  element(id).onchange = e => {
    if (id === "contours") camera.contour = e.target.checked ? (island ? 25 : contour) : 0
    else camera[id] = e.target.checked
    if (id === "sea") readout(pinned)
    draw()
  }
}
for (const [id, property] of [["scale", "relief"], ["sun", "sun"], ["light", "light"]]) {
  element(id).oninput = e => { camera[property] = e.target.valueAsNumber; updatePanel(); schedule(true) }
  element(id).onchange = () => draw()
}
element("fit").onclick = () => { centerView(); draw() }
element("closer").onclick = () => { zoom(1.3); draw() }
element("further").onclick = () => { zoom(1 / 1.3); draw() }
element("reset").onclick = () => {
  Object.assign(camera, defaults)
  selected = -1
  stopIndex = -1
  pinned = null
  readout(null)
  drawProfile()
  draw()
}

canvas.onwheel = event => {
  event.preventDefault()
  zoom(Math.exp(clamp(-event.deltaY * .002, -.45, .45)), ...localPoint(event))
  schedule()
}
canvas.onkeydown = event => {
  const key = event.key
  if (key === "Home") centerView()
  else if (key === "+" || key === "=" || key === "-") zoom(key === "-" ? .8 : 1.25)
  else if (key === "ArrowRight" || key === "ArrowLeft") shiftCamera(camera.azimuth + (key === "ArrowRight" ? 5 : -5), camera.altitude)
  else if (key === "ArrowUp" || key === "ArrowDown") shiftCamera(camera.azimuth, camera.altitude + (key === "ArrowUp" ? 5 : -5))
  else if (key === "Escape") { pinned = null; readout(null) }
  else return
  event.preventDefault()
  draw()
}

const fingers = new Map()
let dragging = false
function motion() {
  const [a, b] = Array.from(fingers.values())
  if (!b) return { x: a.x, y: a.y, span: 0 }
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) }
}
canvas.onpointerdown = e => {
  if (fingers.size === 0) dragging = false
  canvas.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (fingers.size > 1) dragging = true
}
canvas.onpointermove = e => {
  if (!fingers.has(e.pointerId)) {
    if (!pinned && frame) readout(probe(e))
    return
  }
  const prev = motion()
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  const now = motion()
  const dx = now.x - prev.x, dy = now.y - prev.y
  if (dx === 0 && dy === 0 && now.span === prev.span) return
  dragging = true
  readout(pinned)
  if (e.shiftKey || fingers.size > 1) {
    camera.panX += dx / canvas.clientWidth
    camera.panY += dy / canvas.clientHeight
    zoom(prev.span > 0 && now.span > 0 ? now.span / prev.span : 1)
  } else shiftCamera(camera.azimuth - dx * .35, camera.altitude + dy * .25)
  schedule(true)
}
canvas.onpointercancel = canvas.onpointerup = e => {
  if (!fingers.delete(e.pointerId)) return
  if (!dragging && e.type === "pointerup") {
    pinned = probe(e)
    readout(pinned)
  }
  if (!fingers.size) draw()
}
canvas.onpointerleave = () => readout(pinned)

function selectTrace(i) {
  selected = i
  drawProfile()
  annotate()
}
profile.onpointermove = profile.onpointerdown = e => {
  const box = profile.getBoundingClientRect()
  const run = clamp((e.clientX - box.left - 3) / Math.max(1, box.width - 6), 0, 1) * trace.at(-1).run
  let i = 0
  while (i + 1 < trace.length && trace[i + 1].run + trace[i].run < 2 * run) i++
  selectTrace(i)
}
profile.onpointerleave = () => selectTrace(visits[stopIndex]?.vertex ?? -1)
profile.onkeydown = e => {
  if (e.key === "Escape") { stopIndex = -1; selectTrace(-1); return }
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
  e.preventDefault()
  selectTrace(clamp(selected + (e.key === "ArrowLeft" ? -1 : 1), 0, trace.length - 1))
}

function save(blob, filename) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 8000)
}
element("save-route").onclick = () => save(new Blob([JSON.stringify(survey.route)], { type: "application/json" }), "tour.json")
element("save-model").onclick = () => save(new Blob([model.bytes], { type: "model/gltf-binary" }), "terrain.glb")
element("save-image").onclick = () => { draw(); canvas.toBlob(blob => { if (blob) save(blob, "relief.png") }) }
window.addEventListener("resize", () => { schedule(); drawProfile() })
draw()
drawProfile()
