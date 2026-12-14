import { useState } from 'react'
import { ChartTooltip } from './ChartTooltip'
import { useIsMobile } from '../lib/useIsMobile'
import { useT } from '../i18n'

function gradeColor(g: number) {
  return ['#af4321', '#df8050', '#f0b486', '#f5d9bd', '#e6eef2', '#afd7de', '#64acb9', '#297e9d', '#133f76'][
    Math.min(8, Math.max(0, Math.round(g) - 1))
  ]
}

export function ConservationTrack({
  grades,
  keyResidues,
}: {
  grades: Record<string, number>
  keyResidues: number[]
}) {
  const { t } = useT()
  const narrow = useIsMobile(620)
  const [tip, setTip] = useState<{ cx: number; cy: number; i: number; resnum: number; grade: number } | null>(null)
  const entries = Object.entries(grades)
    .map(([k, v]) => [parseInt(k, 10), v] as [number, number])
    .sort((a, b) => a[0] - b[0])
  const n = entries.length
  if (!n) return null
  const W = narrow ? 369 : 920
  const H = narrow ? 35 : 44
  const bw = W / n
  const idxOf = (resnum: number) => entries.findIndex((e) => e[0] === resnum)
  const ticks = [1, 150, 300, 450, 600, 750, entries[n - 1][0]]
  const keySet = new Set(keyResidues)
  const grLabel = (g: number) => (g <= 3 ? t('variable') : g >= 7 ? t('conserved') : t('intermediate'))
  return (
    <div className="grade-scale">
      <svg viewBox={`0 0 ${W} ${H + 34}`} width="100%" style={{ display: 'block' }}>
        {entries.map(([resnum, g], i) => (
          <rect key={resnum} x={i * bw} y={0} width={bw + 0.06} height={H} fill={gradeColor(g)} />
        ))}
        {keyResidues.map((rn) => {
          const i = idxOf(rn)
          if (i < 0) return null
          const cx = i * bw + bw / 2
          return (
            <polygon key={rn} points={`${cx},${H + 1} ${cx - 4},${H + 9} ${cx + 4},${H + 9}`} fill="var(--ink)" />
          )
        })}
        {ticks.map((t) => {
          const i = idxOf(t)
          const cx = i >= 0 ? i * bw + bw / 2 : (t / entries[n - 1][0]) * W
          return (
            <text
              key={t}
              x={cx}
              y={H + 26}
              textAnchor={t === 1 ? 'start' : t === ticks.at(-1) ? 'end' : 'middle'}
              fontFamily="var(--sans)"
              fontSize={narrow ? 12 : 11}
              fill="var(--ink-faint)"
            >
              {t}
            </text>
          )
        })}
        {tip && (
          <rect
            x={tip.i * bw}
            y={0}
            width={Math.max(1.5, bw)}
            height={H}
            fill="none"
            stroke="var(--ink)"
            strokeWidth={1.4}
          />
        )}
        <rect
          x={0}
          y={0}
          width={W}
          height={H}
          fill="transparent"
          style={{ cursor: 'crosshair' }}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const fx = Math.max(0, Math.min(0.9999, (e.clientX - r.left) / r.width))
            const i = Math.min(n - 1, Math.max(0, Math.floor(fx * n)))
            const [resnum, grade] = entries[i]
            setTip({ cx: e.clientX, cy: e.clientY, i, resnum, grade })
          }}
          onMouseLeave={() => setTip(null)}
        />
      </svg>
      <div className="grade-key">
        <span>{t('Variable')}</span>
        <div>
          {Array.from({ length: 9 }, (_, i) => (
            <b key={i} style={{ background: gradeColor(i + 1), color: i === 0 || i > 6 ? 'white' : 'var(--ink)' }}>
              {i + 1}
            </b>
          ))}
        </div>
        <span>{t('Conserved')}</span>
        <span>▲ {t('catalytic residue')}</span>
      </div>
      {tip && (
        <ChartTooltip x={tip.cx} y={tip.cy}>
          <div style={{ fontWeight: 600 }}>
            {t('Residue')} {tip.resnum}
          </div>
          <div style={{ opacity: 0.9 }}>
            {t('Grade')} {tip.grade}/9 ({grLabel(tip.grade)})
          </div>
          {keySet.has(tip.resnum) && <div style={{ color: '#e0a98f' }}>{t('Catalytic residue')}</div>}
        </ChartTooltip>
      )}
    </div>
  )
}
