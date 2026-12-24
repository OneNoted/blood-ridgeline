export function readGrid(text) {
  const header = /^(?:\s*[a-z_]+\s+\S+\s*\n)+/i.exec(text)[0]
  const value = name => Number(new RegExp(`^\\s*${name}\\s+(\\S+)`, "im").exec(header)[1])
  const [cols, rows, cell, west, south, gap] = ["ncols", "nrows", "cellsize", "xllcorner", "yllcorner", "nodata_value"].map(value)
  const z = new Float32Array(cols * rows)
  let at = header.length
  for (let i = 0; i < z.length; i++) {
    while (text.charCodeAt(at) <= 32) at++
    let end = at
    while (text.charCodeAt(end) > 32) end++
    const height = Number(text.slice(at, end))
    z[i] = height === gap ? NaN : height
    at = end
  }
  return { cols, rows, cell, west, north: south + rows * cell, z, ...range(z) }
}

export function range(z) {
  let low = Infinity, high = -Infinity
  for (const height of z) {
    if (height < low) low = height
    if (height > high) high = height
  }
  return { low, high }
}

export const cellAt = (grid, [x, y]) => [Math.floor((x - grid.west) / grid.cell), Math.floor((grid.north - y) / grid.cell)]
export const heightAt = (grid, [col, row]) => col < 0 || row < 0 || col >= grid.cols || row >= grid.rows ? NaN : grid.z[row * grid.cols + col]
