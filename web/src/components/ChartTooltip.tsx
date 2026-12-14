import type { ReactNode } from 'react'
export function ChartTooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      className="plot-tooltip"
      role="tooltip"
      style={{
        left: Math.max(8, Math.min(window.innerWidth - 245, x + 13)),
        ...(y > window.innerHeight - 125 ? { bottom: window.innerHeight - y + 12 } : { top: y + 14 }),
      }}
    >
      {children}
    </div>
  )
}
