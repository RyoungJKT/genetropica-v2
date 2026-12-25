import { useValidation } from '../data/api'
import { MultiLineChart, type ChartLine } from '../components/MultiLineChart'
import { Ns5EnrichmentBenchmark } from '../components/Ns5EnrichmentBenchmark'
import { Ns5CurrentEvaluation } from '../components/Ns5CurrentEvaluation'
import { useT } from '../i18n'

const LABEL: Record<string, string> = {
  docking: 'Docking (Vina)',
  gnn: 'ML (RandomForest)',
  consensus: 'Consensus',
}
const COLOR: Record<string, string> = { docking: '#1859ad', gnn: '#00867f', consensus: '#c75925' }

// Russell's reflection on auditing the NS5 benchmark, verbatim.
const REFLECTION = [
  'Auditing my initial results changed how I judge computational evidence. Earlier runs contained flaws in both the docking setup, where the search box sat off the NS5 catalytic site, and the comparison sets, where easy or missing decoys distorted performance. As a result, the earlier scores could not support the biological conclusions I had attached to them.',
  'To address these findings, I rebuilt the benchmark around the 4V0R chain A catalytic site with its magnesium ion retained and added checks that stop the workflow when the intended binding site is not properly represented. I also required complete, balanced decoy matching across all eight NS5 inhibitors (10 property-matched decoys each) and reported a 95% confidence interval alongside the ROC-AUC.',
  'The corrected run produced a ROC-AUC of 0.49 (95% CI 0.31 to 0.68), with none of the eight inhibitors ranking in the top 10% (0x enrichment). Docking alone did not separate the known inhibitors from property-matched decoys in this evaluation, though with such a small active set the uncertainty remains wide. Until enrichment is demonstrated on a stronger benchmark, docking rankings from this workflow should be treated as exploratory rather than validated predictions. I learned that correcting an experiment makes its conclusions more defensible even when the result is null.',
  'This experience shifted my attention toward the assumptions behind each output: which chemical species I was testing, whether the receptor setup represented the intended question, and whether the benchmark supported the interpretation. My next priorities are expanding the evaluation set and auditing whether the machine-learning training data match the intended biological target before re-evaluating the ML and consensus models.',
]

export default function Validation() {
  const { t } = useT()
  const v = useValidation()
  const data = v.data
  const rocLines: ChartLine[] = data
    ? [
        ...(['docking', 'gnn', 'consensus'] as const)
          .filter((k) => data.roc[k]?.length)
          .map((k) => ({ label: t(LABEL[k]), color: COLOR[k], pts: data.roc[k] })),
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
    : []

  return (
    <div className="wrap validation-page">
      <h1>{t('Methodology Validation')}</h1>
      <p className="lede">
        {t(
          'This page documents the evaluation of GeneTropica’s screening workflow, the methodological issues identified during an audit, and the subsequent corrections. The current evaluation appears first. Earlier evaluations are retained below with explanations of why they were withdrawn.',
        )}
      </p>

      <Ns5CurrentEvaluation />
      <section className="reflection">
        <div>
          <h3 style={{ fontSize: 26, fontWeight: 400 }}>{t('What I learned from auditing the results')}</h3>
          <div className="eyebrow" style={{ marginTop: 8 }}>
            {t('Research reflection by Russell Young')}
          </div>
        </div>
        <div>
          {REFLECTION.map((para) => (
            <p
              key={para}
              style={{
                color: 'var(--ink-soft)',
                maxWidth: 780,
                lineHeight: 1.65,
                margin: '14px 0 0',
                fontSize: 15,
              }}
            >
              {t(para)}
            </p>
          ))}
        </div>
      </section>

      <details className="archive">
        <summary>{t('Earlier evaluations')}</summary>
        <Ns5EnrichmentBenchmark />
        <div className="plate-pair">
          {data && rocLines.length > 0 && (
            <div style={{ marginTop: 30 }}>
              <div className="eyebrow" style={{ color: 'var(--ink-faint)' }}>
                {t('Superseded')}
              </div>
              <h3 style={{ fontSize: 22, marginTop: 6 }}>{t('ROC curve, initial small-decoy test (inflated)')}</h3>
              <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '4px 0 12px', maxWidth: 760 }}>
                {t('Against')} {String(data.metadata.n_actives ?? 8)} {t('actives and')}{' '}
                {String(data.metadata.n_decoys ?? 78)}{' '}
                {t(
                  'decoys. Curves hugging the top-left look excellent, but with so few easy decoys this overstates real performance. The diagonal is random.',
                )}
              </p>
              <MultiLineChart
                lines={rocLines}
                xLabel={t('false positive rate')}
                yLabel={t('true positive rate')}
                yMin={0}
              />
            </div>
          )}

          {data && (
            <div style={{ marginTop: 30 }}>
              <div className="eyebrow" style={{ color: 'var(--ink-faint)' }}>
                {t('Superseded')}
              </div>
              <h3 style={{ fontSize: 22, marginTop: 6 }}>{t('Enrichment factors (same initial test)')}</h3>
              <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '4px 0 12px', maxWidth: 760 }}>
                {t(
                  'How many more actives appear in the top X% than by chance, from the same small-decoy test, so these values are inflated too.',
                )}
              </p>
              <div
                style={{
                  border: '1px solid var(--line)',
                  borderRadius: 2,
                  overflow: 'hidden',
                  maxWidth: 520,
                  background: 'var(--paper)',
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr>
                      {['Method', 'Top 1%', 'Top 5%', 'Top 10%'].map((h, i) => (
                        <th
                          key={h}
                          style={{
                            textAlign: i === 0 ? 'left' : 'right',
                            padding: '9px 14px',
                            fontFamily: 'var(--mono)',
                            fontSize: 10,
                            letterSpacing: '.06em',
                            textTransform: 'uppercase',
                            color: 'var(--ink-faint)',
                            borderBottom: '1px solid var(--line)',
                          }}
                        >
                          {t(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(data.ef).map(([k, e]) => (
                      <tr key={k} style={{ borderBottom: '1px solid var(--line)' }}>
                        <td style={{ padding: '9px 14px' }}>{t(LABEL[k] ?? k)}</td>
                        <td style={{ padding: '9px 14px', textAlign: 'right', fontFamily: 'var(--mono)' }}>
                          {e.ef_1pct}x
                        </td>
                        <td style={{ padding: '9px 14px', textAlign: 'right', fontFamily: 'var(--mono)' }}>
                          {e.ef_5pct}x
                        </td>
                        <td style={{ padding: '9px 14px', textAlign: 'right', fontFamily: 'var(--mono)' }}>
                          {e.ef_10pct}x
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!data && (
            <p className="mono" style={{ marginTop: 20 }}>
              {t('Loading validation data...')}
            </p>
          )}
        </div>
      </details>
    </div>
  )
}
