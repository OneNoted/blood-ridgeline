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
process.stdout.write(JSON.stringify({ routes, masks }))
