import { useTargets } from '../data/api'
import type { Target } from '../data/types'
import { useT } from '../i18n'
import { shortName, targetGroups } from '../lib/targets'
import { Ns5DockingNote } from './Ns5DockingNote'

export function TargetNote({ id }: { id: string }) {
  const { loc } = useT()
  if (id === 'DENV_NS5') return <Ns5DockingNote />
  if (id !== 'LEPTO_LipL32') return null
  return (
    <p className="data-note" role="note">
      <strong>{loc === 'id' ? 'Periksa identitas struktur. ' : 'Structure discrepancy. '}</strong>
      {loc === 'id' ? 'Data studi mencantumkan LipL32, sementara ' : 'The study labels this target LipL32. '}
      <a href="https://www.rcsb.org/structure/3FRH" target="_blank" rel="noopener">
        PDB 3FRH
      </a>
      {loc === 'id'
        ? ' mencantumkan RmtB. Hasil ini tidak dapat dikaitkan dengan LipL32.'
        : ' identifies RmtB. These results cannot be attributed to LipL32.'}
    </p>
  )
}

const structureImage = (pdb: string, thumbnail = false) =>
  import.meta.env.BASE_URL + (thumbnail ? 'figures/thumbs/' : 'figures/') + pdb.toLowerCase() + '.webp'

function ReviewMark() {
  return (
    <svg
      className="target-review"
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 34H9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14l8 8v5M22 4v9h9M13 16h7m-7 5h5m-5 5h3" />
      <circle cx="28" cy="28" r="8.5" />
      <path d="M28 23.5v5M28 32h.01" strokeWidth="2.2" />
    </svg>
  )
}

export function TargetSelector({
  value,
  onSelect,
  available,
}: {
  value: string
  onSelect: (id: string) => void
  available?: string[]
}) {
  const { t } = useT()
  const { data } = useTargets()
  return (
    <>
      <div className="target-selector" role="group" aria-label={t('Protein targets')}>
        {targetGroups.map(({ disease, ids }) => {
          const shown = ids.filter((id) => !available || available.includes(id))
          if (!shown.length) return null
          return (
            <div
              key={disease}
              className="target-group"
              role="group"
              aria-label={t(disease)}
              style={{ flexGrow: shown.length, gridColumn: 'span ' + shown.length }}
            >
              <div className="target-disease" aria-hidden="true">
                {t(disease)}
              </div>
              <div className="target-choices">
                {shown.map((id) => {
                  const target = data?.find((a) => a.target_id === id)
                  const review = id === 'LEPTO_LipL32'
                  const detail = review ? t('Under review') : target ? 'PDB ' + target.pdb_id : '…'
                  return (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={id === value}
                      onClick={() => onSelect(id)}
                      title={review ? t('Structure under review') : target?.name}
                      aria-label={[t(disease), target?.name || shortName[id], detail].join(', ')}
                    >
                      <span className="target-figure" aria-hidden="true">
                        {review ? (
                          <ReviewMark />
                        ) : (
                          target && (
                            <img
                              width="54"
                              height="45"
                              src={structureImage(target.pdb_id, true)}
                              alt=""
                              fetchPriority="low"
                            />
                          )
                        )}
                      </span>
                      <span className="target-name">
                        <b>
                          {shortName[id]}
                          {review && <sup>*</sup>}
                        </b>
                        <small>{detail}</small>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <TargetNote id={value} />
    </>
  )
}
export function Structure({ target }: { target: Target }) {
  const { t } = useT()
  if (target.pdb_id === '3FRH') return <div className="unverified">{t('Structure under review')}</div>
  return (
    <img
      width="540"
      height="450"
      className="structure"
      fetchPriority="high"
      alt={target.name + ' · PDB ' + target.pdb_id}
      src={structureImage(target.pdb_id)}
    />
  )
}
