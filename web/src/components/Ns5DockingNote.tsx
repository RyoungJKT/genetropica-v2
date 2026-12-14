import type { CSSProperties } from 'react'
import { useT } from '../i18n'
export function Ns5DockingNote({ style }: { style?: CSSProperties }) {
  const { t } = useT()
  return (
    <p role="note" className="data-note" style={style}>
      {t(
        'Superseded: the dengue NS5 docking scores come from a search box that missed the catalytic site, so do not use them to rank drugs until the docking is re-run.',
      )}
    </p>
  )
}
