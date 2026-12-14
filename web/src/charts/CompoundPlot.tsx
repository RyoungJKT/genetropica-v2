import { useState } from 'react'
import type { FieldPoint } from '../data/types'
import { BUCKETS, bucketOf } from '../lib/buckets'
import { useT } from '../i18n'
import { useIsMobile } from '../lib/useIsMobile'
import { ChartTooltip } from '../components/ChartTooltip'

const markers: Record<string, string> = {
  nucleoside: 'M-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
  hcvdaa: 'M-5-5H5V5H-5Z',
  protease: 'M0-6L6 5H-6Z',
  dengue: 'M-6 0 0-6 6 0 0 6Z',
  repurpose: 'M-5-3L0-6 5-3 5 3 0 6 -5 3Z',
  control: 'M-6-2H-2V-6H2V-2H6V2H2V6H-2V2H-6Z',
}
export function CompoundPlot({ points }: { points: FieldPoint[] }) {
  const { t, loc } = useT()
  const compact = useIsMobile(600)
  const [tip, setTip] = useState<{ x: number; y: number; p: FieldPoint } | null>(null)
  const [cls, setCls] = useState<string | null>(null)
  const rows = points.filter((p) => p.le !== null)
  const W = compact ? 350 : 690,
    H = compact ? 258 : 293
  const L = compact ? 48 : 58,
    R = W - 19,
    T = 10,
    B = H - 46
  const x = (v: number) => L + ((R - L) * v) / 1400
  const y = (v: number) => B - ((B - T) * v) / 0.8
  return (
    <div>
      <svg
        className="compound-plot"
        viewBox={'0 0 ' + W + ' ' + H}
        fontFamily="var(--sans)"
        fontSize={compact ? 11 : 13}
        fill="var(--ink-soft)"
        width="100%"
        role="img"
        aria-label={t('Ligand efficiency by molecular weight')}
      >
        <rect x={x(250)} y={T} width={x(600) - x(250)} height={B - T} fill="#eaf4f6" />
        {[0, 0.2, 0.4, 0.6, 0.8].map((n) => (
          <g key={n}>
            <line x1={L - 4} y1={y(n)} x2={R} y2={y(n)} stroke="var(--line)" strokeWidth=".85" />
            <text x={L - 9} y={y(n)} dy=".32em" textAnchor="end">
              {n.toFixed(1)}
            </text>
          </g>
        ))}
        {[0, 200, 400, 600, 800, 1000, 1200, 1400].map((n) => (
          <g key={n}>
            <path d={'M' + x(n) + ' ' + B + 'v5'} stroke="currentColor" />
            <text x={x(n)} y={B + 18} textAnchor="middle">
              {n}
            </text>
          </g>
        ))}
        <path d={'M' + L + ' ' + T + 'V' + B + 'H' + R} fill="none" stroke="currentColor" />
        <g fontWeight="500" textAnchor="middle" fontSize={compact ? 12 : 14}>
          <text x={(R + L) / 2} y={H - 4}>
            {t('Molecular weight (Da)')}
          </text>
          <text transform={'translate(14,' + (T + B) / 2 + ') rotate(-90)'}>{t('Ligand efficiency')}</text>
        </g>
        {rows.map((p) => {
          const b = bucketOf(p)
          return (
            <path
              key={p.name}
              transform={
                'translate(' +
                x(p.mw) +
                ' ' +
                y(p.le!) +
                ') scale(' +
                (tip?.p === p ? 1.4 : compact ? 0.72 : 1) +
                ')'
              }
              fill={b.color}
              d={markers[b.key]}
              opacity={cls && cls !== b.key ? 0.13 : 0.88}
              stroke="white"
              strokeWidth="1.1"
              onPointerMove={(e) => setTip({ x: e.clientX, y: e.clientY, p })}
              onPointerLeave={() => setTip(null)}
              cursor="crosshair"
            />
          )
        })}
      </svg>
      <div className="compound-key" role="group" aria-label={t('Drug class')}>
        {Object.values(BUCKETS).map((b) => (
          <button
            key={b.key}
            onClick={() => setCls(cls === b.key ? null : b.key)}
            aria-pressed={cls === b.key}
            className={cls && cls !== b.key ? 'muted' : ''}
          >
            <svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden>
              <path fill={b.color} d={markers[b.key]} />
            </svg>
            {t(b.label)}
          </button>
        ))}
      </div>
      <p className="figure-note">
        {loc === 'id'
          ? 'Setiap titik mewakili satu senyawa. Area berarsir menunjukkan rentang 250–600 Da.'
          : 'Each point represents one compound. Shading marks the 250–600 Da range.'}{' '}
        <span>
          {rows.length} / {points.length} {loc === 'id' ? 'dengan data efisiensi.' : 'with efficiency data.'}
        </span>
      </p>
      {tip && (
        <ChartTooltip x={tip.x} y={tip.y}>
          <b style={{ textTransform: 'capitalize' }}>{tip.p.name.replaceAll('_', ' ')}</b>
          <div>
            {tip.p.mw} Da · LE {tip.p.le?.toFixed(3)}
          </div>
          {t(bucketOf(tip.p).label)}
        </ChartTooltip>
      )}
    </div>
  )
}
