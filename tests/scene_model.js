const input = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
const model = readTerrain(input.glb)
const views = input.shots.map(([azimuth, altitude, relief]) => {
  const shot = { azimuth, altitude, relief, sea: false, palette: "elevation", wire: false, contour: 0,
    zoom: 1, panX: 0, panY: 0, sun: 315, light: 37 }
  const frame = rasterize(model, shot, input.w, input.h)
  const cells = []
  for (let y = 0; y < input.h; y++) {
    for (let x = 0; x < input.w; x++) {
      const point = frame.pick(x + .5, y + .5)
      const visible = frame.pixels[4 * (y * input.w + x) + 3] !== 0
      if (Boolean(point) !== visible) throw Error("selection mask differs from image")
      cells.push(point)
    }
  }
  return cells
})
process.stdout.write(JSON.stringify(views))
