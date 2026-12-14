import { useMemo, useSyncExternalStore } from 'react'

/** The first hydration pass must match the build-time SVG before fitting the viewport. */
export function useIsMobile(maxWidth = 768): boolean {
  const media = useMemo(
    () => (typeof window !== 'undefined' ? window.matchMedia(`(max-width:${maxWidth}px)`) : null),
    [maxWidth],
  )
  const subscribe = useMemo(() => (notify: () => void) => {
    media?.addEventListener('change', notify)
    return () => media?.removeEventListener('change', notify)
  }, [media])
  return useSyncExternalStore(subscribe, () => !!media?.matches, () => false)
}
