// Conservative depth culling for orthographic spheres. Each cell records a
// *lower* bound on the front depth across the entire cell. Partial coverage
// never counts. This intentionally draws extra spheres at uncertain edges.
export function depthGrid() {
  const side = 128
  const depth = new Float32Array(side * side)
  let left = 0, bottom = 0, cell = 0

  function clear(x: number, y: number, halfWidth: number, halfHeight: number) {
    left = x - halfWidth
    bottom = y - halfHeight
    cell = Math.max(0.34, 2 * Math.max(halfWidth, halfHeight) / side)
    depth.fill(-Infinity)
  }

  function visible(x: number, y: number, z: number, radius: number) {
    const x0 = Math.max(0, Math.floor((x - radius - left) / cell))
    const x1 = Math.min(side - 1, Math.floor((x + radius - left) / cell))
    const y0 = Math.max(0, Math.floor((y - radius - bottom) / cell))
    const y1 = Math.min(side - 1, Math.floor((y + radius - bottom) / cell))
    const front = z + radius + 0.001
    let draw = false
    for (let row = y0; row <= y1; row++) {
      const dy = Math.abs(bottom + (row + 0.5) * cell - y) + 0.5 * cell
      const remaining = radius * radius - dy * dy
      for (let col = x0; col <= x1; col++) {
        const k = row * side + col
        if (depth[k] >= front) continue
        draw = true
        // The farthest corner has the smallest z on the front hemisphere.
        const dx = Math.abs(left + (col + 0.5) * cell - x) + 0.5 * cell
        const dz2 = remaining - dx * dx
        if (dz2 > 0) depth[k] = Math.max(depth[k], z + Math.sqrt(dz2))
      }
    }
    return draw
  }
  return { clear, visible }
}
