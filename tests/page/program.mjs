import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const root = new URL("../../", import.meta.url).pathname
export const folder = mkdtempSync(join(tmpdir(), "ridgeline-"))
export const read = name => readFileSync(join(root, name), "utf8")

export function ridgeline(...words) {
  const result = spawnSync(join(root, "build/ridgeline"), words.map(String), { cwd: root, maxBuffer: 1 << 28 })
  return { ok: result.status === 0, bytes: result.stdout, text: result.stdout.toString(), error: result.stderr.toString() }
}

export function json(...words) {
  const result = ridgeline(...words)
  if (!result.ok) throw new Error(result.error)
  return JSON.parse(result.text)
}

export function check(condition, why) { if (!condition) throw new Error(why) }

export const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))

export function dice(seed) {
  let state = seed >>> 0
  return top => {
    state = Math.imul(state ^ state >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0
    return (state >>> 8) % top
  }
}

export function save(name, cols, values, cell = 4) {
  const path = join(folder, name)
  const head = `ncols ${cols}\nnrows ${values.length / cols}\nxllcorner 0\nyllcorner 0\ncellsize ${cell}\nNODATA_value -9999\n`
  writeFileSync(path, head + values.map(z => z ?? -9999).join(" ") + "\n")
  return path
}

export function heights(ascii) {
  return ascii.trim().split("\n").slice(6).flatMap(line => line.split(" ").map(Number)).map(z => z === -9999999 ? null : z)
}

export const script = (names, result) => new Function(names.map(read).join("\n") + "\nreturn " + result)()
