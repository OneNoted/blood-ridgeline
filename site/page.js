import { json, latest, put, Refused, run, text } from "./engine.js"
import { heightAt, readGrid } from "./grid.js"
import { niceStep } from "./scene.js"
import { Stage } from "./stage.js"
import { cellName, openFile, openIsland, units } from "./terrain.js"

const $ = id => document.getElementById(id)
const still = matchMedia("(prefers-reduced-motion: reduce)")
const narrow = matchMedia("(max-width: 760px)")
const ROUTE = { ink: [.72, .19, .08], casing: [1, .98, .92], behind: .28 }
const GONE = { ink: [1, .96, .84], dash: 90, behind: .3, above: true }

const staff = $("staff")
let stage, survey, unit
let level = 0, cut = null, last = null, walk = null, running = null, known = false, found = false

const nameOf = pin => {
  const near = survey.places.find(({ cell }) => Math.hypot(cell[0] - pin.cell[0], cell[1] - pin.cell[1]) < 2.5)
  return near?.name ?? `flag ${pin.node.dataset.letter}`
}

function say(main, detail) {
  $("answer").textContent = main
  $("detail").textContent = detail
}

const capital = text => text[0].toUpperCase() + text.slice(1)

function describe() {
  const [a, b] = stage.pins
  const [from, to] = [nameOf(a), nameOf(b)]
  const severed = known && cut !== null && level >= cut
  document.body.classList.toggle("cut", severed)
  $("break").hidden = !severed || !last
  if (!known) return
  if (cut === null) return say("No dry way", `Nothing connects ${from} and ${to}, however low the water.`)
  if (severed) {
    found = true
    const under = [a, b].find(pin => stage.scar?.join() === pin.cell.join())
    const height = unit.height(cut)
    if (cut <= survey.start) return say("Already apart", `Water lies between ${from} and ${to}. They are joined only below ${height}.`)
    say(`Cut at ${height}`, under ? `That is where ${nameOf(under)} itself goes under.` : `Below that you can still walk it, in ${unit.length(last.length)}.`)
  } else if (walk) {
    say(`${unit.length(walk.length)} on foot`, `from ${from} to ${to}, climbing ${unit.climb(walk.ascent)}.`)
  }
}

function showLevel() {
  staff.value = level
  $("level").textContent = unit.height(level)
  const share = (level - staff.min) / (staff.max - staff.min)
  $("gauge").style.setProperty("--level", share)
  staff.setAttribute("aria-valuetext", `Water at ${unit.height(level)}`)
  $("notch").hidden = !(found && cut !== null)
  if (cut !== null) $("gauge").style.setProperty("--cut", (cut - staff.min) / (staff.max - staff.min))
  $("raise").textContent = running ? "Stop" : known && cut !== null && level >= cut ? "Let it fall" : `Raise the ${survey.water}`
}

function showWalks() {
  const severed = known && cut !== null && level >= cut
  const line = path => [{ width: narrow.matches ? 3 : 4, points: path.points }]
  stage.scene.setLines("walk", !severed && walk ? line(walk) : null, ROUTE)
  stage.scene.setLines("last", severed && last ? line(last) : null, { ...GONE, dash: stage.scene.reach / 70 })
}

function readRoute(collection) {
  const { geometry, properties } = collection.features[0]
  const { west, north, cell } = survey.grid
  const points = geometry.type === "Point" ? [] : geometry.coordinates.map(([x, y, z]) => [(x - west) / cell - .5, (north - y) / cell - .5, z])
  return { points, length: properties.length, ascent: properties.ascent }
}

const settle = latest(async stale => {
  const { file } = survey
  const now = level
  const [a, b] = stage.pins.map(pin => cellName(pin.cell))
  try {
    if (!known) {
      const [answer] = await run(["travel", "crossing", file, a, b])
      const report = json(answer)
      if (stale() && !known && [a, b].join() !== stage.pins.map(pin => cellName(pin.cell)).join()) return
      cut = report.firstBlocked ?? Infinity
      last = readRoute(report.route)
      stage.scar = report.limiting[0] && [report.limiting[0].col, report.limiting[0].row]
      known = true
    }
    if (now < cut) {
      const [, answer] = await run({ words: ["water", "dry", file, now], as: "dry.asc" }, ["travel", "route", "dry.asc", a, b])
      walk = readRoute(json(answer))
    }
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    cut = null
    last = walk = null
    known = true
  }
  showWalks()
  describe()
  showLevel()
  mark()
})

function mark() {
  const node = $("break")
  if (node.hidden || !stage.scar) return
  const [x, y] = stage.where(stage.scar)
  node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
}

function setLevel(value, keep) {
  if (!keep) stop()
  level = Math.round(Math.min(staff.max, Math.max(staff.min, value)) * 10) / 10
  stage.scene.stage = level
  stage.scene.request()
  showLevel()
  if (known) describe()
  showWalks()
  settle()
}

function stop() {
  if (running) cancelAnimationFrame(running)
  running = null
}

function glide(goal, seconds) {
  stop()
  if (still.matches) return setLevel(goal)
  const from = level
  const began = performance.now()
  const frame = now => {
    const t = Math.min(1, (now - began) / 1000 / seconds)
    const eased = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2
    running = t < 1 ? requestAnimationFrame(frame) : null
    setLevel(from + (goal - from) * eased, true)
  }
  running = requestAnimationFrame(frame)
}

$("raise").onclick = () => {
  if (running) {
    stop()
    showLevel()
  } else if (known && cut !== null && level >= cut) glide(cut > survey.start ? survey.start : cut - .1, 1.6)
  else glide(Number.isFinite(cut) && cut !== null ? cut : Number(staff.max), 5)
}

staff.oninput = () => setLevel(staff.valueAsNumber)
staff.onkeydown = event => {
  const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[event.key]
  if (!way) return
  event.preventDefault()
  setLevel(level + way * Number(staff.dataset.stride) * (event.shiftKey ? .1 : 1))
}

function graduate({ low, high }, start) {
  const step = niceStep(high - low || 1, 9)
  const [min, max] = [Math.floor(Math.min(low, start) / step) * step, Math.ceil(high / step) * step]
  Object.assign(staff, { min, max, step: .1 })
  staff.dataset.stride = Math.max(.1, step / 50)
  const gauge = $("gauge")
  gauge.style.setProperty("--parts", (max - min) / step)
  $("marks").replaceChildren(...Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => {
    const mark = document.createElement("span")
    mark.textContent = Number((min + i * step).toPrecision(6)).toLocaleString("en-US").replace("-", "−")
    mark.style.setProperty("--at", i * step / (max - min))
    return mark
  }))
}

function moved() {
  known = found = false
  settle()
}

async function show(next) {
  stop()
  survey = next
  unit = units(next.unit)
  known = found = false
  cut = last = walk = null
  graduate(next.grid, next.start)
  stage.scene.stage = level = next.start
  stage.load(next)
  stage.pins.forEach((pin, i) => { pin.cell = next.ends[i] })
  showLevel()
  $("lead").textContent = next.lead
  if (next.bytes) await put(next.file, next.bytes)
  if (next.land) await run({ words: ["water", "dry", next.file, 0], as: next.land })
  try {
    const [spill] = await run(["water", "spill", next.file])
    stage.scene.setArrival(readGrid(text(spill)).z)
    await settle()
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    say("No water here", "The edge of this grid has no measured cell, so nothing can flow in.")
  }
  document.dispatchEvent(new CustomEvent("terrain", { detail: next }))
}

function room() {
  const scene = stage.scene
  if (narrow.matches) {
    Object.assign(scene, { room: { left: 0, right: 0, top: 30, bottom: 34 }, swell: 1.2, altitude: 44 })
  } else {
    const tall = $("scene").clientHeight
    Object.assign(scene, { room: { left: 16, right: 116, top: tall * .165, bottom: tall * .035 }, swell: 1, altitude: 36 })
  }
  scene.request()
}

async function start() {
  stage = new Stage($("scene"))
  const arrange = stage.scene.after
  stage.scene.after = view => { arrange(view); mark() }
  stage.addPin($("flag-a"), [0, 0], moved)
  stage.addPin($("flag-b"), [0, 0], moved)
  narrow.onchange = room
  addEventListener("resize", room)
  room()
  const island = await openIsland()
  await show(island)
  document.body.dataset.ready = "true"
}

function tell(words, wrong) {
  $("opened").textContent = words
  $("opened").classList.toggle("wrong", Boolean(wrong))
}

function reason(file, error) {
  const why = capital(error.message.replace(/^.*?: /, "")).replace(/\.?$/, ".")
  const advice = /uncompressed/.test(why) ? " GDAL can write a plain copy: gdal_translate in.tif out.tif" : ""
  return `${file.name} did not open. ${why}${advice}`
}

async function open(file) {
  tell(`Reading ${file.name}`)
  try {
    const next = await openFile(file)
    $("scene").scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "center" })
    await show(next)
    tell(`${next.note} It is in the scene at the top of this page.`)
    $("island").hidden = false
  } catch (error) {
    tell(reason(file, error), true)
  }
}

$("file").onchange = event => {
  const [file] = event.target.files
  if (file) open(file)
  event.target.value = ""
}
$("island").onclick = async () => {
  $("island").hidden = true
  tell("")
  await show(await openIsland())
}
addEventListener("dragover", event => {
  if (![...event.dataTransfer.types].includes("Files")) return
  event.preventDefault()
  document.body.classList.add("dropping")
})
addEventListener("dragleave", event => { if (!event.relatedTarget) document.body.classList.remove("dropping") })
addEventListener("drop", event => {
  event.preventDefault()
  document.body.classList.remove("dropping")
  const [file] = event.dataTransfer.files
  if (file) open(file)
})

start().catch(error => {
  console.warn(error)
  document.body.classList.add("flat")
  say("112.9 m", "is where this walk is cut. The live scene needs WebGL 2 and WebAssembly, which this browser did not start.")
})
