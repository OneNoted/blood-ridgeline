import { json, latest, Refused, run, text } from "./engine.js"
import { cellAt, readGrid } from "./grid.js"
import { Stage } from "./stage.js"
import { cellName, units } from "./terrain.js"

const $ = id => document.getElementById(id)
const EYE = "1.7"
const STEEP = 30
const WINDS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]

const quoted = word => /^[\w.,=-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`
export function showCommand(node, words) {
  node.replaceChildren(...["ridgeline", ...words.map(word => quoted(String(word)))].flatMap(word => {
    const part = document.createElement("span")
    part.textContent = word
    part.className = word.length > 28 ? "" : "whole"
    return [part, " "]
  }))
}

const percent = share => `${(share * 100).toFixed(share < .1 ? 1 : 0)}%`
const spell = minutes => {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60]
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ") || "0 min"
}

function paint(length, color) {
  const drape = new Uint8Array(length * 4)
  for (let i = 0; i < length; i++) {
    const rgba = color(i)
    if (rgba) drape.set(rgba, i * 4)
  }
  return drape
}

const onLand = ({ grid }, i) => grid.z[i] > (grid.coast === grid.low ? -Infinity : grid.coast)

function landCells(survey) {
  let count = 0
  survey.grid.z.forEach((height, i) => { if (height === height && onLand(survey, i)) count++ })
  return count
}

const pathOf = ({ grid }, { geometry }) => geometry.type === "Point" ? [] :
  geometry.coordinates.map(([x, y, z]) => [(x - grid.west) / grid.cell - .5, (grid.north - y) / grid.cell - .5, z])

const placeOf = (survey, cell) => survey.places.find(place => Math.hypot(place.cell[0] - cell[0], place.cell[1] - cell[1]) < 1.5)?.name ?? "here"

const questions = {
  view: {
    start: [51, 38],
    async ask(survey, cell) {
      const words = ["sight", "viewshed", survey.file, cellName(cell), "--eye", EYE]
      const [answer] = await run(words)
      const { z } = readGrid(text(answer))
      let seen = 0
      z.forEach((value, i) => { if (value === 1 && onLand(survey, i)) seen++ })
      const place = placeOf(survey, cell)
      return {
        words, main: `${percent(seen / landCells(survey))} of the land`,
        detail: `is in sight ${place === "here" ? "from here" : `from ${place}`}, for eyes ${EYE} ${survey.unit || "units"} above the ground.`,
        drape: paint(z.length, i => z[i] === 1 ? [255, 226, 120, 120] : [16, 34, 40, 178]),
      }
    },
  },
  rain: {
    start: [44, 46],
    async ask(survey, cell, unit) {
      const file = survey.land ?? survey.file
      const words = ["flow", "trace", file, cellName(cell)]
      const [streams, trace, basin] = await run(["flow", "streams", file, 45], words, ["flow", "watershed", file, cellName(cell)])
      const [path] = json(trace).features
      const { z } = readGrid(text(basin))
      let cells = 0
      z.forEach(value => { if (value === 1) cells++ })
      const ground = unit.area ? unit.area(cells * survey.grid.cell ** 2) : `${cells} cells`
      const { length, drop } = path.properties
      return {
        words, main: length ? `${unit.length(length)} to ${survey.land ? "the sea" : "the edge"}` : "An outlet",
        detail: `Rain that falls here ${length ? `runs down ${unit.climb(drop)} on its way` : "is already there"}. ${ground} drain through this cell.`,
        drape: paint(z.length, i => z[i] === 1 ? [64, 170, 200, 150] : null),
        lines: [
          ["streams", json(streams).features.map(feature => ({ width: 1 + feature.properties.order * .7, points: pathOf(survey, feature) })), { ink: [.45, .80, .90] }],
          ["trace", [{ width: 4, points: pathOf(survey, path) }], { ink: [.05, .36, .62], casing: [.93, .99, 1], behind: .3 }],
        ],
      }
    },
  },
  sun: {
    start: [105, 55],
    async ask(survey, cell, unit, hour) {
      const wide = survey.latitude * Math.PI / 180
      const turn = (hour - 12) * Math.PI / 12
      const altitude = Math.max(.1, Math.asin(Math.cos(wide) * Math.cos(turn)) * 180 / Math.PI)
      const azimuth = 180 + Math.atan2(Math.sin(turn), Math.cos(turn) * Math.sin(wide)) * 180 / Math.PI
      const words = ["sun", "shadow", survey.file, azimuth.toFixed(1), altitude.toFixed(1)]
      const [shadow, day] = await run(words, ["sun", "day", survey.file, cellName(cell), "--latitude", survey.latitude])
      const { z } = readGrid(text(shadow))
      const { litMinutes, shadeMinutes } = json(day)
      const place = placeOf(survey, cell)
      return {
        words, main: `${spell(litMinutes)} of sun`,
        detail: `${place === "here" ? "This spot" : place} gets that much on a clear day in late March. Hills take away ${spell(shadeMinutes)}.`,
        drape: paint(z.length, i => z[i] === 0 ? [14, 26, 48, 190] : z[i] === 1 ? [255, 232, 160, 55] : null),
      }
    },
  },
  steep: {
    start: [58, 41],
    async ask(survey, cell) {
      const words = ["surface", "layer", survey.file, "slope"]
      const [layer, at] = await run(words, ["surface", "at", survey.file, cellName(cell)])
      const { z } = readGrid(text(layer))
      const { slope, aspect } = json(at)
      let steep = 0, all = 0
      z.forEach((value, i) => {
        if (value !== value || !onLand(survey, i)) return
        all++
        if (value > STEEP) steep++
      })
      const falls = Number.isFinite(aspect) ? `The ground falls to the ${WINDS[Math.round(aspect / 45) % 8]}. ` : ""
      return {
        words, main: slope === null ? "No slope known" : `${slope.toFixed(1)}° here`,
        detail: `${falls}${percent(steep / all)} of the land is steeper than ${STEEP}°, shown in red.`,
        drape: paint(z.length, i => z[i] > STEEP ? [196, 44, 20, 215] : z[i] > 20 ? [236, 138, 50, 190] : z[i] > 10 ? [246, 205, 104, 150] : [240, 236, 214, 90]),
      }
    },
  },
}

let survey, stage, unit, current = "view"
const cells = {}

const settle = latest(async stale => {
  const name = current
  const pin = stage.pins[0]
  let result
  try {
    result = await questions[name].ask(survey, pin.cell, unit, $("hour").valueAsNumber)
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    result = { main: "No answer", detail: error.message, drape: null }
  }
  if (name !== current) return
  $("found").textContent = result.main
  $("about").textContent = result.detail
  showCommand($("same"), result.words ?? ["--help"])
  stage.scene.setDrape(result.drape)
  const lines = result.lines ?? []
  for (const old of ["streams", "trace"]) if (!lines.some(([key]) => key === old)) stage.scene.setLines(old, null)
  for (const line of lines) stage.scene.setLines(...line)
})

function choose(name) {
  current = name
  document.body.dataset.question = name
  $("clock").hidden = name !== "sun"
  stage.pins[0].cell = cells[name]
  stage.scene.request()
  settle()
}

function showHour() {
  const hour = $("hour").valueAsNumber
  $("time").textContent = `${Math.floor(hour)}:${String(Math.round(hour % 1 * 60)).padStart(2, "0")}`
}

function load() {
  stage ??= build()
  unit = units(survey.unit)
  stage.scene.stage = survey.land ? 0 : -Infinity
  stage.load({ ...survey, waters: [] })
  for (const name of Object.keys(questions)) cells[name] = survey.land ? questions[name].start : survey.ends[1]
  choose(current)
}

function build() {
  const made = new Stage($("lab"))
  const fit = () => {
    const small = matchMedia("(max-width: 860px)").matches
    const right = small ? 0 : document.querySelector(".asking").clientWidth
    Object.assign(made.scene, { room: { left: small ? 0 : 12, right, top: 24, bottom: small ? 24 : 10 }, swell: small ? 1.15 : 1, shade: [.02, .07, .05] })
    made.scene.request()
  }
  made.scene.altitude = 44
  addEventListener("resize", fit)
  fit()
  made.addPin($("spot"), [0, 0], () => {
    cells[current] = made.pins[0].cell
    settle()
  })
  made.tapped = cell => made.put(made.pins[0], cell)
  return made
}

let near = false
function wake() {
  if (near && survey) load()
}

document.addEventListener("terrain", ({ detail }) => {
  survey = detail
  wake()
})
new IntersectionObserver((entries, watcher) => {
  if (!entries.some(entry => entry.isIntersecting)) return
  watcher.disconnect()
  near = true
  wake()
}, { rootMargin: "300px" }).observe($("lab"))

for (const input of document.querySelectorAll("[name=question]")) input.onchange = () => stage && choose(input.value)
$("hour").oninput = () => {
  showHour()
  settle()
}
showHour()
