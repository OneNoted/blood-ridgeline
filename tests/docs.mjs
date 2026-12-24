import { spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

const root = new URL("../", import.meta.url).pathname
const pages = ["README.md", ...readdirSync(join(root, "docs")).filter(name => name.endsWith(".md")).map(name => `docs/${name}`)]
const wrong = []
let commands = 0, links = 0

const plain = text => text.replace(/<[^>]+>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")

function run(line, folder) {
  commands++
  return spawnSync("bash", ["-o", "pipefail", "-c", line], { cwd: folder, encoding: "utf8", env: { ...process.env, PATH: `${root}build:${process.env.PATH}` }, maxBuffer: 1 << 28 })
}

const matches = (shown, real) => shown.length === real.length && shown.every((line, i) => {
  const [start, end] = line.split("…")
  return end === undefined ? line === real[i] : real[i].startsWith(start) && real[i].endsWith(end)
})

function session(name, text, folder) {
  for (const part of text.split(/^\$ /m).slice(1)) {
    const [line, ...shown] = part.trimEnd().split("\n")
    const { stdout, stderr } = run(line, folder)
    const real = (stdout + stderr).trimEnd()
    if (!matches(shown, real ? real.split("\n") : [])) wrong.push(`${name}: ${line} printed\n${real.slice(0, 700)}`)
  }
}

const anchor = heading => heading.toLowerCase().replace(/[^\w\s-]/g, "").trim().replace(/\s/g, "-")
const anchors = file => [...readFileSync(file, "utf8").matchAll(/^#+ (.*)$/gm)].map(([, heading]) => anchor(heading))

for (const name of pages) {
  const folder = mkdtempSync(join(tmpdir(), "guide-"))
  cpSync(join(root, "examples"), join(folder, "examples"), { recursive: true })
  const text = readFileSync(join(root, name), "utf8")
  for (const [, kind, block] of text.matchAll(/^```(\w+)\n([\s\S]*?)^```/gm)) {
    if (kind === "console") session(name, block, folder)
    if (kind !== "sh") continue
    for (const line of block.trim().split("\n")) {
      if (!line.startsWith("ridgeline ")) continue
      const { status, stderr } = run(line, folder)
      if (status) wrong.push(`${name}: ${line}: ${stderr.trim()}`)
    }
  }
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^https?:/.test(target)) continue
    links++
    const [path, part] = target.split("#")
    const file = path ? join(root, dirname(name), path) : join(root, name)
    if (!existsSync(file)) wrong.push(`${name}: no file ${target}`)
    else if (part && !anchors(file).includes(part)) wrong.push(`${name}: no heading ${target}`)
  }
  rmSync(folder, { recursive: true })
}

const folder = mkdtempSync(join(tmpdir(), "guide-"))
const page = readFileSync(join(root, "site/index.html"), "utf8")
session("site/index.html", plain(page.match(/<div class="session">[\s\S]*?<code>([\s\S]*?)<\/code>/)[1]), folder)
rmSync(folder, { recursive: true })

if (wrong.length) throw new Error(wrong.join("\n"))
console.log(`${commands} commands and ${links} links in ${pages.length} guides and on the website work.`)
