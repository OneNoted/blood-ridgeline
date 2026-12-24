import { openDesk } from "./ridgeline.js"

const shelf = new Map()
const library = WebAssembly.compileStreaming(fetch("ridgeline.wasm"))

async function start() {
  const desk = await openDesk(await library)
  for (const [name, bytes] of shelf) desk.put(name, bytes)
  return desk
}

let ready = start()

function store(desk, name, bytes) {
  shelf.set(name, bytes)
  desk.put(name, bytes)
}

async function answer({ put, steps }) {
  const desk = await ready
  if (put) store(desk, put.name, put.bytes)
  const answers = []
  for (const { words, as } of steps) {
    let result
    try {
      result = desk.run(words)
    } catch {
      ready = start()
      return { refused: "This was too much for the browser. The program on the command line may still manage it.", answers }
    }
    if (result.outcome !== "done") return { refused: result.text.trim().split("\n")[0], answers }
    if (as) store(desk, as, result.bytes)
    answers.push({ format: result.format, bytes: as ? new Uint8Array() : result.bytes })
  }
  return { answers }
}

let line = Promise.resolve()
self.onmessage = ({ data: { id, ...job } }) => {
  line = line.then(async () => {
    try {
      const reply = await answer(job)
      self.postMessage({ id, ...reply }, reply.answers.map(item => item.bytes.buffer))
    } catch (error) {
      self.postMessage({ id, broken: String(error.message ?? error) })
    }
  })
}
