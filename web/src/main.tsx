import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient, seedOverview } from './lib/query'
import { initialLocale } from './i18n'
import { LocaleProvider } from './i18n/provider'
import { router } from './router'
import './styles/tokens.css'
import './styles/global.css'
import './styles/museum.css'

const root = document.getElementById('root')!
const initial = document.getElementById('overview-data')
if (initial) {
  seedOverview(JSON.parse(initial.textContent!))
  initial.remove()
}
const app = (
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <RouterProvider router={router} />
      </LocaleProvider>
    </QueryClientProvider>
  </React.StrictMode>
)

if (initial && initialLocale() === 'en' && !new URLSearchParams(location.search).has('target')) {
  ReactDOM.hydrateRoot(root, app)
} else {
  if (initial) {
    root.replaceChildren()
    document.documentElement.removeAttribute('data-custom-overview')
  }
  ReactDOM.createRoot(root).render(app)
}
