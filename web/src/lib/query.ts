import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, refetchOnWindowFocus: false } },
})

// The overview HTML carries these three small (compressed) static responses.
// Other routes continue fetching only the data their own components use.
export function seedOverview(data: Record<'summary' | 'targets' | 'field', unknown>) {
  for (const [key, value] of Object.entries(data)) queryClient.setQueryData([key], value)
}
