import { Link } from 'react-router-dom'
import { useTargets } from '../data/api'
import { useT } from '../i18n'
import { Structure, TargetNote } from './Targets'
import { order } from '../lib/targets'
import { Icon } from './Journal'

const ROLES: Record<string, string> = {
  DENV_NS5: 'Catalyzes viral RNA synthesis; inhibiting its active site blocks genome replication.',
  DENV_NS3: 'Bifunctional protease–helicase required for viral polyprotein processing and RNA unwinding.',
  DENV_E: 'Mediates host-cell attachment and pH-dependent membrane fusion during viral entry.',
  CHIKV_nsP2: 'Cleaves the viral non-structural polyprotein into mature functional subunits.',
  CHIKV_nsP1: "Catalyzes 5'-RNA capping to stabilize viral transcripts and enable host translation.",
  LEPTO_LipL32:
    'Major outer-membrane lipoprotein of pathogenic Leptospira spp., evaluated here as a candidate surface target.',
}

const diseases = [
  [
    'Dengue',
    'A mosquito-borne viral disease endemic in Indonesia.',
    'Infeksi virus yang ditularkan nyamuk dan endemik di Indonesia.',
  ],
  [
    'Chikungunya',
    'A mosquito-borne viral disease that can cause persistent joint pain.',
    'Infeksi virus yang ditularkan nyamuk dan dapat menyebabkan nyeri sendi berkepanjangan.',
  ],
  [
    'Leptospirosis',
    'A bacterial disease associated with exposure to contaminated water and flooding.',
    'Infeksi bakteri yang terkait dengan paparan air tercemar dan banjir.',
  ],
]

export function TargetCards() {
  const { t, loc } = useT()
  const { data, isError, refetch } = useTargets()
  if (isError)
    return (
      <p>
        {t('Could not load the data.')}{' '}
        <button className="text-link" onClick={() => void refetch()}>
          {t('Retry')}
        </button>
      </p>
    )
  if (!data) return <p>{t('Loading...')}</p>
  return (
    <div className="atlas">
      {diseases.map(([d, en, id]) => (
        <section key={d}>
          <div>
            <h2>{t(d)}</h2>
            <p>{loc === 'id' ? id : en}</p>
          </div>
          <div>
            {data
              .filter((a) => a.disease === d)
              .sort((a, b) => order.indexOf(a.target_id) - order.indexOf(b.target_id))
              .map((target) => (
                <div className="atlas-entry" key={target.target_id}>
                  <Structure target={target} />
                  <div>
                    <h3>
                      <Link to={'/explore?target=' + target.target_id}>
                        {target.name} <Icon name="next" />
                      </Link>
                    </h3>
                    <p>{t(ROLES[target.target_id])}</p>
                    <a href={'https://www.rcsb.org/structure/' + target.pdb_id} target="_blank" rel="noopener">
                      PDB {target.pdb_id} <Icon name="out" size={12} />
                    </a>
                    {target.target_id === 'DENV_NS5' && (
                      <small>{t('Benchmark: ROC-AUC 0.49 (no enrichment over random)')}</small>
                    )}
                    {target.pdb_id === '3FRH' && <TargetNote id={target.target_id} />}
                  </div>
                </div>
              ))}
          </div>
        </section>
      ))}
      <p className="figure-note">
        {loc === 'id'
          ? 'Ilustrasi pita menunjukkan rantai A dari entri PDB terkait. Skala gambar berbeda.'
          : 'Ribbon diagrams show chain A from each linked PDB entry. Structures are drawn at different scales.'}
      </p>
    </div>
  )
}
