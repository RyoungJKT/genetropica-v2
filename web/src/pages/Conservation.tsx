import { useState } from 'react'
import { useConservation } from '../data/api'
import { ConservationTrack } from '../components/ConservationTrack'
import { ChartTooltip } from '../components/ChartTooltip'
import { useT } from '../i18n'

const VIRUSES = ['DENV-1', 'DENV-2', 'DENV-3', 'DENV-4', 'ZIKV', 'WNV', 'JEV', 'YFV', 'HCV']
const fmtP = (p: number) => (p < 0.001 ? '< 0.001' : p.toFixed(3))
const idColor = (p: number) => {
  const t = Math.max(0, Math.min(1, p / 100))
  const l = (a: number, b: number) => Math.round(a + (b - a) * t)
  return `rgb(${l(243, 18)},${l(248, 68)},${l(254, 132)})`
}

function PairwiseSection({ matrix }: { matrix: Record<string, Record<string, number>> }) {
  const { t } = useT()
  const [tip, setTip] = useState<{ x: number; y: number; title: string; value: string } | null>(null)
  const vs = VIRUSES.filter((v) => matrix[v])
  const meanPairs = (g: string[]) => {
    let s = 0,
      n = 0
    for (const a of g)
      for (const b of g)
        if (a !== b && matrix[a]?.[b] != null) {
          s += matrix[a][b]
          n++
        }
    return n ? s / n : 0
  }
  const flavi = vs.filter((v) => v !== 'HCV')
  const hcvMean = flavi.length ? flavi.reduce((s, f) => s + (matrix['HCV']?.[f] ?? 0), 0) / flavi.length : 0
  const cards: [string, number][] = [
    ['Dengue serotypes', meanPairs(vs.filter((v) => v.startsWith('DENV')))],
    ['All flaviviruses', meanPairs(flavi)],
    ['HCV vs flaviviruses', hcvMean],
  ]
  const cols = `56px repeat(${vs.length},minmax(38px,1fr))`
  return (
    <div className="pairwise">
      <h3>
        <span className="fignum">C</span>
        {t('Pairwise identity across the family')}
      </h3>
      <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '4px 0 14px', maxWidth: 760 }}>
        {t(
          'All-versus-all NS5 sequence identity. The four dengue serotypes are closely related; the broader flaviviruses share roughly half; hepatitis C is a distant outlier, which is why sofosbuvir is treated as a control rather than a candidate.',
        )}
      </p>
      <div className="matrix-window">
        <div className="matrix" style={{ gridTemplateColumns: cols }}>
          <div />
          {vs.map((c) => (
            <div
              key={'h' + c}
              style={{
                fontFamily: 'var(--mono)',
                fontSize: 10,
                textAlign: 'center',
                color: 'var(--ink-faint)',
                padding: '4px 0',
              }}
            >
              {c}
            </div>
          ))}
          {vs.flatMap((r) => [
            <div
              key={'r' + r}
              style={{
                fontFamily: 'var(--mono)',
                fontSize: 11,
                color: 'var(--ink-soft)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                paddingRight: 6,
              }}
            >
              {r}
            </div>,
            ...vs.map((c) => {
              const val = r === c ? 100 : (matrix[r]?.[c] ?? matrix[c]?.[r] ?? 0)
              return (
                <div
                  key={r + c}
                  style={{
                    background: idColor(val),
                    color: val / 100 > 0.62 ? 'var(--paper)' : 'var(--ink)',
                    fontFamily: 'var(--mono)',
                    fontSize: 11,
                    textAlign: 'center',
                    padding: '7px 0',
                    cursor: 'crosshair',
                  }}
                  onMouseMove={(e) =>
                    setTip({
                      x: e.clientX,
                      y: e.clientY,
                      title: `${r} vs ${c}`,
                      value: `${Math.round(val)}% ${t('identity')}`,
                    })
                  }
                  onMouseLeave={() => setTip(null)}
                >
                  {Math.round(val)}
                </div>
              )
            }),
          ])}
        </div>
      </div>
      <dl className="compact-list">
        {cards.map(([label, v]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>{Math.round(v)}%</dd>
          </div>
        ))}
      </dl>
      {tip && (
        <ChartTooltip x={tip.x} y={tip.y}>
          <div style={{ fontWeight: 600 }}>{tip.title}</div>
          <div style={{ opacity: 0.85 }}>{tip.value}</div>
        </ChartTooltip>
      )}
    </div>
  )
}

function IdentityBars({ identity, viruses }: { identity: Record<string, number>; viruses: string[] }) {
  const { t } = useT()

  return (
    <div className="identity-bars">
      <h3>
        <span className="fignum">B</span>
        {t('NS5 across the flavivirus family')}
      </h3>
      <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '4px 0 14px', maxWidth: 760 }}>
        {t(
          'Sequence identity of dengue (DENV-2) NS5 to other viruses. The flaviviruses are 50 to 73% identical; hepatitis C (HCV) is only ~10%, a distant relative, which is exactly why sofosbuvir (an HCV drug) is used here as a control, not a candidate.',
        )}
      </p>
      {viruses.map((v) => (
        <div key={v} style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '14px 0' }}>
          <span style={{ width: 64, fontSize: 13, color: 'var(--ink-soft)' }}>{v}</span>
          <div
            style={{
              flex: 1,
              maxWidth: 520,
              height: 13,
              background: 'var(--paper-2)',
              borderRadius: 0,
              overflow: 'hidden',
            }}
          >
            <div
              className="bar"
              style={{
                height: '100%',
                width: `${identity[v]}%`,
                background: v === 'HCV' ? 'var(--clay)' : 'var(--green)',
                borderRadius: 0,
              }}
            />
          </div>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 12, width: 48, textAlign: 'right' }}>
            {identity[v]}%
          </span>
        </div>
      ))}
    </div>
  )
}

export default function Conservation() {
  const { t } = useT()
  const c = useConservation()
  const data = c.data
  const ref = 'DENV-2'
  const identity = data?.identity?.[ref] ?? {}
  const viruses = Object.keys(identity)
    .filter((v) => v !== ref)
    .sort((a, b) => identity[b] - identity[a])
  const mw = data?.mann_whitney

  return (
    <div className="wrap conservation-page">
      <h1>{t('Conservation')}</h1>
      <p className="lede">
        {t(
          'How conserved the dengue NS5 polymerase is, position by position and across related viruses. A site that stays the same across many viruses is harder for the virus to mutate away, so a drug aimed there may be more durable.',
        )}
      </p>

      {!data && (
        <p className="mono" style={{ marginTop: 20 }}>
          {t('Loading conservation data...')}
        </p>
      )}

      {data && (
        <>
          <div className="grade-panel">
            <h3>
              <span className="fignum">A</span>
              {t('Conservation along the protein')}
            </h3>
            <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '4px 0 12px', maxWidth: 760 }}>
              {t(
                'Each position of NS5, shaded from variable to conserved. The catalytic residues (marked) sit in highly conserved regions.',
              )}
            </p>
            <ConservationTrack grades={data.grades} keyResidues={data.key_residues.map((k) => k.residue_number)} />
          </div>

          <div className="conservation-panels">
            <div>
              <IdentityBars identity={identity} viruses={viruses} />
              {mw && (
                <div style={{ marginTop: 36 }}>
                  <h3 style={{ fontSize: 22 }}>{t('Are the binding-site residues more conserved?')}</h3>
                  <div
                    style={{
                      background: 'var(--paper-2)',
                      border: '1px solid var(--line)',
                      borderRadius: 2,
                      padding: '16px 18px',
                      marginTop: 10,
                      maxWidth: 760,
                      fontSize: 14,
                      color: 'var(--ink-soft)',
                      lineHeight: 1.6,
                    }}
                  >
                    {t('The')} {mw.n_binding} {t('binding-site residues show a higher mean conservation grade')} (
                    <b>{mw.binding_mean}</b> {t('vs.')} <b>{mw.nonbinding_mean}</b>{' '}
                    {t('for the rest of the protein), although this difference')}{' '}
                    <b>{t('does not reach statistical significance')}</b> (Mann–Whitney U test, p ={' '}
                    {fmtP(mw.p_value)}),{' '}
                    {t('reflecting limited statistical power from the small number of binding-site residues.')}
                  </div>
                </div>
              )}
            </div>
            <PairwiseSection matrix={data.identity} />
          </div>
          <div className="chapter">
            <h3 style={{ fontSize: 22 }}>{t('Key catalytic residues across viruses')}</h3>
            <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '4px 0 12px', maxWidth: 760 }}>
              {t(
                'The catalytic and active-site residues, and the amino acid each virus carries there. Differences from the dengue (DENV-2) reference are highlighted; near-total conservation across the family is what makes these sites attractive, durable drug targets.',
              )}
            </p>
            <div className="table-wrap">
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: 720 }}>
                <thead>
                  <tr>
                    {[t('Residue'), t('Ref'), ...VIRUSES, t('Conserved')].map((h, i) => (
                      <th
                        key={h + i}
                        style={{
                          textAlign: i === 0 ? 'left' : i === VIRUSES.length + 2 ? 'right' : 'center',
                          padding: '9px 8px',
                          fontFamily: 'var(--mono)',
                          fontSize: 11,
                          letterSpacing: '.04em',
                          textTransform: 'uppercase',
                          color: 'var(--ink-faint)',
                          borderBottom: '1px solid var(--line)',
                          whiteSpace: 'nowrap',
                          position: 'sticky',
                          top: 0,
                          background: 'var(--paper-2)',
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.key_residues.map((k) => (
                    <tr key={k.residue_number} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td style={{ padding: '8px', fontFamily: 'var(--mono)' }}>{k.residue_number}</td>
                      <td
                        style={{ padding: '8px', textAlign: 'center', fontFamily: 'var(--mono)', fontWeight: 700 }}
                      >
                        {k.reference_aa}
                      </td>
                      {VIRUSES.map((v) => {
                        const aa = k[v] as string | undefined
                        const mismatch = aa != null && aa !== k.reference_aa
                        return (
                          <td
                            key={v}
                            style={{
                              padding: '8px',
                              textAlign: 'center',
                              fontFamily: 'var(--mono)',
                              color: mismatch ? 'var(--clay)' : 'var(--ink-soft)',
                              fontWeight: mismatch ? 700 : 400,
                            }}
                          >
                            {aa ?? '-'}
                          </td>
                        )
                      })}
                      <td
                        style={{
                          padding: '8px',
                          textAlign: 'right',
                          fontFamily: 'var(--mono)',
                          color: k.conservation_pct >= 90 ? 'var(--green)' : 'var(--ink-soft)',
                        }}
                      >
                        {k.conservation_pct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
