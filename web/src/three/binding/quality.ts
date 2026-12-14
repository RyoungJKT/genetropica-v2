// A Retina canvas can cover several million pixels. Limit work only while
// the camera moves, then resolve one frame at the original display density.
const levels = [
  { density: 1.15, pixels: 900_000 },
  { density: 0.82, pixels: 450_000 },
  { density: 0.59, pixels: 235_000 },
]

export function drawingDensity(width: number, height: number, dpr: number, moving: boolean, level: number) {
  if (!moving) return Math.min(2, dpr)
  const budget = levels[level]
  return Math.min(dpr, budget.density, Math.sqrt(budget.pixels / (width * height)))
}

// Observe animation-frame intervals, not pointer frequency. A trackpad can
// report irregular input even when the GPU has time to spare.
export function motionBudget() {
  let level = 0, late = 0, previous = 0
  function sample(now: number) {
    const elapsed = now - previous
    if (previous && elapsed > 23) late++
    else late = Math.max(0, late - 1)
    previous = now
    if (late < 3 || level === levels.length - 1) return false
    level++
    late = 0
    return true
  }
  function rest() { late = previous = 0 }
  return { sample, rest, get level() { return level } }
}
