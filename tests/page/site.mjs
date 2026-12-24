import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { extname, join } from "node:path"
import { deflateSync } from "node:zlib"
import { openBrowser } from "./chromium.mjs"
import { ridgeline, root } from "./program.mjs"

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".json": "application/json" }
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://site").pathname).replace(/^\/ridgeline\//, "").replace(/(^|\/)$/, "$1index.html")
  try {
    const bytes = await readFile(join(root, "build/site", path))
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream")
    response.end(bytes)
  } catch {
    response.writeHead(404).end()
  }
})
await new Promise(done => server.listen(0, "127.0.0.1", done))
const home = `http://127.0.0.1:${server.address().port}/ridgeline/`
const files = mkdtempSync(join(tmpdir(), "grids-"))
const browser = await openBrowser(home)

const texts = (...ids) => ids.map(id => document.getElementById(id).textContent)
const middle = id => {
  const box = document.getElementById(id).getBoundingClientRect()
  return [box.x + box.width / 2, box.y + box.height / 2]
}
const setSea = height => {
  const staff = document.getElementById("staff")
  staff.value = height
  staff.dispatchEvent(new Event("input"))
}
const settled = expected => document.getElementById("answer").textContent === expected

try {
  for (const [width, height] of [[1920, 1080], [1280, 720], [1100, 800], [1024, 768], [970, 900], [768, 1024], [390, 844], [360, 640]]) {
    const page = await browser.open(home, width, height)
    const seen = await page.run(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect()
      const [brand, nav, title, scene] = [".brand", ".top nav", "h1", "#scene"].map(box)
      return { wide: document.documentElement.scrollWidth > innerWidth, crossed: brand.right > nav.left && brand.top < nav.bottom && nav.top < brand.bottom,
        cut: title.right > innerWidth, scene: scene.width > 0 && scene.height > 240 }
    })
    assert.deepEqual(seen, { wide: false, crossed: false, cut: false, scene: true }, `at ${width} pixels`)
    await page.close()
  }

  const written = readFileSync(join(root, "build/site/index.html"), "utf8").replace(/<[^>]+>/g, "")
  const page = await browser.open(home, 1280, 800)
  const [length, detail] = await page.run(texts, "answer", "detail")
  assert.deepEqual([length, detail], ["2.46 km on foot", "from Needle Fell to East Crag, climbing 152 m."])
  assert.ok(written.includes(length) && written.includes(detail), "the page without JavaScript says the same")

  const bed = "build/site/gannet.asc"
  const { firstBlocked } = JSON.parse(ridgeline("travel", "crossing", bed, "51,38", "112,49").text)
  await page.run(() => document.getElementById("raise").click())
  await page.until(settled, `Cut at ${firstBlocked} m`)
  assert.equal((await page.run(texts, "level"))[0], `${firstBlocked} m`)
  await page.run(setSea, firstBlocked - .1)
  await page.until(settled, "2.70 km on foot")
  await page.run(setSea, 0)
  await page.until(settled, length)

  await page.drag(await page.run(middle, "flag-a"), [60, 235])
  await page.until(settled, "Already apart")
  await page.run(() => document.getElementById("raise").click())
  await page.until(() => document.getElementById("answer").textContent.endsWith("on foot"))
  await page.run(() => document.getElementById("staff").focus())
  const low = (await page.run(texts, "level"))[0]
  await page.key("ArrowUp")
  assert.notEqual((await page.run(texts, "level"))[0], low, "the staff follows the keyboard")

  await page.run(() => document.getElementById("ask").scrollIntoView())
  await page.until(() => document.body.dataset.question === "view" && document.getElementById("found").textContent === "22% of the land")
  assert.ok(written.includes("22% of the land"))
  for (const [question, found] of [["rain", "512 m to the sea"], ["sun", "6 h 10 min of sun"], ["steep", "29.1° here"]]) {
    await page.run(name => document.querySelector(`[value=${name}]`).click(), question)
    await page.until(expected => document.getElementById("found").textContent === expected, found)
  }

  const saved = await page.run(async () => {
    const blobs = []
    const address = URL.createObjectURL
    URL.createObjectURL = blob => address(blobs.at(blobs.push(blob) - 1))
    HTMLAnchorElement.prototype.click = () => {}
    const rows = []
    for (const row of document.querySelectorAll("#formats li")) {
      row.querySelector("button").click()
      for (let i = 0; i < 100 && blobs.length === rows.length; i++) await new Promise(done => setTimeout(done, 50))
      rows.push([row.querySelector("code").textContent.trim(), blobs.at(-1).size])
    }
    return rows
  })
  assert.equal(saved.length, 8)
  const land = join(files, "land.asc")
  ridgeline("water", "dry", bed, "0", "-o", land)
  for (const [line, size] of saved) {
    const words = line.replace(/ -o \S+$/, "").split(" ").slice(1).map(word => ({ "gannet.asc": bed, "land.asc": land })[word] ?? word)
    assert.equal(ridgeline(...words).bytes.length, size, line)
  }

  const open = async (name, content) => {
    const file = join(files, name)
    writeFileSync(file, content)
    await page.choose("#file", file)
    await page.until(name => document.getElementById("opened").textContent.startsWith(name + (/did not open/.test(document.getElementById("opened").textContent) ? " " : ":")), name)
    return (await page.run(texts, "opened"))[0]
  }
  const hostile = "<img src=x onerror=document.title='ran'>.asc"
  assert.match(await open(hostile, hostile), /did not open/)
  assert.match(await open("empty.asc", ""), /did not open/)
  assert.match(await open(`a${hostile}`, readFileSync(join(root, "examples/knoll.asc"))), /7 by 7 cells/)
  assert.match(await open("N00E000.hgt", hills()), /401 by 401 cells/)
  await page.until(() => document.getElementById("answer").textContent.endsWith("km on foot"))
  assert.match(await open("tile.tif", oblongTiff()), /80 by 60 cells, resampled to square cells, projected to cells of 110 m/)
  await page.until(() => document.getElementById("answer").textContent.endsWith("m on foot"))
  assert.match(await open("cut.tif", oblongTiff().subarray(0, 900)), /did not open/)
  assert.match(await open("posts.asc", readFileSync(join(root, "examples/posts.asc"))), /projected to cells of 110 m/)
  await page.until(() => document.getElementById("answer").textContent.endsWith("m on foot"))
  assert.deepEqual(await page.run(() => [document.title === "ran", document.querySelectorAll("img[src=x]").length]), [false, 0])
  await page.run(() => document.getElementById("island").click())
  await page.until(settled, length)
  await page.close()

  for (const name of ["map", "expedition"]) {
    const sub = await browser.open(`${home}${name}/`, 1280, 800)
    assert.deepEqual(await sub.run(() => [document.querySelector("h1").textContent, new URL(document.querySelector("header a").href).pathname]), ["Gannet Reach", "/ridgeline/"])
    await sub.close()
  }
  assert.deepEqual(browser.problems, [])
  console.log("The website works at eight sizes, agrees with the program and opens good, broken and hostile files.")
} finally {
  await browser.close()
  server.close()
  rmSync(files, { recursive: true, force: true })
}

function hills() {
  const posts = 1201
  const bytes = Buffer.alloc(posts * posts * 2)
  for (let r = 0; r < posts; r++) {
    for (let c = 0; c < posts; c++) bytes.writeInt16BE(Math.round(400 + 300 * Math.sin(c / 170) * Math.cos(r / 210) + r / 10), (r * posts + c) * 2)
  }
  return bytes
}

function oblongTiff() {
  const [cols, rows] = [40, 60]
  const heights = Float32Array.from({ length: cols * rows }, (_, i) => 200 + 90 * Math.sin(i % cols / 6) * Math.cos(i / cols / 9))
  const strip = deflateSync(Buffer.from(heights.buffer))
  const doubles = Buffer.from(Float64Array.of(.002, .001, 0, 0, 0, 0, 8, 61, 0).buffer)
  const keys = Buffer.from(Uint16Array.of(1, 1, 0, 3, 1024, 0, 1, 2, 1025, 0, 1, 1, 2048, 0, 1, 4326).buffer)
  const fields = [
    [256, 4, 1, cols], [257, 4, 1, rows], [258, 4, 1, 32], [259, 4, 1, 8], [262, 4, 1, 1], [273, 4, 1, 8], [277, 4, 1, 1], [278, 4, 1, rows],
    [279, 4, 1, strip.length], [339, 4, 1, 3], [33550, 12, 3, 8 + strip.length], [33922, 12, 6, 32 + strip.length], [34735, 3, 16, 80 + strip.length],
  ]
  const directory = Buffer.alloc(2 + 12 * fields.length + 4)
  directory.writeUInt16LE(fields.length)
  fields.forEach(([tag, kind, count, value], i) => {
    directory.writeUInt16LE(tag, 2 + 12 * i)
    directory.writeUInt16LE(kind, 4 + 12 * i)
    directory.writeUInt32LE(count, 6 + 12 * i)
    directory.writeUInt32LE(value, 10 + 12 * i)
  })
  const header = Buffer.from([73, 73, 42, 0, 0, 0, 0, 0])
  header.writeUInt32LE(112 + strip.length, 4)
  return Buffer.concat([header, strip, doubles, keys, directory])
}
