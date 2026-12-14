import type { ReactNode, CSSProperties } from 'react'
import { useRef } from 'react'
import { MdAnimator } from '../components/md/MdAnimator'
import { useMd } from '../data/api'
import { MultiLineChart, type ChartLine } from '../components/MultiLineChart'
import type { MdSeries, Md } from '../data/types'
import { useT } from '../i18n'
import '../styles/dynamics.css'

const DRUGS = ['celecoxib', 'methotrexate', 'dasabuvir'] as const
const COLOR: Record<string, string> = { celecoxib: '#1859ad', methotrexate: '#00867f', dasabuvir: '#c75925' }
const LABEL: Record<string, string> = {
  celecoxib: 'Celecoxib',
  methotrexate: 'Methotrexate',
  dasabuvir: 'Dasabuvir',
}
const tdR: CSSProperties = {
  padding: '9px 14px',
  textAlign: 'right',
  fontFamily: 'var(--mono)',
  fontSize: 12,
  color: 'var(--ink-soft)',
  whiteSpace: 'nowrap',
}

function ChartBlock({ title, caption, children }: { title: string; caption: string; children: ReactNode }) {
  return (
    <div className="chart-panel">
      <h3>{title}</h3>
      <p
        style={{
          fontSize: 13.5,
          color: 'var(--ink-soft)',
          lineHeight: 1.55,
          margin: '4px 0 12px',
          maxWidth: 760,
        }}
      >
        {caption}
      </p>
      {children}
    </div>
  )
}

function TopContacts({ md }: { md: Md }) {
  const { t } = useT()
  return (
    <div className="chapter contact-frequency">
      <h3 style={{ fontSize: 22 }}>{t('Top contact residues')}</h3>
      <p
        style={{
          fontSize: 13.5,
          color: 'var(--ink-soft)',
          lineHeight: 1.55,
          margin: '4px 0 14px',
          maxWidth: 760,
        }}
      >
        {t(
          'The protein residues each drug touches most over the run (percentage of frames in contact). Residues shared between drugs point to a common binding site.',
        )}
      </p>
      <div className="rstack" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 24 }}>
        {DRUGS.map((d) => {
          const contacts = md.series[d]?.contacts ?? []
          return (
            <div key={d}>
              <div
                style={{
                  fontFamily: 'var(--mono)',
                  fontSize: 10,
                  letterSpacing: '.06em',
                  textTransform: 'uppercase',
                  color: COLOR[d],
                  marginBottom: 8,
                }}
              >
                {LABEL[d]}
              </div>
              {contacts.length ? (
                contacts.map(([resid, occ]) => (
                  <div
                    key={resid}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '50px 1fr 42px',
                      gap: 6,
                      alignItems: 'center',
                      margin: '4px 0',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--mono)',
                        fontSize: 11,
                        color: 'var(--ink-soft)',
                        textAlign: 'right',
                      }}
                    >
                      {resid}
                    </span>
                    <div
                      style={{
                        background: 'var(--paper-3)',
                        borderRadius: 3,
                        height: 11,
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        className="bar"
                        style={{ width: occ + '%', height: '100%', background: COLOR[d], borderRadius: 3 }}
                      />
                    </div>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink-faint)' }}>
                      {occ}%
                    </span>
                  </div>
                ))
              ) : (
                <p style={{ fontSize: 12, color: 'var(--ink-faint)' }}>{t('No sustained contacts.')}</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function MD() {
  const { t } = useT()
  const md = useMd()
  const page = useRef<HTMLDivElement>(null)

  const series = (metric: keyof MdSeries, yi: number): ChartLine[] =>
    DRUGS.map((d) => ({
      label: LABEL[d],
      color: COLOR[d],
      pts: (md.data?.series[d]?.[metric] ?? [])
        .filter((p) => p[0] != null && p[yi] != null)
        .map((p) => [p[0] as number, p[yi] as number] as [number, number]),
    }))

  return (
    <div className="wrap md-page" ref={page}>
      <h1>{t('Molecular Dynamics')}</h1>
      <MdAnimator
        onProgress={(fraction) => page.current?.style.setProperty('--md-progress', String(fraction))}
      />
      {!md.data && (
        <p className="mono" style={{ marginTop: 20 }}>
          {t('Loading simulation data...')}
        </p>
      )}

      {md.data && (
        <div className="table-wrap trajectory-table">
          <table style={{ borderCollapse: 'collapse', fontSize: 13, minWidth: 640 }}>
            <thead>
              <tr>
                {[
                  'Drug',
                  'Protein RMSD (Å)',
                  'Ligand RMSD (Å)',
                  'Associates (ns)',
                  'Rg (Å)',
                  'H-bonds',
                  'Min dist (Å)',
                  'Contact res >50%',
                  'Avg contacts',
                ].map((h) => (
                  <th
                    key={h}
                    style={{
                      textAlign: h === 'Drug' ? 'left' : 'right',
                      padding: '8px 14px',
                      fontFamily: 'var(--mono)',
                      fontSize: 10,
                      letterSpacing: '.06em',
                      textTransform: 'uppercase',
                      color: 'var(--ink-faint)',
                      borderBottom: '1px solid var(--line)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {t(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {md.data.summary.map((r) => (
                <tr key={r.Drug} style={{ borderBottom: '1px solid var(--line)' }}>
                  <td style={{ padding: '9px 14px', fontFamily: 'var(--serif)', fontSize: 16 }}>{r.Drug}</td>
                  <td style={tdR}>
                    {r.Prot_RMSD_avg} ± {r.Prot_RMSD_std}
                  </td>
                  <td style={tdR}>
                    {r.Lig_RMSD_avg === 'no stable pose'
                      ? t('no stable pose')
                      : `${r.Lig_RMSD_avg} ± ${r.Lig_RMSD_std}`}
                  </td>
                  <td style={tdR}>{r.Assoc_ns}</td>
                  <td style={tdR}>{r.Rg_avg}</td>
                  <td style={tdR}>
                    {r.HBonds_avg} ± {r.HBonds_std}
                  </td>
                  <td style={tdR}>{r.MinDist_avg}</td>
                  <td style={tdR}>{r.ContactRes_gt50pct}</td>
                  <td style={tdR}>{r.Contacts_avg}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {md.data && (
        <>
          <div className="md-panels">
            <ChartBlock
              title={t('Protein backbone RMSD')}
              caption={t(
                'How far the protein drifts from its starting shape over time. A low, flat line means the protein stayed stable through the run.',
              )}
            >
              <MultiLineChart
                lines={series('rmsd', 1)}
                xLabel={t('time (ns)')}
                yLabel={t('RMSD (Å)')}
                yMin={0}
                progressVar="--md-progress"
              />
            </ChartBlock>
            <ChartBlock
              title={t('Ligand RMSD vs its bound pose')}
              caption={t(
                'Ligand heavy-atom RMSD relative to its associated pose, measuring post-association conformational fluctuation. Dasabuvir does not form a stable associated pose.',
              )}
            >
              <MultiLineChart
                lines={series('rmsd', 2)}
                xLabel={t('time (ns)')}
                yLabel={t('RMSD (Å)')}
                yMin={0}
                progressVar="--md-progress"
              />
            </ChartBlock>
            <ChartBlock
              title={t('Ligand-protein minimum distance')}
              caption={t(
                'Each line tracks the closest pair of drug and protein atoms. Dasabuvir also approaches NS5, but its contacts come and go.',
              )}
            >
              <MultiLineChart
                lines={series('mindist', 1)}
                xLabel={t('time (ns)')}
                yLabel={t('min distance (Å)')}
                yMin={0}
                progressVar="--md-progress"
              />
            </ChartBlock>
            <ChartBlock
              title={t('Drug-protein hydrogen bonds')}
              caption={t(
                'Drug–protein hydrogen bonds over time. Persistent hydrogen-bond occupancy indicates a more stabilized polar interaction network once associated.',
              )}
            >
              <MultiLineChart
                lines={series('hbonds', 1)}
                xLabel={t('time (ns)')}
                yLabel={t('H-bonds')}
                yMin={0}
                progressVar="--md-progress"
              />
            </ChartBlock>
            <ChartBlock
              title={t('Per-residue flexibility (RMSF)')}
              caption={t(
                'Which parts of the protein move most. Peaks are flexible loops, troughs the rigid core. Similar across the three runs, as expected for the same protein.',
              )}
            >
              <MultiLineChart
                lines={series('rmsf', 1)}
                xLabel={t('residue')}
                yLabel={t('RMSF (Å)')}
                yMin={0}
              />
            </ChartBlock>
            <ChartBlock
              title={t('Atom-atom contacts')}
              caption={t(
                'Each point counts pairs of drug and protein atoms within 4.5 Å. A single residue can contribute several pairs.',
              )}
            >
              <MultiLineChart
                lines={series('ncontacts', 1)}
                xLabel={t('time (ns)')}
                yLabel={t('contacts (< 4.5 Å)')}
                yMin={0}
                progressVar="--md-progress"
              />
            </ChartBlock>
          </div>
          <TopContacts md={md.data} />
        </>
      )}
    </div>
  )
}
