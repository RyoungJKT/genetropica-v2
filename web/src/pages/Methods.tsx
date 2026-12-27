import type { ReactNode } from 'react'
import { StudyDiagram } from '../components/StudyDiagram'
import md from '../../public/data/md.json'
import { TargetNote } from '../components/Targets'
import { useMethods } from '../data/api'
import { useT } from '../i18n'

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="method-block">
      <h2>{title}</h2>
      {children}
    </div>
  )
}

const th: React.CSSProperties = { textAlign: 'left' }
const td: React.CSSProperties = { color: 'var(--ink-soft)' }

const PARAMS = [
  ['Docking engine', 'AutoDock Vina 1.2.7'],
  ['Ligand preparation', 'Open Babel 3.1 + RDKit ETKDG conformers'],
  ['Search box', '25 x 25 x 25 Angstrom'],
  ['Exhaustiveness', '8'],
  ['Poses per run', '3 (energy range 3 kcal/mol)'],
  ['ML model', 'scikit-learn RandomForest'],
  ['ML features', '2048-bit Morgan fingerprint + normalised Vina score'],
  ['ML training data', '166 compounds from ChEMBL (RdRp activity)'],
  ['ML cross-validated AUC', '0.875 +/- 0.094'],
  ['ML nature', 'Target-agnostic ligand prior (same score for every target)'],
]
const SOURCES = [
  ['PubChem', 'Drug structures (canonical SMILES, resolved by name)'],
  ['ChEMBL', 'Activity data for the machine-learning prior'],
  ['RCSB PDB', 'The six protein target structures'],
  ['ConSurf', 'Per-residue evolutionary conservation'],
  ['NCBI E-utilities / PubMed', 'Published dengue papers, title-matched then read'],
]
const COMPUTE = [
  ['Molecular dynamics (GROMACS, 50 ns)', 'NVIDIA H100 GPU, on Google Colab'],
  ['Docking, machine learning, conservation', 'CPU, on Google Colab'],
]

export default function Methods() {
  const { t } = useT()
  const m = useMethods()
  return (
    <div className="wrap methods-page">
      <h1>{t('Methods')}</h1>
      <div className="methods-head">
        <p className="lede">
          {t(
            'GeneTropica screened 100 compounds against six protein targets. AutoDock Vina produced scores for 99 compounds across all six targets, yielding 594 docking results. It could not score auranofin because the compound contains gold. The results were rescored with a machine-learning prior and filtered for drug-likeness.',
          )}
        </p>
        <StudyDiagram trace={md.series.dasabuvir.mindist} />
      </div>

      <Block title={t('Pipeline parameters')}>
        <div className="table-wrap">
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {PARAMS.map(([k, v]) => (
                <tr key={k}>
                  <td className="field-name">{t(k)}</td>
                  <td style={{ ...td, color: 'var(--ink)' }}>{t(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>

      <Block title={t('Per-target docking grid')}>
        <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '0 0 12px', maxWidth: 760 }}>
          {t(
            'The 25 Angstrom cubic box encloses the search region at each grid centre below. The dengue NS5 centre is superseded: it does not sit on the catalytic site.',
          )}
        </p>
        {m.data && (
          <div className="table-wrap">
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
              <thead>
                <tr>
                  {['Target', 'Grid centre (x, y, z) Å', 'Box (Å)', 'Exhaustiveness', 'Modes'].map((h, i) => (
                    <th key={h} style={{ ...th, textAlign: i === 0 ? 'left' : 'right' }}>
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {m.data.docking.map((d) => (
                  <tr key={d.target_id}>
                    <td style={td}>{d.name}</td>
                    <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 12 }}>
                      ({d.center.join(', ')})
                    </td>
                    <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)' }}>{d.box}</td>
                    <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)' }}>{d.exhaustiveness}</td>
                    <td style={{ ...td, textAlign: 'right', fontFamily: 'var(--mono)' }}>{d.modes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Block>

      <div className="plate-pair">
        <Block title={t('Data sources')}>
          <div className="table-wrap">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {SOURCES.map(([k, v]) => (
                  <tr key={k}>
                    <td className="field-name">{k}</td>
                    <td style={td}>{t(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Block>

        <Block title={t('Compute environment')}>
          <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '0 0 12px', maxWidth: 760 }}>
            {t(
              'Every figure on this dashboard is a computed result, not a placeholder. The runs were executed on Google Colab: the heavy molecular dynamics on an NVIDIA H100 GPU, and the docking and analysis on CPUs.',
            )}
          </p>
          <div className="table-wrap">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {COMPUTE.map(([k, v]) => (
                  <tr key={k}>
                    <td className="field-name">{t(k)}</td>
                    <td style={td}>{t(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Block>
      </div>
      <Block title={t('Documented limitations')}>
        <TargetNote id="LEPTO_LipL32" />
        <ul style={{ fontSize: 14.5, color: 'var(--ink-soft)', lineHeight: 1.7, maxWidth: 760, paddingLeft: 20 }}>
          <li>
            {t(
              'Docking did not separate known NS5 inhibitors from matched decoys (AUC 0.49, 95% CI 0.31 to 0.68).',
            )}
          </li>
          <li>{t('The machine-learning score is a target-agnostic prior, not a per-target prediction.')}</li>
          <li>
            {t('Only dengue NS5 was retrospectively validated; the other five targets have no equivalent test.')}
          </li>
          <li>
            {t(
              'The molecular dynamics are short unbiased association runs (the ligand was not started in the docked pose), reporting whether a drug binds, not binding free energy. No MM-PBSA.',
            )}
          </li>
          <li>
            {t(
              'Dengue papers were found by title match and their abstracts read; the full texts were not. They cover dengue only, so the chikungunya and leptospirosis targets have none, and they describe published work rather than supporting this screen.',
            )}
          </li>
          <li>{t('Sofosbuvir is included as a known-active positive control, not a discovery.')}</li>
        </ul>
      </Block>
    </div>
  )
}
