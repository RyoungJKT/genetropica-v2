import { describe, expect, it } from 'vitest'
import { drawingDensity, motionBudget } from './quality'
import { depthGrid } from './visibility'

describe('interactive rendering', () => {
  it('keeps Retina detail at rest and caps work while in motion', () => {
    for (const [width, height] of [[902, 513], [1440, 854], [3440, 1440], [360, 430]]) {
      let last = 2
      for (const level of [0, 1, 2]) {
        const ratio = drawingDensity(width, height, 2, true, level)
        expect(ratio).toBeGreaterThan(0)
        expect(ratio).toBeLessThan(last)
        expect(Math.floor(width * ratio) * Math.floor(height * ratio)).toBeLessThanOrEqual(900000)
        expect(drawingDensity(width, height, 2, false, level)).toBe(2)
        expect(drawingDensity(width, height, 1, false, level)).toBe(1)
        last = ratio
      }
    }
  })

  it('responds to sustained delays, not a single dropped frame or idle time', () => {
    const budget = motionBudget()
    for (const t of [10, 26, 43, 88, 105, 122]) budget.sample(t)
    budget.rest()
    budget.sample(4000)
    expect(budget.level).toBe(0)
    for (const t of [4034, 4068, 4102]) budget.sample(t)
    expect(budget.level).toBe(1)
    for (let t = 4136; t < 5000; t += 34) budget.sample(t)
    expect(budget.level).toBe(2)
  })
})

describe('pocket visibility', () => {
  it('keeps protruding edges, conservatively culls behind a sphere, and clears between views', () => {
    const grid = depthGrid()
    for (const [x, y] of [[0, 0], [12.5, -9.1], [-65.4, 82.7]]) {
      grid.clear(x, y, 5, 4)
      expect(grid.visible(x, y, 3, 1.8)).toBe(true)
      expect(grid.visible(x, y, -6, 0.4)).toBe(false)
      expect(grid.visible(x + 1.6, y, -6, 0.7)).toBe(true)
      expect(grid.visible(x, y, 4, 1.5)).toBe(true)
      grid.clear(x, y, 5, 4)
      expect(grid.visible(x, y, -6, 0.4)).toBe(true)
    }
  })

  it('retains every sphere that is frontmost on a sampled orthographic ray', () => {
    const grid = depthGrid()
    grid.clear(0, 0, 5, 4)
    const spheres = Array.from({ length: 180 }, (_, i) => ({
      x: 4.5 * Math.sin(i * 17), y: 3.8 * Math.cos(i * 7), z: -i / 20, r: 1.5 + i % 4 / 10,
    }))
    const kept = spheres.map(s => grid.visible(s.x, s.y, s.z, s.r))
    expect(kept).toContain(false)
    const front = new Set<number>()
    for (let x = -5; x <= 5; x += 0.12) {
      for (let y = -4; y <= 4; y += 0.12) {
        let best = -Infinity, index = -1
        spheres.forEach((s, i) => {
          const r2 = s.r ** 2 - (s.x - x) ** 2 - (s.y - y) ** 2
          if (r2 < 0) return
          const depth = s.z + Math.sqrt(r2)
          if (depth > best) { best = depth; index = i }
        })
        if (index >= 0) front.add(index)
      }
    }
    for (const i of front) expect(kept[i]).toBe(true)
  })
})
