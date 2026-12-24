import { readFileSync } from "node:fs"
import { join } from "node:path"
import { openDesk } from "../../web/ridgeline.js"
import { check, read, ridgeline, root } from "./program.mjs"

const desk = await openDesk(readFileSync(join(root, "build/ridgeline.wasm")))
for (const name of ["spur", "cover", "knoll", "resurvey", "kettles", "lock", "gaps", "west", "east", "north"]) desk.put(`${name}.asc`, read(`examples/${name}.asc`))
for (const name of ["transects", "lookouts"]) desk.put(`${name}.csv`, read(`examples/${name}.csv`))

const lines = `grid info spur.asc
grid align knoll.asc resurvey.asc
grid tiff spur.asc
surface layer spur.asc slope
surface summits knoll.asc
region outline gaps.asc
region repair gaps.asc 5
contour every knoll.asc 2
water capacity lock.asc 40
flow streams kettles.asc 10
travel route spur.asc 0,3 8,3 --friction cover.asc
travel tour spur.asc 0,0 5,1 4,3 8,6 --order loop
travel crossing lock.asc 3,1 4,1
sight plan spur.asc lookouts.csv 4 --target 1 --radius 95
sight skyline knoll.asc 3,3 --eye 1.7
sun chart knoll.asc 3,3 --eye 1.7 --latitude 55
points assess transects.csv --neighbors 6 --radius 36
tiles seams west.asc east.asc north.asc
mesh glb spur.asc
draw relief spur.asc
draw sheet kettles.asc 2 --channels 4
draw island
atlas page spur.asc 5 --cover cover.asc
atlas expedition
island grid bed --cell 60`.split("\n")

for (const line of lines) {
  const words = line.split(" ").map(word => /\.(asc|csv)$/.test(word) ? `examples/${word}` : word)
  const native = ridgeline(...words)
  const answer = desk.run(line)
  check(native.ok && answer.outcome === "done", `${line}: ${native.error}${answer.outcome}`)
  check(Buffer.compare(native.bytes, answer.bytes) === 0, `${line} differs in the browser library`)
}
const refused = desk.run("grid info nowhere.asc")
check(refused.outcome === "refused" && refused.text === "nowhere.asc: no such file", "missing file")
check(desk.run("--help").outcome === "help" && desk.run(["grid", "info", "spur.asc"]).format === "json", "help and format")
desk.close()
console.log(`${lines.length} commands give the same bytes in WebAssembly and in the program.`)
