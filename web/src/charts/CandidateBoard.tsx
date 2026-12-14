import { useState } from 'react'
import type { FieldPoint } from '../data/types'
import { bucketOf } from '../lib/buckets'
import { ChartTooltip } from '../components/ChartTooltip'
import { useT } from '../i18n'

export function CandidateBoard({ points }: { points: FieldPoint[] }) {
  const { t, loc } = useT()
  const [efficiency, setEfficiency] = useState(false)
  const [tip, setTip] = useState<{ x: number; y: number; p: FieldPoint } | null>(null)
  const sorted = [...points].sort((a, b) => (efficiency ? (b.le ?? -1) - (a.le ?? -1) : a.vina - b.vina))
  const max = Math.max(1e-8, ...sorted.map((p) => (efficiency ? (p.le ?? 0) : Math.abs(p.vina))))
  return (
    <section className="rank-board">
      <div className="section-title">
        <h2>{t('Candidate rankings')}</h2>
        <div className="metric-switch" role="group" aria-label={t('Sort candidates')}>
          <button aria-pressed={!efficiency} onClick={() => setEfficiency(false)}>
            {t('By binding')}
          </button>
          <button aria-pressed={efficiency} onClick={() => setEfficiency(true)}>
            {t('By efficiency')}
          </button>
        </div>
      </div>
      <p className="figure-note">
        {efficiency
          ? loc === 'id'
            ? 'Efisiensi ligan menyesuaikan skor dengan jumlah atom berat.'
            : 'Ligand efficiency adjusts the score for the number of heavy atoms.'
          : loc === 'id'
            ? 'Skor docking diurutkan dari yang terendah. Panjang batang menunjukkan besar skor absolut.'
            : 'Lower docking scores appear first. Bar length shows the absolute score.'}
      </p>
      <div className="rank-rows" tabIndex={0} aria-label={t('Candidate rankings')} role="region">
        <div className="rank-head">
          <span>#</span>
          <span>{t('Drug')}</span>
          <span>{t('Drug class')}</span>
          <span>{t('Drug-like')}</span>
          <span>{efficiency ? t('Ligand efficiency') : 'Vina (kcal/mol)'}</span>
        </div>
        {sorted.map((p, i) => {
          const b = bucketOf(p),
            v = efficiency ? p.le : p.vina
          return (
            <div
              key={p.name}
              onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, p })}
              onMouseLeave={() => setTip(null)}
            >
              <span>{i + 1}</span>
              <span>
                {p.name.replaceAll('_', ' ')}
                {p.name === 'sofosbuvir' ? ' (' + t('control') + ')' : ''}
              </span>
              <span>{t(b.label)}</span>
              <span>{t(p.dl ? 'yes' : 'no')}</span>
              <span>
                <i>
                  <b style={{ width: (100 * Math.abs(v ?? 0)) / max + '%', background: b.color }} />
                </i>
                {v === null ? '—' : v.toFixed(efficiency ? 3 : 2)}
              </span>
            </div>
          )
        })}
      </div>
      {tip && (
        <ChartTooltip x={tip.x} y={tip.y}>
          <b style={{ textTransform: 'capitalize' }}>{tip.p.name.replaceAll('_', ' ')}</b>
          <div>{t(bucketOf(tip.p).label)}</div>
          <div>
            Vina {tip.p.vina} kcal/mol · LE {tip.p.le ?? '—'}
          </div>
        </ChartTooltip>
      )}
    </section>
  )
}
