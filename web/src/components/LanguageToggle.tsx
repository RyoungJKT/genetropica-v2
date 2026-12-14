import { useT } from '../i18n'

export function LanguageToggle() {
  const { loc, setLoc, t } = useT()
  return (
    <div className="locales" role="group" aria-label={t('Language')}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        aria-hidden
      >
        <circle cx="10" cy="10" r="8.4" />
        <ellipse cx="10" cy="10" rx="3.9" ry="8.4" />
        <path d="M2 10h16" />
      </svg>
      <button lang="en" title="English" onClick={() => setLoc('en')} aria-pressed={loc === 'en'}>
        EN
      </button>
      <span />
      <button lang="id" title="Bahasa Indonesia" onClick={() => setLoc('id')} aria-pressed={loc === 'id'}>
        ID
      </button>
    </div>
  )
}
