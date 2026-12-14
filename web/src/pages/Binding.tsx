import { useRef, useState } from 'react'
import { useBindingIndex, useBinding, useTargets } from '../data/api'
import { Mol3DViewer } from '../components/Mol3DViewer'
import type { Contact } from '../data/types'
import { useT } from '../i18n'
import { TargetSelector } from '../components/Targets'
import { initialTarget, order } from '../lib/targets'
import type { Mode } from '../three/binding/scene'
import '../styles/binding.css'

const TYPE_COLOR: Record<string, string> = {
  'Hydrogen Bond': '#1859ad',
  Hydrophobic: '#906017',
  'Pi-Stacking': '#6a4d99',
  'Salt Bridge': '#A8492B',
  Ionic: '#A8492B',
}

export default function Binding() {
  const { t } = useT()
  const model = useRef<HTMLDivElement>(null)
  const idx = useBindingIndex()
  const targets = useTargets()
  const [tid, setTid] = useState(initialTarget)
  const [drug, setDrug] = useState<string | null>(() => new URLSearchParams(window.location.search).get('drug'))
  const [mode, setMode] = useState<Mode>('Pocket')
  const [selected, setSelected] = useState<Contact | null>(null)
  const drugs = idx.data?.[tid] ?? []
  const cur = drug && drugs.includes(drug) ? drug : (drugs[0] ?? null)
  const binding = useBinding(tid, cur)
  const target = (id: string) => targets.data?.find((x) => x.target_id === id)
  const current = target(tid)
  const contacts = binding.data?.contacts ?? []
  const byType: Record<string, Contact[]> = {}
  for (const c of contacts) (byType[c.type] ??= []).push(c)

  return (
    <div className="wrap binding-page">
      <div className="binding-intro">
        <div>
          <h1>{t('3D Binding Viewer')}</h1>
          <p>{t('See how a drug might fit inside a protein. Select a contact to highlight it in 3D.')}</p>
        </div>
        <div className="binding-picker">
          <label htmlFor="drugsel" className="eyebrow">
            {t('Choose a candidate')}
            {drugs.length ? ` (${drugs.length} ${t('drug-like')})` : ''}
          </label>
          <div>
            <select
              id="drugsel"
              value={cur ?? ''}
              disabled={!cur}
              onChange={(e) => {
                setDrug(e.target.value)
                setSelected(null)
              }}
            >
              {drugs.map((d) => (
                <option key={d} value={d}>
                  {d.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path
                d="M4 7L9 12L14 7"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>

      <TargetSelector
        value={tid}
        available={idx.data ? order.filter((id) => idx.data?.[id]) : order}
        onSelect={(id) => {
          if (tid !== id) {
            setSelected(null)
            setDrug(null)
            setTid(id)
          }
        }}
      />

      <div className="binding-layout">
        <div ref={model}>
          {idx.isError || binding.isError ? (
            <div className="molecule-status" role="alert">
              {t('Could not load the model.')}
              <button onClick={() => void (idx.isError ? idx.refetch() : binding.refetch())}>{t('Retry')}</button>
            </div>
          ) : !binding.data || !cur ? (
            <div className="molecule-status" role="status">
              {t('Loading pose...')}
            </div>
          ) : (
            <Mol3DViewer
              receptorUrl={`${import.meta.env.BASE_URL}structures/${tid}.pdb`}
              ligandUrl={`${import.meta.env.BASE_URL}data/binding/${tid}__${cur}.mol`}
              contacts={binding.data.contacts}
              mode={mode}
              setMode={setMode}
              selected={selected}
              onClear={() => setSelected(null)}
            />
          )}
          <div className="binding-note">
            {current && (
              <span>
                {t(current.disease)} · PDB {current.pdb_id}
              </span>
            )}
            <span>
              {t('The drug position and contacts are docking predictions. Only part of the protein is shown.')}
            </span>
          </div>
          <details className="binding-guide">
            <summary>{t('How to read the model')}</summary>
            <p>
              {t(
                'The green atoms form the protein pocket. Cutaway hides foreground atoms as you rotate. The backbone follows the protein chain and stops at gaps in the data.',
              )}
            </p>
            <p>
              {t(
                'The drug starts in ball-and-stick view so you can see its bonds. Space-fill drug shows approximate atom sizes using van der Waals radii. Both views use the same coordinates.',
              )}
            </p>
            <p>
              {t(
                'Distances in the list are predicted contacts, measured in angstroms (Å). The model does not establish that the drug binds in an experiment.',
              )}
            </p>
          </details>
        </div>
        <aside className="binding-contacts">
          <h2>
            {t('Predicted contacts')} <span>{contacts.length}</span>
          </h2>
          {binding.data && contacts.length === 0 && <p className="mono">{t('No contacts recorded.')}</p>}
          {Object.entries(byType).map(([type, list]) => (
            <div key={type}>
              <h3 style={{ color: TYPE_COLOR[type] ?? 'var(--slate)' }}>
                <i />
                {t(type)} ({list.length})
              </h3>
              {list.map((c, i) => (
                <button
                  key={i}
                  aria-pressed={selected === c}
                  onClick={() => {
                    if (mode === 'Drug') setMode('Pocket')
                    setSelected(selected === c ? null : c)
                    if (selected !== c && window.matchMedia('(max-width: 960px)').matches) {
                      model.current?.scrollIntoView({ block: 'start' })
                    }
                  }}
                >
                  <span>
                    {c.res.toLowerCase()} {c.num}
                  </span>
                  <span>
                    {t('chain')} {c.chain}
                  </span>
                  <span>{c.dist.toFixed(2)} Å</span>
                </button>
              ))}
            </div>
          ))}
        </aside>
      </div>
    </div>
  )
}
