import { spawn } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { check, folder, read, ridgeline, root } from "./program.mjs"

const browser = process.env.CHROMIUM ?? "chromium"
const flags = ["--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update",
  "--disable-extensions", "--disable-sync", "--host-resolver-rules=MAP * ~NOTFOUND", "--virtual-time-budget=4000", `--user-data-dir=${join(folder, "p")}`]
const trap = `<script>window.addEventListener("error", e => document.documentElement.dataset.failure = e.message + " on line " + e.lineno)</script>`

async function visit(name, html, checks, width, height) {
  const page = join(folder, "page.html")
  writeFileSync(page, html.replace("<body>", `<body>${trap}`).replace("</body>", `<script>${read(`tests/page/${checks}`)}</script></body>`))
  const child = spawn(browser, [...flags, `--window-size=${width},${height}`, "--dump-dom", pathToFileURL(page).href], { stdio: ["ignore", "pipe", "ignore"] })
  let dom = ""
  for await (const chunk of child.stdout) dom += chunk
  const opening = dom.slice(0, 500)
  check(opening.includes('data-verified="ok"') && !opening.includes("data-failure"), `${name} at ${width}: ${opening}`)
  console.log(`${name} works at ${width} by ${height}.`)
}

const built = name => readFileSync(join(root, `build/${name}.html`), "utf8")
const written = (...words) => ridgeline("atlas", ...words).text
const spur = ["examples/spur.asc", "--friction", "examples/cover.asc"]

await visit("The island map", built("gannet"), "atlas_ui.js", 1280, 820)
await visit("The island map", built("gannet"), "atlas_ui.js", 390, 844)
await visit("A map of a grid", written("page", "examples/spur.asc", "5"), "atlas_ui.js", 960, 720)
await visit("The island scene", built("relief"), "scene_ui.js", 1280, 850)
await visit("The island scene", built("relief"), "scene_ui.js", 390, 844)
await visit("A scene with a route", written("scene", "examples/notch.asc", "0,0", "4,3", "--distance"), "scene_ui.js", 970, 705)
await visit("A scene without a route", written("scene", "examples/knoll.asc"), "scene_ui.js", 760, 780)
await visit("The expedition", built("expedition"), "expedition_ui.js", 1280, 900)
await visit("The expedition", built("expedition"), "expedition_ui.js", 390, 844)
await visit("A loop", written("scene", ...spur, "0,0", "5,1", "4,3", "8,6", "--order", "loop"), "expedition_ui.js", 900, 720)
