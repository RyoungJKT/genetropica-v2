import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../i18n'
import { LanguageToggle } from './LanguageToggle'

const paths = {
  next: 'M3 10h14m-6-6 6 6-6 6',
  down: 'M10 3v14m-6-6 6 6 6-6',
  out: 'M4 16 16 4M5 4h11v11',
  back: 'M17 10H3m6-6-6 6 6 6',
  menu: 'M1 4h18M1 10h18M1 16h18',
  close: 'm4 4 12 12M16 4 4 16',
  expand: 'M3 8V3h5m4 0h5v5M3 12v5h5m4 0h5v-5',
  download: 'M10 2v11m-4-4 4 4 4-4M3 13v4h14v-4',
  cite: 'M7 5H2v5h5v-2c0 5-1 6-4 7m14-10h-5v5h5v-2c0 5-1 6-4 7',
  print: 'M5 7V2h10v5M5 14H2V7h16v7h-3M5 11h10v7H5z',
  check: 'm3 10 5 5 9-10',
  model: 'm10 1 8 4.5v9L10 19l-8-4.5v-9zM2 5.5l8 4.6 8-4.6M10 10v9',
}
export function Icon({ name, size = 17 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function Wordmark() {
  const logo = import.meta.env.BASE_URL + 'logos/ribbon-'
  return (
    <a className="wordmark" href="/">
      <picture>
        <source media="print" srcSet={logo + 'mono.svg'} />
        <img alt="GeneTropica" src={logo + 'navy.svg'} width="520" height="100" />
      </picture>
    </a>
  )
}
export function Masthead({
  study,
  scrolled,
  children,
}: {
  study?: boolean
  scrolled?: boolean
  children: ReactNode
}) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLButtonElement>(null)
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!open) return
    const handle = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', handle)
    return () => document.removeEventListener('pointerdown', handle)
  }, [open])
  return (
    <>
      <a className="skip" href="#content">
        {t('Skip to content')}
      </a>
      <header
        className={
          'masthead ' +
          (study ? 'study-head' : 'dashboard-head') +
          (open ? ' menu-open' : '') +
          (scrolled ? ' scrolled' : '')
        }
        ref={header}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false)
            menu.current?.focus()
          }
        }}
        onClick={(e) => {
          if ((e.target as Element).closest('a')) setOpen(false)
        }}
      >
        <div className="wrap mast-top">
          <Wordmark />
          {study ? children : <span className="section-name">{t('Research dashboard')}</span>}
          <div className="utilities">
            <LanguageToggle />
            {study ? (
              <a className="action" href="/app/">
                {t('Dashboard')} <Icon name="out" size={16} />
              </a>
            ) : (
              <a className="text-link return-link" href="/#problem">
                <Icon name="back" size={16} />
                {t('Study')}
              </a>
            )}
            <button
              className="menu-button"
              aria-label={t('Menu')}
              aria-controls="main-nav"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              ref={menu}
            >
              <Icon name={open ? 'close' : 'menu'} size={21} />
            </button>
          </div>
        </div>
        {!study && children}
      </header>
    </>
  )
}
export function JournalFooter() {
  const { t } = useT()
  return (
    <footer className="journal-foot">
      <div className="wrap">
        <Wordmark />
        <span>
          {t('Computational study')} ·{' '}
          <a href="https://www.russellyoung.id" target="_blank" rel="noopener">
            Russell Young
          </a>{' '}
          · 2026
        </span>
        <nav>
          <a href="/">{t('Film')}</a>
          <a href="/#problem">{t('Study')}</a>
          <a href="/app/">{t('Dashboard')}</a>
          <a href="/app/methods">{t('Methods')}</a>
          <a href="/app/validation">{t('Validation')}</a>
        </nav>
      </div>
    </footer>
  )
}
