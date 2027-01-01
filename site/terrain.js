import { json, put, Refused, run, text } from "./engine.js"
import { readGrid } from "./grid.js"

const MOST_CELLS = 200000
const MOST_BYTES = 256 * 1024 * 1024
const DEGREE = 111320

export const cellName = ([col, row]) => `${col},${row}`

export function units(kind) {
  const plain = (value, places = 0) => value.toLocaleString("en-US", { maximumFractionDigits: places, minimumFractionDigits: places }).replace("-", "\u2212")
  if (kind !== "m") return { height: value => plain(value, 1), length: value => `${plain(value)} units`, climb: value => `${plain(value)} units`, area: null }
  return {
    height: value => `${plain(value, 1)} m`,
    length: value => value < 1000 ? `${plain(value)} m` : `${plain(value / 1000, 2)} km`,
    climb: value => `${plain(value)} m`,
    area: value => value < 1e6 ? `${plain(value / 1e4, 1)} hectares` : `${plain(value / 1e6, 2)} km²`,
  }
}

const own = (name, extension) => name.replace(/\.[^.]*$/, "") + extension
const shape = ({ cols, rows }) => `${cols} by ${rows}`

async function summits(file, grid) {
  const [answer] = await run(["surface", "summits", file])
  const found = json(answer).sort((a, b) => (b.rise ?? Infinity) - (a.rise ?? Infinity) || b.peak.z - a.peak.z)
  const [first, second] = found.map(({ peak }) => [peak.col, peak.row])
  if (second) return [first, second]
  let last = first, far = 0
  grid.z.forEach((height, i) => {
    const cell = [i % grid.cols, Math.floor(i / grid.cols)]
    const away = Math.hypot(cell[0] - first[0], cell[1] - first[1])
    if (height === height && away > far) [last, far] = [cell, away]
  })
  return [first, last]
}

function filledFrame({ cols, rows, z }) {
  const frame = { left: 0, top: 0, right: cols - 1, bottom: rows - 1 }
  const gaps = (from, step, count) => {
    let missing = 0
    for (let i = 0; i < count; i++) if (z[from + i * step] !== z[from + i * step]) missing++
    return missing / count
  }
  while (frame.right - frame.left > 1 && frame.bottom - frame.top > 1) {
    const { left, top, right, bottom } = frame
    const wide = right - left + 1, tall = bottom - top + 1
    const share = {
      left: gaps(top * cols + left, cols, tall), right: gaps(top * cols + right, cols, tall),
      top: gaps(top * cols + left, 1, wide), bottom: gaps(bottom * cols + left, 1, wide),
    }
    const worst = Object.keys(share).reduce((a, b) => share[b] > share[a] ? b : a)
    if (share[worst] < .02) break
    frame[worst] += worst === "left" || worst === "top" ? 1 : -1
  }
  return frame
}

async function toMeters(file, info, notes) {
  const wide = info.cell * DEGREE * Math.cos((info.north + info.south) / 2 * Math.PI / 180) * info.cols
  const tall = info.cell * DEGREE * info.rows
  const meters = Number(Math.max(info.cell * DEGREE, Math.sqrt(wide * tall / MOST_CELLS)).toPrecision(2))
  const wider = own(file, "-projected.asc"), flat = own(file, "-metric.asc")
  await run({ words: ["geo", "metric", file, meters], as: wider })
  const [copy] = await run(["grid", "ascii", wider])
  const { left, top, right, bottom } = filledFrame(readGrid(text(copy)))
  await run({ words: ["grid", "crop", wider, cellName([left, top]), right - left + 1, bottom - top + 1], as: flat })
  notes.push(`projected to cells of ${meters} m`)
  return flat
}

async function smaller(file, info, notes) {
  const factor = Math.ceil(Math.sqrt(info.cols * info.rows / MOST_CELLS))
  if (factor < 2) return file
  const small = own(file, "-small.tif")
  await run({ words: ["grid", "coarsen", file, factor, "--trim", "-o", small], as: small })
  notes.push(`averaged over ${factor} by ${factor} cells`)
  return small
}

async function describe(name, notes) {
  try {
    const [answer] = await run(["grid", "info", name])
    return { file: name, info: json(answer) }
  } catch (error) {
    if (!/not square/.test(error.message)) throw error
  }
  const file = own(name, "-square.tif")
  const [, answer] = await run({ words: ["grid", "square", name, "-o", file], as: file }, ["grid", "info", file])
  notes.push("resampled to square cells")
  return { file, info: json(answer) }
}

async function inDegrees(file, name) {
  const tiff = own(name, "-degrees.tif")
  const [, answer] = await run({ words: ["grid", "tiff", file, "--geographic", 4326, "-o", tiff], as: tiff }, ["grid", "info", tiff])
  return { file: tiff, info: json(answer) }
}

async function unpack(file) {
  const parts = []
  let size = 0
  for await (const part of file.stream().pipeThrough(new DecompressionStream("gzip"))) {
    size += part.length
    if (size > MOST_BYTES) throw new Refused("the file holds more than 256 MiB")
    parts.push(part)
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

export async function openFile(picked) {
  if (picked.size > MOST_BYTES) throw new Refused("the file has more than 256 MiB")
  const packed = /\.gz$/i.test(picked.name)
  const name = picked.name.replace(/^-+/, "").replace(/\.gz$/i, "")
  await put(name, packed ? await unpack(picked) : new Uint8Array(await picked.arrayBuffer()))
  const notes = []
  const tile = /\.hgt$/i.test(name)
  if (tile) {
    await run({ words: ["geo", "hgt", name], as: own(name, ".tif") })
    notes.push("read at 9 arc seconds")
  }
  let { file, info } = await describe(tile ? own(name, ".tif") : name, notes)
  const degrees = info.crs.model === "geographic"
  const looksLikeDegrees = info.crs.model === "local" && info.cell < .05 && Math.abs(info.west) <= 180 && Math.abs(info.north) <= 90
  const small = await smaller(file, info, notes)
  if (degrees || looksLikeDegrees) {
    const angular = looksLikeDegrees ? await inDegrees(small, name) : small === file ? { file, info } : await describe(small, notes)
    file = await toMeters(angular.file, angular.info, notes)
  } else file = small
  if (/\.tiff?$/i.test(file)) {
    const plain = own(file, ".asc")
    await run({ words: ["grid", "ascii", file], as: plain })
    file = plain
  }
  const [copy] = await run(["grid", "ascii", file])
  const grid = readGrid(text(copy))
  grid.coast = grid.low < 0 && grid.high > 0 && -grid.low > (grid.high - grid.low) * .05 ? 0 : grid.low
  const shown = notes.length ? `, ${notes.join(", ")}, now ${shape(grid)}` : ""
  return {
    file, grid, unit: degrees || looksLikeDegrees ? "m" : "", places: [], waters: [], ends: await summits(file, grid),
    start: grid.low - (grid.high - grid.low || 1) * .01, land: null, latitude: degrees || looksLikeDegrees ? Math.round((info.north + info.south) / 2) : 55, note: `${name}: ${shape(info)} cells${shown}.`, water: "water",
    lead: `This is ${name}. Water comes in from its edges. ${degrees || looksLikeDegrees ? "Heights and distances are in meters." : "Heights and distances are in the units of the file."}`,
  }
}

export async function openIsland() {
  const [page, places] = await Promise.all([fetch("gannet.asc"), fetch("places.json")])
  const bytes = new Uint8Array(await page.arrayBuffer())
  const grid = readGrid(new TextDecoder().decode(bytes))
  grid.coast = 0
  return {
    file: "gannet.asc", grid, unit: "m", ends: [[51, 38], [112, 49]], start: 0, land: "land.asc", latitude: 55, bytes, water: "sea",
    lead: "Ridgeline analyzes terrain: routes, floods, drainage, sight lines, sun. The island is made up. The answers are computed as you drag.",
    places: (await places.json()).map(({ name, kind, cell }) => ({ name, kind, cell: [cell.col, cell.row] })),
    waters: [{ name: "Eider Bay", cell: [46, 69] }, { name: "North Sound", cell: [78, 20] }, { name: "The Banks", cell: [134, 106] }],
  }
}
