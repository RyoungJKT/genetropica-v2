import { useState } from 'react'
import type { FieldPoint } from '../data/types'
import { ChartTooltip } from './ChartTooltip'
import { useT } from '../i18n'

/** Per-target overview: counts, ligand-efficiency distribution, and the top candidates by efficiency. */
export function TargetAnalysis({
  points,
  targetName,
  shown,
}: {
  points: FieldPoint[]
  targetName: string
  shown: number
}) {
  const { t } = useT()
  const [tip, setTip] = useState<{ x: number; y: number; title: string; value: string } | null>(null)
  const dl = points.filter((p) => p.dl === 1)
  const le = dl.map((p) => p.le).filter((v): v is number => v != null)
  const top10 = [...dl]
    .filter((p) => p.le != null)
    .sort((a, b) => (b.le ?? 0) - (a.le ?? 0))
    .slice(0, 10)

  // Histogram of ligand efficiency over drug-like candidates.
  const lo = le.length ? Math.min(...le) : 0
  const hi = le.length ? Math.max(...le) : 1
  const NB = 12
  const span = hi - lo || 1
  const counts = new Array(NB).fill(0)
  for (const v of le) {
    const idx = Math.max(0, Math.min(NB - 1, Math.floor(((v - lo) / span) * NB)))
    counts[idx]++
  }
  const maxCount = Math.max(1, ...counts)

  const HW = 460
  const HH = 236
  const mL = 46
  const mB = 42
  const mT = 8
  const mR = 20
  const iw = HW - mL - mR
  const ih = HH - mT - mB
  const xOf = (v: number) => mL + ((v - lo) / span) * iw
  const yTicks = Array.from(new Set([0, Math.ceil(maxCount / 2), maxCount]))

  const topMax = top10.reduce((m, p) => Math.max(m, p.le ?? 0), 0) || 1

  return (
    <section className="target-analysis">
      <div className="analysis-head">
        <h2>{targetName}</h2>
        <span>
          {points.length} {t('drugs')} · {dl.length} {t('drug-like')} · {shown} {t('shown')}
        </span>
      </div>
      <div className="plate-pair">
        <figure className="small-plot">
          <figcaption>
            <span className="fignum">A</span>
            {t('Ligand-Efficiency Distribution (drug-like)')}
          </figcaption>
          <svg viewBox={`0 0 ${HW} ${HH}`} width="100%" style={{ display: 'block' }}>
            <text
              transform={'translate(12,' + (mT + ih / 2) + ') rotate(-90)'}
              fontSize={13}
              fill="var(--ink-soft)"
              textAnchor="middle"
            >
              {t('Compounds')}
            </text>
            <path d={'M' + mL + ' ' + mT + 'v' + ih + 'h' + iw} stroke="var(--ink-soft)" fill="none" />
            {yTicks.map((t) => {
              const y = mT + ih - (t / maxCount) * ih
              return (
                <g key={t}>
                  <line x1={mL} y1={y} x2={HW - mR} y2={y} stroke="var(--line)" strokeWidth={1} />
                  <text
                    x={mL - 6}
                    y={y}
                    fontSize={12}
                    fontFamily="var(--sans)"
                    fill="var(--ink-faint)"
                    textAnchor="end"
                    dominantBaseline="middle"
                  >
                    {t}
                  </text>
                </g>
              )
            })}
            {counts.map((c, i) => {
              const x = mL + (i / NB) * iw
              const w = iw / NB
              const h = (c / maxCount) * ih
              const bLo = lo + (i / NB) * span
              const bHi = lo + ((i + 1) / NB) * span
              return (
                <g
                  key={i}
                  style={{ cursor: 'pointer' }}
                  onMouseMove={(e) =>
                    setTip({
                      x: e.clientX,
                      y: e.clientY,
                      title: `LE ${bLo.toFixed(3)} ${t('to')} ${bHi.toFixed(3)}`,
                      value: `${c} ${c === 1 ? t('drug') : t('drugs')}`,
                    })
                  }
                  onMouseLeave={() => setTip(null)}
                >
                  <rect x={x} y={mT} width={w} height={ih} fill="transparent" />
                  <rect x={x + 0.5} y={mT + ih - h} width={Math.max(1, w - 1)} height={h} fill="#4977ae" />
                </g>
              )
            })}
            {[lo, (lo + hi) / 2, hi].map((v, i) => (
              <text
                key={i}
                x={xOf(v)}
                y={HH - 14}
                fontSize={12}
                fontFamily="var(--sans)"
                fill="var(--ink-faint)"
                textAnchor="middle"
              >
                {v.toFixed(2)}
              </text>
            ))}
            <text x={mL + iw / 2} y={HH - 1} fontSize={13} fill="var(--ink-soft)" textAnchor="middle">
              {t('Ligand Efficiency')}
            </text>
          </svg>
        </figure>
        <figure className="small-plot">
          <figcaption>
            <span className="fignum">B</span>
            {t('Top 10 Drug-like Candidates by Ligand Efficiency')}
          </figcaption>
          <div className="efficiency-list">
            {top10.map((p) => (
              <div
                key={p.name}
                onMouseMove={(e) =>
                  setTip({
                    x: e.clientX,
                    y: e.clientY,
                    title: p.name.replaceAll('_', ' '),
                    value: t('Ligand efficiency') + ' ' + p.le?.toFixed(3),
                  })
                }
                onMouseLeave={() => setTip(null)}
              >
                <span>{p.name.replaceAll('_', ' ')}</span>
                <i>
                  <b style={{ width: ((p.le ?? 0) / topMax) * 100 + '%' }} />
                </i>
                <span>{p.le?.toFixed(3)}</span>
              </div>
            ))}
            {!top10.length && <p>{t('No drug-like candidates with a ligand-efficiency value.')}</p>}
          </div>
        </figure>
      </div>
      {tip && (
        <ChartTooltip x={tip.x} y={tip.y}>
          <div style={{ fontWeight: 600 }}>{tip.title}</div>
          <div style={{ opacity: 0.85 }}>{tip.value}</div>
        </ChartTooltip>
      )}
    </section>
  )
}
