import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chainSegments, decodeTraj, frameSpan, type MdTrajMeta } from '../../lib/mdTraj'
import { createPose } from './poses'
import { ribbonGeometry } from './ribbon'
import type { Md } from '../../data/types'

const md = JSON.parse(readFileSync('public/data/md.json', 'utf8')) as Md

for (const name of ['celecoxib', 'methotrexate', 'dasabuvir']) {
  const base = 'public/data/md_traj/' + name
  const meta = JSON.parse(readFileSync(base + '.json', 'utf8')) as MdTrajMeta
  const data = readFileSync(base + '.bin')
  const t = decodeTraj(meta, new Uint8Array(data).buffer)
  const stride = t.n_ligand_atoms * 3

  describe(name + ' replay', () => {
    it('uses the same sample times, distances and counts as the charts', () => {
      const series = md.series[name]
      expect(t.frames).toBe(201)
      expect(t.dt_ns).toBe(0.25)
      expect(t.n_contacts).toEqual(series.ncontacts.map((row) => row[1]))
      expect(t.hbonds.map((list) => list.length)).toEqual(series.hbonds.map((row) => row[1]))
      expect(series.mindist.map((row) => row[0])).toEqual(t.min_dist.map((_, i) => i * t.dt_ns))
      for (let i = 0; i < t.frames; i++)
        expect(Math.abs(t.min_dist[i] - Number(series.mindist[i][1]))).toBeLessThan(0.0051)
    })
    it('keeps each ribbon triangle within its own fragment and its 16-bit index budget', () => {
      const mesh = ribbonGeometry(t, md.series[name])
      const refs = mesh.getAttribute('address')
      const index = mesh.getIndex()!.array
      expect(refs.count).toBeLessThan(65536)
      let crossing = 0
      for (let j = 0; j < index.length; j += 3) {
        if (
          refs.getY(index[j]) !== refs.getY(index[j + 1]) ||
          refs.getY(index[j]) !== refs.getY(index[j + 2])
        )
          crossing++
      }
      expect(crossing).toBe(0)
      mesh.dispose()
    })
    it('retains the original coordinates at all recorded instants and all chain breaks', () => {
      const pose = createPose(t)
      expect(chainSegments(t)).toEqual([
        [0, 398],
        [398, 432],
        [432, 749],
        [749, 849],
      ])
      for (let i = 0; i < t.frames; i++) {
        pose.update(frameSpan(t, i * t.dt_ns))
        expect(pose.points).toEqual(t.lig.slice(i * stride, (i + 1) * stride))
      }
      for (const i of t.image_jumps) {
        for (const fraction of [0.2, 0.8]) {
          pose.update(frameSpan(t, (i - fraction) * t.dt_ns))
          const f = fraction < 0.5 ? i : i - 1
          expect(pose.points).toEqual(t.lig.slice(f * stride, (f + 1) * stride))
        }
      }
    })

    it('keeps interpolated segments within 0.01 Å of the bracketing bond lengths', () => {
      const pose = createPose(t)
      let worst = 0
      function length(arr: Float32Array, offset: number, a: number, b: number) {
        const i = offset + a * 3,
          j = offset + b * 3
        return Math.hypot(arr[i] - arr[j], arr[i + 1] - arr[j + 1], arr[i + 2] - arr[j + 2])
      }
      for (let i = 0; i < t.frames - 1; i++) {
        if (t.image_jumps.includes(i + 1)) continue
        for (const f of [0.1, 0.25, 0.5, 0.75, 0.9]) {
          pose.update(frameSpan(t, (i + f) * t.dt_ns))
          for (const [a, b] of t.ligand_bonds) {
            const expected =
              length(t.lig, i * stride, a, b) * (1 - f) + length(t.lig, (i + 1) * stride, a, b) * f
            worst = Math.max(worst, Math.abs(length(pose.points, 0, a, b) - expected))
          }
        }
      }
      expect(worst).toBeLessThan(0.01)
    })
  })
}
