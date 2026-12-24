import { heightAt } from "./grid.js"
import { Scene } from "./scene.js"

const crosses = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
const KEYS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export class Stage {
  constructor(root) {
    this.root = root
    this.canvas = root.querySelector("canvas")
    this.overlay = root.querySelector(".overlay")
    this.sign = root.querySelector("#break")
    this.scene = new Scene(this.canvas)
    this.scene.after = view => this.arrange(view)
    this.pins = []
    this.names = []
    this.canvas.addEventListener("pointerdown", event => this.turn(event))
    this.canvas.addEventListener("keydown", event => this.step(event))
  }

  load({ grid, places, waters }) {
    this.grid = grid
    this.scene.load(grid)
    for (const { node } of this.names) node.remove()
    const first = place => place.kind === "basin" ? 0 : 1
    this.names = [...places.toSorted((a, b) => first(a) - first(b)), ...waters.map(water => ({ ...water, kind: "water" }))].map(place => {
      const node = document.createElement("span")
      node.className = `place ${place.kind}`
      const name = document.createElement("span")
      name.textContent = place.name
      const more = document.createElement("small")
      node.append(name, more)
      this.overlay.append(node)
      return { ...place, node, more }
    })
  }

  addPin(node, cell, moved) {
    const pin = { node, cell, moved }
    this.pins.push(pin)
    node.addEventListener("pointerdown", event => this.carry(event, pin))
    node.addEventListener("keydown", event => {
      const push = KEYS[event.key]
      if (!push) return
      event.preventDefault()
      const turns = Math.round((this.scene.azimuth - 180) / 90)
      let [x, y] = push
      for (let i = 0; i < ((turns % 4) + 4) % 4; i++) [x, y] = [-y, x]
      const far = event.shiftKey ? 5 : 1
      this.put(pin, [pin.cell[0] + x * far, pin.cell[1] + y * far])
    })
    return pin
  }

  put(pin, cell) {
    if (!Number.isFinite(heightAt(this.grid, cell)) || cell.join() === pin.cell.join()) return
    pin.cell = cell
    this.scene.request()
    pin.moved()
  }

  follow(event, move, done) {
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    const over = ({ type }) => {
      target.removeEventListener("pointermove", move)
      target.removeEventListener("pointerup", over)
      target.removeEventListener("pointercancel", over)
      done?.(type === "pointerup")
    }
    target.addEventListener("pointermove", move)
    target.addEventListener("pointerup", over)
    target.addEventListener("pointercancel", over)
  }

  carry(event, pin) {
    if (event.button) return
    event.preventDefault()
    pin.node.focus({ preventScroll: true })
    const box = this.canvas.getBoundingClientRect()
    const [x, y] = this.where(pin.cell)
    const off = [event.clientX - box.left - x, event.clientY - box.top - y]
    pin.node.classList.add("held")
    this.follow(event, moved => {
      const now = this.canvas.getBoundingClientRect()
      const cell = this.scene.pick(moved.clientX - now.left - off[0], moved.clientY - now.top - off[1])
      if (cell) this.put(pin, cell)
    }, () => pin.node.classList.remove("held"))
  }

  turn(event) {
    if (event.button) return
    let [x, y] = [event.clientX, event.clientY]
    const start = [x, y]
    let far = 0
    this.follow(event, moved => {
      far = Math.max(far, Math.hypot(moved.clientX - start[0], moved.clientY - start[1]))
      if (far < 5) return
      this.look(this.scene.azimuth - (moved.clientX - x) * .3, this.scene.altitude + (moved.clientY - y) * .2)
      ;[x, y] = [moved.clientX, moved.clientY]
    }, lifted => {
      if (!lifted || far >= 5 || !this.tapped) return
      const box = this.canvas.getBoundingClientRect()
      const cell = this.scene.pick(start[0] - box.left, start[1] - box.top)
      if (cell) this.tapped(cell)
    })
  }

  step(event) {
    const push = KEYS[event.key]
    if (!push) return
    event.preventDefault()
    this.look(this.scene.azimuth + push[0] * 6, this.scene.altitude - push[1] * 4)
  }

  look(azimuth, altitude) {
    this.scene.azimuth = (azimuth + 360) % 360
    this.scene.altitude = Math.min(80, Math.max(16, altitude))
    this.scene.request()
  }

  level([col, row]) {
    const { scene, grid } = this
    const ground = heightAt(grid, [col, row])
    return scene.arrival[row * grid.cols + col] <= scene.stage ? Math.max(ground, scene.stage) : ground
  }

  drowned(cell) { return this.level(cell) > heightAt(this.grid, cell) }

  where(cell, view) { return this.scene.project(this.scene.place(...cell, this.level(cell)), view) }

  arrange(view) {
    const { scene } = this
    for (const { node, cell } of this.pins) {
      const [x, y] = this.where(cell, view)
      node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
      node.classList.toggle("wet", this.drowned(cell))
      node.classList.toggle("behind", scene.hidden(scene.place(...cell, this.level(cell))))
    }
    const frame = this.overlay.getBoundingClientRect()
    const taken = this.pins.map(({ node }) => node.getBoundingClientRect())
    if (this.scar && this.sign && !this.sign.hidden) {
      const [x, y] = this.where(this.scar, view)
      this.sign.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
      const { left, right, top, bottom } = this.sign.getBoundingClientRect()
      taken.push({ left, right, top: top - 28, bottom })
    }
    for (const place of this.names) {
      const { node, cell, kind } = place
      const water = kind === "water"
      const under = this.drowned(cell)
      const [x, y] = this.where(cell, view)
      node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
      const dry = !water && !under && heightAt(this.grid, cell) < scene.stage
      place.more.textContent = dry ? `dry, ${Math.round(scene.stage - heightAt(this.grid, cell))} m below the sea` : ""
      const covered = kind !== "basin" && scene.hidden(scene.place(...cell, this.level(cell)))
      const gone = (water ? !under : under) || covered || this.pins.some(pin => pin.cell.join() === cell.join())
      node.classList.toggle("gone", gone)
      if (gone) continue
      const box = node.firstChild.getBoundingClientRect()
      const cropped = box.left < frame.left + 4 || box.right > frame.right - 4
      if (cropped || taken.some(other => crosses(box, other))) node.classList.add("gone")
      else taken.push(box)
      if (dry && taken.some(other => crosses(place.more.getBoundingClientRect(), other))) place.more.textContent = ""
    }
  }
}
