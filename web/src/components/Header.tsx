import { NavLink } from 'react-router-dom'
import { useT } from '../i18n'
import { Masthead } from './Journal'

const LINKS = [
  ['/', 'Overview'],
  ['/diseases', 'Diseases'],
  ['/explore', 'Candidates'],
  ['/binding', 'Binding'],
  ['/md', 'Dynamics'],
  ['/conservation', 'Conservation'],
  ['/escape', 'Resistance'],
  ['/methods', 'Methods'],
  ['/validation', 'Validation'],
]
export function Header() {
  const { t } = useT()
  return (
    <Masthead>
      <nav id="main-nav" aria-label={t('Dashboard')} className="dash-tabs">
        <div className="wrap">
          {LINKS.map(([to, label]) => (
            <NavLink key={to} to={to} end>
              {t(label)}
            </NavLink>
          ))}
        </div>
      </nav>
    </Masthead>
  )
}
