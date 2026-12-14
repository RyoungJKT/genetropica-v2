import { useEffect, useRef, useState } from 'react'
import { scaleLinear } from '@visx/scale'
import { ChartTooltip } from './ChartTooltip'
import { useT } from '../i18n'

export interface ChartLine {
  label: string
  color: string
  pts: [number, number][]
  reference?: boolean
}
interface Props {
  lines: ChartLine[]
  xLabel: string
  yLabel: string
  yMin?: number
  // Unit interval along the x axis, shared by the time charts without
  // rebuilding their paths (or the rest of the dashboard) on each tick.
  progressVar?: string
}

const fmt = (v: number) => Number(v.toFixed(3)).toString()

export function MultiLineChart({ lines, xLabel, yLabel, yMin, progressVar }: Props) {
  const { t } = useT()
  const el = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(550)
  const [hover, setHover] = useState<{ cx: number; cy: number; dataX: number } | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => {
      if (e.contentRect.width) setWidth(Math.round(e.contentRect.width))
    })
    if (el.current) observer.observe(el.current)
    return () => observer.disconnect()
  }, [])
  const all = lines.flatMap((l) => l.pts)
  if (!all.length) return <div className="mono">{t('No data.')}</div>
  const W = Math.max(width, 285),
    H = Math.min(350, Math.max(242, W * 0.46))
  const L = W < 420 ? 48 : 57,
    B = 46,
    T = 12
  const iw = W - L - 17,
    ih = H - T - B
  const xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1])
  const x = scaleLinear({ domain: [Math.min(...xs), Math.max(...xs)], range: [0, iw] })
  const y = scaleLinear({ domain: [yMin ?? Math.min(...ys), Math.max(...ys)], range: [ih, 0], nice: true })
  const path = (a: ChartLine) =>
    a.pts.map(([px, py], i) => (i ? 'L' : 'M') + x(px).toFixed(2) + ' ' + y(py).toFixed(2)).join(' ')
  const items = hover
    ? lines
        .filter(
          (l) =>
            l.pts.length &&
            !l.reference &&
            hover.dataX >= l.pts[0][0] &&
            hover.dataX <= l.pts[l.pts.length - 1][0],
        )
        .map((l) => {
          const best = l.pts.reduce((a, p) =>
            Math.abs(p[0] - hover.dataX) < Math.abs(a[0] - hover.dataX) ? p : a,
          )
          return { ...l, px: x(best[0]), py: y(best[1]), val: best[1], dataX: best[0] }
        })
    : []
  return (
    <div className="plot" ref={el}>
      <svg
        viewBox={'0 0 ' + W + ' ' + H}
        width="100%"
        role="img"
        aria-label={yLabel + ' / ' + xLabel + ' · ' + lines.map((l) => l.label).join(', ')}
        fontFamily="var(--sans)"
        fontSize="12"
        fill="var(--ink-soft)"
      >
        <g transform={'translate(' + L + ',' + T + ')'}>
          {y.ticks(5).map((v) => (
            <g key={v}>
              <line x1="-4" y1={y(v)} x2={iw} y2={y(v)} stroke="var(--line)" strokeWidth=".75" />
              <text x="-8" y={y(v)} textAnchor="end" dy=".32em">
                {fmt(v)}
              </text>
            </g>
          ))}
          {x.ticks(iw < 340 ? 4 : 7).map((v) => (
            <g key={v}>
              <line x1={x(v)} y1={ih} x2={x(v)} y2={ih + 4} stroke="var(--ink-soft)" />
              <text x={x(v)} y={ih + 18} textAnchor="middle">
                {fmt(v)}
              </text>
            </g>
          ))}
          <path d={'M0 0V' + ih + 'H' + iw} fill="none" stroke="var(--ink-soft)" />
          {lines.map(
            (l) =>
              l.pts.length > 0 && (
                <path
                  key={l.label}
                  d={path(l)}
                  fill="none"
                  stroke={l.color}
                  strokeWidth={l.reference ? 1.3 : 1.85}
                  strokeDasharray={l.reference ? '5 4' : undefined}
                  strokeLinejoin="round"
                />
              ),
          )}
          {progressVar && (
            <line
              style={{ transform: 'translateX(calc(' + iw + 'px * var(' + progressVar + ', 0)))' }}
              y1={0}
              y2={ih}
              stroke="var(--ink)"
              opacity=".65"
            />
          )}
          {items.length > 0 && (
            <>
              <line
                x1={items[0].px}
                x2={items[0].px}
                y1={0}
                y2={ih}
                stroke="var(--ink-faint)"
                strokeDasharray="3 3"
              />
              {items.map((it) => (
                <circle key={it.label} cx={it.px} cy={it.py} r="4" fill={it.color} stroke="white" />
              ))}
            </>
          )}
          <rect
            width={iw}
            height={ih}
            fill="transparent"
            cursor="crosshair"
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              setHover({
                cx: e.clientX,
                cy: e.clientY,
                dataX: x.invert(((e.clientX - r.left) * iw) / r.width),
              })
            }}
            onPointerLeave={() => setHover(null)}
          />
        </g>
        <g fontSize="13" textAnchor="middle" fontWeight="500" fill="var(--ink)">
          <text x={L + iw / 2} y={H - 4}>
            {xLabel}
          </text>
          <text transform={'translate(14,' + (T + ih / 2) + ') rotate(-90)'}>{yLabel}</text>
        </g>
      </svg>
      <div className="plot-key">
        {lines.map((l) => (
          <span key={l.label}>
            <i style={{ borderColor: l.color, borderTopStyle: l.reference ? 'dashed' : 'solid' }} />
            {l.label}
            {l.pts.length ? '' : ' ' + t('(no stable pose)')}
          </span>
        ))}
      </div>
      {hover && items.length > 0 && (
        <ChartTooltip x={hover.cx} y={hover.cy}>
          <b>
            {xLabel} · {fmt(items[0].dataX)}
          </b>
          {items.map((i) => (
            <div key={i.label}>
              {i.label} · {fmt(i.val)}
            </div>
          ))}
        </ChartTooltip>
      )}
    </div>
  )
}
