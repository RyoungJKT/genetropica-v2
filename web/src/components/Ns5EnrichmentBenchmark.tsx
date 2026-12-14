import { useNs5Enrichment } from '../data/api'
import { MultiLineChart, type ChartLine } from './MultiLineChart'
import { useT } from '../i18n'

// Grey, not the site green: this run is superseded by Ns5CurrentEvaluation.
const GREY = '#8a8a85'

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

export function Ns5EnrichmentBenchmark() {
  const { t } = useT()
  const q = useNs5Enrichment()
  const d = q.data
  if (!d) return null

  const rocLines: ChartLine[] = [
    { label: `${t('Docking (Vina), AUC')} ${d.auc}`, color: GREY, pts: d.roc },
    {
      label: t('Random'),
      color: '#6c7784',
      reference: true,
      pts: [
        [0, 0],
        [1, 1],
      ] as [number, number][],
    },
  ]

  return (
    <section className="evaluation">
      <div>
        <div className="eyebrow" style={{ color: 'var(--ink-faint)' }}>
          {t('Superseded benchmark')}
        </div>
        <h3 style={{ fontSize: 26, fontWeight: 400, marginTop: 8 }}>
          {t('Property-matched decoy benchmark (DUD-E-style)')}
        </h3>
        <p style={{ color: 'var(--ink-soft)', maxWidth: 780, lineHeight: 1.65, margin: '12px 0 0', fontSize: 15 }}>
          {t(
            'The search box for this run sat off the catalytic site, and two of the eight inhibitors had no matched decoys. Kept for reference.',
          )}
        </p>

        <dl className="comparison-stat">
          <Chip label={t('ROC-AUC')} value={String(d.auc)} />
          <Chip label={t('EF top 1%')} value={`${d.ef['1pct']}x`} />
          <Chip label={t('Actives')} value={String(d.n_actives)} />
          <Chip label={t('Decoys')} value={String(d.n_decoys)} />
          <Chip label={t('Exhaustiveness')} value={String(d.exhaustiveness)} />
        </dl>
      </div>
      <div>
        <MultiLineChart
          lines={rocLines}
          xLabel={t('false positive rate')}
          yLabel={t('true positive rate')}
          yMin={0}
        />
      </div>

      <p className="figure-note">
        {t(
          'NS5-only: it is the single target with protein-specific known actives. The other five have only whole-virus phenotypic data, which cannot anchor a docking enrichment test. Receptor',
        )}{' '}
        {d.receptor}
        {t(', same grid box as the original screen, AutoDock Vina on CPU.')}
      </p>
    </section>
  )
}
