import { useState, type CSSProperties } from 'react'
import type { FieldPoint } from '../data/types'
import { bucketOf } from '../lib/buckets'
import { useT } from '../i18n'

type Col = 'vina' | 'le' | 'mw' | 'name'

const cell = (color: string, align: 'left' | 'right', mono?: boolean): CSSProperties => ({
  padding: '9px 12px',
  color,
  textAlign: align,
  fontFamily: mono ? 'var(--mono)' : undefined,
  whiteSpace: 'nowrap',
})

export function DrugTable({
  points,
  onSelect,
  selected,
}: {
  points: FieldPoint[]
  onSelect: (p: FieldPoint) => void
  selected?: string
}) {
  const { t } = useT()
  const [col, setCol] = useState<Col>('vina')
  const [dir, setDir] = useState<1 | -1>(1)
  const [hov, setHov] = useState<string | null>(null)
  const sorted = [...points].sort((a, b) => {
    const d =
      col === 'name'
        ? a.name.localeCompare(b.name)
        : col === 'vina'
          ? a.vina - b.vina
          : col === 'le'
            ? (a.le ?? 0) - (b.le ?? 0)
            : a.mw - b.mw
    return d * dir
  })
  const click = (c: Col) => {
    if (c === col) setDir((x) => (x === 1 ? -1 : 1))
    else {
      setCol(c)
      setDir(c === 'le' ? -1 : 1)
    }
  }
  const th = (label: string, c?: Col, right?: boolean) => (
    <th
      style={{ textAlign: right ? 'right' : 'left' }}
      aria-sort={c === col ? (dir === 1 ? 'ascending' : 'descending') : undefined}
    >
      {c ? (
        <button onClick={() => click(c)}>
          {label}
          {c === col ? (dir === 1 ? ' ↑' : ' ↓') : ' ↕'}
        </button>
      ) : (
        label
      )}
    </th>
  )
  return (
    <div className="table-wrap drug-table">
      <table>
        <thead>
          <tr>
            {th('#')}
            {th(t('Drug'), 'name')}
            {th(t('MW') + ' (Da)', 'mw', true)}
            {th('Vina (kcal/mol)', 'vina', true)}
            {th(t('Lig. eff.'), 'le', true)}
            {th(t('Drug-like'))}
          </tr>
        </thead>
        <tbody>
          {!sorted.length && (
            <tr>
              <td colSpan={6}>{t('No matching drugs.')}</td>
            </tr>
          )}
          {sorted.map((p, i) => {
            const b = bucketOf(p)
            const bg = selected === p.name ? 'var(--paper-3)' : hov === p.name ? 'var(--paper-2)' : 'transparent'
            return (
              <tr
                key={p.name}
                onClick={() => onSelect(p)}
                onMouseEnter={() => setHov(p.name)}
                onMouseLeave={() => setHov(null)}
                style={{ cursor: 'pointer', background: bg, borderBottom: '1px solid var(--line)' }}
              >
                <td style={cell('var(--ink-faint)', 'left', true)}>{i + 1}</td>
                <td style={{ padding: '9px 12px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                    <span
                      style={{ width: 9, height: 9, borderRadius: '50%', background: b.color, flex: 'none' }}
                    />
                    <button style={{ textTransform: 'capitalize' }}>{p.name.replace(/_/g, ' ')}</button>
                  </span>
                </td>
                <td style={cell('var(--ink-soft)', 'right', true)}>{Math.round(p.mw)}</td>
                <td style={cell('var(--ink)', 'right', true)}>{p.vina}</td>
                <td style={cell('var(--ink-soft)', 'right', true)}>{p.le !== null ? p.le.toFixed(3) : '-'}</td>
                <td style={{ padding: '9px 12px' }}>
                  {p.dl ? <strong>{t('yes')}</strong> : <span>{t('no')}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
