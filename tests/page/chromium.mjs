import { spawn } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

const flags = ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--hide-scrollbars", "--disable-extensions",
  "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]

export async function openBrowser(home) {
  const profile = mkdtempSync(join(tmpdir(), "ridgeline-"))
  const child = spawn(process.env.CHROMIUM ?? "chromium", [...flags, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" })
  const ready = join(profile, "DevToolsActivePort")
  for (let i = 0; i < 300 && !existsSync(ready); i++) await sleep(50)
  await sleep(100)
  const [port, path] = readFileSync(ready, "utf8").split("\n")
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
  await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: reject }))
  const waiting = new Map()
  const problems = []
  let count = 0
  const noted = {
    "Runtime.exceptionThrown": ({ exceptionDetails: { exception, text } }) => exception?.description ?? text,
    "Runtime.consoleAPICalled": ({ type, args }) => `${type}: ${args.map(arg => arg.value ?? arg.description).join(" ")}`,
    "Log.entryAdded": ({ entry }) => `${entry.text} ${entry.url ?? ""}`,
    "Network.requestWillBeSent": ({ request }) => /^(https?|wss?):/.test(request.url) && !request.url.startsWith(home) ? `request to ${request.url}` : null,
  }
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data)
    const { resolve, reject } = waiting.get(id) ?? {}
    waiting.delete(id)
    if (error) reject(new Error(error.message))
    else resolve?.(result)
    const problem = noted[method]?.(params)
    if (problem) problems.push(problem)
  }
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++count, { resolve, reject })
    socket.send(JSON.stringify({ id: count, method, params, sessionId }))
  })

  async function open(url, width, height) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" })
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true })
    const call = (method, params) => send(method, params, sessionId)
    for (const domain of ["Runtime", "Log", "Network", "Page", "DOM"]) await call(`${domain}.enable`)
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 })
    const page = {
      async run(work, ...values) {
        const { result, exceptionDetails } = await call("Runtime.evaluate",
          { expression: `(${work})(...${JSON.stringify(values)})`, awaitPromise: true, returnByValue: true })
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
        return result.value
      },
      async until(work, ...values) {
        for (let i = 0; i < 400; i++) {
          if (await page.run(work, ...values)) return
          await sleep(50)
        }
        throw new Error(`gave up waiting for ${work}`)
      },
      async drag([x, y], [dx, dy]) {
        const mouse = (type, share, buttons) => call("Input.dispatchMouseEvent",
          { type, x: x + dx * share, y: y + dy * share, button: "left", buttons, clickCount: 1 })
        await mouse("mouseMoved", 0, 0)
        await mouse("mousePressed", 0, 1)
        for (const share of [.25, .5, .75, 1]) await mouse("mouseMoved", share, 1)
        await mouse("mouseReleased", 1, 0)
      },
      key: key => call("Input.dispatchKeyEvent", { type: "keyDown", key, code: key }),
      async choose(selector, file) {
        const { root } = await call("DOM.getDocument")
        const { nodeId } = await call("DOM.querySelector", { nodeId: root.nodeId, selector })
        await call("DOM.setFileInputFiles", { nodeId, files: [file] })
      },
      close: () => send("Target.closeTarget", { targetId }),
    }
    await call("Page.navigate", { url })
    await page.until(() => document.readyState === "complete" && (!document.getElementById("answer") || document.body.dataset.ready === "true"))
    return page
  }

  async function close() {
    await send("Browser.close").catch(() => {})
    await Promise.race([new Promise(done => child.once("exit", done)), sleep(3000)])
    child.kill()
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
  return { open, close, problems }
}
