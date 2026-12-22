window.addEventListener("load", () => {
  const element = id => document.getElementById(id)
  const data = JSON.parse(element("survey").textContent)
  const { cols, rows } = data.frame
  const demo = !!data.bed
  const assert = (condition, name) => {
    if (!condition) throw new Error(name)
  }
  const action = id => element(id).click()
  const text = id => element(id).textContent
  const select = (id, value) => {
    element(id).value = String(value)
    assert(element(id).value === String(value), "missing option " + id + " " + value)
    element(id).dispatchEvent(new Event("change"))
  }
  const canvas = element("surface")
  const bounds = canvas.getBoundingClientRect()
  const downloads = []
  const create = URL.createObjectURL
  URL.createObjectURL = blob => { downloads.push(blob); return create(blob) }
  HTMLAnchorElement.prototype.click = () => {}
  canvas.setPointerCapture = () => {}
  const point = (x, y, kind = "pointerdown", pointerId = 7) => {
    canvas.dispatchEvent(new PointerEvent(kind, {
      clientX: bounds.left + x, clientY: bounds.top + y, pointerId, bubbles: true,
    }))
  }
  const key = (node, key) => node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }))
  const choose = (c, r) => {
    const { width, height } = bounds
    const scale = demo ? Math.min(width / 150, height / 116) : Math.min((width - 48) / cols, (height - 72) / rows)
    const x = width / 2 + (c + .5 - (demo ? 77 : cols / 2)) * scale
    const y = height / 2 + (r + .5 - (demo ? 58 : rows / 2)) * scale
    point(x, y)
    point(x, y, "pointerup")
  }
  const room = () => {
    assert(document.documentElement.scrollWidth <= innerWidth, "horizontal overflow")
    assert(document.querySelector("aside").scrollWidth <= document.querySelector("aside").clientWidth, "panel overflow")
    assert(bounds.height > 260 && bounds.width > 250, "missing map")
  }
  room()
  assert(!element(demo ? "route-panel" : "inspect-panel").hidden, "initial panel")
  assert(!document.querySelector("link, iframe, script[src], img[src^=http]"), "external dependency")
  assert(window.performance.getEntriesByType("resource").every(r => r.name.startsWith("data:")), "remote resource")
  action("layers")
  assert(!element("options").hidden, "layers button")
  for (const layer of ["height", "slope", "relief"]) select("base", layer)
  action("stream-check")
  assert(element("threshold").disabled, "stream switch")
  action("stream-check")
  action("contour-check")
  action("export")
  assert(element("options").hidden && !element("downloads").hidden, "exclusive menus")
  action("save-data")
  assert(downloads[0].size === new TextEncoder().encode(text("survey")).length, "survey download")
  action("inspect")
  action("summit")
  assert(text("station") === (demo ? "Needle Fell" : "Cell 4, 3"), "highest point")
  const initialScale = text("unit-bar")
  for (let k = 0; k < 6; k++) action("plus")
  assert(text("unit-bar") !== initialScale, "zoom")
  key(canvas, "Home")
  assert(text("unit-bar") === initialScale, "fit")
  if (demo) {
    choose(105, 55)
    assert(text("station") === "Rim Hollow", "pointer selected basin")
    assert(text("reading").includes("47.9"), "fill depth")
    key(canvas, "ArrowUp")
    key(canvas, "Enter")
    assert(text("station") === "Cell 105, 54", "keyboard moved north")
    choose(105, 55)
    action("drain")
    assert(!element("water-panel").hidden && text("basin-data").includes("Cell 82, 51"), "water trace")
    action("outlet")
    assert(element("outlet").disabled && text("basin-data").includes("708"), "largest basin")
    assert(text("area-size") === "63.72ha", "basin area")
    action("save-basin")
    assert(downloads.at(-1).type === "text/plain", "mask download")
    action("route")
    assert(text("length") === "3.92km" && text("grade") === "84.4%", "native crossing")
    select("limit", "15%")
    assert(!element("no-path").hidden && element("save-route").disabled, "blocked by grade")
    action("reset")
    action("swap")
    assert(+element("start").value === 123 + 65 * cols, "swap")
    action("reset")
    select("end", 49 + 84 * cols)
    assert(!element("no-path").hidden, "disconnected island")
    select("cost", "distance")
    assert(!element("no-path").hidden, "distance still disconnected")
    choose(51, 38)
    choose(112, 49)
    assert(element("no-path").hidden && +element("end").value === 112 + 49 * cols, "selected pair")
    const profile = element("profile")
    key(profile, "ArrowRight")
    assert(text("profile-info").includes("349.7"), "crosslinked profile")
    key(profile, "ArrowRight")
    assert(!text("profile-info").includes("349.7"), "cursor moves along profile")
    action("save-route")
    assert(downloads.at(-1).type === "application/json", "route download")
    choose(0, 0)
    assert(!element("notice").hidden && text("notice").includes("land"), "water rejection")
    action("reset")
    room()
  } else {
    choose(4, 6)
    assert(!element("notice").hidden && text("station") === "Cell 4, 3", "no data")
    action("route")
    choose(0, 3)
    choose(8, 3)
    select("cost", "distance")
    assert(text("length") === "160u" && text("gain") === "51u", "custom route")
    assert(!element("cost").querySelector("option[value=cover]"), "absent friction")
    action("water")
    assert(!element("water-panel").hidden, "generic water")
    room()
  }
  const center = [bounds.width / 2, bounds.height / 2]
  point(...center)
  point(30, 60, "pointermove")
  assert(canvas.classList.contains("moving"), "pan")
  point(30, 60, "pointerup")
  assert(!canvas.classList.contains("moving"), "release")
  point(60, 60)
  point(80, 60, "pointerdown", 8)
  point(230, 60, "pointermove", 8)
  point(60, 60, "pointerup")
  point(230, 60, "pointercancel", 8)
  assert(text("unit-bar") !== initialScale, "two-finger zoom")
  action("fit")
  action("save-map")
  const image = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height)
  const colors = new Set()
  for (let i = 0; i < image.data.length; i += 4 * 191) colors.add(image.data.slice(i, i + 3).join(","))
  assert(colors.size > 120, "map rendered " + colors.size)
  assert(!document.documentElement.dataset.failure, "runtime error")
  document.documentElement.dataset.verified = "ok"
})
