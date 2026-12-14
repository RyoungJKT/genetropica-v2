import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient, seedOverview } from './lib/query'
import App from './App'
import Overview from './pages/Overview'

// Render the same components as the interactive overview. No WebGL or browser
// router is needed to draw the initial dashboard at build time.
export function overview(data: Parameters<typeof seedOverview>[0]) {
  seedOverview(data)
  const router = createMemoryRouter(
    [{ path: '/', element: <App />, children: [{ index: true, element: <Overview /> }] }],
    { basename: '/app', initialEntries: ['/app/'] },
  )
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
