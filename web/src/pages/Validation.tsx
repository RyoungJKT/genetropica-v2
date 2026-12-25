import { Ns5CurrentEvaluation } from '../components/Ns5CurrentEvaluation'
import { useT } from '../i18n'

// Russell's reflection on auditing the NS5 benchmark, verbatim.
const REFLECTION = [
  'Auditing my initial results changed how I judge computational evidence. Earlier runs contained flaws in both the docking setup, where the search box sat off the NS5 catalytic site, and the comparison sets, where easy or missing decoys distorted performance. As a result, the earlier scores could not support the biological conclusions I had attached to them.',
  'To address these findings, I rebuilt the benchmark around the 4V0R chain A catalytic site with its magnesium ion retained and added checks that stop the workflow when the intended binding site is not properly represented. I also required complete, balanced decoy matching across all eight NS5 inhibitors (10 property-matched decoys each) and reported a 95% confidence interval alongside the ROC-AUC.',
  'The corrected run produced a ROC-AUC of 0.49 (95% CI 0.31 to 0.68), with none of the eight inhibitors ranking in the top 10% (0x enrichment). Docking alone did not separate the known inhibitors from property-matched decoys in this evaluation, though with such a small active set the uncertainty remains wide. Until enrichment is demonstrated on a stronger benchmark, docking rankings from this workflow should be treated as exploratory rather than validated predictions. I learned that correcting an experiment makes its conclusions more defensible even when the result is null.',
  'This experience shifted my attention toward the assumptions behind each output: which chemical species I was testing, whether the receptor setup represented the intended question, and whether the benchmark supported the interpretation. My next priorities are expanding the evaluation set and auditing whether the machine-learning training data match the intended biological target before re-evaluating the ML and consensus models.',
]

export default function Validation() {
  const { t } = useT()
  return (
    <div className="wrap validation-page">
      <h1>{t('Methodology Validation')}</h1>
      <p className="lede">
        {t(
          'This page documents the evaluation of GeneTropica’s screening workflow, the methodological issues identified during an audit, and the subsequent corrections.',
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
    </div>
  )
}
