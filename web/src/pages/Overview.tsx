import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSummary, useTargets, useField } from '../data/api'
import { StatStrip } from '../components/StatStrip'
import { CandidateBoard } from '../charts/CandidateBoard'
import { CompoundPlot } from '../charts/CompoundPlot'
import { useT } from '../i18n'
import { Icon } from '../components/Journal'
import { TargetSelector, Structure } from '../components/Targets'
import { initialTarget } from '../lib/targets'

export default function Overview() {
  const { t, loc } = useT()
  const { data: summary } = useSummary()
  const { data: targets } = useTargets()
  const field = useField()
  const [sel, setSel] = useState(initialTarget)
  const points = field.data?.[sel] ?? []
  const target = targets?.find((d) => d.target_id === sel)
  return (
    <div className="wrap dashboard-overview">
      <div className="overview-title">
        <div>
          <h1>{t('Screening overview')}</h1>
          <p>
            {loc === 'id'
              ? 'Pilih target untuk meninjau hasil komputasi.'
              : 'Select a protein target to review the computational results.'}
          </p>
        </div>
        {summary && (
          <StatStrip
            items={[
              { num: summary.drugs, label: t('Compounds screened') },
              { num: summary.targets, label: t('Protein targets') },
              { num: summary.diseases, label: t('Diseases') },
              { num: summary.docking_runs, label: t('Docking runs') },
            ]}
          />
        )}
      </div>
      <TargetSelector value={sel} onSelect={setSel} />
      {field.isError ? (
        <p>
          {t('Could not load the data.')}{' '}
          <button className="text-link" onClick={() => void field.refetch()}>
            {t('Retry')}
          </button>
        </p>
      ) : !target || !points.length ? (
        <p>{t('Loading candidates...')}</p>
      ) : (
        <>
          <div className="overview-plates">
            <figure>
              <figcaption>
                <span className="fignum">A</span>
                {t('Ligand efficiency by molecular weight')}
              </figcaption>
              <CompoundPlot key={sel} points={points} />
            </figure>
            <figure className="structure-plate">
              <figcaption>
                <span className="fignum">B</span>
                {t('Target structure')}
              </figcaption>
              <Structure target={target} />
              <div className="structure-details">
                <h2>{target.name}</h2>
                <div>
                  {t(target.disease)} ·{' '}
                  <a href={'https://www.rcsb.org/structure/' + target.pdb_id} target="_blank" rel="noopener">
                    PDB {target.pdb_id} <Icon name="out" size={13} />
                  </a>
                </div>
                <Link className="text-link" to={'/binding?target=' + sel}>
                  <Icon name="model" />
                  {t('3D Binding Viewer')}
                  <Icon name="next" />
                </Link>
              </div>
            </figure>
          </div>
          <CandidateBoard key={sel} points={points} />
          <div className="related-links">
            <Link className="text-link" to={'/explore?target=' + sel}>
              {t('Drug Explorer')}
              <Icon name="next" />
            </Link>
            <Link className="text-link" to="/methods">
              {t('Methods')}
              <Icon name="next" />
            </Link>
            <Link className="text-link" to="/validation">
              {t('Validation')}
              <Icon name="next" />
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
