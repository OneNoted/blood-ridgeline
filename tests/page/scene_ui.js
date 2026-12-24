{
  const check = (v, why) => { if (!v) throw new Error(why) }
  const fire = id => document.getElementById(id).click()
  const key = (node, key) => node.dispatchEvent(new KeyboardEvent("keydown", { key }))
  const fingerprint = () => {
    let v = 0
    for (let i = 0; i < frame.pixels.length; i += 241) v = Math.imul(31, v) + frame.pixels[i] | 0
    return v
  }
  check(frame && frame.w > 300 && frame.h > 220, "draw a frame")
  check(document.documentElement.scrollWidth <= innerWidth + 1, "horizontal overflow")
  check(element("path-card").hidden === !route, "profile presence")
  check(element("sea-row").hidden === !island, "sea availability")
  const first = fingerprint()
  fire("east")
  check(camera.azimuth === 90 && camera.altitude === 26 && first !== fingerprint(), "east preset")
  fire("plan")
  check(camera.altitude === 90 && camera.azimuth === 180, "plan preset")
  const q = frame.pick(frame.w / 2, frame.h / 2)
  check(q && q.every(Number.isFinite), "center probe")
  const rect = canvas.getBoundingClientRect()
  canvas.dispatchEvent(new PointerEvent("pointermove", {
    clientX: rect.left + rect.width * .5, clientY: rect.top + rect.height * .5
  }))
  check(!element("pick").hidden && element("pick").textContent.includes(" N "), "coordinate readout")
  key(canvas, "ArrowLeft")
  check(camera.azimuth === 175 && element("plan").getAttribute("aria-pressed") === "false", "arrow orbit")
  fire("closer")
  check(camera.zoom > 1, "zoom")
  key(canvas, "Home")
  check(camera.zoom === 1, "fit")
  const before = fingerprint()
  fire("stone")
  check(before !== fingerprint() && element("key").hidden, "material")
  fire("slope")
  check(element("key-name").textContent === "Ground slope", "slope ramp")
  fire("wire")
  fire("contours")
  check(camera.wire && camera.contour > 0, "edge overlays")
  element("scale").value = 3.5
  element("scale").dispatchEvent(new Event("input"))
  element("scale").dispatchEvent(new Event("change"))
  check(camera.relief === 3.5 && element("scale-value").value === "3.5×", "relief")
  if (route) {
    key(profile, "ArrowRight")
    check(selected === 0 && element("climb").textContent.includes("elevation"), "profile")
    key(profile, "Escape")
    check(selected === -1 && element("climb").textContent.includes("ascent"), "profile clear")
    fire("trail")
    check(camera.trail === false, "hide trail")
  }
  if (island) {
    fire("sea")
    fire("sites")
    check(!camera.sea && !camera.sites, "seabed")
    check(element("run").textContent === "3.92 km", "route length")
  }
  fire("reset")
  check(camera.relief === (island ? 2 : 1) && fingerprint() === first, "reset reproduces frame")
  const saved = []
  URL.createObjectURL = blob => { saved.push(blob); return "blob:local" }
  HTMLAnchorElement.prototype.click = function() {}
  fire("save-model")
  check(saved[0].size === model.bytes.length && saved[0].type === "model/gltf-binary", "save GLB")
  check(canvas.toDataURL("image/png").startsWith("data:image/png;base64,iVBORw"), "PNG output")
  document.documentElement.dataset.verified = "ok"
}
