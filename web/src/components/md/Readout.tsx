import { useMemo } from 'react'
import { useT } from '../../i18n'
import type { MdTraj } from '../../lib/mdTraj'

const observations: Record<string, string> = {
  celecoxib:
    'Celecoxib first touches NS5 at 2.75 ns. Every later snapshot shows contact, even as the molecule turns.',
  methotrexate:
    'Methotrexate first touches NS5 at 14.25 ns. After a few brief separations, it stays in contact while changing position.',
  dasabuvir:
    'Dasabuvir first touches NS5 at 28.50 ns. It moves away and returns several times, with no stable pose over the run.',
}

export function Readout({ data, frame, seek }: { data: MdTraj; frame: number; seek: (i: number) => void }) {
  const { t } = useT()
  const first = data.n_contacts.findIndex((n) => n > 0)
  const last = data.frames - 1
  const high = Math.ceil(Math.max(...data.min_dist) / 10) * 10
  const path = useMemo(
    () =>
      data.min_dist.map((d, i) => (i ? 'L' : 'M') + i + ' ' + (74 - (70 * d) / high).toFixed(2)).join(' '),
    [data, high],
  )
  const d = data.min_dist[frame]
  const time = (frame * data.dt_ns).toFixed(2) + ' ns'
  return (
    <aside className="md-readout" aria-label={t('Simulation data')}>
      <header>
        <h2>{t('Simulation data')}</h2>
        <span>
          {t('Frame')} {String(frame + 1).padStart(3, '0')} / {data.frames}
        </span>
      </header>
      <div className="md-measure">
        <span>{t('Minimum distance')}</span>
        <strong>{d.toFixed(2)} Å</strong>
      </div>
      <div className="md-signal">
        <svg viewBox={'0 0 ' + last + ' 78'} preserveAspectRatio="none" aria-hidden="true">
          {[4, 39, 74].map((y) => (
            <line
              key={y}
              x1={0}
              y1={y}
              x2={last}
              y2={y}
              stroke="var(--line)"
              strokeWidth=".85"
              strokeDasharray={y === 74 ? '' : '3 3'}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={path + ' V74 H0 Z'} fill="var(--run)" opacity=".085" />
          <path
            d={path}
            stroke="var(--run)"
            fill="none"
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
          <line x1={frame} x2={frame} y1={1} y2={74} stroke="var(--ink)" vectorEffect="non-scaling-stroke" />
        </svg>
        <span
          className="md-dot"
          style={{ left: (frame * 100) / last + '%', top: ((74 - (70 * d) / high) * 100) / 78 + '%' }}
        />
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={frame}
          onChange={(e) => seek(+e.target.value)}
          aria-label={t('Seek on the distance graph')}
          aria-valuetext={time + ' · ' + d.toFixed(2) + ' Å'}
        />
        <span className="md-high">{high} Å</span>
        <span className="md-zero">0</span>
      </div>
      <div className="md-xaxis" aria-hidden="true">
        <span>0</span>
        <span>25</span>
        <span>50 ns</span>
      </div>
      <dl>
        <div>
          <dt>{t('Atom pairs within 4.5 Å')}</dt>
          <dd>{data.n_contacts[frame]}</dd>
        </div>
        <div>
          <dt>{t('Hydrogen bonds')}</dt>
          <dd>{data.hbonds[frame].length}</dd>
        </div>
      </dl>
      {first >= 0 && (
        <button className="md-jump" type="button" onClick={() => seek(first)}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7.5" />
            <path d="M8.5 6.5 13 10l-4.5 3.5z" stroke="none" fill="currentColor" />
          </svg>
          {t('Jump to first contact')} <span>{(first * data.dt_ns).toFixed(2)} ns</span>
        </button>
      )}
      <p className="md-observation">{t(observations[data.drug])}</p>
      <h3>{t('Simulation design')}</h3>
      <p>
        {t(
          'Each drug starts in water, 21–39 Å from dengue NS5. One 50 ns run per drug shows how contact changes over time. It cannot establish binding strength or clinical benefit.',
        )}
      </p>
    </aside>
  )
}
