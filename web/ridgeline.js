const encoder = new TextEncoder()
const decoder = new TextDecoder()

export async function openDesk(source) {
  const module = source instanceof WebAssembly.Module ? source
    : source instanceof Response || source instanceof Promise ? await WebAssembly.compileStreaming(source)
      : await WebAssembly.compile(source)
  const { exports: e } = await WebAssembly.instantiate(module)
  e.__wasm_call_ctors?.()
  const id = e.desk_new()

  function lend(bytes, use) {
    const size = bytes.length + 1
    const at = e.blood_alloc(size, 16) >>> 0
    if (!at) throw new Error("out of memory")
    new Uint8Array(e.memory.buffer, at, bytes.length).set(bytes)
    try {
      return use(at, bytes.length)
    } finally {
      e.blood_free(at, size)
    }
  }

  function read(fill) {
    const size = fill(id, 0, 0) >>> 0
    if (!size) return new Uint8Array()
    const at = e.blood_alloc(size, 16) >>> 0
    if (!at) throw new Error("out of memory")
    fill(id, at, size)
    const bytes = new Uint8Array(e.memory.buffer, at, size).slice()
    e.blood_free(at, size)
    return bytes
  }

  return {
    put(name, content) {
      const bytes = typeof content === "string" ? encoder.encode(content) : content
      lend(encoder.encode(name), (at, length) => lend(bytes, (from, size) => e.desk_put(id, at, length, from, size)))
    },
    run(words) {
      const list = typeof words === "string" ? words.trim().split(/\s+/) : words
      const outcome = ["done", "help", "refused"][lend(encoder.encode(list.join("\n")), (at, length) => e.desk_run(id, at, length))]
      const bytes = read(e.desk_answer)
      return { outcome, format: decoder.decode(read(e.desk_format)), bytes, get text() { return decoder.decode(bytes) } }
    },
    close() { e.desk_drop(id) },
  }
}
