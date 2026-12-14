import { createRoot, hydrateRoot } from 'react-dom/client'
import { initialLocale } from './i18n'
import { LocaleProvider } from './i18n/provider'
import Study from './pages/Study'
import './styles/tokens.css'
import './styles/global.css'
import './styles/study.css'
import './styles/museum.css'
import './styles/film.css'

const container = document.getElementById('study')!
const article = (
  <LocaleProvider>
    <Study />
  </LocaleProvider>
)
if (container.querySelector('article') && initialLocale() === 'en') hydrateRoot(container, article)
else createRoot(container).render(article)
