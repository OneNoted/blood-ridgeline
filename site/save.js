import { Refused, run } from "./engine.js"
import { showCommand } from "./questions.js"
import { niceStep } from "./scene.js"

const list = document.getElementById("formats")
const problem = document.getElementById("unsaved")
let survey

const words = {
  contours: ({ file, step }) => ["contour", "every", file, step],
  stl: ({ file, floor, stretch }) => ["mesh", "stl", file, floor, "--stretch", stretch],
  glb: ({ file, stretch }) => ["mesh", "glb", file, "--stretch", stretch],
  streams: ({ land }) => ["flow", "streams", land, 40],
  relief: ({ file }) => ["draw", "relief", file],
  sheet: ({ land, step }) => ["draw", "sheet", land, step, "--channels", 40],
  map: ({ land, step }) => ["atlas", "page", land, step],
  tiff: ({ file }) => ["grid", "tiff", file],
}
const endings = { contours: "contours.geojson", stl: "relief.stl", glb: "relief.glb", streams: "streams.geojson", relief: "relief.png", sheet: "map.svg", map: "map.html", tiff: "heights.tif" }
const kinds = { geojson: "application/geo+json", stl: "model/stl", glb: "model/gltf-binary", png: "image/png", svg: "image/svg+xml", html: "text/html", tif: "image/tiff" }

function settings({ file, land, grid }) {
  const span = grid.high - grid.low || 1
  const reach = Math.hypot(grid.cols, grid.rows) * grid.cell
  return {
    file, land: land ?? file, step: Number(niceStep(span, 20).toPrecision(3)), floor: Math.floor(grid.low - span * .06),
    stretch: Number(Math.max(.1, .148 * reach / span).toPrecision(1)),
  }
}

document.addEventListener("terrain", ({ detail }) => {
  survey = detail
  const chosen = settings(survey)
  for (const row of list.children) showCommand(row.querySelector("code"), [...words[row.dataset.as](chosen), "-o", endings[row.dataset.as]])
  for (const button of list.querySelectorAll("button")) button.disabled = false
  document.getElementById("land").hidden = !survey.land
})

list.onclick = async event => {
  const button = event.target.closest("button")
  if (!button || !survey) return
  const name = button.closest("[data-as]").dataset.as
  problem.textContent = ""
  try {
    const [{ bytes }] = await run(words[name](settings(survey)))
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob([bytes], { type: kinds[endings[name].split(".")[1]] }))
    link.download = `${survey.file.replace(/\.[^.]*$/, "")}-${endings[name]}`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    problem.textContent = error.message
  }
}
