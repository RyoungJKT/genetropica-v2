import { useState } from 'react'
import { TargetSelector } from '../components/Targets'
import { initialTarget, order as ORDER } from '../lib/targets'
import { useField, useDrugs, useTargets } from '../data/api'
import { BUCKETS, bucketOf } from '../lib/buckets'
import { DrugTable } from '../components/DrugTable'
import { DrugPanel } from '../components/DrugPanel'
import { TargetAnalysis } from '../components/TargetAnalysis'
import { useT } from '../i18n'

const DEFAULT_DRUG = 'celecoxib'

export default function Explore() {
  const { t } = useT()
  const field = useField()
  const drugs = useDrugs()
  const targets = useTargets()
  const [tid, setTid] = useState(initialTarget)
  const [q, setQ] = useState('')
  const [dlOnly, setDlOnly] = useState(false)
  const [cls, setCls] = useState('all')
  const [sel, setSel] = useState<string | null>(DEFAULT_DRUG)

  const tName = (id: string) => targets.data?.find((t) => t.target_id === id)?.name ?? id
  const all = field.data?.[tid] ?? []
  const order = field.data ? ORDER.filter((t) => field.data![t]) : []
  const filtered = all.filter(
    (p) =>
      (!q || p.name.replaceAll('_', ' ').toLowerCase().includes(q.toLowerCase().replaceAll('_', ' ').trim())) &&
      (!dlOnly || p.dl === 1) &&
      (cls === 'all' || bucketOf(p).key === cls),
  )
  const selDrug = sel ? drugs.data?.find((d) => d.name === sel) : undefined

  return (
    <div className="wrap explorer">
      <h1>{t('Drug Explorer')}</h1>
      <p className="lede">
        {t('Every screened drug for a target, sortable and filterable. Click any drug for its full profile.')}
      </p>
      <TargetSelector value={tid} onSelect={setTid} />
      {field.data && <TargetAnalysis points={all} targetName={tName(tid)} shown={filtered.length} />}

      <div className="filters">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('Search drug...')}
          type="search"
          aria-label={t('Search drug...')}
        />
        <select value={cls} onChange={(e) => setCls(e.target.value)} aria-label={t('Drug class')}>
          <option value="all">{t('All classes')}</option>
          {Object.values(BUCKETS).map((b) => (
            <option key={b.key} value={b.key}>
              {t(b.label)}
            </option>
          ))}
        </select>
        <label>
          <input type="checkbox" checked={dlOnly} onChange={(e) => setDlOnly(e.target.checked)} />
          {t('Drug-like only')}
        </label>
        <span className="mono" style={{ color: 'var(--ink-faint)' }}>
          {filtered.length} {t('of')} {all.length}
        </span>
      </div>

      {field.isError ? (
        <p>
          {t('Could not load the data.')}{' '}
          <button className="text-link" onClick={() => void field.refetch()}>
            {t('Retry')}
          </button>
        </p>
      ) : field.isLoading ? (
        <p className="mono">{t('Loading candidates...')}</p>
      ) : (
        <DrugTable
          points={filtered}
          onSelect={(p) => {
            setSel(p.name)
            document.getElementById('drug-profile')?.scrollIntoView({ block: 'start' })
          }}
          selected={sel ?? undefined}
        />
      )}

      <div className="chapter" id="drug-profile">
        <h2>{t('Drug detail')}</h2>
        <label className="choose-label" htmlFor="drugsel">
          {t('Select a drug to view details')}
        </label>
        <select id="drugsel" value={sel ?? ''} onChange={(e) => setSel(e.target.value || null)}>
          <option value="">{t('Select a drug...')}</option>
          {[...(drugs.data ?? [])]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((d) => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
        </select>
        {selDrug && field.data ? (
          <DrugPanel drug={selDrug} field={field.data} order={order} tName={tName} />
        ) : (
          <p style={{ marginTop: 16, fontSize: 14, color: 'var(--ink-faint)' }}>
            {t('Choose a drug above, or click a row in the table, to see its cross-target binding.')}
          </p>
        )}
      </div>
    </div>
  )
}
