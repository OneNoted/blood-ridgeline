const input = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
const model = terrainModel(input.data)
const routes = input.cases.map(([a, b, mode, limit]) => {
  const path = model.route(a, b, mode, limit ?? Infinity)
  return path && JSON.parse(model.routeFile(path, mode, limit))
})
const masks = input.points.map(i => {
  const basin = model.catchment(i)
  return basin && [basin, model.maskFile(basin)]
})
const stages = input.stages.map(h => {
  const path = model.route(14, 23, "terrain", Infinity, h)
  const journey = path && JSON.parse(model.routeFile(path, "terrain", Infinity))
  return [model.waterLevel(h), model.dryFile(h), journey]
})
process.stdout.write(JSON.stringify({ routes, masks, stages }))
