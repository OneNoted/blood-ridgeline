import { check, close, dice, heights, json, ridgeline, save, script } from "./program.mjs"

const { terrainModel, readTerrain, rasterize } = script(["web/model.js", "web/project.js", "web/renderer.js"], "{ terrainModel, readTerrain, rasterize }")
const roll = dice(197)
const cell = i => `${i % 6},${Math.floor(i / 6)}`
let routes = 0, blocked = 0, stages = 0, rays = 0, hidden = 0

for (let round = 0; round < 6; round++) {
  const ground = Array.from({ length: 30 }, () => roll(100) < 14 ? null : roll(11) - 3)
  const cover = Array.from({ length: 30 }, () => roll(100) < 12 ? [0, null][roll(2)] : 1 + roll(5) / 2)
  const terrain = save("terrain.asc", 6, ground), friction = save("friction.asc", 6, cover)
  const model = terrainModel(json("atlas", "data", terrain, 2, "--cover", friction))

  for (const mode of ["distance", "terrain", "cover"]) {
    for (const limit of [null, 110]) {
      for (let k = 0; k < 8; k++) {
        const start = roll(30), goal = roll(30)
        const options = [...mode === "distance" ? ["--distance"] : [], ...mode === "cover" ? ["--friction", friction] : [], ...limit ? ["--grade", limit] : []]
        const expected = ridgeline("travel", "route", terrain, cell(start), cell(goal), ...options)
        const path = model.route(start, goal, mode, limit ?? Infinity)
        check(!!path === expected.ok, `route ${start} to ${goal} by ${mode}`)
        if (!path) { blocked++; continue }
        const { cost } = JSON.parse(expected.text).features[0].properties
        const shown = JSON.parse(model.routeFile(path, mode, limit)).features[0].properties
        check(close(cost, shown.cost), `cost ${start} to ${goal} by ${mode}: ${cost} and ${shown.cost}`)
        routes++
      }
    }
  }

  for (const stage of [-3, 0, 1.25, 4, 7]) {
    const [report] = json("water", "stages", terrain, stage).stages
    const level = model.waterLevel(stage)
    for (const key of Object.keys(report)) check(close(report[key], level[key]), `${key} at stage ${stage}`)
    const dry = heights(ridgeline("water", "dry", terrain, stage).text)
    check(JSON.stringify(dry) === JSON.stringify(heights(model.dryFile(stage))), `dry ground at stage ${stage}`)
    stages++
  }

  for (let i = 0; i < 30; i++) {
    const basin = model.catchment(i)
    check(!!basin === (ground[i] !== null), `catchment of ${i}`)
    if (!basin) continue
    const mask = heights(ridgeline("flow", "watershed", terrain, cell(i)).text)
    check(JSON.stringify(mask) === JSON.stringify(heights(model.maskFile(basin))), `watershed of ${i}`)
  }
}

const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
const minus = (a, b) => a.map((v, i) => v - b[i])
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0)

function nearest(origin, ray, faces) {
  let best = null
  let hits = 0
  for (const [a, b, c] of faces) {
    const normal = cross(minus(b, a), minus(c, a))
    const slope = dot(normal, ray)
    if (Math.abs(slope) < 1e-10) continue
    const depth = dot(normal, minus(a, origin)) / slope
    const p = origin.map((v, i) => v + depth * ray[i])
    if ([[a, b], [b, c], [c, a]].some(([u, v]) => cross(minus(v, u), minus(p, u))[2] < -1e-7)) continue
    hits++
    if (!best || depth > best.depth) best = { depth, p }
  }
  if (hits > 1) hidden++
  return best?.p
}

const tines = [1, 0, 3, 5, 12, 14, 11, 9, 4, 3, 1, 2, 6, 8, 6, 5]
const spikes = save("spikes.asc", 4, tines, 2)
const model = readTerrain(ridgeline("mesh", "glb", spikes).bytes.toString("base64"))
const [w, h] = [37, 29]
const radians = Math.PI / 180
for (const [azimuth, altitude, relief] of [[201, 22, 1.75], [114, 30, 1], [270, 58, 2.5], [180, 90, 1]]) {
  const camera = { azimuth, altitude, relief, sea: false, palette: "elevation", wire: false, contour: 0, zoom: 1, panX: 0, panY: 0, sun: 315, light: 37 }
  const frame = rasterize(model, camera, w, h)
  const a = azimuth * radians, b = altitude * radians
  const right = [-Math.cos(a), Math.sin(a), 0]
  const up = [-Math.sin(a) * Math.sin(b), -Math.cos(a) * Math.sin(b), Math.cos(b)]
  const eye = [Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)]
  const lift = tines.map((z, i) => [2 * (i % 4), 2 * (3 - Math.floor(i / 4)), z * relief])
  const faces = json("mesh", "info", spikes).faces
  const list = ridgeline("mesh", "obj", spikes, "--local").text.split("\n").filter(line => line[0] === "f")
    .map(line => line.split(" ").slice(1).map(n => lift[n - 1]))
  check(list.length === faces, "face count")
  const u = lift.map(p => dot(p, right)), v = lift.map(p => dot(p, up))
  const pitch = Math.min(w * .92 / (Math.max(...u) - Math.min(...u)), h * .82 / (Math.max(...v) - Math.min(...v)))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + .5 - w / 2) / pitch + (Math.max(...u) + Math.min(...u)) / 2
      const dy = (.51 * h - y - .5) / pitch + (Math.max(...v) + Math.min(...v)) / 2
      const expected = nearest(right.map((r, i) => r * dx + up[i] * dy), eye, list)
      const picked = frame.pick(x + .5, y + .5)
      const drawn = frame.pixels[4 * (y * w + x) + 3] !== 0
      check(!!expected === !!picked && drawn === !!picked, `pixel ${x},${y} at bearing ${azimuth}`)
      if (picked) check([expected[0] + 1, expected[1] + 1, expected[2] / relief].every((c, i) => Math.abs(c - picked[i]) < 1e-5), `point under ${x},${y}`)
      rays++
    }
  }
}
check(routes > 100 && blocked > 20 && hidden > 20, `too few cases: ${routes} routes, ${blocked} blocked, ${hidden} hidden`)
console.log(`The page agrees with the program on ${routes} routes, ${blocked} blocked pairs, ${stages} water levels and 180 cells of drainage, and the renderer with ${rays} traced rays.`)
