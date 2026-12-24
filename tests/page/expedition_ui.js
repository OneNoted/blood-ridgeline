{
  const check = (v, why) => { if (!v) throw new Error(why) }
  const itinerary = element("stops")
  check(!element("itinerary").hidden && visits.length === itinerary.children.length, "visit count")
  check(document.documentElement.scrollWidth <= innerWidth + 1, "horizontal overflow")
  if (innerWidth < 880 && innerHeight > 640) {
    window.scrollTo(0, 250)
    check(element("stage").getBoundingClientRect().top === 0, "terrain stays visible at the list")
  }
  element("trail").click()
  check(!camera.trail, "hide track")
  for (let i = 0; i < visits.length; i++) {
    const node = itinerary.children[i]
    node.click()
    check(camera.trail && element("trail").checked, "restore track")
    check(selected === visits[i].vertex && node.getAttribute("aria-pressed") === "true", "marker follows choice")
    check(itinerary.querySelectorAll('[aria-pressed="true"]').length === 1, "one active marker")
    check(element("leg").textContent.startsWith(i ? "From " : "Start at "), "leg detail")
    check(element("run").textContent === distance(visits[i].length), "distance at stop")
    check(node.scrollWidth <= node.clientWidth + 1, "checkpoint label fits its row")
    check(node.getAttribute("aria-label").includes("from start"), "checkpoint accessible label")
    if (i > 0) {
      profile.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }))
      check(selected === visits[i].vertex - 1, "adjacent path vertex")
      profile.dispatchEvent(new PointerEvent("pointerleave"))
      check(selected === visits[i].vertex, "restore chosen stop")
    }
  }
  itinerary.lastElementChild.click()
  check(selected === -1 && element("leg").textContent.startsWith("Total cost "), "release a stop")
  if (island) {
    check(itinerary.children[3].textContent.includes("East Crag"), "named summit")
    check(itinerary.children[6].textContent.includes("Beacon Quay"), "arrival")
  } else check(itinerary.firstElementChild.textContent.includes("Cell "), "custom survey cells")
  itinerary.children[1].click()
  element("reset").click()
  check(selected < 0 && stopIndex < 0 && !itinerary.querySelector('[aria-pressed="true"]'), "reset clears selection")
  let saved, name
  URL.createObjectURL = blob => { saved = blob; return "blob:local" }
  HTMLAnchorElement.prototype.click = function() { name = this.download }
  element("save-route").click()
  check(name === "tour.json" && saved.type === "application/json", "export route")
  check(saved.size === new Blob([JSON.stringify(survey.route)]).size, "complete geometry")
  document.documentElement.dataset.verified = "ok"
}
