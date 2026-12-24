const worker = new Worker(new URL("worker.js", import.meta.url), { type: "module" })
const waiting = new Map()
const decoder = new TextDecoder()
let count = 0

export class Refused extends Error {}

worker.onmessage = ({ data: { id, answers, refused, broken } }) => {
  const { resolve, reject } = waiting.get(id)
  waiting.delete(id)
  if (broken) reject(new Error(broken))
  else if (refused) reject(new Refused(refused))
  else resolve(answers)
}
worker.onerror = () => {
  for (const { reject } of waiting.values()) reject(new Error("the engine did not start"))
  waiting.clear()
}

function send(job) {
  return new Promise((resolve, reject) => {
    waiting.set(++count, { resolve, reject })
    worker.postMessage({ id: count, ...job })
  })
}

const split = words => typeof words === "string" ? words.split(" ") : words.map(String)

export const put = (name, bytes) => send({ put: { name, bytes }, steps: [] })
export const run = (...steps) => send({ steps: steps.map(step => step.as ? { words: split(step.words), as: step.as } : { words: split(step) }) })
export const text = answer => decoder.decode(answer.bytes)
export const json = answer => JSON.parse(text(answer))

export function latest(work) {
  let busy = false, again = false
  return async () => {
    again = true
    if (busy) return
    busy = true
    try {
      while (again) {
        again = false
        await work(() => again)
      }
    } finally {
      busy = false
    }
  }
}
