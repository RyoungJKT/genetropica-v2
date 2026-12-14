import { useEffect } from 'react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { Header } from './components/Header'
import { JournalFooter } from './components/Journal'
import { useT } from './i18n'
import './styles/dashboard.css'

export default function App() {
  const { pathname } = useLocation()
  const { loc } = useT()
  useEffect(() => {
    const title = document.querySelector('h1')?.textContent
    document.title = title ? title + ' | GeneTropica' : 'GeneTropica'
  }, [pathname, loc])
  return (
    <>
      <Header />
      <main id="content" className="dashboard">
        <Outlet />
      </main>
      <JournalFooter />
      <ScrollRestoration />
    </>
  )
}
