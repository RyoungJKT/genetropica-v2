import { useState } from 'react'
import type { Drug, Field, DengueRef } from '../data/types'
import { useDengueLit } from '../data/api'
import { ChartTooltip } from './ChartTooltip'
import { TargetNote } from './Targets'
import { useT } from '../i18n'

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div
        style={{
          fontFamily: 'var(--mono)',
          fontSize: 10,
          letterSpacing: '.08em',
          textTransform: 'uppercase',
          color: 'var(--ink-faint)',
        }}
      >
        {k}
      </div>
      <div style={{ fontSize: 15, color: 'var(--ink)', marginTop: 3, overflowWrap: 'anywhere' }}>{v}</div>
    </div>
  )
}

const FINDING_COLOR: Record<DengueRef['finding'], string> = {
  inhibits: 'var(--green)',
  'no benefit': 'var(--clay)',
  mixed: 'var(--gold)',
  mechanism: 'var(--ink-soft)',
}

/** Published dengue work on this drug: real PubMed records, each labelled with what it found. */
function DengueEvidence({ drug }: { drug: string }) {
  const { t } = useT()
  const lit = useDengueLit()
  if (!lit.data) return null
  const refs = lit.data.drugs[drug] ?? []
  const tag = (label: string, color: string, solid = false) => (
    <span
      style={{
        fontFamily: 'var(--mono)',
        fontSize: 9.5,
        letterSpacing: '.06em',
        textTransform: 'uppercase',
        padding: '2px 7px',
        borderRadius: 2,
        whiteSpace: 'nowrap',
        color: solid ? 'var(--paper)' : color,
        background: solid ? color : 'transparent',
        border: `1px solid ${color}`,
      }}
    >
      {label}
    </span>
  )
  return (
    <div className="evidence">
      <h3>{t('Published dengue research')}</h3>
      {refs.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--ink-faint)' }}>
          {t('No published test of this drug against dengue was found.')}
        </p>
      ) : (
        refs.map((r) => (
          <div key={r.pmid} style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
              {tag(t(r.kind), 'var(--ink-faint)')}
              {tag(t(r.finding), FINDING_COLOR[r.finding], true)}
              <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: 'var(--ink-faint)' }}>
                {r.journal} · {r.year}
              </span>
            </div>
            <a
              href={`https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`}
              target="_blank"
              rel="noopener"
              style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.4 }}
            >
              {r.title}
            </a>
            <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 3, lineHeight: 1.5 }}>
              {t(r.note)}
            </div>
          </div>
        ))
      )}
    </div>
  )
}

/** Inline per-drug detail: metadata, cross-target binding bars (Vina + the constant ML prior), dengue papers. */
export function DrugPanel({
  drug,
  field,
  order,
  tName,
}: {
  drug: Drug
  field: Field
  order: string[]
  tName: (id: string) => string
}) {
  const { t } = useT()
  const [tip, setTip] = useState<{ x: number; y: number; title: string; value: string } | null>(null)
  const bars = order.map((tid) => {
    const p = (field[tid] ?? []).find((x) => x.name === drug.name)
    return { tid, name: tName(tid), vina: p ? Math.abs(p.vina) : 0, raw: p ? p.vina : null }
  })
  const ml = drug.ml ?? 0
  return (
    <section style={{ marginTop: 36, scrollMarginTop: 80 }}>
      <h2 style={{ fontSize: 32, textTransform: 'capitalize', fontWeight: 380 }}>
        {drug.name.replace(/_/g, ' ')}
      </h2>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 18,
          marginTop: 16,
        }}
      >
        <Meta k={t('DrugBank ID')} v={drug.drugbank_id ?? t('None')} />
        <Meta k={t('Indication')} v={drug.indication ?? '-'} />
        <Meta k={t('Molecular Weight')} v={`${Math.round(drug.molecular_weight)} Da`} />
        <Meta k="LogP" v={drug.logp != null ? drug.logp.toFixed(2) : '-'} />
      </div>
      {drug.smiles && (
        <div style={{ marginTop: 16 }}>
          <div
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 10,
              letterSpacing: '.08em',
              textTransform: 'uppercase',
              color: 'var(--ink-faint)',
              marginBottom: 4,
            }}
          >
            SMILES
          </div>
          <div
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 12.5,
              color: 'var(--ink)',
              background: 'var(--paper-2)',
              border: '1px solid var(--line)',
              borderRadius: 2,
              padding: '10px 12px',
              overflowX: 'auto',
              whiteSpace: 'nowrap',
            }}
          >
            {drug.smiles}
          </div>
        </div>
      )}

      <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '28px 0' }} />

      <div className="plate-pair">
        <div className="cross-target">
          <h3>{t('Binding Scores Across Targets')}</h3>
          <p>
            {t(
              'Absolute Vina binding score (kcal/mol) per target. The ML score is a target-agnostic activity prior, so it is identical across every target.',
            )}
          </p>
          <b>ML · {drug.ml == null ? '—' : ml.toFixed(2)}</b>
          {bars.map((b) => (
            <div
              key={b.tid}
              onMouseMove={(e) =>
                setTip({
                  x: e.clientX,
                  y: e.clientY,
                  title: b.name,
                  value: 'Vina ' + (b.raw?.toFixed(2) ?? '—') + ' kcal/mol',
                })
              }
              onMouseLeave={() => setTip(null)}
            >
              <span>{b.name}</span>
              <i>
                <strong style={{ width: (b.vina / Math.max(10, ...bars.map((d) => d.vina))) * 100 + '%' }} />
              </i>
              <span>{b.raw?.toFixed(2) ?? '—'}</span>
            </div>
          ))}
          <TargetNote id="DENV_NS5" />
          <TargetNote id="LEPTO_LipL32" />
        </div>
        <DengueEvidence drug={drug.name} />
      </div>
      {tip && (
        <ChartTooltip x={tip.x} y={tip.y}>
          <div style={{ fontWeight: 600 }}>{tip.title}</div>
          <div style={{ opacity: 0.85 }}>{tip.value}</div>
        </ChartTooltip>
      )}
    </section>
  )
}
